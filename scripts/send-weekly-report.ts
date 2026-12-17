/**
 * Builds the Naale weekly usage report by hand, with the same code the Thursday cron uses (real data, Hebrew PDF).
 * Use it if the cron ever fails, or to look at the report outside Thursday.
 *
 * Run with (from the repo root; needs .env.local with the Supabase and Gmail settings):
 *   npx tsx --env-file=.env.local scripts/send-weekly-report.ts --to a@x.com [b@y.com ...]
 *   npx tsx --env-file=.env.local scripts/send-weekly-report.ts --out /mnt/r/Work/Naale/report.pdf
 *   npx tsx --env-file=.env.local scripts/send-weekly-report.ts --send 2026-12-17 [a@x.com b@y.com ...] [--yes]
 *
 * --to    emails a "[TEST]" copy to each address (one email each). The window ends now. Writes nothing to the run table.
 * --out   saves the PDF to a file and sends nothing. The window ends at the next 20:00 Israel time, like the real run.
 *         Refuses to overwrite an existing file.
 * --send  the REAL send of that Thursday's report (no [TEST]) to the addresses you list, or, if you list none, to the cron's list
 *         (NAALE_WEEKLY_REPORT_EMAILS in .env.local), as the cron's send step would:
 *         same 20:00 Israel window, and it records the week in the run table. If that week was already sent (by the cron or
 *         by an earlier manual send) it sends nothing, so it can never double-send. Without --yes it only shows what it would do.
 *         By default the date must be a Thursday whose 20:00 Israel time has passed (run it any time after, e.g. next Sunday for
 *         last Thursday). --force skips both checks, for when you must send whatever the circumstances; sending before 20:00
 *         covers the week only up to now and still records that week as sent, so the cron's own send will then skip it.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { createServiceClient } from '@/lib/supabase/service'
import { collectReportData } from '@/lib/naale/weekly-report/collect'
import { computeReport, verify } from '@/lib/naale/weekly-report/compute'
import { printPdfs, reportPdfJob } from '@/lib/naale/weekly-report/pdf/render-pdf'
import { realDeps, runWeeklyReport } from '@/lib/naale/weekly-report/run'
import { israelDate, scheduledEnd } from '@/lib/naale/weekly-report/time'
import { he } from '@/lib/naale/weekly-report/strings/he'

const USAGE = 'usage: send-weekly-report.ts --to <address> [<address> ...]   |   --out <file.pdf>   |   --send <thursday YYYY-MM-DD> [<address> ...] [--yes] [--force]'

async function main() {
  const [mode, ...rest] = process.argv.slice(2)

  if (mode === '--to' && rest.length && rest.every(a => a.includes('@'))) {
    for (const testRecipient of rest) {
      const r = await runWeeklyReport({ mode: 'test', testRecipient })
      if (r.status === 'failed') throw new Error(`send to ${testRecipient} failed at ${r.step}: ${r.error}`)
      console.log(`sent to ${testRecipient}: ${r.status}, pages ${JSON.stringify(r.pages)}`)
    }
    return
  }

  if (mode === '--out' && rest.length === 1) {
    const out = rest[0]
    if (existsSync(out)) throw new Error(`${out} already exists, pick another name`)
    const report = computeReport(await collectReportData(createServiceClient()), scheduledEnd(new Date()))
    const bad = verify(report)
    if (bad.length) throw new Error('verify failed: ' + bad.join('; '))
    const r = await printPdfs([reportPdfJob(report, he)])
    writeFileSync(out, r.pdfs.he)
    console.log(`saved ${out}, pages ${JSON.stringify(r.pages)}`)
    return
  }

  if (mode === '--send') {
    const yes = rest.includes('--yes')
    const force = rest.includes('--force')
    const [day, ...given] = rest.filter(a => a !== '--yes' && a !== '--force')
    // No addresses given: use the list the cron uses (NAALE_WEEKLY_REPORT_EMAILS), so this does exactly what the cron's send step would.
    const to = given.length ? given : (process.env.NAALE_WEEKLY_REPORT_EMAILS ?? '').split(/[,;\s]+/).filter(Boolean)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '') || !to.length || !to.every(a => a.includes('@'))) throw new Error(USAGE)
    const end = scheduledEnd(new Date(`${day}T12:00:00Z`))
    const early = end.getTime() > Date.now()
    const notThursday = new Date(`${day}T12:00:00Z`).getUTCDay() !== 4
    if (!force && notThursday) throw new Error(`${day} is not a Thursday (add --force to send it anyway)`)
    if (!force && early) throw new Error(`20:00 Israel on ${day} has not happened yet (add --force to send it anyway)`)
    if (early && israelDate(new Date()) !== day) throw new Error(`${day} is in the future`)
    if (force && (early || notThursday)) console.log(`WARNING: --force. ${early ? 'The 20:00 Israel end has not passed, so the report covers the week only up to now. ' : ''}${notThursday ? `${day} is not a Thursday. ` : ''}It is still recorded as that week's send.`)
    console.log(`REAL send of the report for the week ending ${end.toISOString()} to ${to.length} address(es): ${to.join(', ')}`)
    if (!yes) return console.log('Not sent. Add --yes to send it.')
    // `now` just after that Thursday's 20:00 makes the runner use the same window and week key the cron would.
    const deps = realDeps(early ? new Date() : new Date(end.getTime() + 30 * 60 * 1000))
    deps.env = { ...process.env, NAALE_WEEKLY_REPORT_EMAILS: to.join(',') }
    const r = await runWeeklyReport({ mode: 'send' }, deps)
    if (r.status === 'failed') throw new Error(`failed at ${r.step}: ${r.error}`)
    console.log(r.status === 'skipped' ? `Nothing sent: ${r.reason}` : `${r.status}, recipients ${r.recipients ?? 0}, week ${r.weekKey}`)
    return
  }

  throw new Error(USAGE)
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
