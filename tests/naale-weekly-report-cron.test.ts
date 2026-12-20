import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { copyModeFor, copyModeForHour, handleCron, modeForHour, type CronDeps } from '@/lib/naale/weekly-report/cron'
import type { Mode, RunResult } from '@/lib/naale/weekly-report/run'

// Israel is UTC+2 on 17 Dec 2026 (winter) and UTC+3 on 2 Jul 2026 (summer). Both are Thursdays.
const at = (day: string, h: number, min = 0) => new Date(`${day}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`)
const winter = (h: number, min = 0) => at('2026-12-17', h, min)
const summer = (h: number, min = 0) => at('2026-07-02', h, min)

const SECRET = 'cron-test-secret'
const okRun: RunResult = { status: 'ok', mode: 'preflight', weekKey: '2026-12-17', pages: { en: 7, he: 7 }, timings: { totalMs: 5 } }

function setup(now: Date, over: Partial<CronDeps> = {}) {
  const runs: { mode: Mode }[] = []
  const d: CronDeps = {
    now: () => now,
    env: { CRON_SECRET: SECRET },
    run: async opts => { runs.push(opts as { mode: Mode }); return { ...okRun, mode: opts.mode } },
    ...over,
  }
  return { d, runs }
}
const req = (auth: string = `Bearer ${SECRET}`) =>
  new Request('https://app.example/api/naale/cron/weekly-report?mode=send&to=x@y.com', { headers: auth ? { authorization: auth } : {} })
const json = async (r: Response) => (await r.json()) as Record<string, unknown>

async function modeAt(now: Date): Promise<Mode | null> {
  const { d, runs } = setup(now)
  const r = await handleCron(req(), d)
  assert.equal(r.status, 200)
  return runs[0]?.mode ?? null
}

test('winter: 16:00 UTC skipped, 17 pre-flight, 18 send, 19 catch-up', async () => {
  assert.deepEqual(await Promise.all([16, 17, 18, 19].map(h => modeAt(winter(h)))), [null, 'preflight', 'send', 'catchup'])
})

test('summer: 16:00 UTC pre-flight, 17 send, 18 and 19 catch-up', async () => {
  assert.deepEqual(await Promise.all([16, 17, 18, 19].map(h => modeAt(summer(h)))), ['preflight', 'send', 'catchup', 'catchup'])
})

test('modeForHour: 19 preflight, 20 send, 21 and 22 catchup, every other hour is null', () => {
  const got = Array.from({ length: 24 }, (_, h) => modeForHour(h))
  assert.deepEqual(got.map((m, h) => (m ? `${h}:${m}` : null)).filter(Boolean), ['19:preflight', '20:send', '21:catchup', '22:catchup'])
})

test('a late delivery inside the hour (and one right at its start) still dispatches by hour', async () => {
  assert.equal(await modeAt(winter(18, 7)), 'send')
  assert.equal(await modeAt(winter(18, 59)), 'send')
  assert.equal(await modeAt(winter(17, 0)), 'preflight')
})

test('401 without the secret or with a wrong one: the runner is never called', async () => {
  for (const h of ['', 'Bearer nope']) {
    const { d, runs } = setup(winter(18))
    const r = await handleCron(req(h), d)
    assert.equal(r.status, 401)
    assert.equal(runs.length, 0)
  }
})

test('CRON_SECRET unset: even a "Bearer " request is refused and nothing runs', async () => {
  const { d, runs } = setup(winter(18), { env: {} })
  assert.equal((await handleCron(req('Bearer '), d)).status, 401)
  assert.equal(runs.length, 0)
})

test('the mode never comes from the request: a ?mode=send query at a pre-flight hour still runs the pre-flight', async () => {
  const { d, runs } = setup(winter(17))
  await handleCron(req(), d)
  assert.deepEqual(runs, [{ mode: 'preflight' }])
})

test('a skipped hour is 200 {skipped:true, hour} and does not call the runner', async () => {
  const { d, runs } = setup(winter(16))
  const r = await handleCron(req(), d)
  assert.equal(r.status, 200)
  assert.deepEqual(await json(r), { ok: true, skipped: true, hour: 18 })
  assert.equal(runs.length, 0)
})

test('runner result ok / sent / skipped is 200 and carries status, mode and week', async () => {
  for (const status of ['ok', 'sent', 'skipped'] as const) {
    const { d } = setup(winter(18), { run: async opts => ({ status, mode: opts.mode, weekKey: '2026-12-17', reason: status === 'skipped' ? 'already-sent' : undefined, pages: { en: 7, he: 7 }, timings: {} }) })
    const r = await handleCron(req(), d)
    assert.equal(r.status, 200)
    const b = await json(r)
    assert.equal(b.status, status)
    assert.equal(b.mode, 'send')
    assert.equal(b.weekKey, '2026-12-17')
  }
})

test('a failed run is 500 with the step and error text', async () => {
  const { d } = setup(winter(18), { run: async opts => ({ status: 'failed', mode: opts.mode, weekKey: '2026-12-17', step: 'print', error: 'chrome did not start', timings: {} }) })
  const r = await handleCron(req(), d)
  assert.equal(r.status, 500)
  const b = await json(r)
  assert.equal(b.ok, false)
  assert.equal(b.step, 'print')
  assert.equal(b.error, 'chrome did not start')
})

