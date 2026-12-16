import { GROUP_ORDER, GROUP_NAME_EN, resolveGroup, type GroupId } from './groups'
import { reportWindows, inWindow, israelDate, israelHour, sundayWeekStart, chartWeeks } from './time'
import type { CollectedData, AnswerRow, SessionRow } from './collect'

/** Pure: turns the collected rows into every number in the weekly report (weekly-report R6, R9-R11, R13-R16, R18, R28). No database, no clock but `now`. */

export type Lang = 'ru' | 'ar'
export type Weekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'

/** The same numbers for any subset of students: a group, a language, a group x language, or everyone. */
export interface Summary {
  loggedIn: number
  answeredEver: number
  activeThis: number
  activePrior: number
  answersThis: number
  answersPrior: number
  answersAll: number
  lastAnswer: string | null // Israel date YYYY-MM-DD
  firstAnswer: string | null
  weekdayCounts: Record<Weekday, number> // all-time answers by Israel weekday
  daypartCounts: Record<Daypart, number> // all-time answers by Israel time of day
  mcqAll: number
  mcqCorrectAll: number
  mcqAccuracy: number | null
  depth: { none: number; low: number; mid: number; high: number } // 0 / 1-10 / 11-50 / 51+ answers per logged-in student, all time
  maxOneStudent: number
  sessionsAll: number
  sessionsThis: number
  completedAll: number
  completedRate: number | null
  medianSessionMin: number | null
  medianAnswersPerAnswering: number | null
  topics: { topic: string; count: number; share: number }[] // top 5, all time, share of answersAll
  topicsOther: number // answers in topics beyond the top 5
}

export interface WeekPoint { weekStart: string; active: number; answers: number; current: boolean }

export interface GroupReport {
  id: GroupId
  name: string
  roster: number
  all: Summary
  byLang: Record<Lang, Summary>
  weekly: WeekPoint[]
  hasLogins: boolean // gets a detail page (R18)
  quiet: boolean // logged in, nobody answered this week
}

export type Daypart = 'night' | 'morning' | 'afternoon' | 'evening' | 'late'

export interface Facts {
  neverLoggedIn: GroupId[]
  silent: GroupId[] // had answers before, none this week (the template's "used previously")
  topGroup: GroupId | null // most answers this week
  leaderAllTime: GroupId | null // most answers ever
  concentration: { group: GroupId; share: number } | null
  peakWeekday: string | null // 'Sun'..'Sat', Israel time, this week's answers
  peakDaypart: Daypart | null
}

export interface ReportData {
  asOf: Date
  windows: { range: string; weekKey: string; thisStart: Date; priorStart: Date }
  rosterTotal: number
  all: Summary
  groups: GroupReport[]
  languages: { ru: Summary; ar: Summary; combined: Summary }
  allWeekly: WeekPoint[]
  facts: Facts
}

const ratio = (n: number, d: number): number | null => (d > 0 ? n / d : null)

