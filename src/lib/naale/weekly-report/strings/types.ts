import type { GroupId } from '../groups'
import type { Daypart, Lang, Weekday } from '../compute'

export type Noun = 'student' | 'rosteredStudent' | 'loggedInStudent' | 'activeStudent' | 'answer' | 'multipleChoiceAnswer' | 'day'

/**
 * One shape every report language fills in (weekly-report R19, R20, R22). Sentence templates are functions so a language can
 * reorder words and use its own plural rules; the engine (../wording.ts) only supplies numbers, names and flags.
 * Numbers arrive formatted by `num`/`plural`; names arrive HTML-escaped. Templates may use <b>…</b>.
 */
export interface Strings {
  lang: 'en' | 'he'
  dir: 'ltr' | 'rtl'
  na: string // shown instead of a percentage with nothing to divide by
  months: string[] // 12 short names
  weekdays: Record<Weekday, { name: string; plural: string }> // "Sunday" / "Sundays" (as in "on Sundays")
  dayparts: Record<Daypart, string> // "afternoon hours (14:00–17:00)"
  groupName: Record<GroupId, string>
  translation: Record<Lang, string> // "Russian-translation"
  topics: Record<string, string> // raw database topic -> display name
  topicOther: string // for a topic with no entry and non-Latin text
  topicPassthrough: boolean // true when database topics are already in this language (Hebrew): unknown ones are shown as they are
  badge: { active: string; quiet: string }
  num: (n: number) => string
  L: Labels
  plural: (noun: Noun, n: number) => string // "1 student" / "5 students"
  s: {
    subtitle: (p: { asOf: string; thisRange: string; priorRange: string }) => string
    bottom: {
      weekly: (p: { active: string; rosterStudents: string; answers: string; whereOne: string; whereMany: { name: string; active: string }[]; priorActive: string; priorAnswers: string }) => string
      language: (p: { ruStudents: string; ruAnswers: string; arStudents: string; arAnswers: string; unknown: string }) => string
      languageNone: (p: { unknown: string }) => string
      leader: (p: { group: string; groupAnswers: string; totalAnswers: string; share: string; quiet: boolean; last: string }) => string
      leaderNone: string
      neverLoggedIn: (p: { items: { name: string; students: string }[] }) => string
      allLoggedIn: string
      silent: (p: { items: { name: string; last: string }[] }) => string
      noSilent: string
    }
    status: {
      active: (p: { active: string; rosterStudents: string; answers: string; last: string }) => string
      quiet: (p: { first: string; last: string; days: string }) => string
      notAnswering: (p: { students: string }) => string
    }
    stands: {
      neverLoggedIn: (p: { n: string; roster: string; share: string }) => string
      allLoggedIn: string
      loggedInNoAnswer: (p: { students: string }) => string
      singleStudent: (p: { answers: string; n: number }) => string // n lets a language word "the only answer"
      concentration: (p: { top: string; total: string; share: string; others: string; rest: string }) => string
      peak: (p: { dayShare: string; day: string; partShare: string; part: string }) => string // day/part are '' when that half does not apply
      accuracy: (p: { group: string; all: string }) => string
      fewMcq: (p: { n: string }) => string
      trend: (p: { thisActive: string; thisAnswers: string; priorActive: string; priorAnswers: string }) => string
      idle: string
    }
    notes: {
      language: string
      smallGroup: (p: { group: string; students: string }) => string
      definitions: string
      groups: string
    }
  }
}

/** Layout labels: headings, column names, KPI names, captions (weekly-report R12-R18). Added by the English layout ticket. */
export interface Labels {
  eyebrow: string
  title: (p: { range: string }) => string
  footer: (p: { range: string }) => string // printed in the PDF footer by the PDF renderer
  page: (p: { n: string; of: string }) => string
  /** Email texts (report email and alerts). A Hebrew text left empty is simply omitted from the email. */
  email: {
    body: (p: { range: string }) => string
    headline: { send: string; preflight: string }
    alertSubject: { send: string; preflight: string }
  }
  bottomLine: string
  overview: string
  overviewNote: string
  languageTitle: string
  depthTitle: string
  notesTitle: string
  allGroups: string
  dash: string // shown where there is no date
  cols: { group: string; roster: string; loggedIn: string; activeThis: string; activePrior: string; answersThis: string; answersAll: string; russian: string; arabic: string; lastAnswer: string }
  lang: { metric: string; ru: string; ar: string; all: string; loggedIn: string; answered: string; activeThis: (p: { range: string }) => string; answersThis: string; answersAll: string; mcq: string }
  depth: { zero: string; low: string; mid: string; high: string; mostByOne: string; mcq: string; sessions: string }
  group: {
    title: (p: { name: string; range: string }) => string
    subtitle: (p: { rosterStudents: string; asOf: string }) => string
    kpi: { onRoster: string; loggedIn: string; activeThis: string; answersThis: string; answersAll: string; lastAnswer: string }
    kpiSub: { students: (n: number) => string; ofRoster: (pct: string) => string; priorWeek: (n: string) => string; since: (date: string) => string }
    chartTitle: string
    chartCaption: string
    langTitle: (p: { name: string }) => string
    langRow: { ru: string; ar: string }
    langCols: { language: string; loggedIn: string; activeThis: string; answersThis: string; share: string }
    langTotal: (p: { name: string }) => string
    practiceTitle: string
    topicCols: { topic: string; answers: string; share: string }
    otherTopics: string
    keyCols: { figure: string; all: string }
    key: { sessions: string; completed: string; median: string; medianAnswers: string; mcq: string }
    minutes: (n: string) => string
    completedNote: string
    standsOut: string
  }
}
