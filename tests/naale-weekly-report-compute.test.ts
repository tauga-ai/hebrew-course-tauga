import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport, verify, type ReportData } from '@/lib/naale/weekly-report/compute'
import type { CollectedData, AnswerRow } from '@/lib/naale/weekly-report/collect'

// Thu 17 Dec 2026 20:00 Israel (UTC+2). This week = 10 Dec 18:00Z to 17 Dec 18:00Z; prior = 3 Dec 18:00Z to 10 Dec 18:00Z.
const NOW = new Date('2026-12-17T18:00:00Z')

function fixture(over: Partial<CollectedData> = {}): CollectedData {
  return {
    roster: [
      { email: 'a@x.com', grade: 'ז' }, { email: 'b@x.com', grade: 'ז' },
      { email: 'c@x.com', grade: 'יא' }, { email: 'd@x.com', grade: 'יב' },
      { email: 'e@x.com', grade: 'י' }, { email: 'f@x.com', grade: null },
    ],
    students: [
      { id: 's1', email: 'a@x.com', grade: 'ז', translationLang: 'ru', createdAt: '2026-11-01T00:00:00Z' },
      { id: 's2', email: 'b@x.com', grade: 'ז', translationLang: 'ar', createdAt: '2026-11-02T00:00:00Z' },
      { id: 's3', email: 'c@x.com', grade: 'יא', translationLang: 'ru', createdAt: '2026-11-03T00:00:00Z' },
    ],
    sessions: [
      { id: 'x1', student_id: 's1', kind: 'mcq', started_at: '2026-12-12T08:00:00Z', ended_at: '2026-12-12T08:20:00Z', completed: true },
    ],
    answers: [
      { student_id: 's1', answered_at: '2026-12-12T08:05:00Z', topic: 'Grammar', is_correct: true, kind: 'mcq' },
      { student_id: 's1', answered_at: '2026-12-12T08:06:00Z', topic: 'Grammar', is_correct: false, kind: 'mcq' },
      { student_id: 's2', answered_at: '2026-12-05T09:00:00Z', topic: 'Vocab', is_correct: true, kind: 'mcq' }, // prior week
      { student_id: 's3', answered_at: '2026-11-20T09:00:00Z', topic: 'Vocab', kind: 'open' },              // older
    ],
    lists: new Map(),
    ...over,
  }
}

const group = (d: ReportData, id: string) => d.groups.find(g => g.id === id)!

