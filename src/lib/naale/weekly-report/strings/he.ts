import { GROUP_NAME_HE } from '../groups'
import type { Noun, Strings } from './types'

/**
 * Hebrew wording (weekly-report R20-R22). DRAFT: Noam approves every text before the first live send (R21).
 * Sentences avoid Hebrew grammar traps: numbers are always digits ("1 תלמיד", never "תלמיד אחד"), templates use forms that need no
 * prefix glued to a group name or a number, and verbs that would have to agree with a count are avoided ("התחברו: 3 תלמידים").
 */

const NOUN: Record<Noun, [string, string]> = {
  student: ['תלמיד', 'תלמידים'],
  rosteredStudent: ['תלמיד רשום', 'תלמידים רשומים'],
  loggedInStudent: ['תלמיד שהתחבר', 'תלמידים שהתחברו'],
  activeStudent: ['תלמיד פעיל', 'תלמידים פעילים'],
  answer: ['תשובה', 'תשובות'],
  multipleChoiceAnswer: ['תשובה אמריקאית', 'תשובות אמריקאיות'],
  day: ['יום', 'ימים'],
}
const num = (n: number) => n.toLocaleString('en-US') // same digits and separators as English (parity)
const paren = (s: string) => (s ? ` (${s})` : '')

/** "A", "A וB", "A, B וC": "ו" glues to a Hebrew word, "ו-" goes before a digit or Latin letter. */
export function hebrewList(xs: string[]): string {
  if (xs.length < 2) return xs.join('')
  const last = xs[xs.length - 1]
  return `${xs.slice(0, -1).join(', ')} ${/^[֐-׿]/.test(last) ? 'ו' : 'ו-'}${last}`
}

/** Switch for the Hebrew email body and alert lines. Approved by Noam (17 Dec); his wording is the email body. */
export const EMAIL_HEBREW_APPROVED = true

const MONTHS_LONG = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
const dayInMonth = (iso: string) => `${Number(iso.slice(8))} ב${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]}`
/** "10 בדצמבר עד 17 בדצמבר" from two YYYY-MM-DD dates: dates only, full month names, as Noam wrote it. */
export const emailDates = (from: string, to: string): string => `${dayInMonth(from)} עד ${dayInMonth(to)}`

/** Subject dates: "10 בדצמבר עד 17 בדצמבר 2026"; both years are shown when the week crosses New Year. */
export const subjectDates = (from: string, to: string): string =>
  from.slice(0, 4) === to.slice(0, 4) ? `${emailDates(from, to)} ${to.slice(0, 4)}` : `${dayInMonth(from)} ${from.slice(0, 4)} עד ${dayInMonth(to)} ${to.slice(0, 4)}`

export const EMAIL_HE_DRAFT: Strings['L']['email'] = {
  body: p => `מצורף דוח השימוש השבועי באפליקציית נעלה עבור התאריכים ${p.range}.`, // "Attached is the weekly usage report in the Naale app for the dates 10 December to 17 December." (Noam's wording; p.range comes from emailDates)
  headline: {
    send: 'הדוח השבועי של נעלה לא נשלח השבוע.', // "This week's Naale report was not sent."
    preflight: 'הבדיקה של 19:00 לדוח השבועי נכשלה, ולכן ייתכן שהשליחה של 20:00 לא תתבצע. יש לטפל בכך לפני 20:00.', // "The 19:00 check failed, so the 20:00 send may not happen. Please deal with it before 20:00."
  },
  alertSubject: { send: 'הדוח השבועי של נעלה לא נשלח', preflight: 'בדיקת 19:00 של דוח נעלה נכשלה' },
}
const EMAIL_OFF: Strings['L']['email'] = { body: () => '', headline: { send: '', preflight: '' }, alertSubject: { send: '', preflight: '' } }

