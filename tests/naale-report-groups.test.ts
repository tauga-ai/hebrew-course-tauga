import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planSeed } from '@/lib/naale/report-groups'

const roster = [
  { email: 'a@x.com', role: 'student' },
  { email: 'B@X.com', role: 'student' }, // roster casing differs from the list
  { email: 'staff@x.com', role: 'staff' },
]

test('lowercases emails and counts matches per group', () => {
  const plan = planSeed({ 'A@x.com': 'Grade 10 - AI-app list', 'b@x.com': 'Grade 10 - Naale list' }, roster)
  assert.deepEqual(plan.rows, [
    { email: 'a@x.com', group_key: 'g10_ai_app' },
    { email: 'b@x.com', group_key: 'g10_naale' },
  ])
  assert.deepEqual(plan.matchedStudents, { g10_ai_app: 1, g10_naale: 1 })
})

test('staff and unknown emails are stored but counted as ignored', () => {
  const plan = planSeed({ 'staff@x.com': 'Grade 10 - Naale list', 'nobody@x.com': 'Grade 10 - Naale list' }, roster)
  assert.equal(plan.ignoredStaff, 1)
  assert.equal(plan.ignoredNotOnRoster, 1)
  assert.equal(plan.rows.length, 2)
})

test('an unknown label throws', () => {
  assert.throws(() => planSeed({ 'a@x.com': 'Grade 10 - Mystery list' }, roster), /unknown group label/i)
})

test('the same email under two different groups throws', () => {
  assert.throws(
    () => planSeed({ 'a@x.com': 'Grade 10 - AI-app list', 'A@X.com': 'Grade 10 - Naale list' }, roster),
    /conflict/i,
  )
})

test('the same email twice in the same group is stored once', () => {
  const plan = planSeed({ 'a@x.com': 'Grade 10 - AI-app list', 'A@X.com ': 'Grade 10 - AI-app list' }, roster)
  assert.equal(plan.rows.length, 1)
  assert.equal(plan.matchedStudents.g10_ai_app, 1)
})

test('an empty list gives an empty plan', () => {
  const plan = planSeed({}, roster)
  assert.deepEqual(plan, {
    rows: [],
    matchedStudents: { g10_ai_app: 0, g10_naale: 0 },
    ignoredStaff: 0,
    ignoredNotOnRoster: 0,
  })
})
