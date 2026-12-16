import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

const digest = (s: string) => createHash('sha256').update(s).digest()

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Returns null when it matches, else a 401 response to return as is. */
export function requireCronSecret(req: Request, env: Record<string, string | undefined> = process.env): NextResponse | null {
  const secret = env.CRON_SECRET
  const given = req.headers.get('authorization') ?? ''
  // Hashing first makes the comparison constant time for any length. Neither value is ever logged or returned.
  const ok = !!secret && given.startsWith('Bearer ') && timingSafeEqual(digest(given.slice(7)), digest(secret))
  if (ok) return null
  console.warn('[naale-weekly-report] cron request refused: bad or missing cron secret')
  return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
}
