import { copyModeFor, handleCron } from '@/lib/naale/weekly-report/cron'
import { runWeeklyReport } from '@/lib/naale/weekly-report/run'

// Same runtime needs as the main cron (headless Chrome). next.config.ts lists this exact path in outputFileTracingIncludes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** The second cron: sends a copy of the weekly report to NAALE_WEEKLY_REPORT_COPY_EMAILS, on its own run row, so it works even if the main cron skips or fails. */
export async function GET(req: Request) {
  return handleCron(req, { now: () => new Date(), env: process.env, run: runWeeklyReport, modeFor: copyModeFor(process.env) })
}
