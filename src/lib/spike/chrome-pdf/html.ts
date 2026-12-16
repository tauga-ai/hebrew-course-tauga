// THROWAWAY (chrome-spike). Never merged. Fixture numbers are the sample figures from Noam's template, not live data.
import { HEEBO_CSS } from './font.generated'

export type Lang = 'en' | 'he'

// Hebrew strings are spike samples only, NOT approved wording:
// דוח שימוש שבועי = "Weekly usage report", קבוצה = "Group", רשומים = "Roster", התחברו = "Logged in",
// פעילים השבוע = "Active this week", תשובות השבוע = "Answers this week", כיתה ז׳ / כיתה ח׳ = "Grade 7" / "Grade 8",
// השבוע הנוכחי עד כה = "current week so far", עמוד שני: בדיקת מספור = "Page two: pagination check".
const T = {
  en: { dir: 'ltr', locale: 'en-GB', title: 'Weekly Usage Report', group: 'Group', roster: 'Roster', logged: 'Logged in',
        active: 'Active this week', answers: 'Answers this week', g7: 'Grade 7', g8: 'Grade 8', so_far: 'current week so far', p2: 'Page two: pagination check' },
  he: { dir: 'rtl', locale: 'he-IL', title: 'דוח שימוש שבועי', group: 'קבוצה', roster: 'רשומים', logged: 'התחברו',
        active: 'פעילים השבוע', answers: 'תשובות השבוע', g7: 'כיתה ז׳', g8: 'כיתה ח׳', so_far: 'השבוע הנוכחי עד כה', p2: 'עמוד שני: בדיקת מספור' },
} as const

// [group key, roster, logged in, active, answers, russian log, russian wk, arabic log, arabic wk]
const ROWS = [
  ['g7', 13, 5, 5, 89, 3, 3, 2, 2],
  ['g8', 28, 21, 0, 0, 19, 0, 2, 0],
] as const

function chart(lang: Lang): string {
  const bars = [4, 12, 30, 22, 9, 40]
  const max = Math.max(...bars)
  // direction="ltr": the chart's time axis stays oldest-left in both languages (ticket decision, Noam confirms later)
  return `<svg width="360" height="120" viewBox="0 0 360 120" direction="ltr">` +
    bars.map((v, i) => `<rect x="${10 + i * 56}" y="${100 - (v / max) * 80}" width="40" height="${(v / max) * 80}" fill="${i === bars.length - 1 ? '#9db4d3' : '#1f3a5f'}"/>` +
      `<text x="${30 + i * 56}" y="${96 - (v / max) * 80}" font-size="10" text-anchor="middle">${v}</text>`).join('') +
    `</svg><div class="muted">${T[lang].so_far}</div>`
}

export function pageHtml(lang: Lang): string {
  const t = T[lang]
  const date = new Intl.DateTimeFormat(t.locale, { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date('2026-12-13T12:00:00Z'))
  const rows = ROWS.map(r =>
    `<tr><td>${t[r[0]]}</td><td class="n">${r[1]}</td><td class="n">${r[2]}</td><td class="n">${r[3]}</td><td class="n">${r[4]}</td>` +
    `<td class="n"><bdi>${r[5]} / ${r[6]}</bdi></td><td class="n"><bdi>${r[7]} / ${r[8]}</bdi></td>` +
    `<td class="n"><bdi>${Math.round((r[2] / r[1]) * 100)}%</bdi></td></tr>`).join('')
  return `<!doctype html><html lang="${lang}" dir="${t.dir}"><head><meta charset="utf-8"><style>
${HEEBO_CSS}
@page { size: A4; margin: 16mm 14mm 20mm; }
body { font-family: 'Heebo', sans-serif; font-size: 11pt; color: #222; }
h1 { color: #1f3a5f; font-size: 20pt; margin: 0 0 4mm; }
table { border-collapse: collapse; width: 100%; }
th { background: #1f3a5f; color: #fff; font-weight: 700; padding: 6px 8px; text-align: start; }
td { padding: 6px 8px; border-bottom: 1px solid #e3e8ef; text-align: start; }
td.n { font-variant-numeric: tabular-nums; }
.muted { color: #6b7480; font-size: 9pt; }
.page2 { break-before: page; }
</style></head><body>
<h1>${t.title}</h1><p class="muted">${date}</p>
<table><thead><tr><th>${t.group}</th><th>${t.roster}</th><th>${t.logged}</th><th>${t.active}</th><th>${t.answers}</th><th>RU</th><th>AR</th><th>%</th></tr></thead><tbody>${rows}</tbody></table>
<p>${chart(lang)}</p>
<div class="page2"><h1>${t.p2}</h1><p class="muted">${date}</p></div>
</body></html>`
}
