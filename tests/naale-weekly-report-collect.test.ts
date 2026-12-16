import { test } from 'node:test'
import assert from 'node:assert/strict'
import { collectReportData, isExcludedEmail } from '@/lib/naale/weekly-report/collect'

type Rows = Record<string, unknown[]>

/** Fake of the bits of the Supabase client that collect uses: from().select().order().range() and auth.admin.listUsers(). */
function fakeDb(tables: Rows, users: { id: string; email?: string }[], opts: { failTable?: string; failUsers?: boolean } = {}) {
  return {
    from: (t: string) => ({
      select: () => ({
        order: () => ({
          range: async (a: number, b: number) =>
            opts.failTable === t
              ? { data: null, error: { message: 'boom' } }
              : { data: (tables[t] ?? []).slice(a, b + 1), error: null },
        }),
      }),
    }),
    auth: {
      admin: {
        listUsers: async ({ page, perPage }: { page: number; perPage: number }) =>
          opts.failUsers
            ? { data: { users: [] }, error: { message: 'auth boom' } }
            : { data: { users: users.slice((page - 1) * perPage, page * perPage) }, error: null },
      },
    },
  } as never
}

const baseTables = (): Rows => ({
  naale_roster: [
    { email: 'A@x.com', role: 'student', grade: 'ז' },
    { email: 'staff@x.com', role: 'staff', grade: null },
    { email: 'who@test.com', role: 'student', grade: 'ח' },
    { email: 'dreidreidrei04@gmail.com', role: 'student', grade: 'ז' },
  ],
  naale_students: [
    { id: 's1', auth_user_id: 'u1', role: 'student', grade: 'ז', translation_lang: 'ru', created_at: '2026-09-01T00:00:00Z' },
    { id: 's2', auth_user_id: 'u2', role: 'student', grade: 'ח', translation_lang: 'ar', created_at: '2026-09-01T00:00:00Z' },
    { id: 's3', auth_user_id: 'u3', role: 'staff', grade: null, translation_lang: 'ru', created_at: '2026-09-01T00:00:00Z' },
    { id: 's4', auth_user_id: 'u4', role: 'student', grade: 'ז', translation_lang: 'ru', created_at: '2026-09-01T00:00:00Z' },
  ],
  naale_sessions: [
    { id: 'x1', student_id: 's1', kind: 'practice', started_at: 'T', ended_at: null, completed: false },
    { id: 'x2', student_id: 's2', kind: 'practice', started_at: 'T', ended_at: null, completed: true },
  ],
  naale_answers: [
    { student_id: 's1', topic: 't', is_correct: true, answered_at: 'T' },
    { student_id: 's2', topic: 't', is_correct: false, answered_at: 'T' },
  ],
  naale_open_answers: [{ student_id: 's1', topic: 'o', answered_at: 'T' }],
  naale_debate_answers: [{ student_id: 's1', answered_at: 'T' }],
  naale_roleplay_answers: [],
  naale_report_groups: [{ email: 'a@x.com', group_key: 'g10_ai_app' }],
})

const users = [
  { id: 'u1', email: 'A@x.com' },
  { id: 'u2', email: 'who@test.com' },
  { id: 'u3', email: 'staff@x.com' },
  { id: 'u4', email: 'dreidreidrei04@gmail.com' },
]

test('isExcludedEmail: test accounts, internal accounts and missing emails', () => {
  assert.equal(isExcludedEmail('x@test.com'), true)
  assert.equal(isExcludedEmail('DreiDreiDrei04@gmail.com'), true)
  assert.equal(isExcludedEmail(undefined), true)
  assert.equal(isExcludedEmail('a@x.com'), false)
})

test('keeps only real students and real roster students, lowercases emails, tags answer kinds', async () => {
  const d = await collectReportData(fakeDb(baseTables(), users))
  assert.deepEqual(d.roster.map(r => r.email), ['a@x.com']) // staff, @test.com and internal dropped
  assert.deepEqual(d.students.map(s => [s.id, s.email]), [['s1', 'a@x.com']]) // s2 @test.com, s3 staff, s4 internal
  assert.deepEqual(d.answers.map(a => a.kind).sort(), ['debate', 'mcq', 'open'])
  assert.equal(d.sessions.length, 1)
  assert.equal(d.lists.get('a@x.com'), 'g10_ai_app')
})

test('pages through more than one page of rows without losing any', async () => {
  const t = baseTables()
  t.naale_answers = Array.from({ length: 1200 }, () => ({ student_id: 's1', topic: 't', is_correct: true, answered_at: 'T' }))
  const d = await collectReportData(fakeDb(t, users))
  assert.equal(d.answers.filter(a => a.kind === 'mcq').length, 1200)
})

test('a failing table read throws, naming the table', async () => {
  await assert.rejects(collectReportData(fakeDb(baseTables(), users, { failTable: 'naale_report_groups' })), /naale_report_groups/)
})

test('a failing auth user listing throws', async () => {
  await assert.rejects(collectReportData(fakeDb(baseTables(), users, { failUsers: true })), /auth/i)
})
