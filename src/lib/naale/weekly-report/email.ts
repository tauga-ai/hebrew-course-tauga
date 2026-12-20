import nodemailer from 'nodemailer'
import type { ReportData } from './compute'
import { israelDate } from './time'
import { esc, rangeText } from './wording'
import { en } from './strings/en'
import { he, emailDates, subjectDates } from './strings/he'
import type { Strings } from './strings/types'

/**
 * Sends the weekly report and the failure alerts (weekly-report R23-R25, R30). Gmail SMTP with an App Password, the same account
 * and package as the question-report notifier, but the transport is made per call and a missing setting is a loud failure, not a skip.
 * No `server-only` import: nothing in the client imports this, and that package throws under the test runner.
 */

export const ENV = {
  recipients: 'NAALE_WEEKLY_REPORT_EMAILS', // separate from NAALE_REPORT_NOTIFY_EMAILS (the question-report list)
  copyRecipients: 'NAALE_WEEKLY_REPORT_COPY_EMAILS', // the second cron's own list: a copy of the report for the team
  alerts: 'NAALE_WEEKLY_REPORT_ALERT_EMAILS',
} as const

export interface Mailer { sendMail(message: Record<string, unknown>): Promise<unknown> }
export interface EmailDeps {
  env?: Record<string, string | undefined>
  transport?: Mailer
  /** Tests inject a Hebrew table with text; by default the real tables are used. */
  strings?: { en: Strings; he: Strings }
}

export class EmailError extends Error {
  constructor(public step: 'config' | 'send', message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'EmailError'
  }
}

const EMAIL_SHAPE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
const TAG = '[naale-weekly-report]'

/** Comma / semicolon / whitespace separated list -> lowercased, de-duplicated valid addresses, plus the entries that were dropped. */
export function parseRecipients(raw: string | undefined): { valid: string[]; ignored: string[] } {
  const valid: string[] = []
  const ignored: string[] = []
  for (const part of (raw ?? '').split(/[,;\s]+/).filter(Boolean)) {
    const a = part.toLowerCase()
    if (!EMAIL_SHAPE.test(a)) ignored.push(part)
    else if (!valid.includes(a)) valid.push(a)
  }
  return { valid, ignored }
}

const redact = (text: string, env: Record<string, string | undefined>): string => {
  const pw = env.GMAIL_APP_PASSWORD
  return pw && pw.length >= 4 ? text.split(pw).join('***') : text
}
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Gmail via an App Password, made per call. Throws EmailError('config') naming what is missing. */
function transportFrom(deps: EmailDeps): { mailer: Mailer; from: string } {
  const env = deps.env ?? process.env
  const missing = ['GMAIL_USER', 'GMAIL_APP_PASSWORD'].filter(k => !env[k])
  if (missing.length) throw new EmailError('config', `${missing.join(' and ')} not set: the weekly report cannot be emailed`)
  const mailer = deps.transport ?? nodemailer.createTransport({
    service: 'gmail',
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    connectionTimeout: 20_000, greetingTimeout: 20_000, socketTimeout: 60_000, // a hang must not eat the function's time
  })
  return { mailer, from: `"Naale App" <${env.GMAIL_USER}>` }
}

/** "אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)": Hebrew, like the body and the PDF (Noam, 17 Dec). */
export const reportSubject = (start: Date, end: Date): string => `אפליקציית נעלה – דוח שימוש שבועי (${subjectDates(israelDate(start), israelDate(end))})`

/** One PDF, in Hebrew only (Idan and the school, 17 Dec). The English layout is still in the code. */
export const reportFilename = (weekKey: string) => `naale-weekly-report-${weekKey}-he.pdf`

/** English block, then Hebrew block; an empty text is left out. */
function blocks(texts: { en: string; he: string }): { text: string; html: string } {
  const parts: { dir: 'ltr' | 'rtl'; t: string }[] = []
  if (texts.en.trim()) parts.push({ dir: 'ltr', t: texts.en })
  if (texts.he.trim()) parts.push({ dir: 'rtl', t: texts.he })
  return {
    text: parts.map(p => p.t).join('\n\n'),
    html: parts.map(p => `<div dir="${p.dir}" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;margin:0 0 12px">${esc(p.t)}</div>`).join(''),
  }
}

export interface WeeklySendInput { pdf: Buffer; recipients: string[]; report: ReportData; subjectPrefix?: string } // prefix: "[TEST] " for admin test sends
export type WeeklySendResult =
  | { status: 'sent'; recipients: number; ignored: string[]; messageId?: string }
  | { status: 'skipped'; reason: 'no-recipients' }

