import type { CollectedData, AnswerRow, ReportStudent, SessionRow } from '@/lib/naale/weekly-report/collect'

/** Thu 17 Dec 2026 20:00 Israel (UTC+2). This week = 10 Dec 18:00Z to 17 Dec 18:00Z; prior = 3 Dec 18:00Z to 10 Dec 18:00Z. */
export const NOW = new Date('2026-12-17T18:00:00Z')

export const student = (id: string, email: string, grade: string | null, lang: 'ru' | 'ar' = 'ru'): ReportStudent =>
  ({ id, email, grade, translationLang: lang, createdAt: '2026-11-01T00:00:00Z' })

export const answer = (id: string, at: string, over: Partial<AnswerRow> = {}): AnswerRow =>
  ({ student_id: id, answered_at: at, topic: 'Grammar', is_correct: true, kind: 'mcq', ...over })

export const manyAnswers = (id: string, n: number, at = '2026-12-12T08:00:00Z', over: Partial<AnswerRow> = {}): AnswerRow[] =>
  Array.from({ length: n }, () => answer(id, at, over))

export const session = (id: string, studentId: string, startedAt: string, minutes: number | null, completed = false): SessionRow => ({
  id, student_id: studentId, kind: 'mcq', started_at: startedAt, completed,
  ended_at: minutes === null ? null : new Date(new Date(startedAt).getTime() + minutes * 6e4).toISOString(),
})

/** 6 roster students: two in Grade 7 (one Russian, one Arabic), Grade 11, Grade 12, Grade 10 and one with no grade. Three have logged in. */
export function baseFixture(over: Partial<CollectedData> = {}): CollectedData {
  return {
    roster: [
      { email: 'a@x.com', grade: 'ז' }, { email: 'b@x.com', grade: 'ז' }, { email: 'c@x.com', grade: 'יא' },
      { email: 'd@x.com', grade: 'יב' }, { email: 'e@x.com', grade: 'י' }, { email: 'f@x.com', grade: null },
    ],
    students: [student('s1', 'a@x.com', 'ז'), student('s2', 'b@x.com', 'ז', 'ar'), student('s3', 'c@x.com', 'יא')],
    sessions: [session('x1', 's1', '2026-12-12T08:00:00Z', 20, true)],
    answers: [
      answer('s1', '2026-12-12T08:05:00Z'),
      answer('s1', '2026-12-12T08:06:00Z', { is_correct: false }),
      answer('s2', '2026-12-05T09:00:00Z', { topic: 'Vocab' }), // prior week
      answer('s3', '2026-11-20T09:00:00Z', { topic: 'Vocab', kind: 'open', is_correct: undefined }), // older
    ],
    lists: new Map(),
    ...over,
  }
}
