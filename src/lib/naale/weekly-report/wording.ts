import type { Daypart, GroupReport, ReportData, Weekday } from './compute'
import { israelDate } from './time'
import type { GroupId } from './groups'
import type { Noun, Strings } from './strings/types'

/**
 * Facts -> sentences (weekly-report R13, R17-R19). Pure. Every sentence comes from a template in the language's string table
 * (./strings), so a new language is a table and not a code change. Dynamic text that is not ours is escaped; sentences carry <b>…</b>.
 */

export const esc = (t: string): string => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const pct = (s: Strings, n: number, d: number): string => (d > 0 ? `${Math.round((100 * n) / d)}%` : s.na)
export const plural = (s: Strings, noun: Noun, n: number): string => s.plural(noun, n)
/** "2026-09-15" -> "15 Sep", from the table's month names (Intl says "Sept"). */
export const dateShort = (s: Strings, iso: string): string => `${Number(iso.slice(8))} ${s.months[Number(iso.slice(5, 7)) - 1]}`
export const topicLabel = (s: Strings, raw: string): string =>
  s.topics[raw] ?? (s.topicPassthrough || /^[\x00-\x7F]*$/.test(raw) ? raw : s.topicOther)

/** Same numbers as the old script (usage-stats.ts / make_group_pdf.py). */
export const THRESHOLDS = { concentration: 0.4, peak: 0.5, minAnswers: 20, minMcq: 20, maxStandsOut: 5 } as const

const WHEN = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
/** "17 Dec 20:00" (or "17 Dec 2026 20:00") in Israel time, with the table's month names. */
function when(s: Strings, d: Date, withYear = false): string {
  const p = Object.fromEntries(WHEN.formatToParts(d).map(x => [x.type, x.value]))
  return `${Number(p.day)} ${s.months[Number(p.month) - 1]}${withYear ? ` ${p.year}` : ''} ${p.hour}:${p.minute}`
}

const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) // YYYY-MM-DD, UTC midnight

export const rangeText = (d: ReportData, s: Strings): string => `${when(s, d.windows.thisStart)} – ${when(s, d.asOf)}`

/** Dates only ("10 Dec – 17 Dec"): the titles carry no times; the exact 20:00 end is in the subtitle text (Noam, 17 Dec). */
export const titleRange = (d: ReportData, s: Strings): string =>
  `${dateShort(s, israelDate(d.windows.thisStart))} – ${dateShort(s, israelDate(d.asOf))}`

export function subtitle(d: ReportData, s: Strings): string {
  return s.s.subtitle({
    asOf: when(s, d.asOf, true),
    thisRange: rangeText(d, s),
    priorRange: `${when(s, d.windows.priorStart)} – ${when(s, d.windows.thisStart)}`,
  })
}

export function bottomLine(d: ReportData, s: Strings): string[] {
  const t = s.s.bottom
  const name = (id: GroupId) => s.groupName[id]
  const byId = (id: GroupId) => d.groups.find(g => g.id === id)!
  const a = d.all
  const act = d.groups.filter(g => g.all.activeThis > 0)
  const unknownN = Math.max(0, d.rosterTotal - a.loggedIn)
  const unknown = unknownN > 0 ? plural(s, 'rosteredStudent', unknownN) : ''
  const { ru, ar } = d.languages
  const out: string[] = []

  out.push(t.weekly({
    active: s.num(a.activeThis),
    rosterStudents: plural(s, 'rosteredStudent', d.rosterTotal),
    answers: a.activeThis > 0 ? plural(s, 'answer', a.answersThis) : '',
    whereOne: act.length === 1 ? name(act[0].id) : '',
    whereMany: act.length > 1 ? act.map(g => ({ name: name(g.id), active: s.num(g.all.activeThis) })) : [],
    priorActive: plural(s, 'activeStudent', a.activePrior),
    priorAnswers: a.activePrior > 0 ? plural(s, 'answer', a.answersPrior) : '',
  }))

  out.push(a.activeThis > 0
    ? t.language({
        ruStudents: plural(s, 'student', ru.activeThis), ruAnswers: plural(s, 'answer', ru.answersThis),
        arStudents: plural(s, 'student', ar.activeThis), arAnswers: plural(s, 'answer', ar.answersThis), unknown,
      })
    : t.languageNone({ unknown }))

  const lead = d.facts.leaderAllTime && byId(d.facts.leaderAllTime)
  out.push(lead
    ? t.leader({
        group: name(lead.id), groupAnswers: s.num(lead.all.answersAll), totalAnswers: s.num(a.answersAll),
        share: pct(s, lead.all.answersAll, a.answersAll), quiet: lead.all.activeThis === 0, last: dateShort(s, lead.all.lastAnswer!),
      })
    : t.leaderNone)

  out.push(d.facts.neverLoggedIn.length
    ? t.neverLoggedIn({ items: d.facts.neverLoggedIn.map(id => ({ name: name(id), students: plural(s, 'student', byId(id).roster) })) })
    : t.allLoggedIn)

  out.push(d.facts.silent.length
    ? t.silent({ items: d.facts.silent.map(id => ({ name: name(id), last: dateShort(s, byId(id).all.lastAnswer!) })) })
    : t.noSilent)

  return out
}

export interface StatusLine { badge: 'active' | 'quiet'; badgeLabel: string; text: string }

