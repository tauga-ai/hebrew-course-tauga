import { NextResponse } from 'next/server'
import type { runWeeklyReport, RunResult } from './run'

export interface TestSendDeps {
  requireAdmin: () => Promise<{ status: 'unauthenticated' } | { status: 'forbidden' } | { status: 'ok'; user: { email?: string | null } }>
  run: typeof runWeeklyReport
}

/**
 * The admin test send (weekly-report R4, R29). The recipient is the signed-in admin's own address and nothing from the request:
 * no body, query or form data is read. Runs the runner in `test` mode, which never touches the run table and never alerts.
 */
export async function handleTestSend(req: Request, d: TestSendDeps): Promise<Response> {
  // Cookie-authenticated POST: refuse another site's request (the route only mails the admin themself, but it also launches Chrome).
  const origin = req.headers.get('origin')
  if (origin && new URL(origin).host !== req.headers.get('host')) {
    return NextResponse.json({ error: 'cross-origin request refused' }, { status: 403 })
  }

  const admin = await d.requireAdmin()
  if (admin.status === 'unauthenticated') return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  if (admin.status === 'forbidden') return NextResponse.json({ error: 'forbidden' }, { status: 403 })

  const to = admin.user.email! // requireNaaleAdmin only returns "ok" for a user with an email
  let r: RunResult
  try {
    r = await d.run({ mode: 'test', testRecipient: to })
  } catch (e) {
    return NextResponse.json({ ok: false, status: 'failed', step: 'run', error: e instanceof Error ? e.message : String(e) }, { status: 500 })
  }
  if (r.status === 'failed') return NextResponse.json({ ok: false, status: 'failed', step: r.step, error: r.error, timings: r.timings }, { status: 500 })
  return NextResponse.json({ ok: true, status: r.status, sentTo: to, pages: r.pages, ignored: r.ignored ?? [], timings: r.timings })
}
