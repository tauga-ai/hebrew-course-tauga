import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import type { CollectedData } from '@/lib/naale/weekly-report/collect'
import { ENV } from '@/lib/naale/weekly-report/email'
import { runWeeklyReport, type RunDeps } from '@/lib/naale/weekly-report/run'
import { memoryStore, type FinishPatch, type RunStore } from '@/lib/naale/weekly-report/run-store'
import { baseFixture } from './helpers/weekly-report-fixture'

// Thu 17 Dec 2026: pre-flight 19:00, send 20:00 (cron a few seconds late), catch-up 21:05 Israel (UTC+2)
const AT = { preflight: new Date('2026-12-17T17:00:00Z'), send: new Date('2026-12-17T18:00:03Z'), catchup: new Date('2026-12-17T19:05:00Z') }
const WEEK = '2026-12-17'
const ENV_OK = { [ENV.recipients]: 'a@x.com, b@x.com', [ENV.alerts]: 'drei@x.com' }

interface Harness { deps: RunDeps; calls: string[]; sent: Record<string, unknown>[]; alerts: { kind: string; detail: string }[]; store: ReturnType<typeof memoryStore>; ends: string[] }
function harness(over: Partial<RunDeps> = {}, data: CollectedData = baseFixture()): Harness {
  const calls: string[] = [], sent: Record<string, unknown>[] = [], alerts: { kind: string; detail: string }[] = [], ends: string[] = []
  const store = memoryStore()
  const deps: RunDeps = {
    now: AT.send,
    env: ENV_OK,
    store,
    collect: async () => { calls.push('collect'); return data },
    compute: (d, end) => { calls.push('compute'); ends.push(end.toISOString()); return computeReport(d, end) },
    print: async jobs => { calls.push('print'); return { pdfs: Object.fromEntries(jobs.map(j => [j.key, Buffer.from(`%PDF ${j.key}`)])), pages: Object.fromEntries(jobs.map(j => [j.key, 7])), timings: { launchMs: 1, renderMs: {}, totalMs: 2 } } },
    send: async input => {
      calls.push('send'); sent.push(input as unknown as Record<string, unknown>)
      return input.recipients.length ? { status: 'sent' as const, recipients: input.recipients.length, ignored: [] } : { status: 'skipped' as const, reason: 'no-recipients' as const }
    },
    alert: async a => { calls.push('alert'); alerts.push(a); return { status: 'sent' as const } },
    log: () => {},
    retryDelayMs: 0,
    ...over,
  }
  return { deps, calls, sent, alerts, store, ends }
}

test('send: every step in order, one email to the whole list, recorded as sent with the recipient count, no alert', async () => {
  const h = harness()
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.equal(r.status, 'sent')
  assert.deepEqual(h.calls, ['collect', 'compute', 'print', 'send'])
  assert.deepEqual((h.sent[0] as { recipients: string[] }).recipients, ['a@x.com', 'b@x.com'])
  assert.equal(((h.sent[0] as { pdf: Buffer }).pdf).toString(), '%PDF he') // one PDF, the Hebrew one
  assert.equal(h.alerts.length, 0)
  assert.equal(h.store.rows.length, 1)
  assert.deepEqual([h.store.rows[0].week_key, h.store.rows[0].kind, h.store.rows[0].status, h.store.rows[0].recipients_count], [WEEK, 'send', 'sent', 2])
})

test('a second send for the same week is skipped and does nothing else', async () => {
  const h = harness()
  await runWeeklyReport({ mode: 'send' }, h.deps)
  h.calls.length = 0
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { reason?: string }).reason], ['skipped', 'already-sent'])
  assert.deepEqual(h.calls, [])
  assert.equal(h.sent.length, 1)
})