test('the runner throwing is a 500 "failed", never an unhandled error', async () => {
  const { d } = setup(winter(18), { run: async () => { throw new Error('boom') } })
  const r = await handleCron(req(), d)
  assert.equal(r.status, 500)
  assert.equal((await json(r)).error, 'boom')
})

test('responses never contain the secret or the recipient list', async () => {
  const { d } = setup(winter(18), {
    env: { CRON_SECRET: SECRET, NAALE_WEEKLY_REPORT_EMAILS: 'a@x.com,b@y.com' },
    run: async opts => ({ status: 'sent', mode: opts.mode, weekKey: '2026-12-17', recipients: 2, ignored: ['bad'], pages: { en: 7, he: 7 }, timings: {} }),
  })
  const text = await (await handleCron(req(), d)).text()
  assert.ok(!text.includes(SECRET) && !text.includes('a@x.com') && !text.includes('b@y.com'))
})

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('route file: GET only, node runtime, force-dynamic, maxDuration, requireCronSecret, no request data read', () => {
  const src = read('src/app/api/naale/cron/weekly-report/route.ts')
  assert.match(src, /export async function GET/)
  assert.doesNotMatch(src, /export async function (POST|PUT|PATCH|DELETE)/)
  assert.match(src, /export const runtime = 'nodejs'/)
  assert.match(src, /export const dynamic = 'force-dynamic'/)
  assert.match(src, /export const maxDuration = 300/)
  assert.doesNotMatch(src, /\.json\(\)|\.formData\(\)|\.text\(\)|searchParams/)
  // the secret check lives in handleCron, which is what the route calls
  assert.match(read('src/lib/naale/weekly-report/cron.ts'), /requireCronSecret/)
})

test('the route path is the key next.config.ts traces the Chrome files for (else Chrome is missing on Vercel)', () => {
  assert.match(read('next.config.ts'), /'\/api\/naale\/cron\/weekly-report':\s*\[/)
  assert.ok(readFileSync(new URL('../src/app/api/naale/cron/weekly-report/route.ts', import.meta.url)).length > 0)
})

test('vercel.json has exactly the four Thursday entries on each of the two cron paths and nothing else', () => {
  const v = JSON.parse(read('vercel.json'))
  const four = (path: string) => ['16', '17', '18', '19'].map(h => ({ path, schedule: `0 ${h} * * 4` }))
  // TEMPORARY: one-off copy-cron entries for the 20 Dec 2026 daytime test (09:30, 09:35, then 10:15 and 10:20 UTC as a fallback). Delete them and this line after the test.
  const oneOff = ['30 9', '35 9', '15 10', '20 10'].map(t => ({ path: '/api/naale/cron/weekly-report-copy', schedule: `${t} 20 12 *` }))
  assert.deepEqual(v, { crons: [...four('/api/naale/cron/weekly-report'), ...four('/api/naale/cron/weekly-report-copy'), ...oneOff] })
})

test('TEMPORARY copy test hour: only a whole hour 0-23 overrides the clock; anything else is ignored; the main cron has no override', () => {
  const at = (env: Record<string, string>, h: number) => copyModeFor(env)(h)
  assert.equal(at({}, 11), null) // daytime, no override: nothing
  assert.equal(at({ NAALE_WEEKLY_REPORT_COPY_TEST_HOUR: '20' }, 11), 'copy') // forced to 20:00
  assert.equal(at({ NAALE_WEEKLY_REPORT_COPY_TEST_HOUR: '19' }, 20), null) // forced to 19: the copy cron does nothing at 19
  for (const bad of ['', 'abc', '24', '-1', '20.5']) assert.equal(at({ NAALE_WEEKLY_REPORT_COPY_TEST_HOUR: bad }, 11), null)
  assert.equal(modeForHour(11), null)
  assert.doesNotMatch(readFileSync(new URL('../src/app/api/naale/cron/weekly-report/route.ts', import.meta.url), 'utf8'), /TEST_HOUR/)
})

test('the copy cron: sends at 20:00 and the two catch-ups, no pre-flight, and its route has the same guards and Chrome tracing', async () => {
  assert.deepEqual([18, 19, 20, 21, 22, 23].map(copyModeForHour), [null, null, 'copy', 'copy', 'copy', null])
  const { d, runs } = setup(winter(18), { modeFor: copyModeForHour }) // 20:00 Israel
  assert.equal((await handleCron(req(), d)).status, 200)
  assert.deepEqual(runs, [{ mode: 'copy' }])
  const pre = setup(winter(17), { modeFor: copyModeForHour }) // 19:00 Israel: the main cron's pre-flight hour, nothing for the copy
  assert.equal((await json(await handleCron(req(), pre.d))).skipped, true)
  assert.deepEqual(pre.runs, [])
  const src = read('src/app/api/naale/cron/weekly-report-copy/route.ts')
  assert.match(src, /export async function GET/)
  assert.match(src, /modeFor: copyModeFor\(process\.env\)/)
  assert.match(src, /export const maxDuration = 300/)
  assert.match(read('next.config.ts'), /'\/api\/naale\/cron\/weekly-report-copy':\s*\[/)
})
