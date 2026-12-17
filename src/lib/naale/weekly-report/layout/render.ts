import type { GroupReport, ReportData, Summary, Weekday } from '../compute'
import { israelDate } from '../time'
import { buildWording, dateShort, esc, pct, plural, topicLabel, type Wording } from '../wording'
import type { Strings } from '../strings/types'
import { weeklyChartSvg } from './chart'
import { PRINT_CSS } from './css'

/**
 * The whole report as one HTML document (weekly-report R12-R18): the overview, then one page per group with at least one
 * logged-in student. Pure. Every number is from ReportData and every word from the string table or the wording engine.
 */

export interface RenderOptions {
  /** @font-face css to embed. The PDF renderer passes Heebo; without it the system sans is used. */
  fontCss?: string
}

const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const weekdayOf = (iso: string): Weekday => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]

// <bdi> keeps mixed numbers ("3 / 3", "38%") in order inside right-to-left text.
const bdi = (x: string | number) => `<bdi>${x}</bdi>`
const th = (cells: string[]) => `<thead><tr>${cells.map((c, i) => `<th${i ? ' class="n"' : ''}>${c}</th>`).join('')}</tr></thead>`
const tr = (cells: (string | number)[], cls = '') => `<tr${cls ? ` class="${cls}"` : ''}>${cells.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`
const dateLong = (s: Strings, iso: string) => `${dateShort(s, iso)} ${iso.slice(0, 4)}`

const dateOrDash = (s: Strings, iso: string | null) => (iso ? bdi(dateShort(s, iso)) : s.L.dash)
const boldIf = (text: string, n: number) => (n > 0 ? `<b>${text}</b>` : text) // the template bolds this week's non-zero numbers
const nOfPct = (s: Strings, n: number, of: number) => bdi(`${s.num(n)} (${pct(s, n, of)})`)

export function renderReport(d: ReportData, s: Strings, opts: RenderOptions = {}): string {
  const w = buildWording(d, s)
  return `<!doctype html><html lang="${s.lang}" dir="${s.dir}"><head><meta charset="utf-8"><title>${esc(s.L.title({ range: w.titleRange }))}</title>
<style>${opts.fontCss ?? ''}${PRINT_CSS}</style></head><body>
${overview(d, s, w)}
${d.groups.filter(g => g.hasLogins).map(g => groupPage(g, d, s, w)).join('\n')}
</body></html>`
}

function overview(d: ReportData, s: Strings, w: Wording): string {
  const L = s.L
  // "logged in / active" follows the header's reading order: in Hebrew the first number sits on the right, so it reads 3 / 20 (Idan, 17 Dec)
  const logWk = (x: Summary) => `<bdi dir="${s.dir}">${s.num(x.loggedIn)} / ${s.num(x.activeThis)}</bdi>`

  const ovRows = d.groups.map(g => tr([
    s.groupName[g.id], s.num(g.roster), s.num(g.all.loggedIn), boldIf(s.num(g.all.activeThis), g.all.activeThis), s.num(g.all.activePrior), boldIf(s.num(g.all.answersThis), g.all.answersThis),
    s.num(g.all.answersAll), logWk(g.byLang.ru), logWk(g.byLang.ar), dateOrDash(s, g.all.lastAnswer),
  ]))
  const a = d.all
  const ovTotal = tr([
    L.allGroups, s.num(d.rosterTotal), s.num(a.loggedIn), s.num(a.activeThis), s.num(a.activePrior), s.num(a.answersThis),
    s.num(a.answersAll), logWk(d.languages.ru), logWk(d.languages.ar), dateOrDash(s, a.lastAnswer),
  ], 'total')

  const { ru, ar, combined } = d.languages
  const langRow = (label: string, f: (x: Summary) => string) => tr([label, f(ru), f(ar), f(combined)])
  const langRows = [
    langRow(L.lang.loggedIn, x => s.num(x.loggedIn)),
    langRow(L.lang.answered, x => nOfPct(s, x.answeredEver, x.loggedIn)),
    langRow(L.lang.activeThis({ range: w.range }), x => nOfPct(s, x.activeThis, x.loggedIn)),
    langRow(L.lang.answersThis, x => s.num(x.answersThis)),
    langRow(L.lang.answersAll, x => s.num(x.answersAll)),
    langRow(L.lang.mcq, x => bdi(pct(s, x.mcqCorrectAll, x.mcqAll))),
  ]

  const depthRow = (label: string, g: Summary, cls = '') =>
    tr([label, s.num(g.depth.none), s.num(g.depth.low), s.num(g.depth.mid), s.num(g.depth.high), s.num(g.maxOneStudent), bdi(pct(s, g.mcqCorrectAll, g.mcqAll)), s.num(g.sessionsAll)], cls)
  const depthRows = [
    ...d.groups.filter(g => g.hasLogins).map(g => depthRow(s.groupName[g.id], g.all)),
    depthRow(L.allGroups, d.all, 'total'),
  ]

  return `<header>
<div class="eyebrow">${L.eyebrow}</div>
<h1>${esc(L.title({ range: w.titleRange }))}</h1>
<p class="sub">${w.subtitle}</p>
</header>
<section class="box bottom">
<h2>${L.bottomLine}</h2>
<ul>${w.bottomLine.map(x => `<li>${x}</li>`).join('')}</ul>
</section>
<h2>${L.overview}</h2>
<table class="ov">${th([L.cols.group, L.cols.roster, L.cols.loggedIn, L.cols.activeThis, L.cols.activePrior, L.cols.answersThis, L.cols.answersAll, L.cols.russian, L.cols.arabic, L.cols.lastAnswer])}<tbody>${ovRows.join('')}${ovTotal}</tbody></table>
<p class="foot">${L.overviewNote}</p>
<h2>${L.languageTitle}</h2>
<table class="lang">${th([L.lang.metric, L.lang.ru, L.lang.ar, L.lang.all])}<tbody>${langRows.join('')}</tbody></table>
<h2>${L.depthTitle}</h2>
<table class="depth">${th([L.cols.group, L.depth.zero, L.depth.low, L.depth.mid, L.depth.high, L.depth.mostByOne, L.depth.mcq, L.depth.sessions])}<tbody>${depthRows.join('')}</tbody></table>
<section class="notes">
<h2>${L.notesTitle}</h2>
<ul>${w.notes.map(x => `<li>${x}</li>`).join('')}</ul>
</section>`
}