/** No NaN or Infinity anywhere in the output. */
function assertFinite(v: unknown, path = 'data'): void {
  if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path} is ${v}`)
  else if (v instanceof Date) return
  else if (Array.isArray(v)) v.forEach((x, i) => assertFinite(x, `${path}[${i}]`))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) assertFinite(x, `${path}.${k}`)
}

test('overview row: roster, logged in, active this/prior week, answers, last answer', () => {
  const g = group(computeReport(fixture(), NOW), 'g7')
  assert.equal(g.roster, 2)
  assert.equal(g.all.loggedIn, 2)
  assert.equal(g.all.activeThis, 1)
  assert.equal(g.all.activePrior, 1)
  assert.equal(g.all.answersThis, 2)
  assert.equal(g.all.answersPrior, 1)
  assert.equal(g.all.answersAll, 3)
  assert.equal(g.all.answeredEver, 2)
  assert.equal(g.all.lastAnswer, '2026-12-12')
  assert.equal(g.all.mcqAll, 3)
  assert.equal(g.all.mcqCorrectAll, 2)
  assert.equal(g.all.mcqAccuracy, 2 / 3)
})

test('group x language: Russian and Arabic inside a group', () => {
  const g = group(computeReport(fixture(), NOW), 'g7')
  assert.equal(g.byLang.ru.loggedIn, 1)
  assert.equal(g.byLang.ru.activeThis, 1)
  assert.equal(g.byLang.ar.loggedIn, 1)
  assert.equal(g.byLang.ar.activeThis, 0)
  assert.equal(g.byLang.ar.answersAll, 1)
})

test('language table: Russian, Arabic and combined', () => {
  const d = computeReport(fixture(), NOW)
  assert.equal(d.languages.ru.loggedIn, 2)
  assert.equal(d.languages.ar.loggedIn, 1)
  assert.equal(d.languages.combined.loggedIn, 3)
  assert.equal(d.languages.combined.answersThis, 2)
  assert.equal(d.all.answersAll, 4)
})

test('all-groups row and language totals add up (verify returns [])', () => {
  assert.deepEqual(verify(computeReport(fixture(), NOW)), [])
})

test('verify fails on a deliberately inconsistent report', () => {
  const d = computeReport(fixture(), NOW)
  d.groups[0].all.activeThis += 1
  const fails = verify(d)
  assert.ok(fails.length > 0)
  assert.ok(fails.some(f => f.startsWith('activeThis')))
})

test('verify fails when the language rows do not add up to the all-groups row', () => {
  const d = computeReport(fixture(), NOW)
  d.languages.ar.answersAll += 5
  assert.ok(verify(d).some(f => f.includes('languages')))
})

test('verify fails when the group rosters do not add up', () => {
  const d = computeReport(fixture(), NOW)
  d.rosterTotal += 1
  assert.ok(verify(d).some(f => f.startsWith('roster')))
})

test('window edges: an answer at thisStart counts this week, one at now is dropped everywhere', () => {
  const edge: AnswerRow[] = [
    { student_id: 's1', answered_at: '2026-12-10T18:00:00.000Z', topic: 'T', is_correct: true, kind: 'mcq' },
    { student_id: 's1', answered_at: '2026-12-17T18:00:00.000Z', topic: 'T', is_correct: true, kind: 'mcq' },
    { student_id: 's1', answered_at: '2026-12-10T17:59:59.999Z', topic: 'T', is_correct: true, kind: 'mcq' },
  ]
  const d = computeReport(fixture({ answers: edge }), NOW)
  assert.equal(d.all.answersThis, 1)
  assert.equal(d.all.answersPrior, 1)
  assert.equal(d.all.answersAll, 2) // the one at "now" is not counted at all
})

test('MCQ accuracy is null when there are no MCQ answers', () => {
  const g = group(computeReport(fixture(), NOW), 'g11')
  assert.equal(g.all.mcqAll, 0)
  assert.equal(g.all.mcqAccuracy, null)
})

test('zero-activity week: active counts are 0, rates are null, nothing is NaN', () => {
  const d = computeReport(fixture({ answers: [], sessions: [] }), NOW)
  assert.equal(d.all.activeThis, 0)
  assert.equal(d.all.answersAll, 0)
  assert.equal(d.all.mcqAccuracy, null)
  assert.equal(d.all.completedRate, null)
  assert.equal(d.all.medianSessionMin, null)
  assert.equal(d.all.lastAnswer, null)
  assert.equal(d.facts.topGroup, null)
  assert.equal(d.facts.peakWeekday, null)
  assert.deepEqual(d.allWeekly, [])
  assertFinite(d)
  assert.deepEqual(verify(d), [])
})

test('group with a roster and zero logins is listed, has no detail page, and is a never-logged-in fact', () => {
  const d = computeReport(fixture(), NOW)
  const g12 = group(d, 'g12')
  assert.equal(g12.roster, 1)
  assert.equal(g12.all.loggedIn, 0)
  assert.equal(g12.hasLogins, false)
  assert.equal(g12.quiet, false)
  assert.deepEqual(d.facts.neverLoggedIn, ['g10_neither', 'g12', 'none'])
  assertFinite(d)
})

test('Grade 12 is its own group, not "No grade set"', () => {
  const d = computeReport(fixture(), NOW)
  assert.equal(group(d, 'g12').name, 'Grade 12')
  assert.equal(group(d, 'none').roster, 1) // only f@x.com, which has no grade
})

test('quiet: logged in but nobody answered this week', () => {
  const d = computeReport(fixture(), NOW)
  assert.equal(group(d, 'g11').quiet, true)
  assert.equal(group(d, 'g7').quiet, false)
  assert.deepEqual(d.facts.silent, ['g11'])
})

test('one-student group where that student has 100% of the answers', () => {
  const d = computeReport(fixture(), NOW)
  const g11 = group(d, 'g11')
  assert.equal(g11.all.loggedIn, 1)
  assert.equal(g11.all.maxOneStudent, g11.all.answersAll)
  assert.equal(g11.all.medianAnswersPerAnswering, 1)
  assertFinite(d)
  // the concentration fact: g7 has two students but only s1 answered this week
  assert.deepEqual(d.facts.concentration, { group: 'g7', share: 1 })
})

test('empty language group (nobody chose Arabic): zeros and nulls, no exception', () => {
  const data = fixture()
  data.students = data.students.map(s => ({ ...s, translationLang: 'ru' }))
  const d = computeReport(data, NOW)
  assert.equal(d.languages.ar.loggedIn, 0)
  assert.equal(d.languages.ar.activeThis, 0)
  assert.equal(d.languages.ar.mcqAccuracy, null)
  assert.equal(d.languages.ar.medianAnswersPerAnswering, null)
  assert.deepEqual(d.languages.ar.depth, { none: 0, low: 0, mid: 0, high: 0 })
  assertFinite(d)
  assert.deepEqual(verify(d), [])
})

test('no groups at all (empty data): empty arrays, totals 0, verify returns []', () => {
  const d = computeReport({ roster: [], students: [], sessions: [], answers: [], lists: new Map() }, NOW)
  assert.deepEqual(d.groups, [])
  assert.equal(d.rosterTotal, 0)
  assert.equal(d.all.loggedIn, 0)
  assert.deepEqual(d.facts, { neverLoggedIn: [], silent: [], topGroup: null, leaderAllTime: null, concentration: null, peakWeekday: null, peakDaypart: null })
  assertFinite(d)
  assert.deepEqual(verify(d), [])
})

test('Grade 10 split: a list entry wins, an unlisted grade 10 is "not on either list"', () => {
  const lists = new Map([['e@x.com', 'g10_ai_app' as const]])
  const d = computeReport(fixture({ lists }), NOW)
  assert.equal(group(d, 'g10_ai_app').roster, 1)
  assert.equal(d.groups.some(g => g.id === 'g10_neither'), false)
})

test('roster grade wins over the student\'s own grade', () => {
  const data = fixture()
  data.students[0] = { ...data.students[0], grade: 'ח' } // student says Grade 8, roster says Grade 7
  const d = computeReport(data, NOW)
  assert.equal(group(d, 'g7').all.loggedIn, 2)
  assert.equal(d.groups.some(g => g.id === 'g8'), false)
})

test('weekly chart: Sunday-start weeks from the first answer, shared x-axis, current week flagged', () => {
  const d = computeReport(fixture(), NOW)
  assert.deepEqual(d.allWeekly.map(w => w.weekStart), ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13'])
  assert.deepEqual(d.allWeekly.map(w => w.current), [false, false, false, false, true])
  const g7 = group(d, 'g7').weekly
  assert.equal(g7.length, 5) // same axis as everyone
  assert.deepEqual(g7[2], { weekStart: '2026-11-29', active: 1, answers: 1, current: false })
  assert.deepEqual(g7[3], { weekStart: '2026-12-06', active: 1, answers: 2, current: false })
  assert.equal(g7[4].answers, 0)
})

test('top topics: by count then name, at most 5, share is of all answers', () => {
  const answers: AnswerRow[] = []
  const add = (topic: string, n: number) => { for (let i = 0; i < n; i++) answers.push({ student_id: 's1', answered_at: '2026-12-12T08:00:00Z', topic, is_correct: true, kind: 'mcq' }) }
  add('B', 3); add('A', 3); add('C', 2); add('D', 2); add('E', 1); add('F', 1)
  const t = computeReport(fixture({ answers }), NOW).all.topics
  assert.deepEqual(t.map(x => x.topic), ['A', 'B', 'C', 'D', 'E'])
  assert.equal(t[0].share, 3 / 12)
  assert.ok(t.reduce((s, x) => s + x.share, 0) <= 1)
})

test('debate and role-play rows have no topic and are labelled like the old script', () => {
  const answers: AnswerRow[] = [
    { student_id: 's1', answered_at: '2026-12-12T08:00:00Z', topic: null, kind: 'debate' },
    { student_id: 's1', answered_at: '2026-12-12T08:01:00Z', topic: null, kind: 'roleplay' },
  ]
  assert.deepEqual(computeReport(fixture({ answers }), NOW).all.topics.map(x => x.topic), ['Debate', 'Role-play'])
})

test('depth buckets: 0 / 1-10 / 11-50 / 51+ per logged-in student, all time', () => {
  const many = (id: string, n: number): AnswerRow[] => Array.from({ length: n }, () => ({ student_id: id, answered_at: '2026-12-12T08:00:00Z', topic: 'T', is_correct: true, kind: 'mcq' as const }))
  const d = computeReport(fixture({ answers: [...many('s1', 51), ...many('s2', 11)] }), NOW) // s3 has none
  assert.deepEqual(d.all.depth, { none: 1, low: 0, mid: 1, high: 1 })
  assert.equal(d.all.maxOneStudent, 51)
  assert.equal(d.all.depth.none + d.all.depth.low + d.all.depth.mid + d.all.depth.high, d.all.loggedIn)
})

test('sessions: started this week, completed rate, median length (0 < minutes < 60)', () => {
  const sessions = [
    { id: '1', student_id: 's1', kind: 'mcq', started_at: '2026-12-12T08:00:00Z', ended_at: '2026-12-12T08:20:00Z', completed: true },
    { id: '2', student_id: 's1', kind: 'mcq', started_at: '2026-12-11T08:00:00Z', ended_at: '2026-12-11T08:10:00Z', completed: false },
    { id: '3', student_id: 's1', kind: 'mcq', started_at: '2026-12-01T08:00:00Z', ended_at: '2026-12-01T12:00:00Z', completed: true }, // 240 min: ignored for the median
    { id: '4', student_id: 's1', kind: 'mcq', started_at: '2026-12-01T09:00:00Z', ended_at: null, completed: false },
  ]
  const a = computeReport(fixture({ sessions }), NOW).all
  assert.equal(a.sessionsAll, 4)
  assert.equal(a.sessionsThis, 2)
  assert.equal(a.completedAll, 2)
  assert.equal(a.completedRate, 0.5)
  assert.equal(a.medianSessionMin, 20) // [10, 20] -> the old script's pick is index 1
})

test('facts: top group, peak weekday and daypart in Israel time', () => {
  const d = computeReport(fixture(), NOW)
  assert.equal(d.facts.topGroup, 'g7')
  assert.equal(d.facts.peakWeekday, 'Sat') // 12 Dec 2026 is a Saturday
  assert.equal(d.facts.peakDaypart, 'morning') // 08:05Z = 10:05 Israel
})

test('output holds no student ids, names or emails (aggregates only)', () => {
  const json = JSON.stringify(computeReport(fixture(), NOW))
  assert.ok(!/@x\.com/.test(json))
  assert.ok(!/"s[123]"/.test(json))
})

test('summary carries first answer date and weekday / daypart counts (all time, Israel time)', () => {
  const g = group(computeReport(fixture(), NOW), 'g7').all
  assert.equal(g.firstAnswer, '2026-12-05')
  assert.equal(g.weekdayCounts.Sat, 3) // 5 Dec and 12 Dec 2026 are Saturdays
  assert.equal(g.weekdayCounts.Sun, 0)
  assert.equal(g.daypartCounts.morning, 3) // 09:00Z and 08:05Z are 11:00 / 10:05 Israel
  assert.equal(computeReport(fixture({ answers: [] }), NOW).all.firstAnswer, null)
})

test('topicsOther counts answers beyond the top 5 topics', () => {
  const answers: AnswerRow[] = []
  const add = (topic: string, n: number) => { for (let i = 0; i < n; i++) answers.push({ student_id: 's1', answered_at: '2026-12-12T08:00:00Z', topic, is_correct: true, kind: 'mcq' }) }
  add('A', 5); add('B', 4); add('C', 3); add('D', 2); add('E', 2); add('F', 1); add('G', 1)
  const a = computeReport(fixture({ answers }), NOW).all
  assert.equal(a.topics.length, 5)
  assert.equal(a.topicsOther, 2)
  assert.equal(computeReport(fixture({ answers: [] }), NOW).all.topicsOther, 0)
})

test('facts.leaderAllTime is the group with the most answers ever, null when none', () => {
  assert.equal(computeReport(fixture(), NOW).facts.leaderAllTime, 'g7')
  assert.equal(computeReport(fixture({ answers: [] }), NOW).facts.leaderAllTime, null)
})

test('facts.silent: had answers before, none this week; a group that never answered is quiet but not silent', () => {
  const data = fixture()
  data.students.push({ id: 's4', email: 'e@x.com', grade: 'י', translationLang: 'ru', createdAt: '2026-11-04T00:00:00Z' }) // g10_neither, never answers
  const d = computeReport(data, NOW)
  assert.deepEqual(d.facts.silent, ['g11'])
  assert.equal(group(d, 'g10_neither').quiet, true)
})