test('a stale sending row is taken over and sent; a fresh one is skipped', async () => {
  const stale = harness()
  stale.store.rows.push({ week_key: WEEK, kind: 'send', status: 'sending', started_at: new Date(AT.send.getTime() - 20 * 60e3).toISOString(), finished_at: null, recipients_count: null, error: null })
  assert.equal((await runWeeklyReport({ mode: 'send' }, stale.deps)).status, 'sent')
  const fresh = harness()
  fresh.store.rows.push({ week_key: WEEK, kind: 'send', status: 'sending', started_at: new Date(AT.send.getTime() - 5 * 60e3).toISOString(), finished_at: null, recipients_count: null, error: null })
  const r = await runWeeklyReport({ mode: 'send' }, fresh.deps)
  assert.deepEqual([r.status, (r as { reason?: string }).reason], ['skipped', 'in-progress'])
  assert.equal(fresh.sent.length, 0)
})

test('catchup after a successful send is skipped; catchup after a failed send sends', async () => {
  const ok = harness()
  await runWeeklyReport({ mode: 'send' }, ok.deps)
  assert.equal((await runWeeklyReport({ mode: 'catchup' }, { ...ok.deps, now: AT.catchup })).status, 'skipped')
  assert.equal(ok.sent.length, 1)

  let fail = true
  const h = harness({ print: async jobs => { if (fail) throw new Error('chrome died'); return { pdfs: Object.fromEntries(jobs.map(j => [j.key, Buffer.from('x')])), pages: Object.fromEntries(jobs.map(j => [j.key, 7])), timings: { launchMs: 0, renderMs: {}, totalMs: 0 } } } })
  assert.equal((await runWeeklyReport({ mode: 'send' }, h.deps)).status, 'failed')
  fail = false
  assert.equal((await runWeeklyReport({ mode: 'catchup' }, { ...h.deps, now: AT.catchup })).status, 'sent')
  assert.equal(h.store.rows[0].status, 'sent')
  assert.equal(h.store.rows[0].error, null)
})

test('preflight: everything except the send; records ok, never sent; no email and no alert', async () => {
  const h = harness({ now: AT.preflight })
  const r = await runWeeklyReport({ mode: 'preflight' }, h.deps)
  assert.equal(r.status, 'ok')
  assert.deepEqual(h.calls, ['collect', 'compute', 'print'])
  assert.equal(h.sent.length + h.alerts.length, 0)
  assert.deepEqual([h.store.rows[0].kind, h.store.rows[0].status], ['preflight', 'ok'])
  // the 20:00 send is not blocked by the pre-flight row
  assert.equal((await runWeeklyReport({ mode: 'send' }, { ...h.deps, now: AT.send })).status, 'sent')
  // and a second pre-flight delivery is skipped
  assert.equal((await runWeeklyReport({ mode: 'preflight' }, { ...h.deps, now: AT.preflight })).status, 'skipped')
})

test('pre-flight, send and catch-up use the same window and week key (the scheduled 20:00), whatever time they start', async () => {
  const h = harness()
  const results = [
    await runWeeklyReport({ mode: 'preflight' }, { ...h.deps, now: AT.preflight }),
    await runWeeklyReport({ mode: 'send' }, { ...h.deps, now: AT.send }),
  ]
  assert.deepEqual(h.ends, ['2026-12-17T18:00:00.000Z', '2026-12-17T18:00:00.000Z'])
  assert.deepEqual(results.map(r => r.weekKey), [WEEK, WEEK])
})

test('a failing verify sends nothing, records failed, and alerts once with the failure text', async () => {
  const h = harness({ compute: (d, end) => { const r = computeReport(d, end); r.groups[0].all.activeThis += 1; return r } })
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', 'verify'])
  assert.equal(h.sent.length, 0)
  assert.equal(h.alerts.length, 1)
  assert.match(h.alerts[0].detail, /activeThis/)
  assert.deepEqual([h.store.rows[0].status, /activeThis/.test(h.store.rows[0].error ?? '')], ['failed', true])
})

for (const step of ['collect', 'compute', 'print', 'send'] as const) {
  test(`a failure in "${step}" gives exactly one alert, a failed row, and no email (unless the step is the send itself)`, async () => {
    const boom = () => { throw new Error(`${step} exploded`) }
    const h = harness(step === 'collect' ? { collect: async () => boom() } : step === 'compute' ? { compute: boom } : step === 'print' ? { print: async () => boom() } : { send: async () => boom() })
    const r = await runWeeklyReport({ mode: 'send' }, h.deps)
    assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', step])
    assert.equal(h.alerts.length, 1)
    assert.match(h.alerts[0].detail, new RegExp(`${step} exploded`))
    assert.equal(h.store.rows[0].status, 'failed')
    assert.equal(h.sent.length, 0)
  })
}

