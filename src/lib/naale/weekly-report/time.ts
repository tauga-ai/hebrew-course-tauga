/** Israel-time helpers for the weekly report (weekly-report R2, R3, R6). Pure; every function is given its clock. */
const TZ = 'Asia/Jerusalem'
export const DAY_MS = 24 * 3600 * 1000

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }) // YYYY-MM-DD
const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** The Israel calendar date (YYYY-MM-DD) of an instant. */
export const israelDate = (d: Date | string): string => dayFmt.format(new Date(d))

/** The Israel-time hour 0-23. The cron route dispatches on this (pre-flight 19, send 20, catch-up 21-22). */
export function israelHour(d: Date): number {
  const h = partsFmt.formatToParts(d).find(p => p.type === 'hour')!.value
  return Number(h)
}

function label(d: Date): string { // "10 Dec 20:00"
  const p = Object.fromEntries(partsFmt.formatToParts(d).map(x => [x.type, x.value]))
  return `${p.day} ${p.month} ${p.hour}:${p.minute}`
}

export interface ReportWindows {
  end: Date
  thisStart: Date
  priorStart: Date
  /** Israel date of the report; idempotency key for the run table. */
  weekKey: string
  /** Header text, Israel time, e.g. "10 Dec 20:00 – 17 Dec 20:00". */
  range: string
}

/** Rolling 7 days ending now, and the 7 days before (spec; Drei decision 1). Exact 7x24h instants. */
export function reportWindows(now: Date): ReportWindows {
  const thisStart = new Date(now.getTime() - 7 * DAY_MS)
  const priorStart = new Date(now.getTime() - 14 * DAY_MS)
  return { end: now, thisStart, priorStart, weekKey: israelDate(now), range: `${label(thisStart)} – ${label(now)}` }
}

/** start inclusive, end exclusive. */
export function inWindow(t: Date | string, start: Date, end: Date): boolean {
  const ms = new Date(t).getTime()
  return ms >= start.getTime() && ms < end.getTime()
}

/** Israel date (YYYY-MM-DD) of the Sunday that starts the Sunday-start week containing the instant. */
export function sundayWeekStart(t: Date | string): string {
  const d = new Date(`${israelDate(t)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d.toISOString().slice(0, 10)
}

/** Weekly-chart x-axis: every Sunday-start week from the first answer's week to the current week. [] when there are no answers. */
export function chartWeeks(firstAnswerAt: string | null, now: Date): string[] {
  if (!firstAnswerAt) return []
  const last = sundayWeekStart(now)
  const weeks: string[] = []
  for (let w = sundayWeekStart(firstAnswerAt); w <= last; ) {
    weeks.push(w)
    w = new Date(new Date(`${w}T00:00:00Z`).getTime() + 7 * DAY_MS).toISOString().slice(0, 10)
  }
  return weeks
}
