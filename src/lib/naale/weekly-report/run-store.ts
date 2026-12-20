import type { ReportDb } from './collect'

/**
 * Lock and log for the weekly report runs (weekly-report R26). One row per (week_key, kind). Cron delivery is best effort:
 * a run can be skipped, doubled or overlap, so a run must claim its row before it does any work.
 */

/** `manual` is the hand-run script's own row, `copy` the second cron's: each has its own row, so none of them touches the main cron's `send` row (and none blocks it). */
export type RunKind = 'preflight' | 'send' | 'manual' | 'copy'
export type RunStatus = 'sending' | 'sent' | 'ok' | 'failed'
export interface RunRow {
  week_key: string
  kind: RunKind
  status: RunStatus
  started_at: string
  finished_at: string | null
  recipients_count: number | null
  error: string | null
  /** The last failure (or dead run) a takeover replaced. Never cleared, so a retry cannot erase what went wrong. */
  last_error?: string | null
}
export type SkipReason = 'already-sent' | 'in-progress' | 'already-ok'
export type ClaimDecision = 'insert' | 'takeover' | { skip: SkipReason }
export type ClaimResult = { claimed: true } | { claimed: false; reason: SkipReason }
export interface FinishPatch { status: 'sent' | 'ok' | 'failed'; recipients_count?: number; error?: string | null }

export interface RunStore {
  claim(weekKey: string, kind: RunKind, now: Date): Promise<ClaimResult>
  finish(weekKey: string, kind: RunKind, patch: FinishPatch, now: Date): Promise<void>
}

/** A `sending` row older than this is a run that died; it can be taken over (answers §11). */
export const STALE_MS = 15 * 60 * 1000

/** What a takeover keeps from the row it replaces: its error if it failed, a note if it died mid-run, else whatever it already carried. */
export function carriedError(old: RunRow): string | null {
  if (old.status === 'failed') return old.error ?? 'failed (no error text)'
  if (old.status === 'sending') return `a run started ${old.started_at} never finished`
  return old.last_error ?? null
}

/** Pure: the whole lock policy in one place. */
export function decideClaim(existing: RunRow | null, kind: RunKind, now: Date): ClaimDecision {
  if (!existing) return 'insert'
  if (existing.status === 'sent') return kind === 'preflight' ? 'takeover' : { skip: 'already-sent' }
  if (existing.status === 'sending') return now.getTime() - new Date(existing.started_at).getTime() < STALE_MS ? { skip: 'in-progress' } : 'takeover'
  if (existing.status === 'ok') return kind === 'preflight' ? { skip: 'already-ok' } : 'takeover' // a send that was only built (no recipients) can still go out later
  return 'takeover' // failed
}

const TABLE = 'naale_weekly_report_runs'

/** In memory, for tests and for the fakes the runner is tested with. Same rules as the real store. */
export function memoryStore(): RunStore & { rows: RunRow[] } {
  const rows: RunRow[] = []
  const find = (w: string, k: RunKind) => rows.find(r => r.week_key === w && r.kind === k) ?? null
  return {
    rows,
    async claim(w, k, now) {
      const existing = find(w, k)
      const d = decideClaim(existing, k, now)
      if (typeof d === 'object') return { claimed: false, reason: d.skip }
      if (d === 'insert') rows.push({ week_key: w, kind: k, status: 'sending', started_at: now.toISOString(), finished_at: null, recipients_count: null, error: null })
      else Object.assign(existing!, { last_error: carriedError(existing!), status: 'sending', started_at: now.toISOString(), finished_at: null, recipients_count: null, error: null })
      return { claimed: true }
    },
    async finish(w, k, patch, now) {
      const r = find(w, k)
      if (!r) throw new Error(`no run row for ${w} ${k}`)
      Object.assign(r, { status: patch.status, finished_at: now.toISOString(), recipients_count: patch.recipients_count ?? null, error: patch.error ?? null })
    },
  }
}

/** The real store (service role). Claiming is an insert; on a conflict the existing row decides, and a takeover is a conditional update so two runs cannot both win. */
export function supabaseStore(db: ReportDb): RunStore {
  return {
    async claim(w, k, now) {
      const { error } = await db.from(TABLE).insert({ week_key: w, kind: k, status: 'sending', started_at: now.toISOString() })
      if (!error) return { claimed: true }
      if (error.code !== '23505') throw new Error(`run table: claim failed — ${error.message}`) // 23505 = the row already exists

      const { data: seen, error: readError } = await db.from(TABLE).select('*').eq('week_key', w).eq('kind', k).maybeSingle()
      if (readError) throw new Error(`run table: read failed — ${readError.message}`)
      const d = decideClaim(seen as RunRow | null, k, now)
      if (typeof d === 'object') return { claimed: false, reason: d.skip }
      if (!seen) return { claimed: false, reason: 'in-progress' } // the row vanished between the two calls; let the next run decide

      const { data: won, error: updateError } = await db
        .from(TABLE)
        .update({ last_error: carriedError(seen as RunRow), status: 'sending', started_at: now.toISOString(), finished_at: null, recipients_count: null, error: null })
        .eq('week_key', w).eq('kind', k).eq('status', seen.status).eq('started_at', seen.started_at)
        .select()
      if (updateError) throw new Error(`run table: takeover failed — ${updateError.message}`)
      return won && won.length > 0 ? { claimed: true } : { claimed: false, reason: 'in-progress' } // someone else took it first
    },
    async finish(w, k, patch, now) {
      const { error } = await db
        .from(TABLE)
        .update({ status: patch.status, finished_at: now.toISOString(), recipients_count: patch.recipients_count ?? null, error: patch.error ?? null })
        .eq('week_key', w).eq('kind', k)
      if (error) throw new Error(`run table: finish failed — ${error.message}`)
    },
  }
}
