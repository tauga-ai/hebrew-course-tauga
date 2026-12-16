import type { WeekPoint } from '../compute'
import { dateShort } from '../wording'
import type { Strings } from '../strings/types'

/** Smallest round step (1, 2 or 5 x 10^n) that puts at most 5 gridlines under the max (same idea as the old script's nice_step). */
function niceStep(max: number): number {
  const raw = Math.max(max, 4) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const f = raw / mag
  return mag * (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10)
}

const r1 = (n: number): string => String(Math.round(n * 10) / 10)

/**
 * Answers per week as an inline SVG bar chart: answers above each bar, active students and the week's start date under it,
 * the current week lighter (weekly-report R18, decision 2). '' when there are no weeks. direction="ltr": oldest week left in both languages.
 */
export function weeklyChartSvg(points: WeekPoint[], s: Strings): string {
  if (!points.length) return ''
  const W = 680, H = 156, pad = { l: 30, r: 6, t: 14, b: 34 }
  const plotH = H - pad.t - pad.b
  const max = Math.max(0, ...points.map(p => p.answers))
  const step = niceStep(max)
  const top = Math.max(step, Math.ceil(max / step) * step)
  const slot = (W - pad.l - pad.r) / points.length
  const bw = Math.min(26, slot * 0.6)
  const y = (v: number) => pad.t + plotH * (1 - v / top)

  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}" direction="ltr" role="img">`
  for (let v = 0; v <= top; v += step) {
    out += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${r1(y(v))}" y2="${r1(y(v))}"/>`
    out += `<text class="axis" x="${pad.l - 4}" y="${r1(y(v) + 3)}" text-anchor="end">${v}</text>`
  }
  points.forEach((p, i) => {
    const cx = pad.l + slot * i + slot / 2
    const h = plotH * (p.answers / top)
    out += `<rect class="bar${p.current ? ' current' : ''}" x="${r1(cx - bw / 2)}" y="${r1(y(p.answers))}" width="${r1(bw)}" height="${r1(h)}" rx="2"/>`
    if (p.answers > 0) out += `<text class="val" x="${r1(cx)}" y="${r1(y(p.answers) - 3)}" text-anchor="middle">${p.answers}</text>`
    out += `<text class="act" x="${r1(cx)}" y="${H - pad.b + 11}" text-anchor="middle">${p.active}</text>`
    out += `<text class="wk" x="${r1(cx)}" y="${H - pad.b + 22}" text-anchor="middle">${dateShort(s, p.weekStart)}</text>`
  })
  return out + '</svg>'
}
