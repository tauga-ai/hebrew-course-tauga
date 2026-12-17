import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import type { CollectedData } from '@/lib/naale/weekly-report/collect'
import { en } from '@/lib/naale/weekly-report/strings/en'
import { he } from '@/lib/naale/weekly-report/strings/he'
import { emptyStrings } from './helpers/empty-strings'
import type { Strings } from '@/lib/naale/weekly-report/strings/types'
import { hebrewList, EMAIL_HE_DRAFT } from '@/lib/naale/weekly-report/strings/he'
import { esc, pct, plural, dateShort, topicLabel, bottomLine, subtitle, rangeText, statusLine, standsOut, notes, buildWording } from '@/lib/naale/weekly-report/wording'
import { NOW, baseFixture, student, answer, manyAnswers } from './helpers/weekly-report-fixture'

const report = (data: CollectedData, now = NOW) => computeReport(data, now)
const grp = (d: ReturnType<typeof report>, id: string) => d.groups.find(g => g.id === id)!
const stands = (data: CollectedData, id: string) => { const d = report(data); return standsOut(grp(d, id), d, en) }

/** Roster of `n` Grade 7 students g0@x.com …; the first `logged` of them have logged in as ids s0 …. */
function g7(n: number, logged: number): Pick<CollectedData, 'roster' | 'students'> {
  return {
    roster: Array.from({ length: n }, (_, i) => ({ email: `g${i}@x.com`, grade: 'ז' })),
    students: Array.from({ length: logged }, (_, i) => student(`s${i}`, `g${i}@x.com`, 'ז')),
  }
}

// ---------------------------------------------------------------- helpers

test('plural: 0, 1, many', () => {
  assert.equal(plural(en, 'student', 0), '0 students')
  assert.equal(plural(en, 'student', 1), '1 student')
  assert.equal(plural(en, 'student', 5), '5 students')
  assert.equal(plural(en, 'answer', 1200), '1,200 answers')
})
test('pct rounds and is "n/a" when there is nothing to divide by', () => {
  assert.equal(pct(en, 1, 3), '33%')
  assert.equal(pct(en, 5, 5), '100%')
  assert.equal(pct(en, 0, 0), 'n/a')
})
test('dates come from our own month table: 15 Sep, not "Sept"', () => {
  assert.equal(dateShort(en, '2026-09-15'), '15 Sep')
  assert.equal(dateShort(en, '2026-12-03'), '3 Dec')
})
test('esc escapes markup in names that are not ours', () => assert.equal(esc('<b>"a" & b</b>'), '&lt;b&gt;&quot;a&quot; &amp; b&lt;/b&gt;'))
test('topicLabel: known Hebrew topic gets its English name, Latin text stays, other Hebrew is "Other"', () => {
  assert.equal(topicLabel(en, 'תיקון משפטים'), 'Sentence correction') // "sentence correction"
  assert.equal(topicLabel(en, 'Debate'), 'Debate')
  assert.equal(topicLabel(en, 'נושא חדש'), 'Other') // "a new topic"
})

/** Key paths and value kinds of a table, to compare two languages. */
function shape(v: unknown, path = ''): string[] {
  if (typeof v === 'function') return [`${path}:fn`]
  if (typeof v === 'string') return [`${path}:str`]
  if (Array.isArray(v)) return [`${path}:array${v.length}`]
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => shape(x, `${path}.${k}`))
  return [`${path}:${typeof v}`]
}
test('topicLabel: with passthrough an unknown Hebrew topic is shown as it is; without it, "Other"', () => {
  assert.equal(topicLabel({ ...en, topicPassthrough: true }, 'נושא חדש'), 'נושא חדש') // "a new topic"
  assert.equal(topicLabel(en, 'נושא חדש'), 'Other')
})

test('the Hebrew table has exactly the same keys as English', () => {
  const skip = (p: string) => !p.startsWith('.topics.') // topics is a free-form map: its keys are data, not structure
  assert.deepEqual(shape(he).filter(skip).filter(p => !/\.lang|\.dir/.test(p)), shape(en).filter(skip).filter(p => !/\.lang|\.dir/.test(p)))
  assert.equal(he.dir, 'rtl')
})

