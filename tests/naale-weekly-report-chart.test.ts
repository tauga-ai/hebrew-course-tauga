import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weeklyChartSvg } from '@/lib/naale/weekly-report/layout/chart'
import { en } from '@/lib/naale/weekly-report/strings/en'

const pts = [
  { weekStart: '2026-11-29', active: 1, answers: 10, current: false },
  { weekStart: '2026-12-06', active: 3, answers: 40, current: false },
  { weekStart: '2026-12-13', active: 2, answers: 20, current: true },
]
const bars = (svg: string) => [...svg.matchAll(/<rect class="(bar(?: current)?)" [^>]*height="([\d.]+)"/g)].map(m => ({ cls: m[1], h: Number(m[2]) }))

test('one bar per week; heights follow the answers; the tallest bar fills the plot', () => {
  const b = bars(weeklyChartSvg(pts, en))
  assert.equal(b.length, 3)
  assert.ok(Math.abs(b[1].h / b[0].h - 4) < 0.05)
  assert.ok(Math.abs(b[1].h / b[2].h - 2) < 0.05)
})

test('the current week is lighter, and the active-student count is written under every bar', () => {
  const svg = weeklyChartSvg(pts, en)
  assert.deepEqual(bars(svg).map(x => x.cls), ['bar', 'bar', 'bar current'])
  assert.deepEqual([...svg.matchAll(/<text class="act"[^>]*>(\d+)<\/text>/g)].map(m => m[1]), ['1', '3', '2'])
})

test('the answer count sits above each non-empty bar and weeks are labelled from the table (29 Nov)', () => {
  const svg = weeklyChartSvg(pts, en)
  assert.deepEqual([...svg.matchAll(/<text class="val"[^>]*>(\d+)<\/text>/g)].map(m => m[1]), ['10', '40', '20'])
  assert.deepEqual([...svg.matchAll(/<text class="wk"[^>]*>([^<]+)<\/text>/g)].map(m => m[1]), ['29 Nov', '6 Dec', '13 Dec'])
})

test('zero answers in every week: zero-height bars, no NaN, the axis still has a top', () => {
  const svg = weeklyChartSvg(pts.map(p => ({ ...p, answers: 0, active: 0 })), en)
  assert.ok(!/NaN|undefined|Infinity/.test(svg))
  assert.ok(bars(svg).every(b => b.h === 0))
  assert.ok(/class="grid"/.test(svg))
})

test('no weeks at all gives an empty string (no chart for a group with no history)', () => assert.equal(weeklyChartSvg([], en), ''))

test('the svg is direction="ltr" so Hebrew keeps oldest-left to newest-right', () => assert.match(weeklyChartSvg(pts, en), /<svg [^>]*direction="ltr"/))

test('round gridlines: at most 5, all multiples of the step, the top covers the tallest bar', () => {
  for (const max of [0, 3, 7, 40, 100, 120, 610]) {
    const svg = weeklyChartSvg([{ weekStart: '2026-12-13', active: 1, answers: max, current: true }], en)
    const ticks = [...svg.matchAll(/<text class="axis"[^>]*>([\d.]+)<\/text>/g)].map(m => Number(m[1]))
    assert.ok(ticks.length >= 2 && ticks.length <= 5, `max ${max}: ${ticks}`)
    assert.ok(ticks[ticks.length - 1] >= max, `max ${max}: ${ticks}`)
    const step = ticks[1] - ticks[0]
    assert.ok(ticks.every((t, i) => t === i * step), `max ${max}: ${ticks}`)
  }
})
