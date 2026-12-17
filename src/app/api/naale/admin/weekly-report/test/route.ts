import { requireNaaleAdmin } from '@/lib/naale/auth'
import { handleTestSend } from '@/lib/naale/weekly-report/admin-test'
import { runWeeklyReport } from '@/lib/naale/weekly-report/run'

// Headless Chrome needs the node runtime and time. next.config.ts lists this exact path in outputFileTracingIncludes.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/** Emails the weekly report (the Hebrew PDF, real data) to the signed-in Naale admin only. Never marks a week sent, never mails the list. */
export async function POST(req: Request) {
  return handleTestSend(req, { requireAdmin: requireNaaleAdmin, run: runWeeklyReport })
}
