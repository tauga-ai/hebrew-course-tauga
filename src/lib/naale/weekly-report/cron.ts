import { NextResponse } from 'next/server'
import { requireCronSecret } from '@/lib/cron-auth'
import { israelHour } from './time'
import type { Mode, runWeeklyReport } from './run'

export interface CronDeps {
  now: () => Date
  env: Record<string, string | undefined>
  run: typeof runWeeklyReport
  /** Hour → mode. Defaults to the main cron's; the copy cron passes its own. */
  modeFor?: (hour: number) => Mode | null
}

/**
 * Israel-time hour → what to do. Vercel Cron is UTC only, so four Thursday entries (16-19 UTC) cover 19:00-22:00 Israel
 * time in both winter (UTC+2) and summer (UTC+3). The mode comes only from the clock, never from the request.
 */
export function modeForHour(h: number): Mode | null {
  if (h === 19) return 'preflight'
  if (h === 20) return 'send'
  if (h === 21 || h === 22) return 'catchup'
  return null
}

/** The second cron (a copy to the team): same window, but it only sends (20:00 and the two catch-ups), no pre-flight; its own run row and recipient list. */
export function copyModeForHour(h: number): Mode | null {
  return h === 20 || h === 21 || h === 22 ? 'copy' : null
}

/**
 * TEMPORARY, for the one-off daytime test: when NAALE_WEEKLY_REPORT_COPY_TEST_HOUR is set (a whole number 0-23), the copy cron treats it
 * as the Israel hour instead of the real clock. Only the COPY route reads this, and it only ever sends to NAALE_WEEKLY_REPORT_COPY_EMAILS,
 * so it can never reach the school list. Remove the variable (and this function's override) after the test.
 */
export function copyModeFor(env: Record<string, string | undefined>): (hour: number) => Mode | null {
  const raw = env.NAALE_WEEKLY_REPORT_COPY_TEST_HOUR
  const forced = raw ? Number(raw) : NaN
  if (!Number.isInteger(forced) || forced < 0 || forced > 23) return copyModeForHour
  console.warn(`[naale-weekly-report] NAALE_WEEKLY_REPORT_COPY_TEST_HOUR=${forced} is set: the copy cron ignores the real Israel hour`)
  return () => copyModeForHour(forced)
}

/** The cron entry point (weekly-report R1-R3, R29). Duplicates, overlaps and "already sent" are the runner's lock, not this. */
export async function handleCron(req: Request, d: CronDeps): Promise<Response> {
  const denied = requireCronSecret(req, d.env)
  if (denied) return denied

  const hour = israelHour(d.now())
  const mode = (d.modeFor ?? modeForHour)(hour)
  if (!mode) return NextResponse.json({ ok: true, skipped: true, hour })

  try {
    const r = await d.run({ mode })
    if (r.status === 'failed') {
      return NextResponse.json({ ok: false, status: 'failed', mode, weekKey: r.weekKey, step: r.step, error: r.error, timings: r.timings }, { status: 500 })
    }
    return NextResponse.json({ ok: true, status: r.status, mode, weekKey: r.weekKey, reason: r.reason, pages: r.pages, timings: r.timings })
  } catch (e) {
    return NextResponse.json({ ok: false, status: 'failed', mode, step: 'run', error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
}