test('a preflight failure alerts with the preflight kind; a send failure with the send kind', async () => {
  const p = harness({ now: AT.preflight, collect: async () => { throw new Error('db down') } })
  await runWeeklyReport({ mode: 'preflight' }, p.deps)
  assert.equal(p.alerts[0].kind, 'preflight')
  assert.equal(p.store.rows[0].status, 'failed')
  const s = harness({ collect: async () => { throw new Error('db down') } })
  await runWeeklyReport({ mode: 'send' }, s.deps)
  assert.equal(s.alerts[0].kind, 'send')
})

test('a zero-activity week still sends', async () => {
  const h = harness({}, baseFixture({ answers: [], sessions: [] }))
  assert.equal((await runWeeklyReport({ mode: 'send' }, h.deps)).status, 'sent')
  assert.equal(h.sent.length, 1)
})

test('no recipients: nothing is sent, the run is recorded failed and an alert goes out (no silent ok)', async () => {
  const h = harness({ env: { [ENV.alerts]: 'drei@x.com' } })
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', 'send'])
  assert.match((r as { error: string }).error, /NAALE_WEEKLY_REPORT_EMAILS/)
  assert.deepEqual([h.store.rows[0].status, h.alerts.length], ['failed', 1])
  // the list is fixed later the same evening: the catch-up takes the failed row over and sends
  const later = { ...h.deps, env: ENV_OK, now: AT.catchup }
  assert.equal((await runWeeklyReport({ mode: 'catchup' }, later)).status, 'sent')
})

test('the status update failing after a successful send is retried 3 times, then alerted, and the run still reports sent', async () => {
  const base = memoryStore()
  let tries = 0
  const store: RunStore = { claim: base.claim, finish: async (w, k, p: FinishPatch, n) => { if (p.status === 'sent') { tries++; throw new Error('db hiccup') } return base.finish(w, k, p, n) } }
  const h = harness({ store })
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { reason?: string }).reason], ['sent', 'status-not-recorded'])
  assert.equal(tries, 3)
  assert.equal(h.sent.length, 1)
  assert.equal(h.alerts.length, 1)
  assert.match(h.alerts[0].detail, /sent/i)
})

test('test mode: needs a recipient, sends only to it with the [TEST] prefix, never touches the store, never alerts', async () => {
  const h = harness()
  await assert.rejects(runWeeklyReport({ mode: 'test' }, h.deps), /recipient/)
  const r = await runWeeklyReport({ mode: 'test', testRecipient: 'me@x.com' }, h.deps)
  assert.equal(r.status, 'sent')
  const input = h.sent[0] as { recipients: string[]; subjectPrefix: string }
  assert.deepEqual([input.recipients, input.subjectPrefix], [['me@x.com'], '[TEST] '])
  assert.equal(h.store.rows.length, 0)
  const bad = harness({ print: async () => { throw new Error('nope') } })
  const f = await runWeeklyReport({ mode: 'test', testRecipient: 'me@x.com' }, bad.deps)
  assert.equal(f.status, 'failed')
  assert.equal(bad.alerts.length, 0)
  assert.equal(bad.store.rows.length, 0)
})

test('test mode uses the real current time, not the scheduled 20:00', async () => {
  const h = harness({ now: new Date('2026-12-16T10:15:00Z') })
  await runWeeklyReport({ mode: 'test', testRecipient: 'me@x.com' }, h.deps)
  assert.deepEqual(h.ends, ['2026-12-16T10:15:00.000Z'])
})

test('a database error while claiming is a failed run with one alert, and nothing is sent', async () => {
  const store: RunStore = { claim: async () => { throw new Error('run table: claim failed — permission denied') }, finish: async () => {} }
  const h = harness({ store })
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', 'claim'])
  assert.equal(h.alerts.length, 1)
  assert.deepEqual(h.calls, ['alert'])
})

