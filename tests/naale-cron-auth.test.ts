import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { requireCronSecret } from '@/lib/cron-auth'

const req = (auth?: string) => new Request('https://app.example/api/naale/cron/weekly-report', { headers: auth ? { authorization: auth } : {} })
const env = { CRON_SECRET: 's3cret-value' }

test('the correct bearer secret passes (returns null)', () => {
  assert.equal(requireCronSecret(req('Bearer s3cret-value'), env), null)
})

test('no header, wrong secret, wrong scheme, shorter, longer and empty bearer all get 401', async () => {
  for (const h of [undefined, 'Bearer wrong', 's3cret-value', 'Basic s3cret-value', 'Bearer s3cret', 'Bearer s3cret-value-and-more', 'Bearer ']) {
    const r = requireCronSecret(req(h), env)
    assert.equal(r?.status, 401, `header ${JSON.stringify(h)}`)
  }
})

test('CRON_SECRET unset or empty refuses every request, including look-alike headers', () => {
  for (const e of [{}, { CRON_SECRET: '' }]) {
    for (const h of [undefined, 'Bearer ', 'Bearer undefined', 'Bearer ']) {
      assert.equal(requireCronSecret(req(h), e)?.status, 401)
    }
  }
})

test('the 401 body never contains the secret or the header value', async () => {
  const r = requireCronSecret(req('Bearer guess-123'), env)!
  const body = await r.text()
  assert.ok(!body.includes('s3cret-value') && !body.includes('guess-123'))
})

test('uses a constant-time comparison: timingSafeEqual, no === on the secret', () => {
  const src = readFileSync(new URL('../src/lib/cron-auth.ts', import.meta.url), 'utf8')
  assert.match(src, /timingSafeEqual/)
  assert.doesNotMatch(src, /===\s*secret|secret\s*===|!==\s*secret|secret\s*!==/)
})
