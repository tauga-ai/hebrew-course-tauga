import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carriedError, decideClaim, memoryStore, supabaseStore, STALE_MS, type RunRow } from '@/lib/naale/weekly-report/run-store'

const NOW = new Date('2026-12-17T18:00:00Z')
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString()
const row = (over: Partial<RunRow> = {}): RunRow => ({ week_key: '2026-12-17', kind: 'send', status: 'sending', started_at: ago(5), finished_at: null, recipients_count: null, error: null, ...over })

test('no row: insert', () => assert.equal(decideClaim(null, 'send', NOW), 'insert'))

test('send already sent: skip, always, however old', () => {
  assert.deepEqual(decideClaim(row({ status: 'sent' }), 'send', NOW), { skip: 'already-sent' })
  assert.deepEqual(decideClaim(row({ status: 'sent', started_at: ago(60 * 24 * 6) }), 'send', NOW), { skip: 'already-sent' })
})

test('fresh sending (under 15 minutes): skip', () => {
  assert.deepEqual(decideClaim(row({ started_at: ago(5) }), 'send', NOW), { skip: 'in-progress' })
  assert.deepEqual(decideClaim(row({ started_at: ago(14.9) }), 'send', NOW), { skip: 'in-progress' })
  assert.deepEqual(decideClaim(row({ kind: 'preflight', started_at: ago(1) }), 'preflight', NOW), { skip: 'in-progress' })
})

test('stale sending (15 minutes or more): take over', () => {
  assert.equal(STALE_MS, 15 * 60_000)
  assert.equal(decideClaim(row({ started_at: ago(15) }), 'send', NOW), 'takeover')
  assert.equal(decideClaim(row({ started_at: ago(90) }), 'send', NOW), 'takeover')
  assert.equal(decideClaim(row({ kind: 'preflight', started_at: ago(90) }), 'preflight', NOW), 'takeover')
})

test('failed: take over (the catch-up retries a failed send)', () => {
  assert.equal(decideClaim(row({ status: 'failed' }), 'send', NOW), 'takeover')
  assert.equal(decideClaim(row({ kind: 'preflight', status: 'failed' }), 'preflight', NOW), 'takeover')
})

test('send recorded ok (built, nobody to send to): take over, so a later go-live the same evening still sends', () => {
  assert.equal(decideClaim(row({ status: 'ok' }), 'send', NOW), 'takeover')
})

test('preflight ok: skip (double delivery)', () => {
  assert.deepEqual(decideClaim(row({ kind: 'preflight', status: 'ok' }), 'preflight', NOW), { skip: 'already-ok' })
})

test('the in-memory store: first claim wins, the second is skipped, finish(sent) makes later claims skip', async () => {
  const s = memoryStore()
  assert.deepEqual(await s.claim('2026-12-17', 'send', NOW), { claimed: true })
  assert.deepEqual(await s.claim('2026-12-17', 'send', NOW), { claimed: false, reason: 'in-progress' })
  await s.finish('2026-12-17', 'send', { status: 'sent', recipients_count: 3 }, NOW)
  assert.deepEqual(await s.claim('2026-12-17', 'send', NOW), { claimed: false, reason: 'already-sent' })
  assert.equal(s.rows[0].status, 'sent')
  assert.equal(s.rows[0].recipients_count, 3)
  assert.ok(s.rows[0].finished_at)
})

test('the in-memory store: a failed run is claimable again and its old error is cleared; weeks and kinds are independent', async () => {
  const s = memoryStore()
  await s.claim('2026-12-17', 'send', NOW)
  await s.finish('2026-12-17', 'send', { status: 'failed', error: 'boom' }, NOW)
  assert.equal(s.rows[0].error, 'boom')
  assert.deepEqual(await s.claim('2026-12-17', 'send', new Date(NOW.getTime() + 3600e3)), { claimed: true })
  assert.equal(s.rows[0].status, 'sending')
  assert.equal(s.rows[0].error, null)
  assert.deepEqual(await s.claim('2026-12-17', 'preflight', NOW), { claimed: true })
  assert.deepEqual(await s.claim('2026-12-24', 'send', NOW), { claimed: true })
  assert.equal(s.rows.length, 3)
})

// ---------------------------------------------------------------- the Supabase store, against a fake client (no network)