export const he: Strings = {
  lang: 'he',
  dir: 'rtl',
  na: 'אין נתון', // "no data" (n/a)
  months: ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'],
  weekdays: {
    Sun: { name: 'יום ראשון', plural: 'ימי ראשון' }, Mon: { name: 'יום שני', plural: 'ימי שני' }, Tue: { name: 'יום שלישי', plural: 'ימי שלישי' },
    Wed: { name: 'יום רביעי', plural: 'ימי רביעי' }, Thu: { name: 'יום חמישי', plural: 'ימי חמישי' }, Fri: { name: 'יום שישי', plural: 'ימי שישי' },
    Sat: { name: 'יום שבת', plural: 'ימי שבת' },
  },
  dayparts: { // <bdi> keeps a time range such as 14:00–17:00 in reading order inside right-to-left text
    night: 'שעות הלילה (לפני <bdi>08:00</bdi>)', // "night hours (before 08:00)"
    morning: 'שעות הבוקר (<bdi>08:00–14:00</bdi>)', // "school-morning hours"
    afternoon: 'שעות אחר הצהריים (<bdi>14:00–17:00</bdi>)', // "afternoon hours"
    evening: 'שעות הערב (<bdi>17:00–21:00</bdi>)', // "evening hours"
    late: 'שעות מאוחרות (אחרי <bdi>21:00</bdi>)', // "late hours (after 21:00)"
  },
  groupName: GROUP_NAME_HE,
  translation: { ru: 'תרגום לרוסית', ar: 'תרגום לערבית' }, // "Russian translation / Arabic translation"
  topics: { // the database topics are already Hebrew, so the nine known ones map to themselves; the rest are the kind labels the engine falls back to
    'נרדפות והופכיות': 'נרדפות והופכיות', 'תיאור תמונה בקול': 'תיאור תמונה בקול', 'תיקון משפטים': 'תיקון משפטים',
    'השלמת משפטים': 'השלמת משפטים', 'ווטסאפ והודעות': 'ווטסאפ והודעות', 'הבנת הנקרא': 'הבנת הנקרא',
    'סיפור בהמשכים': 'סיפור בהמשכים', 'סיכום טקסט קצר': 'סיכום טקסט קצר', 'הבנת הנשמע': 'הבנת הנשמע',
    mcq: 'שאלות אמריקאיות', open: 'שאלות פתוחות', Debate: 'דיבייט', 'Role-play': 'משחק תפקידים', // "multiple choice / open / debate / role-play"
  },
  topicOther: 'אחר',
  topicPassthrough: true,
  badge: { active: 'פעילה השבוע', quiet: 'שקטה' }, // "Active this week / Quiet"
  num,
  L: {
    eyebrow: 'נעלה • סיכום שבועי אוטומטי', // "Naale • automated weekly summary"
    title: p => `דוח שימוש שבועי: ${p.range}`, // "Weekly usage report: …"
    footer: p => `נעלה — דוח שימוש שבועי (${p.range})`,
    page: p => `עמוד ${p.n} מתוך ${p.of}`, // "Page N of M"
    email: EMAIL_HEBREW_APPROVED ? EMAIL_HE_DRAFT : EMAIL_OFF,
    bottomLine: 'השורה התחתונה', // "The bottom line"
    overview: 'סקירה לפי קבוצה (השבוע ופילוח לפי שפה)', // "Overview by group (this week and language split)"
    overviewNote: 'פעיל = ענה על שאלה אחת לפחות (בחירה מרובה, פתוחה, דיבייט או משחק תפקידים). "התחברו / השבוע" = תלמידים שהתחברו / פעילים השבוע, לפי שפת התרגום.',
    languageTitle: 'השוואת שפות (תרגום לרוסית מול תרגום לערבית)', // "Language comparison (Russian vs Arabic translation)"
    depthTitle: 'עומק: שאלות שנענו לכל תלמיד שהתחבר (כל הזמנים)', // "Depth: questions answered per logged-in student (all time)"
    notesTitle: 'הערות והגדרות', // "Notes and definitions"
    allGroups: 'כל הקבוצות', // "All groups"
    dash: '—',
    cols: {
      group: 'קבוצה', roster: 'רשומים', loggedIn: 'התחברו', activeThis: 'פעילים (השבוע)', activePrior: 'פעילים (שבוע קודם)',
      answersThis: 'תשובות (השבוע)', answersAll: 'תשובות (כל הזמנים)', russian: 'רוסית (התחברו / השבוע)', arabic: 'ערבית (התחברו / השבוע)', lastAnswer: 'תשובה אחרונה',
    },
    lang: {
      metric: 'מדד (כל הזמנים אלא אם צוין)', ru: 'תרגום לרוסית', ar: 'תרגום לערבית', all: 'כלל התלמידים שהתחברו',
      loggedIn: 'תלמידים שהתחברו', answered: 'ענו על שאלה אחת לפחות', activeThis: p => `פעילים השבוע (${p.range})`,
      answersThis: 'תשובות השבוע', answersAll: 'תשובות בכל הזמנים', mcq: 'דיוק בשאלות אמריקאיות (כל הזמנים)',
    },
    depth: { zero: '0 תשובות', low: '1–10', mid: '11–50', high: '51+', mostByOne: 'המקסימום אצל תלמיד אחד', mcq: 'דיוק באמריקאיות', sessions: 'מפגשי תרגול' },
    group: {
      title: p => `${p.name} — פירוט שבועי (${p.range})`, // "{group} — weekly detail (…)"
      subtitle: p => `${p.rosterStudents} ברשימה. הנתונים נכון ל-${p.asOf} (שעון ישראל); תלמידים אמיתיים בלבד.`, // "… on the roster. Data as of … (Israel time); real students only."
      kpi: { onRoster: 'ברשימה', loggedIn: 'התחברו', activeThis: 'פעילים השבוע', answersThis: 'תשובות השבוע', answersAll: 'תשובות בכל הזמנים', lastAnswer: 'תשובה אחרונה' },
      kpiSub: {
        students: n => (n === 1 ? 'תלמיד' : 'תלמידים'),
        ofRoster: pct => `${pct} מהרשימה`, // "38% of roster"
        priorWeek: n => `שבוע קודם: ${n}`, // "prior wk: 0"
        since: date => `מאז ${date}`, // "since 6 Sep"
      },
      chartTitle: 'תשובות לפי שבוע', // "Answers per week"
      chartCaption:
        'השבועות מתחילים ביום ראשון. המספר מתחת לכל עמודה הוא מספר התלמידים שענו באותו שבוע. העמודה הבהירה היא השבוע הנוכחי עד כה. ' +
        'הכרטיסים שלמעלה מבוססים על 7 הימים האחרונים עד זמן הדוח, ולכן העמודה האחרונה ו"תשובות השבוע" הם חלונות זמן שונים.',
      langTitle: p => `פילוח לפי שפה — ${p.name}`, // "Language breakdown — {group}"
      langRow: { ru: 'תרגום לרוסית', ar: 'תרגום לערבית' },
      langCols: { language: 'שפת תרגום', loggedIn: 'התחברו', activeThis: 'פעילים השבוע', answersThis: 'תשובות השבוע', share: 'חלק מהתשובות השבועיות' },
      langTotal: p => `סה״כ (${p.name})`, // "Total (…)"
      practiceTitle: 'במה מתרגלים ונתוני מפתח (כל הזמנים)', // "What they practice and key figures (all time)"
      topicCols: { topic: 'נושאים מובילים', answers: 'תשובות', share: 'חלק' },
      otherTopics: 'נושאים אחרים',
      keyCols: { figure: 'נתוני מפתח', all: 'כל הקבוצות' },
      key: { sessions: 'מפגשי תרגול שהתחילו', completed: 'מפגשים שהושלמו*', median: 'משך מפגש חציוני', medianAnswers: 'חציון תשובות לתלמיד פעיל', mcq: 'דיוק בשאלות אמריקאיות' },
      minutes: n => `${n} דק׳`,
      completedNote: '*הושלם = הגיע לטיימר וענה על 3 שאלות לפחות.', // "*Completed = reached the timer and answered at least 3 questions."
      standsOut: 'מה בולט', // "What stands out"
    },
  },
  plural: (noun, n) => `${num(n)} ${NOUN[noun][n === 1 ? 0 : 1]}`,
  s: {
    subtitle: p =>
      `הנתונים נכון ל-${p.asOf} (שעון ישראל). תלמידים אמיתיים בלבד; חשבונות בדיקה אינם נכללים. השבוע הנוכחי = ${p.thisRange}; השבוע הקודם = ${p.priorRange}. ` +
      `הקבוצות הן שכבות גיל; פילוח השפות משקף את הגדרת התרגום בפרופיל של כל תלמיד שהתחבר (רוסית / ערבית).`,
    bottom: {
      weekly: p =>
        `<b>פעילות שבועית:</b> <b>${p.active} מתוך ${p.rosterStudents}</b> היו פעילים השבוע${paren(p.answers)}` +
        (p.whereOne ? `, כולם בקבוצה: ${p.whereOne}` : p.whereMany.length ? `: ${hebrewList(p.whereMany.map(g => `${g.name} (${g.active})`))}` : '') +
        `, בהשוואה ל-${p.priorActive}${p.priorAnswers ? ` (${p.priorAnswers})` : ''} בשבוע הקודם.`,
      language: p =>
        `<b>פילוח לפי שפה השבוע:</b> מבין התלמידים הפעילים — תרגום לרוסית: ${p.ruStudents} (${p.ruAnswers}); תרגום לערבית: ${p.arStudents} (${p.arAnswers}).` +
        (p.unknown ? ` (שפתם של תלמידים שטרם התחברו אינה ידועה: ${p.unknown}.)` : ''),
      languageNone: p =>
        `<b>פילוח לפי שפה השבוע:</b> אין תלמידים פעילים, ולכן אין פילוח להציג.` +
        (p.unknown ? ` (שפתם של תלמידים שטרם התחברו אינה ידועה: ${p.unknown}.)` : ''),
      leader: p =>
        `<b>מובילה בכל הזמנים:</b> ${p.group} מהווה ${p.groupAnswers} מתוך ${p.totalAnswers} התשובות באפליקציה בכל הזמנים (${p.share})` +
        (p.quiet ? `, אך לא הייתה בה פעילות מאז ${p.last}.` : `; התשובה האחרונה שלה הייתה ב-${p.last}.`),
      leaderNone: `<b>מובילה בכל הזמנים:</b> עדיין לא נרשמו תשובות.`,
      neverLoggedIn: p => `<b>טרם התחברו:</b> ${hebrewList(p.items.map(i => `${i.name} (${i.students})`))}.`,
      allLoggedIn: `<b>טרם התחברו:</b> אין. בכל קבוצה יש לפחות תלמיד אחד שהתחבר.`,
      silent: p => `<b>שקטות השבוע (היו בשימוש בעבר):</b> ${hebrewList(p.items.map(i => `${i.name} (תשובה אחרונה: ${i.last})`))}.`,
      noSilent: `<b>שקטות השבוע (היו בשימוש בעבר):</b> אין. אף קבוצה שהשתמשה באפליקציה לא השתתקה.`,
    },
    status: {
      active: p => `<b>פעילה כעת.</b> ${p.active} מתוך ${p.rosterStudents} ענו השבוע (${p.answers}); התשובה האחרונה ב-${p.last}.`,
      quiet: p => `<b>שקטה.</b> ${p.first === p.last ? `הייתה בשימוש ב-${p.last}` : `הייתה בשימוש בין ${p.first} ל-${p.last}`}; אין תשובות השבוע (התשובה האחרונה לפני ${p.days}).`,
      notAnswering: p => `<b>התחברו אך לא ענו.</b> התחברו: ${p.students}; עדיין אף אחד מהם לא ענה על שאלה.`,
    },
    stands: {
      neverLoggedIn: p => `<b>${p.n} מתוך ${p.roster}</b> תלמידים (${p.share}) טרם התחברו.`,
      allLoggedIn: `כל התלמידים הרשומים התחברו.`,
      loggedInNoAnswer: p => `התחברו אך מעולם לא ענו על שאלה: ${p.students}.`,
      singleStudent: p => (p.n === 1 ? `התשובה היחידה הגיעה מתלמיד אחד.` : `כל ${p.answers} התשובות הגיעו מתלמיד אחד.`),
      concentration: p => `<b>תלמיד אחד הגיש ${p.top} מתוך ${p.total} התשובות בקבוצה (${p.share})</b>; ${p.others} נוספים הגישו ביניהם ${p.rest}.`,
      peak: p => {
        const day = p.day ? `${p.dayShare} מכלל התשובות ניתנו ב${p.day}` : ''
        const part = p.part ? `${p.day ? `, ו-${p.partShare} מהן` : `${p.partShare} מכלל התשובות`} ניתנו ב${p.part}` : ''
        return `${day}${part}.`
      },
      accuracy: p => `הדיוק בשאלות אמריקאיות הוא ${p.group}, לעומת ${p.all} בכלל הקבוצות.`,
      fewMcq: p => `עד כה יש רק ${p.n} — מעט מדי כדי לחשב דיוק.`,
      trend: p => `השבוע: ${p.thisActive}, ${p.thisAnswers}. השבוע הקודם: ${p.priorActive}, ${p.priorAnswers}.`,
      idle: `אין תשובות ב-14 הימים האחרונים.`,
    },
    notes: {
      language:
        `<b>שפת התרגום:</b> משקפת את שפת התרגום בלחיצה שנקבעה בפרופיל של כל תלמיד (מעברית לרוסית או מעברית לערבית). ` +
        `חשבונות חדשים מוגדרים כברירת מחדל לרוסית, והשפה נרשמת רק עבור תלמידים שהתחברו.`,
      smallGroup: p =>
        `<b>זהירות — קבוצה קטנה:</b> מכיוון שקבוצת ה${p.group} קטנה (${p.students}), פעילות של תלמיד בודד עשויה לשנות את האחוזים באופן ניכר.`,
      definitions:
        `<b>פעיל לעומת מחובר:</b> פעיל = ענה על שאלה אחת לפחות (בחירה מרובה, פתוחה, דיבייט או משחק תפקידים). ` +
        `מחובר = פתח את האפליקציה (קיימת לו רשומת תלמיד). חשבונות בדיקה וחשבונות פנימיים אינם נכללים.`,
      groups:
        `<b>קבוצות:</b> כיתות ז׳, ח׳, ט׳, י״א וי״ב הן קבוצה אחת כל אחת. כיתה י׳ מחולקת לפי שתי הרשימות שקיבלנו (נעלה וצברים). ` +
        `"לא ברשימה" = תלמיד בכיתה י׳ שנמצא ברשימת התלמידים אך באף אחת משתי הרשימות; "ללא כיתה" = תלמיד ברשימה שהכיתה שלו ריקה.`,
    },
  },
}
