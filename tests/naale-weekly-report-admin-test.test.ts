import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { handleTestSend, type TestSendDeps } from '@/lib/naale/weekly-report/admin-test'
import type { RunResult } from '@/lib/naale/weekly-report/run'

const okResult: RunResult = { status: 'sent', mode: 'test', weekKey: '2026-12-17', recipients: 1, ignored: [], pages: { en: 7, he: 7 }, timings: { totalMs: 1 } }

function deps(over: Partial<TestSendDeps> = {}) {
  const runs: unknown[] = []
  const d: TestSendDeps = {
    requireAdmin: async () => ({ status: 'ok', user: { email: 'admin@x.com' } }),
    run: async opts => { runs.push(opts); return okResult },
    ...over,
  }
  return { d, runs }
}
const req = (init: { origin?: string; host?: string; body?: unknown } = {}) =>
  new Request('https://app.example/api/naale/admin/weekly-report/test?to=query@else.com', {
    method: 'POST',
    headers: { host: init.host ?? 'app.example', ...(init.origin ? { origin: init.origin } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
const json = async (r: Response) => (await r.json()) as Record<string, unknown>

test('signed out: 401 and the runner is never called', async () => {
  const { d, runs } = deps({ requireAdmin: async () => ({ status: 'unauthenticated' }) })
  const r = await handleTestSend(req(), d)
  assert.equal(r.status, 401)
  assert.equal(runs.length, 0)
})

test('signed in but not an admin: 403 and the runner is never called', async () => {
  const { d, runs } = deps({ requireAdmin: async () => ({ status: 'forbidden' }) })
  const r = await handleTestSend(req(), d)
  assert.equal(r.status, 403)
  assert.equal(runs.length, 0)
})

test('admin: runs test mode with the admin\'s own address and returns 200 with status, pages, timings and who it was sent to', async () => {
  const { d, runs } = deps()
  const r = await handleTestSend(req(), d)
  assert.equal(r.status, 200)
  assert.deepEqual(runs, [{ mode: 'test', testRecipient: 'admin@x.com' }])
  assert.deepEqual(await json(r), { ok: true, status: 'sent', sentTo: 'admin@x.com', pages: { en: 7, he: 7 }, ignored: [], timings: { totalMs: 1 } })
})

test('a body or query naming another address is ignored: the recipient is always the session address', async () => {
  const { d, runs } = deps()
  await handleTestSend(req({ body: { recipient: 'someone@else.com', to: 'someone@else.com', recipients: ['a@b.com'] } }), d)
  assert.deepEqual(runs, [{ mode: 'test', testRecipient: 'admin@x.com' }]) // and the URL carried ?to=query@else.com
})

test('a failed run is a 500 with the step and the error text, and nothing about any recipient list', async () => {
  const { d } = deps({ run: async () => ({ status: 'failed', mode: 'test', weekKey: 'k', step: 'send', error: 'GMAIL_USER and GMAIL_APP_PASSWORD not set: the weekly report cannot be emailed', timings: {} }) })
  const r = await handleTestSend(req(), d)
  assert.equal(r.status, 500)
  assert.deepEqual(await json(r), { ok: false, status: 'failed', step: 'send', error: 'GMAIL_USER and GMAIL_APP_PASSWORD not set: the weekly report cannot be emailed', timings: {} })
})

test('the runner throwing unexpectedly is a 500 "failed", never an unhandled error', async () => {
  const { d } = deps({ run: async () => { throw new Error('kaboom') } })
  const r = await handleTestSend(req(), d)
  assert.equal(r.status, 500)
  assert.deepEqual(await json(r), { ok: false, status: 'failed', step: 'run', error: 'kaboom' })
})

test('a cross-origin request is rejected with 403 before the admin check or the runner; same-origin and no Origin header pass', async () => {
  const a = deps()
  const cross = await handleTestSend(req({ origin: 'https://evil.example' }), a.d)
  assert.equal(cross.status, 403)
  assert.equal(a.runs.length, 0)
  const same = deps()
  assert.equal((await handleTestSend(req({ origin: 'https://app.example' }), same.d)).status, 200)
  const none = deps()
  assert.equal((await handleTestSend(req(), none.d)).status, 200)
})

test('the route file uses requireNaaleAdmin, never reads the request body, query or form data, and sets the Chrome-friendly config', () => {
  const src = readFileSync(new URL('../src/app/api/naale/admin/weekly-report/test/route.ts', import.meta.url), 'utf8')
  assert.match(src, /requireNaaleAdmin/)
  assert.doesNotMatch(src, /\.json\(\)|\.formData\(\)|\.text\(\)|searchParams/)
  assert.match(src, /export const maxDuration = 300/)
  assert.match(src, /export const runtime = 'nodejs'/)
  const handler = readFileSync(new URL('../src/lib/naale/weekly-report/admin-test.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(handler, /req\.(json|formData|text)\(\)|searchParams/)
})

test('the route path is the one listed in next.config.ts for the Chrome files', () => {
  const cfg = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8')
  assert.ok(cfg.includes("'/api/naale/admin/weekly-report/test'"))
})