/** Minimal fake of the Supabase calls the store uses; enough to prove the claim sequence, including a lost race. */
function fakeDb(initial: RunRow | null, opts: { updateReturnsRows?: number; insertError?: { code: string; message: string } | null } = {}) {
  let row = initial
  const calls: string[] = []
  const db = {
    from(table: string) {
      assert.equal(table, 'naale_weekly_report_runs')
      return {
        async insert(v: RunRow) {
          calls.push('insert')
          if (row) return { error: { code: '23505', message: 'duplicate key' } }
          if (opts.insertError) return { error: opts.insertError }
          row = { ...v, finished_at: null, recipients_count: null, error: null }
          return { error: null }
        },
        select() {
          calls.push('select')
          const q = { eq: () => q, async maybeSingle() { return { data: row, error: null } } }
          return q
        },
        update(patch: Partial<RunRow>) {
          calls.push('update')
          const q = {
            eq: () => q,
            select: async () => {
              const n = opts.updateReturnsRows ?? 1
              if (n > 0 && row) row = { ...row, ...patch }
              return { data: Array.from({ length: n }, () => ({})), error: null }
            },
            then: (res: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(res),
          }
          return q
        },
      }
    },
  }
  return { db: db as never, calls, get row() { return row } }
}

test('supabaseStore: no row -> a plain insert', async () => {
  const f = fakeDb(null)
  assert.deepEqual(await supabaseStore(f.db).claim('2026-12-17', 'send', NOW), { claimed: true })
  assert.deepEqual(f.calls, ['insert'])
})

test('supabaseStore: a row that must be skipped is read once and reported, with no update', async () => {
  const f = fakeDb(row({ status: 'sent' }))
  assert.deepEqual(await supabaseStore(f.db).claim('2026-12-17', 'send', NOW), { claimed: false, reason: 'already-sent' })
  assert.deepEqual(f.calls, ['insert', 'select'])
})

test('supabaseStore: a failed row is taken over with a conditional update', async () => {
  const f = fakeDb(row({ status: 'failed' }))
  assert.deepEqual(await supabaseStore(f.db).claim('2026-12-17', 'send', NOW), { claimed: true })
  assert.deepEqual(f.calls, ['insert', 'select', 'update'])
  assert.equal(f.row!.status, 'sending')
})

test('supabaseStore: losing the takeover race (the update touches no row) means in-progress', async () => {
  const f = fakeDb(row({ status: 'failed' }), { updateReturnsRows: 0 })
  assert.deepEqual(await supabaseStore(f.db).claim('2026-12-17', 'send', NOW), { claimed: false, reason: 'in-progress' })
})

test('supabaseStore: any other database error throws (the runner turns it into a failed run)', async () => {
  const f = fakeDb(null, { insertError: { code: '42501', message: 'permission denied' } })
  await assert.rejects(supabaseStore(f.db).claim('2026-12-17', 'send', NOW), /permission denied/)
})

test('a takeover keeps what it replaces in last_error and a later success does not erase it (the 18 Dec failure left no trace)', async () => {
  const s = memoryStore()
  await s.claim('2026-12-17', 'send', NOW)
  await s.finish('2026-12-17', 'send', { status: 'failed', error: 'PdfError(timeout)' }, NOW)
  await s.claim('2026-12-17', 'send', new Date(NOW.getTime() + 3600e3))
  assert.deepEqual([s.rows[0].error, s.rows[0].last_error], [null, 'PdfError(timeout)'])
  await s.finish('2026-12-17', 'send', { status: 'sent', recipients_count: 1 }, NOW)
  assert.equal(s.rows[0].last_error, 'PdfError(timeout)')
})

test('carriedError: failed keeps its error, a dead sending row says so, anything else keeps what it already had', () => {
  assert.equal(carriedError(row({ status: 'failed', error: 'boom' })), 'boom')
  assert.match(carriedError(row({ status: 'sending', started_at: ago(30) }))!, /never finished/)
  assert.equal(carriedError(row({ status: 'ok', last_error: 'old' })), 'old')
  assert.equal(carriedError(row({ status: 'ok' })), null)
})

test('supabaseStore: the takeover update writes last_error', async () => {
  const f = fakeDb(row({ status: 'failed', error: 'boom' }))
  await supabaseStore(f.db).claim('2026-12-17', 'send', NOW)
  assert.equal(f.row!.last_error, 'boom')
})
