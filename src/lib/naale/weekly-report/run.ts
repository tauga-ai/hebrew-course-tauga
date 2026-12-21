import { createServiceClient } from '@/lib/supabase/service'
import { collectReportData, type CollectedData } from './collect'
import { computeReport, verify, type ReportData } from './compute'
import { ENV, sendAlert, sendWeeklyReport } from './email'
import { printPdfs, reportPdfJob } from './pdf/render-pdf'
import { supabaseStore, type RunKind, type RunStore } from './run-store'
import { he } from './strings/he'
import { reportWindows, scheduledEnd } from './time'

/**
 * The whole weekly job (weekly-report R2, R4, R26-R28, R30, R31): claim the run, collect, compute, verify, render the Hebrew PDF, send,
 * record the outcome, alert on failure. Fails closed: any error or any reconcile failure sends nothing. Never throws for an
 * expected failure; the route turns `failed` into an error response.
 */

export type Mode = 'preflight' | 'send' | 'catchup' | 'manual' | 'copy' | 'test'
export type RunResult =
  | { status: 'sent' | 'ok' | 'skipped'; mode: Mode; weekKey: string; reason?: string; recipients?: number; ignored?: string[]; pages?: Record<string, number>; timings: Record<string, number> }
  | { status: 'failed'; mode: Mode; weekKey: string; step: string; error: string; timings: Record<string, number> }

export interface RunDeps {
  now: Date
  env: Record<string, string | undefined>
  store: RunStore
  collect: () => Promise<CollectedData>
  compute: (data: CollectedData, end: Date) => ReportData
  print: typeof printPdfs
  send: typeof sendWeeklyReport
  alert: typeof sendAlert
  log: (line: string) => void
  /** Wait between the retries of the "mark as sent" update. */
  retryDelayMs: number
}

export function realDeps(now = new Date()): RunDeps {
  const db = createServiceClient()
  return {
    now, env: process.env, store: supabaseStore(db), collect: () => collectReportData(db), compute: computeReport,
    print: printPdfs, send: sendWeeklyReport, alert: sendAlert, log: line => console.info(line), retryDelayMs: 500,
  }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))
const MAX_ERROR = 2000

export async function runWeeklyReport(opts: { mode: Mode; testRecipient?: string }, deps: RunDeps = realDeps()): Promise<RunResult> {
  const { mode } = opts
  if (mode === 'test' && !opts.testRecipient) throw new Error('test mode needs a recipient address')
  // Every run of a week shares the scheduled 20:00 end, so the pre-flight, the send and a catch-up compute identical numbers.
  // ponytail: the TEMPORARY ungated copy cron also ends its window at the real run time (the 7 days before it fires); drop `|| mode === 'copy'` when the gate comes back so the copy matches the main report.
  const end = mode === 'test' || mode === 'copy' ? deps.now : scheduledEnd(deps.now)
  const weekKey = reportWindows(end).weekKey
  const kind: RunKind = mode === 'preflight' ? 'preflight' : mode === 'manual' || mode === 'copy' ? mode : 'send'
  const timings: Record<string, number> = {}
  const timed = async <T>(name: string, f: () => Promise<T> | T): Promise<T> => {
    const t = Date.now()
    try { return await f() } finally { timings[name] = Date.now() - t }
  }
  const tag = `[naale-weekly-report] mode=${mode} week=${weekKey}`
  let step = 'claim'
  let claimed = false

  try {
    if (mode !== 'test') {
      const c = await timed('claimMs', () => deps.store.claim(weekKey, kind, deps.now))
      if (!c.claimed) {
        deps.log(`${tag} skipped (${c.reason})`)
        return { status: 'skipped', mode, weekKey, reason: c.reason, timings }
      }
      claimed = true
    }

    step = 'collect'
    const data = await timed('collectMs', deps.collect)
    step = 'compute'
    const report = await timed('computeMs', () => deps.compute(data, end))
    step = 'verify'
    const failures = verify(report)
    if (failures.length) throw new Error(`the numbers do not add up, nothing was sent: ${failures.join('; ')}`)
    step = 'print'
    const printed = await timed('printMs', () => deps.print([reportPdfJob(report, he)]))
    if (!printed.pages.he) throw new Error(`a PDF came out with no pages (${JSON.stringify(printed.pages)})`)

    if (mode === 'preflight') {
      await deps.store.finish(weekKey, kind, { status: 'ok' }, new Date())
      deps.log(`${tag} ok (pre-flight, nothing sent)`)
      return { status: 'ok', mode, weekKey, pages: printed.pages, timings }
    }

    step = 'send'
    const listVar = mode === 'copy' ? ENV.copyRecipients : ENV.recipients
    const recipients = mode === 'test' ? [opts.testRecipient!] : (deps.env[listVar] ?? '').split(/[,;\s]+/).filter(Boolean)
    const sent = await timed('sendMs', () => deps.send(
      { pdf: printed.pdfs.he, recipients, report, subjectPrefix: mode === 'test' ? '[TEST] ' : mode === 'copy' ? '[COPY] ' : undefined },
      { env: deps.env },
    ))

    // An empty list on a real run is a failure, not a quiet "ok": it records `failed` and alerts, so a missing env var cannot hide (it hid on 18 and 20 Dec).
    if (sent.status === 'skipped') throw new Error(`no recipients: ${listVar} is empty or not set in this environment, so nothing was sent`)

    if (mode === 'test') return { status: 'sent', mode, weekKey, recipients: sent.recipients, ignored: sent.ignored, pages: printed.pages, timings }

    // The email is out. Recording it must not be lost, or a catch-up could send it again.
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await deps.store.finish(weekKey, kind, { status: 'sent', recipients_count: sent.recipients }, new Date())
        deps.log(`${tag} sent to ${sent.recipients}`)
        return { status: 'sent', mode, weekKey, recipients: sent.recipients, ignored: sent.ignored, pages: printed.pages, timings }
      } catch (e) {
        deps.log(`${tag} could not record "sent" (attempt ${attempt}): ${messageOf(e)}`)
        if (attempt < 3) await sleep(deps.retryDelayMs)
      }
    }
    await deps.alert({
      kind: 'send',
      detail: `The report WAS sent to ${sent.recipients} recipient(s), but the run table could not be updated (week ${weekKey}). ` +
        `A catch-up run may send a second copy; if so, that duplicate is harmless. Please check the naale_weekly_report_runs table.`,
    }, { env: deps.env })
    return { status: 'sent', mode, weekKey, reason: 'status-not-recorded', recipients: sent.recipients, ignored: sent.ignored, pages: printed.pages, timings }
  } catch (e) {
    const error = messageOf(e).slice(0, MAX_ERROR)
    deps.log(`${tag} FAILED at ${step}: ${error}`)
    if (claimed) {
      try { await deps.store.finish(weekKey, kind, { status: 'failed', error }, new Date()) } catch (err) { deps.log(`${tag} could not record the failure: ${messageOf(err)}`) }
    }
    if (mode !== 'test') {
      await deps.alert({ kind: mode === 'preflight' ? 'preflight' : 'send', detail: `Step: ${step}\nWeek: ${weekKey} (${mode})\n${error}`, weekKey }, { env: deps.env })
    }
    return { status: 'failed', mode, weekKey, step, error, timings }
  }
}

