/**
 * Loads the Grade 10 report groups (AI-app list / Naale list) into naale_report_groups from a
 * {email: label} JSON file, e.g. .claude/ai-docs/docs/naale-usage-report/groups.json.
 *
 * Writes nothing unless --confirm is passed. Prints COUNTS ONLY, never emails.
 * Idempotent: re-running upserts by email, so a second run changes nothing.
 * List entries that are roster staff or not on the roster are stored but ignored by the report;
 * they are reported as counts here.
 *
 * Run with:
 *   npx tsx --env-file=.env.local scripts/seed-naale-report-groups.ts <groups.json> [--confirm]
 */
import { readFileSync } from 'node:fs'
import { createServiceClient } from '../src/lib/supabase/service'
import { planSeed } from '../src/lib/naale/report-groups'

async function main() {
  const file = process.argv[2]
  const confirm = process.argv.includes('--confirm')
  if (!file || file.startsWith('--')) {
    console.error('Usage: npx tsx --env-file=.env.local scripts/seed-naale-report-groups.ts <groups.json> [--confirm]')
    process.exit(1)
  }

  const db = createServiceClient()
  const list = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>

  const { data: roster, error: rosterError } = await db.from('naale_roster').select('email, role')
  if (rosterError) throw rosterError
  const plan = planSeed(list, roster ?? [])

  const { data: existing, error: existingError } = await db.from('naale_report_groups').select('email, group_key')
  const tableMissing = !!existingError && /does not exist|schema cache/i.test(existingError.message)
  if (existingError && !tableMissing) throw existingError
  const have = new Map((existing ?? []).map(r => [r.email, r.group_key]))
  const toWrite = plan.rows.filter(r => have.get(r.email) !== r.group_key)

  console.log(`list entries: ${plan.rows.length}`)
  console.log(`matched roster students: AI-app ${plan.matchedStudents.g10_ai_app}, Naale list ${plan.matchedStudents.g10_naale}`)
  console.log(`ignored by the report: ${plan.ignoredStaff} roster staff, ${plan.ignoredNotOnRoster} not on the roster`)
  console.log(`table: ${tableMissing ? 'NOT CREATED YET' : `${have.size} rows now`}; would write ${toWrite.length}`)

  if (!confirm) {
    console.log('DRY RUN: nothing written. Pass --confirm to write.')
    return
  }
  if (tableMissing) {
    console.error('Table does not exist; push the migration first.')
    process.exit(1)
  }
  if (toWrite.length) {
    const { error } = await db.from('naale_report_groups').upsert(toWrite, { onConflict: 'email' })
    if (error) throw error
  }
  const { count } = await db.from('naale_report_groups').select('*', { count: 'exact', head: true })
  console.log(`done: wrote ${toWrite.length}; table now has ${count} rows`)
}

main().catch(e => {
  console.error(e)
  process.exit(1)
})
