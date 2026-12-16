import type { createServiceClient } from '@/lib/supabase/service'
import { selectAll } from '@/lib/naale/paginate'
import type { ReportGroupKey } from '@/lib/naale/report-groups'

export type ReportDb = ReturnType<typeof createServiceClient>

/** Internal accounts that look like real users but are ours. Add more here (weekly-report R5). */
export const INTERNAL_EMAILS = new Set(['dreidreidrei04@gmail.com'])
export const isExcludedEmail = (email?: string | null): boolean =>
  !email || /@test\.com$/i.test(email) || INTERNAL_EMAILS.has(email.toLowerCase())

export interface RosterStudent { email: string; grade: string | null }
export interface ReportStudent { id: string; email: string; grade: string | null; translationLang: string; createdAt: string }
export interface SessionRow { id: string; student_id: string; kind: string; started_at: string; ended_at: string | null; completed: boolean }
export type AnswerKind = 'mcq' | 'open' | 'debate' | 'roleplay'
export interface AnswerRow { student_id: string; answered_at: string; topic: string | null; is_correct?: boolean; kind: AnswerKind }

export interface CollectedData {
  roster: RosterStudent[]            // real roster students (role student, not excluded)
  students: ReportStudent[]          // real students who have logged in
  sessions: SessionRow[]             // real students only
  answers: AnswerRow[]               // real students only
  lists: Map<string, ReportGroupKey> // naale_report_groups, email lowercased
}

async function authEmailById(db: ReportDb): Promise<Map<string, string>> {
  const byId = new Map<string, string>()
  const perPage = 200
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage })
    if (error) throw new Error(`auth users: read failed at page ${page} — ${error.message}`)
    for (const u of data.users) if (u.email) byId.set(u.id, u.email.toLowerCase())
    if (data.users.length < perPage) return byId
  }
}

/** Reads everything the report needs. Read-only. Any read error throws; nothing is partial. */
export async function collectReportData(db: ReportDb): Promise<CollectedData> {
  const [roster, students, sessions, mcq, open, debate, roleplay, listRows, emails] = await Promise.all([
    selectAll<{ email: string; role: string; grade: string | null }>('naale_roster', (a, b) =>
      db.from('naale_roster').select('email, role, grade').order('email').range(a, b)),
    selectAll<{ id: string; auth_user_id: string; role: string; grade: string | null; translation_lang: string; created_at: string }>('naale_students', (a, b) =>
      db.from('naale_students').select('id, auth_user_id, role, grade, translation_lang, created_at').order('id').range(a, b)),
    selectAll<SessionRow>('naale_sessions', (a, b) =>
      db.from('naale_sessions').select('id, student_id, kind, started_at, ended_at, completed').order('id').range(a, b)),
    selectAll<{ student_id: string; topic: string; is_correct: boolean; answered_at: string }>('naale_answers', (a, b) =>
      db.from('naale_answers').select('student_id, topic, is_correct, answered_at').order('id').range(a, b)),
    selectAll<{ student_id: string; topic: string; answered_at: string }>('naale_open_answers', (a, b) =>
      db.from('naale_open_answers').select('student_id, topic, answered_at').order('id').range(a, b)),
    selectAll<{ student_id: string; answered_at: string }>('naale_debate_answers', (a, b) =>
      db.from('naale_debate_answers').select('student_id, answered_at').order('id').range(a, b)),
    selectAll<{ student_id: string; answered_at: string }>('naale_roleplay_answers', (a, b) =>
      db.from('naale_roleplay_answers').select('student_id, answered_at').order('id').range(a, b)),
    selectAll<{ email: string; group_key: ReportGroupKey }>('naale_report_groups', (a, b) =>
      db.from('naale_report_groups').select('email, group_key').order('email').range(a, b)),
    authEmailById(db),
  ])

  const realStudents: ReportStudent[] = students
    .filter(s => s.role === 'student')
    .map(s => ({ id: s.id, email: emails.get(s.auth_user_id) ?? '', grade: s.grade, translationLang: s.translation_lang, createdAt: s.created_at }))
    .filter(s => !isExcludedEmail(s.email))
  const realIds = new Set(realStudents.map(s => s.id))

  type RawAnswer = { student_id: string; answered_at: string; topic?: string; is_correct?: boolean }
  const tag = (rows: RawAnswer[], kind: AnswerKind): AnswerRow[] =>
    rows
      .filter(r => realIds.has(r.student_id))
      .map(r => ({ student_id: r.student_id, answered_at: r.answered_at, topic: r.topic ?? null, is_correct: r.is_correct, kind }))

  return {
    roster: roster.filter(r => r.role === 'student' && !isExcludedEmail(r.email)).map(r => ({ email: r.email.toLowerCase(), grade: r.grade })),
    students: realStudents,
    sessions: sessions.filter(s => realIds.has(s.student_id)),
    answers: [...tag(mcq, 'mcq'), ...tag(open, 'open'), ...tag(debate, 'debate'), ...tag(roleplay, 'roleplay')],
    lists: new Map(listRows.map(r => [r.email.toLowerCase(), r.group_key])),
  }
}
