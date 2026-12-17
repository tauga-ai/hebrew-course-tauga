import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import type { CollectedData } from '@/lib/naale/weekly-report/collect'
import { renderReport } from '@/lib/naale/weekly-report/layout/render'
import { footerHtml } from '@/lib/naale/weekly-report/pdf/render-pdf'
import { en } from '@/lib/naale/weekly-report/strings/en'
import { he } from '@/lib/naale/weekly-report/strings/he'
import type { Strings } from '@/lib/naale/weekly-report/strings/types'
import { NOW, baseFixture, student, answer, manyAnswers } from './helpers/weekly-report-fixture'

/** The English and Hebrew reports must hold the same data (R20): same tables, rows, cells and numbers. */

const roster13 = Array.from({ length: 13 }, (_, i) => ({ email: `g${i}@x.com`, grade: 'ז' }))
const richAnswers = [
  ...manyAnswers('s0', 30, '2026-12-13T12:00:00Z'), ...[1, 2, 3, 4].flatMap(i => manyAnswers(`s${i}`, 4, '2026-12-13T12:00:00Z')),
  ...manyAnswers('s1', 3, '2026-12-05T12:00:00Z', { topic: 'תיקון משפטים' }),
]
/** The real database topics are Hebrew; the shared fixtures use English names, so map them (the English file shows the table's English names). */
const hebrewTopics = (d: CollectedData): CollectedData => ({ ...d, answers: d.answers.map(a => ({ ...a, topic: a.topic === 'Grammar' ? 'תיקון משפטים' : a.topic === 'Vocab' ? 'השלמת משפטים' : a.topic })) })
const raw: Record<string, CollectedData> = {
  'a normal week': baseFixture(),
  'zero activity': baseFixture({ answers: [], sessions: [] }),
  'rich: concentration, peak day, accuracy, topics': baseFixture({ roster: roster13, students: Array.from({ length: 6 }, (_, i) => student(`s${i}`, `g${i}@x.com`, 'ז', i === 1 ? 'ar' : 'ru')), answers: richAnswers }),
  'Grade 12 and a one-student group': baseFixture({ students: [...baseFixture().students, student('s9', 'd@x.com', 'יב')], answers: [...baseFixture().answers, answer('s9', '2026-12-12T08:00:00Z')] }),
  'no groups at all': { roster: [], students: [], sessions: [], answers: [], lists: new Map() },
}

const scenarios = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, hebrewTopics(v)]))
const render = (data: CollectedData, s: Strings) => renderReport(computeReport(data, NOW), s)
const visible = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
/** Digits only, after taking the group names out (English "Grade 7" has a digit, Hebrew "כיתה ז׳" has a letter). */
const digits = (t: string, s: Strings) => {
  // Also taken out: the one label that writes a number as a digit in English ("at least 1 question") and as a word in Hebrew ("שאלה אחת").
  let x = t.split(s.L.lang.answered).join(' ')
  for (const name of Object.values(s.groupName).sort((a, b) => b.length - a.length)) x = x.split(name).join(' ')
  return x.match(/\d+(?:[,.:]\d+)*/g) ?? []
}
const grab = (h: string, re: RegExp) => [...h.matchAll(re)].map(m => m[0])
const tablesOf = (h: string) => grab(h, /<table class="\w+"[\s\S]*?<\/table>/g)
const rowsOf = (t: string) => grab(t, /<tr[ >][\s\S]*?<\/tr>/g)
const cellsOf = (r: string) => grab(r, /<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g)
const sentencesOf = (h: string) => [
  ...grab(h, /<section class="box bottom">[\s\S]*?<\/section>/g).flatMap(b => grab(b, /<li>[\s\S]*?<\/li>/g)),
  ...grab(h, /<p class="status">[\s\S]*?<\/p>/g),
  ...grab(h, /<ul class="stands">[\s\S]*?<\/ul>/g).flatMap(b => grab(b, /<li>[\s\S]*?<\/li>/g)),
]

