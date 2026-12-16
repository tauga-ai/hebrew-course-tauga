import { handleCron } from '@/lib/naale/weekly-report/cron'
import { runWeeklyReport } from '@/lib/naale/weekly-report/run'

// Headless Chrome needs the node runtime and time. next.config.ts lists this exact path in outputFileTracingIncludes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Called by Vercel Cron (GET, UTC, Bearer CRON_SECRET). Decides pre-flight / send / catch-up from the Israel-time hour. */
export async function GET(req: Request) {
  return handleCron(req, { now: () => new Date(), env: process.env, run: runWeeklyReport })
}