// ---------------------------------------------------------------- Bottom Line and subtitle

test('bottom line, a normal week: 5 bullets that read like the template', () => {
  const b = bottomLine(report(baseFixture()), en)
  assert.equal(b.length, 5)
  assert.equal(b[0], '<b>Weekly activity:</b> <b>1 of 6 rostered students</b> were active this week (2 answers), all in Grade 7, compared to 1 active student (1 answer) in the prior week.')
  assert.equal(b[1], '<b>Language split this week:</b> Among active students, 1 student using Russian translation submitted 2 answers and 0 students using Arabic translation submitted 0 answers. (3 rostered students have never logged in, so their language is unknown.)')
  assert.equal(b[2], "<b>All-time leader:</b> Grade 7 accounts for 3 of the app's 4 all-time answers (75%); its last answer was 12 Dec.")
  assert.equal(b[3], '<b>Never logged in:</b> Grade 10 – not on either list (1 student), Grade 12 (1 student) and No grade set (1 student).')
  assert.equal(b[4], '<b>Silent this week (used previously):</b> Grade 11 (last answer 20 Nov).')
})

test('weekly activity bullet: none active, one group, several groups, prior week with activity', () => {
  assert.match(bottomLine(report(baseFixture({ answers: [] })), en)[0], /^<b>Weekly activity:<\/b> <b>0 of 6 rostered students<\/b> were active this week, compared to 0 active students in the prior week\.$/)
  assert.match(bottomLine(report(baseFixture()), en)[0], /all in Grade 7/)
  const two = baseFixture({ answers: [answer('s1', '2026-12-12T08:00:00Z'), answer('s3', '2026-12-12T09:00:00Z')] })
  assert.match(bottomLine(report(two), en)[0], /active this week \(2 answers\): Grade 7 \(1\) and Grade 11 \(1\), compared to 0 active students in the prior week\./)
  const prior = baseFixture({ answers: [answer('s1', '2026-12-12T08:00:00Z'), ...manyAnswers('s1', 2, '2026-12-05T08:00:00Z'), answer('s2', '2026-12-05T08:00:00Z')] })
  assert.match(bottomLine(report(prior), en)[0], /compared to 2 active students \(3 answers\) in the prior week\./)
})