// Same pick as the old script (usage-stats.ts): the element at floor(n/2) of the sorted list.
function median(a: number[]): number | null {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

const KIND_TOPIC: Record<AnswerRow['kind'], string> = { mcq: 'mcq', open: 'open', debate: 'Debate', roleplay: 'Role-play' }

interface Ctx { thisStart: Date; priorStart: Date; now: Date }

function summarize(ids: ReadonlySet<string>, answers: AnswerRow[], sessions: SessionRow[], c: Ctx): Summary {
  const aa = answers.filter(a => ids.has(a.student_id))
  const ss = sessions.filter(s => ids.has(s.student_id))
  const per = new Map<string, number>()
  for (const a of aa) per.set(a.student_id, (per.get(a.student_id) ?? 0) + 1)
  const thisW = aa.filter(a => inWindow(a.answered_at, c.thisStart, c.now))
  const priorW = aa.filter(a => inWindow(a.answered_at, c.priorStart, c.thisStart))
  const mcq = aa.filter(a => a.kind === 'mcq')
  const mcqCorrectAll = mcq.filter(a => a.is_correct).length

  const depth = { none: 0, low: 0, mid: 0, high: 0 }
  for (const id of ids) {
    const n = per.get(id) ?? 0
    depth[n === 0 ? 'none' : n <= 10 ? 'low' : n <= 50 ? 'mid' : 'high']++
  }

  const topicCount = new Map<string, number>()
  for (const a of aa) {
    const t = a.topic ?? KIND_TOPIC[a.kind]
    topicCount.set(t, (topicCount.get(t) ?? 0) + 1)
  }
  const topics = [...topicCount]
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 5)
    .map(([topic, count]) => ({ topic, count, share: count / aa.length }))

  const minutes = ss
    .filter(s => s.ended_at)
    .map(s => (new Date(s.ended_at!).getTime() - new Date(s.started_at).getTime()) / 6e4)
    .filter(m => m > 0 && m < 60)
  const med = median(minutes)
  const lastAt = aa.reduce<string | null>((m, a) => (m === null || a.answered_at > m ? a.answered_at : m), null)
  const firstAt = aa.reduce<string | null>((m, a) => (m === null || a.answered_at < m ? a.answered_at : m), null)
  const weekdayCounts = Object.fromEntries(WEEKDAY_ORDER.map(d => [d, 0])) as Record<Weekday, number>
  const daypartCounts = Object.fromEntries(DAYPARTS.map(d => [d, 0])) as Record<Daypart, number>
  for (const a of aa) {
    const at = new Date(a.answered_at)
    weekdayCounts[WEEKDAY.format(at) as Weekday]++
    daypartCounts[daypart(israelHour(at))]++
  }
  const completedAll = ss.filter(s => s.completed).length

  return {
    loggedIn: ids.size,
    answeredEver: per.size,
    activeThis: new Set(thisW.map(a => a.student_id)).size,
    activePrior: new Set(priorW.map(a => a.student_id)).size,
    answersThis: thisW.length,
    answersPrior: priorW.length,
    answersAll: aa.length,
    lastAnswer: lastAt ? israelDate(lastAt) : null,
    firstAnswer: firstAt ? israelDate(firstAt) : null,
    weekdayCounts,
    daypartCounts,
    mcqAll: mcq.length,
    mcqCorrectAll,
    mcqAccuracy: ratio(mcqCorrectAll, mcq.length),
    depth,
    maxOneStudent: Math.max(0, ...per.values()),
    sessionsAll: ss.length,
    sessionsThis: ss.filter(s => inWindow(s.started_at, c.thisStart, c.now)).length,
    completedAll,
    completedRate: ratio(completedAll, ss.length),
    medianSessionMin: med === null ? null : Math.round(med * 10) / 10,
    medianAnswersPerAnswering: median([...per.values()]),
    topics,
    topicsOther: aa.length - topics.reduce((t, x) => t + x.count, 0),
  }
}

const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' })
const WEEKDAY_ORDER: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAYPARTS: Daypart[] = ['night', 'morning', 'afternoon', 'evening', 'late']
const daypart = (h: number): Daypart => (h < 8 ? 'night' : h < 14 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'late')

/** The most common value; ties go to the first in `order`. */
function peak<T extends string>(values: T[], order: readonly T[]): T | null {
  if (!values.length) return null
  const n = new Map<T, number>()
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1)
  return [...order].filter(v => n.has(v)).sort((a, b) => n.get(b)! - n.get(a)!)[0]
}

