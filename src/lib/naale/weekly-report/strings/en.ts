import { GROUP_NAME_EN } from '../groups'
import type { Noun, Strings } from './types'

const NOUN: Record<Noun, [string, string]> = {
  student: ['student', 'students'],
  rosteredStudent: ['rostered student', 'rostered students'],
  loggedInStudent: ['logged-in student', 'logged-in students'],
  activeStudent: ['active student', 'active students'],
  answer: ['answer', 'answers'],
  multipleChoiceAnswer: ['multiple-choice answer', 'multiple-choice answers'],
  day: ['day', 'days'],
}
const num = (n: number) => n.toLocaleString('en-US')
const list = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const paren = (s: string) => (s ? ` (${s})` : '')

/** English wording; follows Noam's template (see .claude/ai-docs/tickets/naale-weekly-report/report-wording/template-text.txt). */
export const en: Strings = {
  lang: 'en',
  dir: 'ltr',
  na: 'n/a',
  months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  weekdays: {
    Sun: { name: 'Sunday', plural: 'Sundays' }, Mon: { name: 'Monday', plural: 'Mondays' }, Tue: { name: 'Tuesday', plural: 'Tuesdays' },
    Wed: { name: 'Wednesday', plural: 'Wednesdays' }, Thu: { name: 'Thursday', plural: 'Thursdays' }, Fri: { name: 'Friday', plural: 'Fridays' },
    Sat: { name: 'Saturday', plural: 'Saturdays' },
  },
  dayparts: {
    night: 'night hours (before 08:00)',
    morning: 'school-morning hours (08:00–14:00)',
    afternoon: 'afternoon hours (14:00–17:00)',
    evening: 'evening hours (17:00–21:00)',
    late: 'late hours (after 21:00)',
  },
  groupName: GROUP_NAME_EN,
  translation: { ru: 'Russian-translation', ar: 'Arabic-translation' },
  topics: {
    'נרדפות והופכיות': 'Synonyms / antonyms', // synonyms and antonyms
    'תיאור תמונה בקול': 'Picture description (voice)',
    'תיקון משפטים': 'Sentence correction',
    'השלמת משפטים': 'Sentence completion',
    'ווטסאפ והודעות': 'WhatsApp / messages',
    'הבנת הנקרא': 'Reading comprehension',
    'סיפור בהמשכים': 'Serial story',
    'סיכום טקסט קצר': 'Short text summary',
    'הבנת הנשמע': 'Listening comprehension',
  },
  topicOther: 'Other',
  topicPassthrough: false,
  badge: { active: 'Active this week', quiet: 'Quiet' },
  num,
  L: {
    eyebrow: 'NAALE APP • AUTOMATED WEEKLY SUMMARY',
    title: p => `Weekly Usage Report: ${p.range}`,
    footer: p => `Naale App — Weekly Usage Report (${p.range})`,
    page: p => `Page ${p.n} of ${p.of}`,
    email: {
      body: p => `Attached is the Naale App weekly usage report for ${p.range} (Israel time): one PDF in English and one in Hebrew.`,
      headline: {
        send: "This week's Naale usage report did not go out.",
        preflight: "The 19:00 check of this week's Naale usage report failed, so the 20:00 send may not happen. Please look into it before 20:00.",
      },
      alertSubject: { send: 'Naale weekly report did not go out', preflight: 'Naale weekly report: 19:00 check failed' },
    },
    bottomLine: 'Bottom Line',
    overview: 'Overview by Group (This Week & Language Split)',
    overviewNote: 'Active = answered at least 1 question (multiple choice, open, debate, or role-play). "Log / Wk" = logged-in students / active this week per translation language.',
    languageTitle: 'Language Comparison Summary (Russian vs. Arabic Translation)',
    depthTitle: 'Depth: Questions Answered per Logged-In Student (All Time)',
    notesTitle: 'Notes & Definitions',
    allGroups: 'All groups',
    dash: '—',
    cols: {
      group: 'Group', roster: 'Roster', loggedIn: 'Logged In', activeThis: 'Active (This Wk)', activePrior: 'Active (Prior Wk)',
      answersThis: 'Answers (This Wk)', answersAll: 'Answers (All Time)', russian: 'Russian (Log / Wk)', arabic: 'Arabic (Log / Wk)', lastAnswer: 'Last Answer',
    },
    lang: {
      metric: 'Metric (All Time Unless Stated)', ru: 'Russian Translation', ar: 'Arabic Translation', all: 'All Logged-In Students',
      loggedIn: 'Students who logged in', answered: 'Answered at least 1 question', activeThis: p => `Active this week (${p.range})`,
      answersThis: 'Answers this week', answersAll: 'Answers all time', mcq: 'Multiple-choice accuracy (all time)',
    },
    depth: { zero: '0 Answers', low: '1–10', mid: '11–50', high: '51+', mostByOne: 'Most by One', mcq: 'MCQ Accuracy', sessions: 'Sessions' },
    group: {
      title: p => `${p.name} — Weekly Detail (${p.range})`,
      subtitle: p => `${p.rosterStudents} on the roster. Data as of ${p.asOf} (Israel time); real students only.`,
      kpi: { onRoster: 'On Roster', loggedIn: 'Logged In', activeThis: 'Active This Week', answersThis: 'Answers This Week', answersAll: 'Answers All Time', lastAnswer: 'Last Answer' },
      kpiSub: {
        students: n => (n === 1 ? 'student' : 'students'),
        ofRoster: pct => `${pct} of roster`,
        priorWeek: n => `prior wk: ${n}`,
        since: date => `since ${date}`,
      },
      chartTitle: 'Answers per Week',
      chartCaption:
        'Weeks start on Sunday. The number under each bar is the students who answered that week. The lighter bar is the current week so far. ' +
        'The cards above use the rolling 7 days up to the report time, so the last bar and "Answers This Week" are different windows.',
      langTitle: p => `Language Breakdown in ${p.name}`,
      langRow: { ru: 'Russian translation', ar: 'Arabic translation' },
      langCols: { language: 'Translation Language', loggedIn: 'Logged In', activeThis: 'Active This Week', answersThis: 'Answers This Week', share: 'Share of Weekly Answers' },
      langTotal: p => `Total (${p.name})`,
      practiceTitle: 'What They Practice & Key Figures (All Time)',
      topicCols: { topic: 'Top Topics Practiced', answers: 'Answers', share: 'Share' },
      otherTopics: 'Other topics',
      keyCols: { figure: 'Key Figures', all: 'All Groups' },
      key: { sessions: 'Practice sessions started', completed: 'Sessions completed*', median: 'Median session length', medianAnswers: 'Median answers / active student', mcq: 'Multiple-choice accuracy' },
      minutes: n => `${n} min`,
      completedNote: '*Completed = reached the timer and answered at least 3 questions.',
      standsOut: 'What Stands Out',
    },
  },
  plural: (noun, n) => `${num(n)} ${NOUN[noun][n === 1 ? 0 : 1]}`,
  s: {
    subtitle: p =>
      `Data as of ${p.asOf} (Israel time). Real students only; test accounts excluded. This week = ${p.thisRange}; Prior week = ${p.priorRange}. ` +
      `Groups are grade levels; language split reflects each logged-in student's profile translation setting (Russian / Arabic).`,
    bottom: {
      weekly: p =>
        `<b>Weekly activity:</b> <b>${p.active} of ${p.rosterStudents}</b> were active this week${paren(p.answers)}` +
        (p.whereOne ? `, all in ${p.whereOne}` : p.whereMany.length ? `: ${list(p.whereMany.map(g => `${g.name} (${g.active})`))}` : '') +
        `, compared to ${p.priorActive}${p.priorAnswers ? ` (${p.priorAnswers})` : ''} in the prior week.`,
      language: p =>
        `<b>Language split this week:</b> Among active students, ${p.ruStudents} using Russian translation submitted ${p.ruAnswers} and ` +
        `${p.arStudents} using Arabic translation submitted ${p.arAnswers}.` +
        (p.unknown ? ` (${p.unknown} have never logged in, so their language is unknown.)` : ''),
      languageNone: p =>
        `<b>Language split this week:</b> No students were active, so there is no split to show.` +
        (p.unknown ? ` (${p.unknown} have never logged in, so their language is unknown.)` : ''),
      leader: p =>
        `<b>All-time leader:</b> ${p.group} accounts for ${p.groupAnswers} of the app's ${p.totalAnswers} all-time answers (${p.share})` +
        (p.quiet ? `, but has had no activity since ${p.last}.` : `; its last answer was ${p.last}.`),
      leaderNone: `<b>All-time leader:</b> No answers have been recorded yet.`,
      neverLoggedIn: p => `<b>Never logged in:</b> ${list(p.items.map(i => `${i.name} (${i.students})`))}.`,
      allLoggedIn: `<b>Never logged in:</b> None. Every group has at least one student who has logged in.`,
      silent: p => `<b>Silent this week (used previously):</b> ${list(p.items.map(i => `${i.name} (last answer ${i.last})`))}.`,
      noSilent: `<b>Silent this week (used previously):</b> None. No group that has used the app went quiet.`,
    },
    status: {
      active: p => `<b>Active now.</b> ${p.active} of ${p.rosterStudents} answered this week (${p.answers}); last answer ${p.last}.`,
      quiet: p => `<b>Quiet.</b> Used ${p.first === p.last ? `on ${p.last}` : `between ${p.first} and ${p.last}`}; no answers this week (last answer ${p.days} ago).`,
      notAnswering: p => `<b>Logged in, not answering.</b> ${p.students} logged in but no one has answered a question yet.`,
    },
    stands: {
      neverLoggedIn: p => `<b>${p.n} of ${p.roster}</b> students (${p.share}) have never logged in.`,
      allLoggedIn: `Every rostered student has logged in.`,
      loggedInNoAnswer: p => `${p.students} logged in but never answered a question.`,
      singleStudent: p => (p.n === 1 ? `The only answer comes from a single student.` : `All ${p.answers} answers come from a single student.`),
      concentration: p =>
        `<b>One student made ${p.top} of the group's ${p.total} answers (${p.share})</b>; the other ${p.others} made ${p.rest} between them.`,
      peak: p => {
        const day = p.day ? `${p.dayShare} of all answers came on ${p.day}` : ''
        const part = p.part ? `${p.partShare} ${p.day ? 'occurred' : 'of all answers occurred'} during ${p.part}` : ''
        return `${day}${day && part ? ', and ' : ''}${part}.`
      },
      accuracy: p => `Multiple-choice accuracy is ${p.group} compared to ${p.all} across all groups.`,
      fewMcq: p => `Only ${p.n} so far, too few to read an accuracy from.`,
      trend: p => `This week: ${p.thisActive}, ${p.thisAnswers}. Prior week: ${p.priorActive}, ${p.priorAnswers}.`,
      idle: `No answers in the last 14 days.`,
    },
    notes: {
      language:
        `<b>Translation language:</b> Reflects the hold-to-translate language set in each student's profile (Hebrew to Russian or Hebrew to Arabic). ` +
        `New accounts default to Russian, and language is only recorded for students who have logged in.`,
      smallGroup: p =>
        `<b>Small-group caution:</b> Because the ${p.group} group is small (${p.students}), a single student's activity can shift percentages substantially.`,
      definitions:
        `<b>Active vs. Logged in:</b> Active = answered at least 1 question (multiple choice, open, debate or role-play). ` +
        `Logged in = opened the app (has a student record). Test and internal accounts are excluded.`,
      groups:
        `<b>Groups:</b> Grades 7, 8, 9, 11 and 12 are one group each. Grade 10 follows the two student lists we were given (AI-app list and Naale list). ` +
        `"Not on either list" = a Grade 10 student on the roster who is on neither list; "No grade set" = a roster student whose grade is blank.`,
    },
  },
}