test('a PDF with no pages fails the run before anything is sent', async () => {
  const h = harness({ print: async jobs => ({ pdfs: Object.fromEntries(jobs.map(j => [j.key, Buffer.from('x')])), pages: { he: 0 }, timings: { launchMs: 0, renderMs: {}, totalMs: 0 } }) })
  const r = await runWeeklyReport({ mode: 'send' }, h.deps)
  assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', 'print'])
  assert.equal(h.sent.length, 0)
})

test('a manual send and the cron send are independent: neither marks or blocks the other', async () => {
  const h = harness()
  assert.equal((await runWeeklyReport({ mode: 'manual' }, h.deps)).status, 'sent')
  assert.equal((await runWeeklyReport({ mode: 'send' }, h.deps)).status, 'sent') // cron still sends after a manual send
  assert.deepEqual(h.store.rows.map(r => [r.kind, r.status]), [['manual', 'sent'], ['send', 'sent']])
  assert.equal(h.sent.length, 2)
  const again = await runWeeklyReport({ mode: 'manual' }, h.deps) // but a manual send still can't double itself
  assert.deepEqual([again.status, (again as { reason?: string }).reason], ['skipped', 'already-sent'])
  const h2 = harness() // and a cron send that came first does not block a manual one
  await runWeeklyReport({ mode: 'send' }, h2.deps)
  assert.equal((await runWeeklyReport({ mode: 'manual' }, h2.deps)).status, 'sent')
})

test('copy mode: its own row and its own recipient list, [COPY] subject prefix, independent of the main send both ways', async () => {
  const env = { ...ENV_OK, [ENV.copyRecipients]: 'drei@x.com' }
  const h = harness({ env })
  assert.equal((await runWeeklyReport({ mode: 'send' }, h.deps)).status, 'sent')
  assert.equal((await runWeeklyReport({ mode: 'copy' }, h.deps)).status, 'sent') // the main send does not block the copy
  assert.deepEqual(h.store.rows.map(r => [r.kind, r.status, r.recipients_count]), [['send', 'sent', 2], ['copy', 'sent', 1]])
  assert.deepEqual((h.sent[1] as { recipients: string[]; subjectPrefix?: string }).recipients, ['drei@x.com'])
  assert.equal((h.sent[1] as { subjectPrefix?: string }).subjectPrefix, '[COPY] ')
  assert.equal((h.sent[0] as { subjectPrefix?: string }).subjectPrefix, undefined)
  assert.equal((await runWeeklyReport({ mode: 'copy' }, h.deps)).status, 'skipped') // a catch-up does not send the copy twice
  const h2 = harness({ env })
  await runWeeklyReport({ mode: 'copy' }, h2.deps) // and the copy first does not block the main send
  assert.equal((await runWeeklyReport({ mode: 'send' }, h2.deps)).status, 'sent')
})

test('copy mode with no copy list set: failed and alerted, not a silent ok', async () => {
  const h = harness() // ENV_OK has no copy list
  const r = await runWeeklyReport({ mode: 'copy' }, h.deps)
  assert.deepEqual([r.status, (r as { step?: string }).step], ['failed', 'send'])
  assert.match((r as { error: string }).error, /NAALE_WEEKLY_REPORT_COPY_EMAILS/)
  assert.equal(h.alerts.length, 1)
})

test('copy mode (TEMPORARY): the window ends at the real run time, the 7 days before it; send and the other modes keep the scheduled 20:00 end', async () => {
  const env = { ...ENV_OK, [ENV.copyRecipients]: 'drei@x.com' }
  const at = new Date('2026-12-21T07:00:10Z') // 3 PM PH, 09:00 Israel
  const h = harness({ env, now: at })
  const r = await runWeeklyReport({ mode: 'copy' }, h.deps)
  assert.deepEqual([r.status, r.weekKey], ['sent', '2026-12-21'])
  assert.equal(h.ends[0], at.toISOString())
  const h2 = harness({ env, now: AT.send })
  await runWeeklyReport({ mode: 'send' }, h2.deps)
  assert.equal(h2.ends[0], '2026-12-17T18:00:00.000Z') // unchanged: Thursday 20:00 Israel
})