export function statusLine(g: GroupReport, d: ReportData, s: Strings): StatusLine {
  const a = g.all
  const t = s.s.status
  if (a.activeThis > 0) {
    return { badge: 'active', badgeLabel: s.badge.active, text: t.active({ active: s.num(a.activeThis), rosterStudents: plural(s, 'student', g.roster), answers: plural(s, 'answer', a.answersThis), last: dateShort(s, a.lastAnswer!) }) }
  }
  const text = a.answersAll > 0
    ? t.quiet({ first: dateShort(s, a.firstAnswer!), last: dateShort(s, a.lastAnswer!), days: plural(s, 'day', daysBetween(a.lastAnswer!, israelDate(d.asOf))) })
    : t.notAnswering({ students: plural(s, 'student', a.loggedIn) })
  return { badge: 'quiet', badgeLabel: s.badge.quiet, text }
}

/** The most common key and its count; ties go to the first in `order`. */
function peak<K extends string>(counts: Record<K, number>, order: readonly K[]): { key: K; n: number } {
  const key = order.reduce((m, k) => (counts[k] > counts[m] ? k : m), order[0])
  return { key, n: counts[key] }
}
const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAYPARTS: Daypart[] = ['night', 'morning', 'afternoon', 'evening', 'late']

/** Up to 5, in this priority: never logged in, logged in but never answered, concentration, peak day / time, MCQ accuracy vs all groups, this week vs prior week. */
export function standsOut(g: GroupReport, d: ReportData, s: Strings): string[] {
  const a = g.all
  const t = s.s.stands
  const n = a.answersAll
  const out: string[] = []

  const neverIn = Math.max(0, g.roster - a.loggedIn)
  out.push(neverIn > 0 ? t.neverLoggedIn({ n: s.num(neverIn), roster: s.num(g.roster), share: pct(s, neverIn, g.roster) }) : t.allLoggedIn)

  if (a.loggedIn > a.answeredEver) out.push(t.loggedInNoAnswer({ students: plural(s, 'student', a.loggedIn - a.answeredEver) }))

  if (a.answeredEver === 1) out.push(t.singleStudent({ answers: s.num(n), n }))
  else if (a.answeredEver >= 3 && n > 0 && a.maxOneStudent / n >= THRESHOLDS.concentration) {
    out.push(t.concentration({
      top: s.num(a.maxOneStudent), total: s.num(n), share: pct(s, a.maxOneStudent, n),
      others: plural(s, 'activeStudent', a.answeredEver - 1), rest: s.num(n - a.maxOneStudent),
    }))
  }

  if (n >= THRESHOLDS.minAnswers) {
    const day = peak(a.weekdayCounts, WEEKDAYS)
    const part = peak(a.daypartCounts, DAYPARTS)
    const dayOk = day.n / n >= THRESHOLDS.peak
    const partOk = part.n / n >= THRESHOLDS.peak
    if (dayOk || partOk) {
      out.push(t.peak({
        dayShare: dayOk ? pct(s, day.n, n) : '', day: dayOk ? s.weekdays[day.key].plural : '',
        partShare: partOk ? pct(s, part.n, n) : '', part: partOk ? s.dayparts[part.key] : '',
      }))
    }
  }

  if (a.mcqAll >= THRESHOLDS.minMcq) out.push(t.accuracy({ group: pct(s, a.mcqCorrectAll, a.mcqAll), all: pct(s, d.all.mcqCorrectAll, d.all.mcqAll) }))
  else if (a.mcqAll > 0) out.push(t.fewMcq({ n: plural(s, 'multipleChoiceAnswer', a.mcqAll) }))

  if (a.activeThis > 0 || a.activePrior > 0) {
    out.push(t.trend({
      thisActive: plural(s, 'activeStudent', a.activeThis), thisAnswers: plural(s, 'answer', a.answersThis),
      priorActive: plural(s, 'activeStudent', a.activePrior), priorAnswers: plural(s, 'answer', a.answersPrior),
    }))
  } else if (n > 0) out.push(t.idle)

  return out.slice(0, THRESHOLDS.maxStandsOut)
}

export function notes(d: ReportData, s: Strings): string[] {
  const t = s.s.notes
  const small = d.languages.ru.loggedIn < d.languages.ar.loggedIn ? 'ru' : 'ar' // ties: Arabic, the group the spec calls small
  return [
    t.language,
    t.smallGroup({ group: s.translation[small], students: plural(s, 'loggedInStudent', d.languages[small].loggedIn) }),
    t.definitions,
    t.groups,
  ]
}

export interface Wording {
  range: string
  titleRange: string
  subtitle: string
  bottomLine: string[]
  /** Only groups with at least one logged-in student get a detail page (R18). */
  groups: Partial<Record<GroupId, StatusLine & { standsOut: string[] }>>
  notes: string[]
}

export function buildWording(d: ReportData, s: Strings): Wording {
  return {
    range: rangeText(d, s),
    titleRange: titleRange(d, s),
    subtitle: subtitle(d, s),
    bottomLine: bottomLine(d, s),
    groups: Object.fromEntries(d.groups.filter(g => g.hasLogins).map(g => [g.id, { ...statusLine(g, d, s), standsOut: standsOut(g, d, s) }])),
    notes: notes(d, s),
  }
}
