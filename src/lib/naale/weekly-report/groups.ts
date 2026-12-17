import type { ReportGroupKey } from '@/lib/naale/report-groups'

/** Report groups (weekly-report R7). Grade letters as in src/lib/naale/grades.ts (ז=7 ח=8 ט=9 י=10 יא=11 יב=12). */
export type GroupId = 'g7' | 'g8' | 'g9' | 'g10_ai_app' | 'g10_naale' | 'g10_neither' | 'g11' | 'g12' | 'none'

export const GROUP_ORDER: GroupId[] = ['g7', 'g8', 'g9', 'g10_ai_app', 'g10_naale', 'g10_neither', 'g11', 'g12', 'none']

export const GROUP_NAME_EN: Record<GroupId, string> = {
  g7: 'Grade 7',
  g8: 'Grade 8',
  g9: 'Grade 9',
  g10_ai_app: 'Grade 10 – Tzabarim', // key says "ai_app" from the list file's old label; it is the Tzabarim class (kept so the table needs no migration)
  g10_naale: 'Grade 10 – Naale',
  g10_neither: 'Grade 10 – not on either list',
  g11: 'Grade 11',
  g12: 'Grade 12',
  none: 'No grade set',
}

export const GROUP_NAME_HE: Record<GroupId, string> = {
  g7: 'כיתה ז׳', // Grade 7
  g8: 'כיתה ח׳',
  g9: 'כיתה ט׳',
  g10_ai_app: 'כיתה י׳ צברים', // Grade 10 Tzabarim (the school's own sheet name)
  g10_naale: 'כיתה י׳ נעלה', // Grade 10 Naale
  g10_neither: 'כיתה י׳ – לא ברשימה', // Grade 10 – not on either list
  g11: 'כיתה י״א',
  g12: 'כיתה י״ב',
  none: 'ללא כיתה', // No grade set
}

const GRADE_TO_GROUP: Record<string, GroupId> = { 'ז': 'g7', 'ח': 'g8', 'ט': 'g9', 'יא': 'g11', 'יב': 'g12' }

/** List entry wins; else the roster grade; grade 10 with no entry is "neither"; no or unknown grade is "none". */
export function resolveGroup(
  email: string | null | undefined,
  grade: string | null | undefined,
  lists: ReadonlyMap<string, ReportGroupKey>,
): GroupId {
  const listed = lists.get((email ?? '').trim().toLowerCase())
  if (listed) return listed
  if (grade === 'י') return 'g10_neither'
  return (grade && GRADE_TO_GROUP[grade]) || 'none'
}
