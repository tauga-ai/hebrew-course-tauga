/** Grade 10 groups for the weekly usage report (weekly-report R7). Stored in naale_report_groups. */
export const REPORT_GROUP_KEYS = ['g10_ai_app', 'g10_naale'] as const
export type ReportGroupKey = (typeof REPORT_GROUP_KEYS)[number]

/** Labels used in the list file (groups.json). */
const LABEL_TO_KEY: Record<string, ReportGroupKey> = {
  'Grade 10 - AI-app list': 'g10_ai_app',
  'Grade 10 - Naale list': 'g10_naale',
}

export interface RosterRow {
  email: string
  role: string
}

export interface SeedPlan {
  rows: { email: string; group_key: ReportGroupKey }[]
  matchedStudents: Record<ReportGroupKey, number>
  ignoredStaff: number
  ignoredNotOnRoster: number
}

/** Pure: turns the list file ({email: label}) into rows to store, plus counts for the dry-run report. */
export function planSeed(list: Record<string, string>, roster: RosterRow[]): SeedPlan {
  const roleByEmail = new Map(roster.map(r => [r.email.trim().toLowerCase(), r.role]))
  const byEmail = new Map<string, ReportGroupKey>()

  for (const [rawEmail, label] of Object.entries(list)) {
    const key = LABEL_TO_KEY[label]
    if (!key) throw new Error(`unknown group label: ${label}`)
    const email = rawEmail.trim().toLowerCase()
    const prev = byEmail.get(email)
    if (prev && prev !== key) throw new Error(`conflict: ${email} is in two groups`)
    byEmail.set(email, key)
  }

  const plan: SeedPlan = {
    rows: [],
    matchedStudents: { g10_ai_app: 0, g10_naale: 0 },
    ignoredStaff: 0,
    ignoredNotOnRoster: 0,
  }
  for (const [email, group_key] of byEmail) {
    plan.rows.push({ email, group_key })
    const role = roleByEmail.get(email)
    if (role === undefined) plan.ignoredNotOnRoster++
    else if (role !== 'student') plan.ignoredStaff++
    else plan.matchedStudents[group_key]++
  }
  return plan
}
