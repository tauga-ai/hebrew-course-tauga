import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reportWindows, inWindow, israelHour, israelDate, sundayWeekStart, chartWeeks, scheduledEnd } from '@/lib/naale/weekly-report/time'

test('winter send time: window, prior week, header range and week key', () => {
  const w = reportWindows(new Date('2026-12-17T18:00:00Z')) // Thu 20:00 Israel (UTC+2)
  assert.equal(w.thisStart.toISOString(), '2026-12-10T18:00:00.000Z')
  assert.equal(w.priorStart.toISOString(), '2026-12-03T18:00:00.000Z')
  assert.equal(w.range, '10 Dec 20:00 – 17 Dec 20:00')
  assert.equal(w.weekKey, '2026-12-17')
})

test('a window spanning the October clock change is still exactly 7x24h; the local start time shifts', () => {
  const w = reportWindows(new Date('2026-10-29T18:00:00Z')) // Thu 20:00 IST; DST ended Sun 25 Oct
  assert.equal(w.end.getTime() - w.thisStart.getTime(), 7 * 24 * 3600 * 1000)
  assert.equal(w.range, '22 Oct 21:00 – 29 Oct 20:00') // 18:00Z a week earlier was still UTC+3
})

test('inWindow: start inclusive, end exclusive', () => {
  const s = new Date('2026-12-10T18:00:00Z'), e = new Date('2026-12-17T18:00:00Z')
  assert.equal(inWindow('2026-12-10T18:00:00Z', s, e), true)
  assert.equal(inWindow('2026-12-10T17:59:59Z', s, e), false)
  assert.equal(inWindow('2026-12-17T18:00:00Z', s, e), false)
})

test('israelHour: 20:00 is 18:00 UTC in winter and 17:00 UTC in summer', () => {
  assert.equal(israelHour(new Date('2026-12-17T18:00:00Z')), 20)
  assert.equal(israelHour(new Date('2026-12-17T17:00:00Z')), 19)
  assert.equal(israelHour(new Date('2026-07-16T17:00:00Z')), 20)
  assert.equal(israelHour(new Date('2026-07-16T16:00:00Z')), 19)
})

test('israelDate follows Israel midnight, not UTC', () => {
  assert.equal(israelDate(new Date('2026-12-17T22:30:00Z')), '2026-12-18') // 00:30 Friday in Israel
})

test('sundayWeekStart: Israel Sunday-start weeks', () => {
  assert.equal(sundayWeekStart('2026-12-13T09:00:00Z'), '2026-12-13') // Sunday
  assert.equal(sundayWeekStart('2026-12-12T22:30:00Z'), '2026-12-13') // Sat 22:30Z = Sun 00:30 Israel
  assert.equal(sundayWeekStart('2026-12-17T18:00:00Z'), '2026-12-13') // Thursday
})

test('chartWeeks: first answer week through the current week; none when no answers', () => {
  const weeks = chartWeeks('2026-09-06T08:00:00Z', new Date('2026-12-17T18:00:00Z'))
  assert.equal(weeks[0], '2026-09-06')
  assert.equal(weeks.at(-1), '2026-12-13')
  assert.equal(weeks.length, 15)
  assert.deepEqual(chartWeeks(null, new Date('2026-12-17T18:00:00Z')), [])
})

test('scheduledEnd is that Israel day at 20:00 whatever time the run starts, winter and summer', () => {
  assert.equal(scheduledEnd(new Date('2026-12-17T17:00:00Z')).toISOString(), '2026-12-17T18:00:00.000Z') // 19:00 pre-flight, UTC+2
  assert.equal(scheduledEnd(new Date('2026-12-17T18:00:03Z')).toISOString(), '2026-12-17T18:00:00.000Z') // cron fires a few seconds late
  assert.equal(scheduledEnd(new Date('2026-12-17T19:05:00Z')).toISOString(), '2026-12-17T18:00:00.000Z') // 21:05 catch-up
  assert.equal(scheduledEnd(new Date('2026-07-02T16:00:00Z')).toISOString(), '2026-07-02T17:00:00.000Z') // summer, UTC+3
})

test('scheduledEnd across the clock changes (Israel: forward Fri 27 Mar 2026, back Sun 25 Oct 2026)', () => {
  assert.equal(scheduledEnd(new Date('2026-03-26T17:00:00Z')).toISOString(), '2026-03-26T18:00:00.000Z') // Thu before: UTC+2
  assert.equal(scheduledEnd(new Date('2026-04-02T16:00:00Z')).toISOString(), '2026-04-02T17:00:00.000Z') // Thu after: UTC+3
  assert.equal(scheduledEnd(new Date('2026-03-27T12:00:00Z')).toISOString(), '2026-03-27T17:00:00.000Z') // the change day itself
  assert.equal(scheduledEnd(new Date('2026-10-22T16:00:00Z')).toISOString(), '2026-10-22T17:00:00.000Z') // Thu before the end: UTC+3
  assert.equal(scheduledEnd(new Date('2026-10-29T17:00:00Z')).toISOString(), '2026-10-29T18:00:00.000Z') // Thu after: UTC+2
  assert.equal(scheduledEnd(new Date('2026-10-25T12:00:00Z')).toISOString(), '2026-10-25T18:00:00.000Z') // the change day itself
})

test('the Israel date decides the day: 22:30 Israel is still Thursday, 00:30 Israel is Friday', () => {
  assert.equal(scheduledEnd(new Date('2026-12-17T20:30:00Z')).toISOString(), '2026-12-17T18:00:00.000Z')
  assert.equal(scheduledEnd(new Date('2026-12-17T22:30:00Z')).toISOString(), '2026-12-18T18:00:00.000Z')
})
