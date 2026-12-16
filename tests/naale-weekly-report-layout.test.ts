import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import type { CollectedData } from '@/lib/naale/weekly-report/collect'
import { renderReport } from '@/lib/naale/weekly-report/layout/render'
import { en } from '@/lib/naale/weekly-report/strings/en'
import { emptyStrings } from './helpers/empty-strings'
import { NOW, baseFixture, student, answer, manyAnswers } from './helpers/weekly-report-fixture'

const html = (data: CollectedData, s = en) => renderReport(computeReport(data, NOW), s)
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const between = (h: string, a: string, b: string) => { const i = h.indexOf(a), j = h.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, `${a} .. ${b}`); return h.slice(i, j) }
const rows = (h: string) => [...h.matchAll(/<tr[ >][\s\S]*?<\/tr>/g)].map(m => [...m[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => text(c[1]).trim()))
const count = (h: string, re: RegExp) => (h.match(re) ?? []).length
const sections = (h: string) => [...h.matchAll(/<section class="group" id="g-(\w+)"/g)].map(m => m[1])
const overviewOf = (h: string) => h.slice(0, h.indexOf('<section class="group"') === -1 ? undefined : h.indexOf('<section class="group"'))

// ---------------------------------------------------------------- overview

test('header: eyebrow, title with the exact range, subtitle with the definitions', () => {
  const h = html(baseFixture())
  assert.match(text(h), /NAALE APP • AUTOMATED WEEKLY SUMMARY Weekly Usage Report: 10 Dec 20:00 – 17 Dec 20:00 Data as of 17 Dec 2026 20:00 \(Israel time\)\. Real students only; test accounts excluded\. This week = 10 Dec 20:00 – 17 Dec 20:00; Prior week = 3 Dec 20:00 – 10 Dec 20:00\./)
  assert.match(h, /^<!doctype html><html lang="en" dir="ltr">/)
})

test('Bottom Line box holds the 5 wording-engine bullets, in order', () => {
  const box = between(html(baseFixture()), '<section class="box bottom">', '</section>')
  const items = [...box.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(m => text(m[1]).trim())
  assert.equal(items.length, 5)
  assert.match(items[0], /^Weekly activity: 1 of 6 rostered students were active this week/)
  assert.match(items[4], /^Silent this week \(used previously\): Grade 11/)
})

test('overview table: template columns in order, a row per group with a roster, an All groups row, "—" when no answer', () => {
  const t = rows(between(html(baseFixture()), '<table class="ov">', '</table>'))
  assert.deepEqual(t[0], ['Group', 'Roster', 'Logged In', 'Active (This Wk)', 'Active (Prior Wk)', 'Answers (This Wk)', 'Answers (All Time)', 'Russian (Log / Wk)', 'Arabic (Log / Wk)', 'Last Answer'])
  assert.deepEqual(t.slice(1).map(r => r[0]), ['Grade 7', 'Grade 10 – not on either list', 'Grade 11', 'Grade 12', 'No grade set', 'All groups'])
  assert.deepEqual(t[1], ['Grade 7', '2', '2', '1', '1', '2', '3', '1 / 1', '1 / 0', '12 Dec'])
  assert.deepEqual(t[2], ['Grade 10 – not on either list', '1', '0', '0', '0', '0', '0', '0 / 0', '0 / 0', '—'])
  assert.deepEqual(t[6], ['All groups', '6', '3', '1', '1', '2', '4', '2 / 1', '1 / 0', '12 Dec'])
})

test('language comparison: Russian, Arabic, All; "n (pct)" for answered 1+ and active; MCQ accuracy', () => {
  const t = rows(between(html(baseFixture()), '<table class="lang">', '</table>'))
  assert.deepEqual(t[0], ['Metric (All Time Unless Stated)', 'Russian Translation', 'Arabic Translation', 'All Logged-In Students'])
  assert.deepEqual(t[1], ['Students who logged in', '2', '1', '3'])
  assert.deepEqual(t[2], ['Answered at least 1 question', '2 (100%)', '1 (100%)', '3 (100%)'])
  assert.deepEqual(t[3], ['Active this week (10 Dec 20:00 – 17 Dec 20:00)', '1 (50%)', '0 (0%)', '1 (33%)'])
  assert.deepEqual(t[6], ['Multiple-choice accuracy (all time)', '50%', '100%', '67%'])
})

test('depth table: a row per group with logins (not the groups with none) plus All groups', () => {
  const t = rows(between(html(baseFixture()), '<table class="depth">', '</table>'))
  assert.deepEqual(t[0], ['Group', '0 Answers', '1–10', '11–50', '51+', 'Most by One', 'MCQ Accuracy', 'Sessions'])
  assert.deepEqual(t.slice(1).map(r => r[0]), ['Grade 7', 'Grade 11', 'All groups'])
  assert.deepEqual(t[1], ['Grade 7', '0', '2', '0', '0', '2', '67%', '1'])
})

test('notes come after the depth table and before the first group page', () => {
  const h = html(baseFixture())
  assert.ok(h.indexOf('class="depth"') < h.indexOf('class="notes"'))
  assert.ok(h.indexOf('class="notes"') < h.indexOf('<section class="group"'))
  assert.equal(count(text(between(h, 'class="notes"', '</section>')), /default to Russian/g), 1)
})

// ---------------------------------------------------------------- group pages

test('a page for every group with logins and none for the others; the overview comes first', () => {
  const h = html(baseFixture())
  assert.deepEqual(sections(h), ['g7', 'g11'])
  assert.ok(!/id="g-(g12|g10_neither|none)"/.test(h))
  assert.ok(h.indexOf('class="ov"') < h.indexOf('<section class="group"'))
})

test('group page: title with the range, status line with the badge', () => {
  const h = html(baseFixture())
  const g7 = between(h, 'id="g-g7"', '</section>')
  assert.match(text(g7), /Grade 7 — Weekly Detail \(10 Dec 20:00 – 17 Dec 20:00\)/)
  assert.match(text(g7), /2 students on the roster\. Data as of 17 Dec 2026 \(Israel time\); real students only\./)
  assert.match(g7, /<span class="badge active">Active this week<\/span>/)
  assert.match(between(h, 'id="g-g11"', '</section>'), /<span class="badge quiet">Quiet<\/span>/)
})

test('six KPI cards in the template order with their sub-lines', () => {
  const g7 = between(html(baseFixture()), 'id="g-g7"', '</section>')
  const cards = [...g7.matchAll(/<div class="kpi">([\s\S]*?)<\/div>\s*(?=<div class="kpi">|<\/div>)/g)].map(m => text(m[1]).replace(/\s+/g, ' ').trim())
  assert.deepEqual(cards, [
    'On Roster 2 students',
    'Logged In 2 100% of roster',
    'Active This Week 1 50% of roster',
    'Answers This Week 2 prior wk: 1',
    'Answers All Time 3 since 5 Dec',
    'Last Answer 12 Dec Saturday',
  ])
})

test('weekly chart with the "current week so far" label and the caption naming the two windows', () => {
  const g7 = between(html(baseFixture()), 'id="g-g7"', '</section>')
  assert.match(g7, /<svg class="chart"/)
  assert.match(text(g7), /current week so far/)
  assert.match(text(g7), /rolling 7 days/)
  assert.equal(count(g7, /<rect class="bar/g), 5)
  assert.equal(count(g7, /<rect class="bar current"/g), 1)
})

test('group language table: Russian, Arabic, Total; shares of the week\'s answers', () => {
  const t = rows(between(between(html(baseFixture()), 'id="g-g7"', '</section>'), '<table class="glang">', '</table>'))
  assert.deepEqual(t[0], ['Translation Language', 'Logged In', 'Active This Week', 'Answers This Week', 'Share of Weekly Answers'])
  assert.deepEqual(t[1], ['Russian translation', '1', '1', '2', '100%'])
  assert.deepEqual(t[2], ['Arabic translation', '1', '0', '0', '0%'])
  assert.deepEqual(t[3], ['Total (Grade 7)', '2', '1', '2', '100%'])
})

test('top topics with English names and an "Other topics" row; key figures group vs all groups', () => {
  const answers = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].flatMap((t, i) => manyAnswers('s1', 7 - i, '2026-12-12T08:00:00Z', { topic: t }))
  const g7 = between(html(baseFixture({ answers })), 'id="g-g7"', '</section>')
  const topics = rows(between(g7, '<table class="topics">', '</table>'))
  assert.deepEqual(topics[0], ['Top Topics Practiced', 'Answers', 'Share'])
  assert.deepEqual(topics.slice(1).map(r => r[0]), ['A', 'B', 'C', 'D', 'E', 'Other topics'])
  assert.deepEqual(topics[6], ['Other topics', '3', '11%'])
  const key = rows(between(g7, '<table class="key">', '</table>'))
  assert.deepEqual(key[0], ['Key Figures', 'Grade 7', 'All Groups'])
  assert.deepEqual(key.slice(1).map(r => r[0]), ['Practice sessions started', 'Sessions completed*', 'Median session length', 'Median answers / active student', 'Multiple-choice accuracy'])
  assert.match(text(g7), /\*Completed = reached the timer and answered at least 3 questions\./)
})

test('"What Stands Out" shows the wording-engine bullets', () => {
  const g7 = between(html(baseFixture()), 'id="g-g7"', '</section>')
  const items = [...between(g7, 'class="stands"', '</ul>').matchAll(/<li>/g)]
  assert.ok(items.length >= 2)
  assert.match(text(g7), /Every rostered student has logged in\./)
})

// ---------------------------------------------------------------- edge cases

test('zero-activity week renders: no chart, nothing says NaN or undefined', () => {
  const h = html(baseFixture({ answers: [] }))
  assert.ok(!/NaN|undefined|Infinity|null/.test(text(h)))
  assert.ok(!/<svg class="chart"/.test(h))
  assert.match(text(h), /Logged in, not answering/)
  assert.ok(!/<table class="topics"/.test(h)) // no topics yet: no empty table
})

test('a group with a roster and zero logins is a row in the overview and nothing else', () => {
  const h = html(baseFixture())
  assert.match(overviewOf(h), /Grade 12/)
  assert.equal(count(h, /Grade 12/g) , count(overviewOf(h), /Grade 12/g))
})

test('Grade 12 gets its own page when someone has logged in', () => {
  const h = html(baseFixture({ students: [...baseFixture().students, student('s9', 'd@x.com', 'יב')], answers: [...baseFixture().answers, answer('s9', '2026-12-12T08:00:00Z')] }))
  assert.ok(sections(h).includes('g12'))
  assert.match(between(h, 'id="g-g12"', '</section>'), /Grade 12 — Weekly Detail/)
})

test('one logged-in student with no answers: the page renders with "Logged in, not answering"', () => {
  const h = html(baseFixture({ roster: [{ email: 'a@x.com', grade: 'ז' }], students: [student('s1', 'a@x.com', 'ז')], answers: [], sessions: [] }))
  assert.match(text(between(h, 'id="g-g7"', '</section>')), /Logged in, not answering\. 1 student logged in/)
})

test('empty Arabic group: its column shows zeros and "n/a", not NaN', () => {
  const h = html(baseFixture({ students: baseFixture().students.map(s => ({ ...s, translationLang: 'ru' as const })) }))
  const t = rows(between(h, '<table class="lang">', '</table>'))
  assert.equal(t[1][2], '0')
  assert.equal(t[6][2], 'n/a')
  assert.ok(!/NaN/.test(h))
})

test('no groups at all: headings and an All groups row of zeros, no group pages', () => {
  const h = html({ roster: [], students: [], sessions: [], answers: [], lists: new Map() })
  assert.deepEqual(sections(h), [])
  assert.deepEqual(rows(between(h, '<table class="ov">', '</table>')).slice(1), [['All groups', '0', '0', '0', '0', '0', '0', '0 / 0', '0 / 0', '—']])
  assert.ok(!/NaN|undefined/.test(text(h)))
})

test('a topic named <script> is escaped everywhere it is printed', () => {
  const h = html(baseFixture({ answers: [...manyAnswers('s1', 3, '2026-12-12T08:00:00Z', { topic: '<script>alert(1)</script>' })] }))
  assert.ok(!h.includes('<script>'))
  assert.ok(!/<script/i.test(h.replace(/<style>[\s\S]*?<\/style>/, '')))
  assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;')) // Latin topic text is shown, escaped
})

test('the empty Hebrew table renders without throwing and sets dir="rtl" lang="he"', () => {
  const h = html(baseFixture(), emptyStrings(en, { lang: 'he', dir: 'rtl' }))
  assert.match(h, /^<!doctype html><html lang="he" dir="rtl">/)
})

test('fontCss is injected into the style block when given', () => {
  const h = renderReport(computeReport(baseFixture(), NOW), en, { fontCss: '@font-face{font-family:X}' })
  assert.ok(h.includes('@font-face{font-family:X}'))
})