test('language bullet: nobody active, and no unknown-language sentence when everyone has logged in', () => {
  const none = bottomLine(report(baseFixture({ answers: [] })), en)[1]
  assert.match(none, /No students were active, so there is no split to show\. \(3 rostered students have never logged in/)
  const all = baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-12-12T08:00:00Z')] })
  assert.doesNotMatch(bottomLine(report(all), en)[1], /never logged in/)
  const one = baseFixture({ ...g7(1, 1), answers: [answer('s0', '2026-12-12T08:00:00Z')] })
  assert.match(bottomLine(report(one), en)[1], /^<b>Language split this week:<\/b> Among active students, 1 student using Russian translation submitted 1 answer and 0 students/)
})

test('leader bullet: quiet leader, no answers yet', () => {
  const quiet = baseFixture({ answers: [answer('s3', '2026-11-20T09:00:00Z', { topic: 'T' })] })
  assert.equal(bottomLine(report(quiet), en)[2], "<b>All-time leader:</b> Grade 11 accounts for 1 of the app's 1 all-time answers (100%), but has had no activity since 20 Nov.")
  assert.equal(bottomLine(report(baseFixture({ answers: [] })), en)[2], '<b>All-time leader:</b> No answers have been recorded yet.')
})

test('never-logged-in and silent bullets: one entry, many entries, and the "none" sentences', () => {
  const allIn = baseFixture({ ...g7(2, 2) })
  const b = bottomLine(report(allIn), en)
  assert.match(b[3], /None\. Every group has at least one student who has logged in\./)
  assert.match(b[4], /None\. No group that has used the app went quiet\./)
  const one = bottomLine(report(baseFixture({ ...g7(1, 0), answers: [] })), en)
  assert.match(one[3], /^<b>Never logged in:<\/b> Grade 7 \(1 student\)\.$/)
  const two = bottomLine(report(baseFixture({ ...g7(2, 0), answers: [] })), en)
  assert.match(two[3], /^<b>Never logged in:<\/b> Grade 7 \(2 students\)\.$/)
})

test('subtitle and header range name the exact Israel times, in winter and summer, and September is "Sep"', () => {
  const d = report(baseFixture())
  assert.equal(rangeText(d, en), '10 Dec 20:00 – 17 Dec 20:00')
  const s = subtitle(d, en)
  assert.match(s, /^Data as of 17 Dec 2026 20:00 \(Israel time\)\. Real students only; test accounts excluded\. This week = 10 Dec 20:00 – 17 Dec 20:00; Prior week = 3 Dec 20:00 – 10 Dec 20:00\./)
  const summer = report(baseFixture(), new Date('2026-07-02T17:00:00Z')) // Thu 20:00 Israel (UTC+3)
  assert.equal(rangeText(summer, en), '25 Jun 20:00 – 2 Jul 20:00')
  assert.equal(rangeText(report(baseFixture(), new Date('2026-09-17T17:00:00Z')), en), '10 Sep 20:00 – 17 Sep 20:00')
})

// ---------------------------------------------------------------- status line

test('status line: active, quiet (used before), logged in but not answering (1 and many)', () => {
  const d = report(baseFixture({ students: [...baseFixture().students, student('s4', 'e@x.com', 'י')] }))
  assert.deepEqual(statusLine(grp(d, 'g7'), d, en), { badge: 'active', badgeLabel: 'Active this week', text: '<b>Active now.</b> 1 of 2 students answered this week (2 answers); last answer 12 Dec.' })
  assert.deepEqual(statusLine(grp(d, 'g11'), d, en), { badge: 'quiet', badgeLabel: 'Quiet', text: '<b>Quiet.</b> Used on 20 Nov; no answers this week (last answer 27 days ago).' })
  assert.equal(statusLine(grp(d, 'g10_neither'), d, en).text, '<b>Logged in, not answering.</b> 1 student logged in but no one has answered a question yet.')
  const many = baseFixture({ roster: [...baseFixture().roster, { email: 'p@x.com', grade: 'י' }, { email: 'q@x.com', grade: 'י' }], students: [...baseFixture().students, student('s4', 'e@x.com', 'י'), student('s5', 'p@x.com', 'י'), student('s6', 'q@x.com', 'י')] })
  const dm = report(many)
  assert.match(statusLine(grp(dm, 'g10_neither'), dm, en).text, /3 students logged in but no one has answered/)
})
test('status line: the quiet line gives the first and last answer dates when they differ', () => {
  const data = baseFixture({ answers: [answer('s3', '2026-09-15T09:00:00Z'), answer('s3', '2026-11-24T09:00:00Z')] })
  const d = report(data)
  assert.equal(statusLine(grp(d, 'g11'), d, en).text, '<b>Quiet.</b> Used between 15 Sep and 24 Nov; no answers this week (last answer 23 days ago).')
})

// ---------------------------------------------------------------- what stands out

test('stands out, a normal group', () => {
  const d = report(baseFixture())
  assert.deepEqual(standsOut(grp(d, 'g7'), d, en), [
    'Every rostered student has logged in.',
    'Only 3 multiple-choice answers so far, too few to read an accuracy from.',
    'This week: 1 active student, 2 answers. Prior week: 1 active student, 1 answer.',
  ])
})

test('stands out: never logged in (0 / 1 / many) comes first', () => {
  const d = (n: number, l: number) => stands(baseFixture({ ...g7(n, l), answers: [] }), 'g7')[0]
  assert.equal(d(2, 2), 'Every rostered student has logged in.')
  assert.equal(d(2, 1), '<b>1 of 2</b> students (50%) have never logged in.')
  assert.equal(d(13, 5), '<b>8 of 13</b> students (62%) have never logged in.')
})

test('stands out: logged in but never answered (1 and many)', () => {
  const one = stands(baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-12-12T08:00:00Z')] }), 'g7')
  assert.ok(one.includes('1 student logged in but never answered a question.'))
  const many = stands(baseFixture({ ...g7(4, 4), answers: [answer('s0', '2026-12-12T08:00:00Z')] }), 'g7')
  assert.ok(many.includes('3 students logged in but never answered a question.'))
})

test('stands out: a single answering student, and concentration (the template example)', () => {
  const single = stands(baseFixture({ ...g7(3, 3), answers: manyAnswers('s0', 10) }), 'g7')
  assert.ok(single.includes('All 10 answers come from a single student.'))
  assert.ok(stands(baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-12-12T08:00:00Z')] }), 'g7').includes('The only answer comes from a single student.'))
  const answers = [...manyAnswers('s0', 59), ...manyAnswers('s1', 12), ...manyAnswers('s2', 12), ...manyAnswers('s3', 11), ...manyAnswers('s4', 11)]
  const conc = stands(baseFixture({ ...g7(13, 5), answers }), 'g7')
  assert.ok(conc.includes("<b>One student made 59 of the group's 105 answers (56%)</b>; the other 4 active students made 46 between them."))
  const even = stands(baseFixture({ ...g7(4, 4), answers: [...manyAnswers('s0', 5), ...manyAnswers('s1', 5), ...manyAnswers('s2', 5)] }), 'g7')
  assert.ok(!even.some(x => x.includes('One student made')))
})

test('stands out: peak day and time of day need 20+ answers and 50%+; one or both can show', () => {
  const sunday = '2026-12-13T12:00:00Z' // Sunday 14:00 Israel
  const both = stands(baseFixture({ ...g7(2, 2), answers: manyAnswers('s0', 21, sunday) }), 'g7')
  assert.ok(both.includes('100% of all answers came on Sundays, and 100% occurred during afternoon hours (14:00–17:00).'))
  const days = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']
  const part = stands(baseFixture({ ...g7(2, 2), answers: days.flatMap(day => manyAnswers('s0', 3, `${day}T12:00:00Z`)) }), 'g7')
  assert.ok(part.includes('100% of all answers occurred during afternoon hours (14:00–17:00).'))
  const few = stands(baseFixture({ ...g7(2, 2), answers: manyAnswers('s0', 19, sunday) }), 'g7')
  assert.ok(!few.some(x => x.includes('of all answers')))
})

test('stands out: accuracy vs all groups needs 20+ multiple-choice answers, else "too few"; none shows nothing', () => {
  const answers = [...manyAnswers('s0', 20), ...manyAnswers('s0', 5, '2026-12-12T08:00:00Z', { is_correct: false })]
  const enough = stands(baseFixture({ ...g7(2, 2), answers }), 'g7')
  assert.ok(enough.includes('Multiple-choice accuracy is 80% compared to 80% across all groups.'))
  const one = stands(baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-12-12T08:00:00Z')] }), 'g7')
  assert.ok(one.includes('Only 1 multiple-choice answer so far, too few to read an accuracy from.'))
  const none = stands(baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-12-12T08:00:00Z', { kind: 'open', is_correct: undefined })] }), 'g7')
  assert.ok(!none.some(x => /accuracy/.test(x)))
})

test('stands out: this week vs prior, and "no answers in the last 14 days"', () => {
  const old = stands(baseFixture({ ...g7(2, 2), answers: [answer('s0', '2026-11-01T08:00:00Z')] }), 'g7')
  assert.ok(old.includes('No answers in the last 14 days.'))
})

test('stands out: never more than 5, in priority order, and the trend line is what gets dropped', () => {
  const answers = [...manyAnswers('s0', 30, '2026-12-13T12:00:00Z'), ...[1, 2, 3, 4].flatMap(i => manyAnswers(`s${i}`, 4, '2026-12-13T12:00:00Z'))]
  const out = stands(baseFixture({ ...g7(13, 6), answers }), 'g7')
  assert.equal(out.length, 5)
  assert.match(out[0], /have never logged in/)
  assert.match(out[1], /logged in but never answered/)
  assert.match(out[2], /One student made/)
  assert.match(out[3], /of all answers/)
  assert.match(out[4], /Multiple-choice accuracy is/)
})

test('stands out: one logged-in student with no answers gives sensible lines, no division by zero', () => {
  const out = stands(baseFixture({ ...g7(1, 1), answers: [] }), 'g7')
  assert.deepEqual(out, ['Every rostered student has logged in.', '1 student logged in but never answered a question.'])
})

// ---------------------------------------------------------------- notes

test('notes: the required language note (new accounts default to Russian) appears exactly once, with the small-group caution', () => {
  const n = notes(report(baseFixture()), en)
  assert.equal(n.length, 4)
  assert.equal(n.filter(x => /default to Russian/.test(x)).length, 1)
  assert.equal(n.filter(x => /language is only recorded for students who have logged in/.test(x)).length, 1)
  assert.equal(n.filter(x => /Small-group caution/.test(x)).length, 1)
  assert.match(n[1], /Because the Arabic-translation group is small \(1 logged-in student\)/)
})
test('small-group caution names the smaller group, also at 0 and when Russian is smaller', () => {
  const noAr = baseFixture({ students: baseFixture().students.map(s => ({ ...s, translationLang: 'ru' as const })) })
  assert.match(notes(report(noAr), en)[1], /Arabic-translation group is small \(0 logged-in students\)/)
  const smallRu = baseFixture({ students: baseFixture().students.map(s => ({ ...s, translationLang: 'ar' as const })) })
  assert.match(notes(report(smallRu), en)[1], /Russian-translation group is small \(0 logged-in students\)/)
})

// ---------------------------------------------------------------- whole output

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap(strings)
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings)
  return []
}

test('no sentence, in any scenario, contains NaN, undefined, null, Infinity or "1 students"', () => {
  const empty: CollectedData = { roster: [], students: [], sessions: [], answers: [], lists: new Map() }
  const scenarios = [baseFixture(), baseFixture({ answers: [] }), empty, baseFixture({ ...g7(1, 1), answers: manyAnswers('s0', 40) })]
  for (const data of scenarios) {
    for (const t of strings(buildWording(report(data), en))) {
      assert.doesNotMatch(t, /NaN|undefined|null|Infinity|\b1 (students|answers|days)\b|\[object/, t)
    }
  }
})

test('buildWording: a block only for groups with logins, plus bottom line, notes, subtitle and range', () => {
  const w = buildWording(report(baseFixture()), en)
  assert.deepEqual(Object.keys(w.groups).sort(), ['g11', 'g7'])
  assert.equal(w.bottomLine.length, 5)
  assert.equal(w.notes.length, 4)
  assert.equal(w.range, '10 Dec 20:00 – 17 Dec 20:00')
  assert.equal(w.titleRange, '10 Dec – 17 Dec')
})

test('a new language is a table only: an invented table drives every function with no engine change', () => {
  const wrap = (v: unknown): unknown => {
    if (typeof v === 'string') return `«${v}»`
    if (typeof v === 'function') return (...a: unknown[]) => `«${(v as (...x: unknown[]) => string)(...a)}»`
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)]))
    return v
  }
  const xx: Strings = { ...en, s: wrap(en.s) as Strings['s'] }
  const w = buildWording(report(baseFixture()), xx)
  for (const t of [...w.bottomLine, ...w.notes, w.subtitle, ...Object.values(w.groups).flatMap(g => [g.text, ...g.standsOut])]) assert.match(t, /^«.*»$/, t)
})

test('an empty table (a language not written yet) runs through the whole engine without throwing', () => {
  const w = buildWording(report(baseFixture()), emptyStrings(en, { lang: 'he', dir: 'rtl' }))
  assert.equal(w.bottomLine.length, 5)
  assert.ok(strings({ b: w.bottomLine, n: w.notes, s: w.subtitle, g: Object.values(w.groups).map(g => ({ t: g!.text, l: g!.badgeLabel, s: g!.standsOut })) }).every(t => t === ''))
})

// ---------------------------------------------------------------- Hebrew table (draft wording, Noam approves)

test('he plural: exactly 1 is singular, 0 and 2+ are plural, always with digits', () => {
  assert.equal(he.plural('student', 1), '1 תלמיד') // "1 student"
  assert.equal(he.plural('student', 2), '2 תלמידים') // "2 students"
  assert.equal(he.plural('answer', 1), '1 תשובה') // "1 answer"
  assert.equal(he.plural('answer', 0), '0 תשובות') // "0 answers"
  assert.equal(he.plural('activeStudent', 5), '5 תלמידים פעילים') // "5 active students"
  assert.equal(he.plural('answer', 1200), '1,200 תשובות') // same digits as English
})

test('he list: "ו" before a Hebrew word, "ו-" before a digit or Latin letter, commas between the rest', () => {
  assert.equal(hebrewList(['כיתה ז׳']), 'כיתה ז׳') // "Grade 7"
  assert.equal(hebrewList(['כיתה ז׳', 'כיתה ח׳']), 'כיתה ז׳ וכיתה ח׳') // "Grade 7 and Grade 8"
  assert.equal(hebrewList(['כיתה ז׳', 'כיתה ח׳', 'כיתה ט׳']), 'כיתה ז׳, כיתה ח׳ וכיתה ט׳')
  assert.equal(hebrewList(['כיתה ז׳', 'AI']), 'כיתה ז׳ ו-AI')
  assert.equal(hebrewList(['כיתה ז׳', '5 תלמידים']), 'כיתה ז׳ ו-5 תלמידים')
})

test('he dates come from our month table with the same day numbers; weekdays read "ימי ראשון" ("Sundays")', () => {
  assert.equal(dateShort(he, '2026-12-03'), '3 דצמ׳')
  assert.equal(dateShort(he, '2026-09-15'), '15 ספט׳')
  assert.equal(he.weekdays.Sun.plural, 'ימי ראשון')
  assert.equal(he.months.length, 12)
})

test('every static Hebrew text is written: non-empty and Hebrew (except the language code, direction and dash)', () => {
  const missing: string[] = []
  const walk = (v: unknown, path: string) => {
    // lang, dir, the dash and the digit-only depth headers have no letters; L.email is switched off until Noam approves it (tested below)
    const exempt = ['lang', 'dir', 'L.dash', 'L.depth.low', 'L.depth.mid', 'L.depth.high']
    if (typeof v === 'string') { if (!/[\u0590-\u05FF]/.test(v) && !exempt.includes(path) && !path.startsWith('L.email')) missing.push(path) }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k)
  }
  walk(he, '')
  assert.deepEqual(missing, [])
})

test('the Hebrew kind labels the engine falls back to are translated; the nine known topics map to themselves', () => {
  for (const k of ['mcq', 'open', 'Debate', 'Role-play']) assert.match(topicLabel(he, k), /[֐-׿]/)
  for (const raw of Object.keys(en.topics)) assert.equal(topicLabel(he, raw), raw)
  assert.equal(he.topicPassthrough, true)
})

test('the Hebrew email and alert drafts (switched off) are written, in Hebrew, with the range in the body', () => {
  assert.match(EMAIL_HE_DRAFT.body({ range: '10 דצמ׳ 20:00 – 17 דצמ׳ 20:00' }), /[\u0590-\u05FF].*10 דצמ׳ 20:00/)
  for (const t of [EMAIL_HE_DRAFT.headline.send, EMAIL_HE_DRAFT.headline.preflight, EMAIL_HE_DRAFT.alertSubject.send, EMAIL_HE_DRAFT.alertSubject.preflight]) assert.match(t, /[\u0590-\u05FF]/)
})