for (const [name, data] of Object.entries(scenarios)) {
  const E = render(data, en)
  const H = render(data, he)

  test(`[${name}] same tables, in the same order, with the same rows and cells`, () => {
    const te = tablesOf(E), th = tablesOf(H)
    assert.deepEqual(th.map(t => t.match(/class="(\w+)"/)![1]), te.map(t => t.match(/class="(\w+)"/)![1]))
    th.forEach((t, i) => {
      assert.deepEqual(rowsOf(t).map(r => cellsOf(r).length), rowsOf(te[i]).map(r => cellsOf(r).length))
    })
  })

  test(`[${name}] every table cell holds the same digits in both languages`, () => {
    const te = tablesOf(E), th = tablesOf(H)
    th.forEach((t, i) => {
      const eRows = rowsOf(te[i]), hRows = rowsOf(t)
      hRows.forEach((r, j) => assert.deepEqual(cellsOf(r).map(c => digits(visible(c), he)), cellsOf(eRows[j]).map(c => digits(visible(c), en)), `${t.match(/class="(\w+)"/)![1]} row ${j}`))
    })
  })

  test(`[${name}] the sentences hold the same numbers (their order may differ in Hebrew)`, () => {
    const se = sentencesOf(E), sh = sentencesOf(H)
    assert.equal(sh.length, se.length)
    sh.forEach((s, i) => assert.deepEqual([...digits(visible(s), he)].sort(), [...digits(visible(se[i]), en)].sort(), visible(se[i])))
  })

  test(`[${name}] same sections in the same order: header, bottom line, notes, one page per group with logins`, () => {
    const sections = (h: string) => grab(h, /<section class="[^"]+"( id="[^"]+")?|<header>|<h1>/g).map(s => s.replace(/<h1>/, 'h1'))
    assert.deepEqual(sections(H), sections(E))
    assert.equal(grab(H, /<li>/g).length, grab(E, /<li>/g).length)
  })

  test(`[${name}] the Hebrew file is Hebrew: rtl, lang="he", the chart stays ltr, and no English words are left over`, () => {
    assert.match(H, /^<!doctype html><html lang="he" dir="rtl">/)
    if (H.includes('<svg')) assert.match(H, /<svg class="chart"[^>]*direction="ltr"/)
    const english = visible(H).match(/[A-Za-z]{3,}/g) ?? []
    assert.deepEqual(english, [])
  })
}

test('dates: the Hebrew file has the same day numbers as the English one, with Hebrew month names', () => {
  const E = visible(render(baseFixture(), en)), H = visible(render(baseFixture(), he))
  assert.ok(E.includes('10 Dec 20:00 – 17 Dec 20:00'))
  assert.ok(H.includes('10 דצמ׳ 20:00 – 17 דצמ׳ 20:00'))
})

test('the Hebrew PDF footer is Hebrew and keeps the page placeholders', () => {
  const f = footerHtml(he, '10 דצמ׳ 20:00 – 17 דצמ׳ 20:00')
  assert.match(f, /dir="rtl"/)
  assert.match(f, /עמוד <span class="pageNumber"><\/span> מתוך <span class="totalPages"><\/span>/) // "Page N of M"
})

test('the Hebrew email body is Noam\'s wording (approved 17 Dec), with dates only and full month names', async () => {
  const { EMAIL_HEBREW_APPROVED, emailDates } = await import('@/lib/naale/weekly-report/strings/he')
  assert.equal(EMAIL_HEBREW_APPROVED, true)
  assert.equal(emailDates('2026-12-10', '2026-12-17'), '10 בדצמבר עד 17 בדצמבר') // "10 December to 17 December"
  assert.equal(emailDates('2026-12-31', '2027-01-07'), '31 בדצמבר עד 7 בינואר')
  assert.equal(he.L.email.body({ range: '10 בדצמבר עד 17 בדצמבר' }), 'מצורף דוח השימוש השבועי באפליקציית נעלה עבור התאריכים 10 בדצמבר עד 17 בדצמבר.')
})

test('Log / Wk cells follow the reading direction: Hebrew is an RTL isolate (reads 3 / 20), English stays LTR (reads 20 / 3)', () => {
  const cells = (h: string) => [...h.matchAll(/<bdi dir="(rtl|ltr)">(\d+ \/ \d+)<\/bdi>/g)].map(m => [m[1], m[2]])
  const heCells = cells(render(baseFixture(), he))
  const enCells = cells(render(baseFixture(), en))
  assert.ok(heCells.length > 0 && heCells.every(([dir]) => dir === 'rtl'))
  assert.ok(enCells.length > 0 && enCells.every(([dir]) => dir === 'ltr'))
  assert.deepEqual(heCells.map(c => c[1]), enCells.map(c => c[1])) // same numbers, same source order; only the direction differs
})