export function computeReport(data: CollectedData, now: Date): ReportData {
  const w = reportWindows(now)
  // One consistent row set: anything at or after `now` is ignored everywhere.
  const answers = data.answers.filter(a => new Date(a.answered_at) < now)
  const sessions = data.sessions.filter(s => new Date(s.started_at) < now)
  const ctx: Ctx = { thisStart: w.thisStart, priorStart: w.priorStart, now }

  const rosterGrade = new Map(data.roster.map(r => [r.email.toLowerCase(), r.grade]))
  const studentGroup = new Map(
    data.students.map(s => [s.id, resolveGroup(s.email, rosterGrade.get(s.email.toLowerCase()) ?? s.grade, data.lists)]),
  )
  const studentLang = new Map(data.students.map(s => [s.id, (s.translationLang === 'ar' ? 'ar' : 'ru') as Lang]))
  const rosterCount = new Map<GroupId, number>()
  for (const r of data.roster) {
    const g = resolveGroup(r.email, r.grade, data.lists)
    rosterCount.set(g, (rosterCount.get(g) ?? 0) + 1)
  }

  const idsWhere = (f: (id: string) => boolean) => new Set(data.students.map(s => s.id).filter(f))

  // Chart: every group shares one x-axis (first answer ever -> this week). Week of each answer computed once.
  const weekOf = new Map(answers.map(a => [a, sundayWeekStart(a.answered_at)]))
  const firstAnswer = answers.reduce<string | null>((m, a) => (m === null || a.answered_at < m ? a.answered_at : m), null)
  const weeks = chartWeeks(firstAnswer, now)
  const currentWeek = sundayWeekStart(now)
  const series = (ids: ReadonlySet<string>): WeekPoint[] =>
    weeks.map(weekStart => {
      const xs = answers.filter(a => ids.has(a.student_id) && weekOf.get(a) === weekStart)
      return { weekStart, active: new Set(xs.map(a => a.student_id)).size, answers: xs.length, current: weekStart === currentWeek }
    })

  const present = new Set<GroupId>([...rosterCount.keys(), ...studentGroup.values()])
  const groups: GroupReport[] = GROUP_ORDER.filter(id => present.has(id)).map(id => {
    const ids = idsWhere(s => studentGroup.get(s) === id)
    const all = summarize(ids, answers, sessions, ctx)
    return {
      id,
      name: GROUP_NAME_EN[id],
      roster: rosterCount.get(id) ?? 0,
      all,
      byLang: {
        ru: summarize(idsWhere(s => ids.has(s) && studentLang.get(s) === 'ru'), answers, sessions, ctx),
        ar: summarize(idsWhere(s => ids.has(s) && studentLang.get(s) === 'ar'), answers, sessions, ctx),
      },
      weekly: series(ids),
      hasLogins: all.loggedIn > 0,
      quiet: all.loggedIn > 0 && all.activeThis === 0,
    }
  })

  const everyone = idsWhere(() => true)

  // Facts for the wording.
  const thisAnswers = answers.filter(a => inWindow(a.answered_at, w.thisStart, now))
  const top = groups.reduce<GroupReport | null>((m, g) => (g.all.answersThis > (m?.all.answersThis ?? 0) ? g : m), null)
  let concentration: Facts['concentration'] = null
  if (top) {
    const per = new Map<string, number>()
    for (const a of thisAnswers) if (studentGroup.get(a.student_id) === top.id) per.set(a.student_id, (per.get(a.student_id) ?? 0) + 1)
    concentration = { group: top.id, share: Math.max(...per.values()) / top.all.answersThis }
  }
  const facts: Facts = {
    neverLoggedIn: groups.filter(g => g.roster > 0 && g.all.loggedIn === 0).map(g => g.id),
    silent: groups.filter(g => g.all.answersAll > 0 && g.all.activeThis === 0).map(g => g.id),
    topGroup: top?.id ?? null,
    leaderAllTime: groups.reduce<GroupReport | null>((m, g) => (g.all.answersAll > (m?.all.answersAll ?? 0) ? g : m), null)?.id ?? null,
    concentration,
    peakWeekday: peak(thisAnswers.map(a => WEEKDAY.format(new Date(a.answered_at))), WEEKDAY_ORDER),
    peakDaypart: peak(thisAnswers.map(a => daypart(israelHour(new Date(a.answered_at)))), DAYPARTS),
  }

  return {
    asOf: now,
    windows: { range: w.range, weekKey: w.weekKey, thisStart: w.thisStart, priorStart: w.priorStart },
    rosterTotal: data.roster.length,
    all: summarize(everyone, answers, sessions, ctx),
    groups,
    languages: {
      ru: summarize(idsWhere(s => studentLang.get(s) === 'ru'), answers, sessions, ctx),
      ar: summarize(idsWhere(s => studentLang.get(s) === 'ar'), answers, sessions, ctx),
      combined: summarize(everyone, answers, sessions, ctx),
    },
    allWeekly: series(everyone),
    facts,
  }
}

/** Reconcile checks (R10, R27). Returns human-readable failures; [] means the numbers are consistent. */
export function verify(d: ReportData): string[] {
  const fails: string[] = []
  const eq = (label: string, got: number, want: number) => {
    if (got !== want) fails.push(`${label}: adds up to ${got}, expected ${want}`)
  }
  const sum = (f: (g: GroupReport) => number) => d.groups.reduce((t, g) => t + f(g), 0)

  eq('roster (groups)', sum(g => g.roster), d.rosterTotal)
  const keys = ['loggedIn', 'activeThis', 'activePrior', 'answersThis', 'answersPrior', 'answersAll', 'sessionsAll', 'mcqAll'] as const
  for (const k of keys) {
    eq(`${k} (groups)`, sum(g => g.all[k]), d.all[k])
    eq(`${k} (languages)`, d.languages.ru[k] + d.languages.ar[k], d.all[k])
    eq(`${k} (group x language)`, sum(g => g.byLang.ru[k] + g.byLang.ar[k]), d.all[k])
    eq(`${k} (combined row)`, d.languages.combined[k], d.all[k])
  }
  eq('depth buckets', d.all.depth.none + d.all.depth.low + d.all.depth.mid + d.all.depth.high, d.all.loggedIn)
  if (d.all.answeredEver > d.all.loggedIn) fails.push('answered ever is larger than logged in')
  if (d.all.activeThis > d.all.answeredEver) fails.push('active this week is larger than answered ever')
  return fails
}