/** One email, the Hebrew PDF attached. An empty list sends nothing (the go-live switch). Anything else that goes wrong throws EmailError. */
export async function sendWeeklyReport(input: WeeklySendInput, deps: EmailDeps = {}): Promise<WeeklySendResult> {
  const env = deps.env ?? process.env
  const { valid, ignored } = parseRecipients(input.recipients.join(','))
  if (ignored.length) console.warn(`${TAG} ignoring invalid recipient address(es): ${ignored.join(', ')}`)
  if (!valid.length) {
    if (ignored.length) {
      const msg = `none of the recipient addresses are valid (${ignored.join(', ')}); check ${ENV.recipients}`
      console.error(`${TAG} ${msg}`)
      throw new EmailError('config', msg)
    }
    console.info(`${TAG} no recipients configured, nothing sent (set ${ENV.recipients} to go live)`)
    return { status: 'skipped', reason: 'no-recipients' }
  }

  let t: ReturnType<typeof transportFrom>
  try {
    t = transportFrom(deps)
  } catch (e) {
    console.error(`${TAG} ${messageOf(e)}`)
    throw e
  }

  const s = deps.strings ?? { en, he }
  const d = input.report
  // The report email is Hebrew only (Noam, 17 Dec); English only if the Hebrew text is empty. Alerts stay English + Hebrew.
  const heBody = s.he.L.email.body({ range: emailDates(israelDate(d.windows.thisStart), israelDate(d.asOf)) })
  const body = blocks({ en: heBody.trim() ? '' : s.en.L.email.body({ range: rangeText(d, s.en) }), he: heBody })
  try {
    const info = await t.mailer.sendMail({
      from: t.from,
      to: valid,
      subject: `${input.subjectPrefix ?? ''}${reportSubject(d.windows.thisStart, d.asOf)}`,
      text: body.text,
      html: body.html,
      attachments: [{ filename: reportFilename(d.windows.weekKey), content: input.pdf, contentType: 'application/pdf' }],
    })
    return { status: 'sent', recipients: valid.length, ignored, messageId: (info as { messageId?: string } | undefined)?.messageId }
  } catch (e) {
    const msg = redact(messageOf(e), env)
    console.error(`${TAG} send failed: ${msg}`)
    throw new EmailError('send', msg, { cause: e })
  }
}

export type AlertResult = { status: 'sent' } | { status: 'skipped' | 'failed'; reason: string }

const DETAIL_MAX = 2000

/** Plain-language first line, technical detail below. Never throws, because an alert must not mask the failure it reports; logs loudly instead. */
/** `weekKey` (the Thursday, as YYYY-MM-DD) adds the one-line command that sends that week by hand. Leave it out when the report already went out. */
export async function sendAlert(a: { kind: 'send' | 'preflight'; detail: string; weekKey?: string }, deps: EmailDeps = {}): Promise<AlertResult> {
  const env = deps.env ?? process.env
  const { valid } = parseRecipients(env[ENV.alerts])
  if (!valid.length) {
    const reason = `no alert recipients configured (${ENV.alerts}); the failure was: ${redact(a.detail, env).slice(0, DETAIL_MAX)}`
    console.error(`${TAG} ALERT NOT SENT: ${reason}`)
    return { status: 'skipped', reason }
  }
  try {
    const t = transportFrom(deps)
    const s = deps.strings ?? { en, he }
    const head = blocks({ en: s.en.L.email.headline[a.kind], he: s.he.L.email.headline[a.kind] })
    const detail = redact(a.detail, env).slice(0, DETAIL_MAX)
    const cmd = a.weekKey && `npx tsx --env-file=.env.local scripts/send-weekly-report.ts --send ${a.weekKey} --yes`
    const manual = cmd ? `To send it yourself, open the project in a terminal and run this (it works from 20:00 Israel time on ${a.weekKey}). It sends to the same list as the cron and records the week, so it cannot send twice:` : ''
    await t.mailer.sendMail({
      from: t.from,
      to: valid,
      subject: s.en.L.email.alertSubject[a.kind],
      text: `${head.text}${cmd ? `\n\n${manual}\n${cmd}` : ''}\n\nTechnical details:\n${detail}`,
      html: `${head.html}${cmd ? `<p style="font-family:Arial,Helvetica,sans-serif;font-size:14px;margin:16px 0 4px">${esc(manual)}</p><pre style="font-size:13px;white-space:pre-wrap">${esc(cmd!)}</pre>` : ''}<p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#64748b;margin:16px 0 4px">Technical details</p><pre style="font-size:12px;white-space:pre-wrap">${esc(detail)}</pre>`,
    })
    return { status: 'sent' }
  } catch (e) {
    const reason = redact(messageOf(e), env)
    console.error(`${TAG} ALERT NOT SENT: ${reason}`)
    return { status: 'failed', reason }
  }
}