function groupPage(g: GroupReport, d: ReportData, s: Strings, w: Wording): string {
  const L = s.L.group
  const a = g.all
  const name = s.groupName[g.id]
  const st = w.groups[g.id]!
  const kpi = (label: string, value: string, sub: string) => `<div class="kpi"><div class="l">${label}</div><div class="v">${value}</div><div class="s">${sub}</div></div>`

  const kpis = [
    kpi(L.kpi.onRoster, s.num(g.roster), L.kpiSub.students(g.roster)),
    kpi(L.kpi.loggedIn, s.num(a.loggedIn), bdi(L.kpiSub.ofRoster(pct(s, a.loggedIn, g.roster)))),
    kpi(L.kpi.activeThis, s.num(a.activeThis), bdi(L.kpiSub.ofRoster(pct(s, a.activeThis, g.roster)))),
    kpi(L.kpi.answersThis, s.num(a.answersThis), bdi(L.kpiSub.priorWeek(s.num(a.answersPrior)))),
    kpi(L.kpi.answersAll, s.num(a.answersAll), a.firstAnswer ? bdi(L.kpiSub.since(dateShort(s, a.firstAnswer))) : ''),
    kpi(L.kpi.lastAnswer, dateOrDash(s, a.lastAnswer), a.lastAnswer ? s.weekdays[weekdayOf(a.lastAnswer)].name : ''),
  ].join('')

  const share = (x: Summary) => bdi(pct(s, x.answersThis, a.answersThis))
  const langRow = (label: string, x: Summary) => tr([label, s.num(x.loggedIn), s.num(x.activeThis), s.num(x.answersThis), share(x)])
  const langTable = `<table class="glang">${th([L.langCols.language, L.langCols.loggedIn, L.langCols.activeThis, L.langCols.answersThis, L.langCols.share])}<tbody>${
    langRow(L.langRow.ru, g.byLang.ru)}${langRow(L.langRow.ar, g.byLang.ar)}${langRow(L.langTotal({ name }), a).replace('<tr>', '<tr class="total">')}</tbody></table>`

  const topicRows = a.topics.map(t => tr([esc(topicLabel(s, t.topic)), s.num(t.count), bdi(pct(s, t.count, a.answersAll))]))
  if (a.topicsOther > 0) topicRows.push(tr([L.otherTopics, s.num(a.topicsOther), bdi(pct(s, a.topicsOther, a.answersAll))]))
  const topics = !topicRows.length ? '' : `<table class="topics">${th([L.topicCols.topic, L.topicCols.answers, L.topicCols.share])}<tbody>${topicRows.join('')}</tbody></table>`

  const all = d.all
  const med = (x: Summary) => (x.medianSessionMin === null ? s.na : L.minutes(s.num(Math.round(x.medianSessionMin))))
  const medAns = (x: Summary) => (x.medianAnswersPerAnswering === null ? s.na : s.num(x.medianAnswersPerAnswering))
  const keyRow = (label: string, f: (x: Summary) => string) => tr([label, bdi(f(a)), bdi(f(all))])
  const key = `<table class="key">${th([L.keyCols.figure, name, L.keyCols.all])}<tbody>${[
    keyRow(L.key.sessions, x => s.num(x.sessionsAll)),
    keyRow(L.key.completed, x => pct(s, x.completedAll, x.sessionsAll)),
    keyRow(L.key.median, med),
    keyRow(L.key.medianAnswers, medAns),
    keyRow(L.key.mcq, x => pct(s, x.mcqCorrectAll, x.mcqAll)),
  ].join('')}</tbody></table>`

  const chart = weeklyChartSvg(g.weekly, s)
  return `<section class="group" id="g-${g.id}">
<h1>${esc(L.title({ name, range: w.titleRange }))}</h1>
<p class="sub">${L.subtitle({ rosterStudents: plural(s, 'student', g.roster), asOf: bdi(dateLong(s, israelDate(d.asOf))) })}</p>
<p class="status"><span class="badge ${st.badge}">${st.badgeLabel}</span> ${st.text}</p>
<div class="kpis">${kpis}</div>
${chart ? `<h2>${L.chartTitle}</h2>${chart}<p class="foot">${L.chartCaption}</p>` : ''}
<h2>${L.langTitle({ name })}</h2>
${langTable}
<h2>${L.practiceTitle}</h2>
<div class="two">${topics}${key}</div>
<p class="foot">${L.completedNote}</p>
<h2>${L.standsOut}</h2>
<ul class="stands">${st.standsOut.map(x => `<li>${x}</li>`).join('')}</ul>
</section>`
}
