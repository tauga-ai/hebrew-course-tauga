import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import { parseRecipients, reportSubject, reportFilename, sendWeeklyReport, sendAlert, EmailError, ENV, type Mailer } from '@/lib/naale/weekly-report/email'
import { en } from '@/lib/naale/weekly-report/strings/en'
import { he } from '@/lib/naale/weekly-report/strings/he'
import type { Strings } from '@/lib/naale/weekly-report/strings/types'
import { NOW, baseFixture } from './helpers/weekly-report-fixture'

const SECRET = 'secret-app-password'
const env = { GMAIL_USER: 'naale@example.com', GMAIL_APP_PASSWORD: SECRET, [ENV.alerts]: 'drei@x.com, noam@x.com' }
const PDF = Buffer.from('%PDF-he')
const report = computeReport(baseFixture(), NOW)
const input = { pdf: PDF, recipients: ['a@x.com', 'b@x.com'], report }

type Sent = { from: string; to: string[]; subject: string; text: string; html: string; attachments: { filename: string; content: Buffer; contentType: string }[] }
function fakeTransport(fail?: Error) {
  const sent: Sent[] = []
  const transport: Mailer = { async sendMail(m) { if (fail) throw fail; sent.push(m as unknown as Sent); return { messageId: 'id-1' } } }
  return { sent, transport }
}
/** Everything printed through console.info / warn / error while the test runs. */
function logs(t: TestContext) {
  const out: string[] = []
  for (const m of ['info', 'warn', 'error', 'log'] as const) t.mock.method(console, m, (...a: unknown[]) => { out.push(a.map(String).join(' ')) })
  return out
}
/** A Hebrew table with text, to prove the Hebrew blocks appear once it is filled. */
const filledHe: Strings = {
  ...he,
  lang: 'he', dir: 'rtl',
  L: { ...he.L, email: { body: p => `HE-BODY ${p.range}`, headline: { send: 'HE-HEADLINE-SEND', preflight: 'HE-HEADLINE-PRE' }, alertSubject: { send: 'HE-SUBJ', preflight: 'HE-SUBJ' } } },
}

test('parseRecipients: commas, semicolons, spaces, empty entries, case, duplicates; invalid ones reported', () => {
  assert.deepEqual(parseRecipients(' A@x.com, b@x.com;;  a@X.com ,,nonsense, c@x'), { valid: ['a@x.com', 'b@x.com'], ignored: ['nonsense', 'c@x'] })
  assert.deepEqual(parseRecipients(undefined), { valid: [], ignored: [] })
  assert.deepEqual(parseRecipients(''), { valid: [], ignored: [] })
})

test('subject is Hebrew: "אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)", and across a year change', () => {
  assert.equal(reportSubject(new Date('2026-12-10T18:00:00Z'), NOW), 'אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)')
  assert.equal(reportSubject(new Date('2026-12-28T18:00:00Z'), new Date('2027-01-04T18:00:00Z')), 'אפליקציית נעלה – דוח שימוש שבועי (28 בדצמבר 2026 עד 4 בינואר 2027)')
})

test('filename: naale-weekly-report-2026-12-17-he.pdf', () => {
  assert.equal(reportFilename('2026-12-17'), 'naale-weekly-report-2026-12-17-he.pdf')
})

test('one email, one Hebrew PDF attachment with the right name, content type and bytes', async () => {
  const { sent, transport } = fakeTransport()
  const r = await sendWeeklyReport(input, { env, transport })
  assert.deepEqual(r, { status: 'sent', recipients: 2, ignored: [], messageId: 'id-1' })
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].attachments.map(a => [a.filename, a.contentType]), [['naale-weekly-report-2026-12-17-he.pdf', 'application/pdf']])
  assert.deepEqual(sent[0].attachments.map(a => a.content), [PDF])
})

test('to: carries the whole list; from has the display name; subject, text and html are set', async () => {
  const { sent, transport } = fakeTransport()
  await sendWeeklyReport(input, { env, transport })
  assert.deepEqual(sent[0].to, ['a@x.com', 'b@x.com'])
  assert.equal(sent[0].from, '"Naale App" <naale@example.com>')
  assert.equal(sent[0].subject, 'אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)')
  assert.equal(sent[0].text, 'מצורף דוח השימוש השבועי באפליקציית נעלה עבור התאריכים 10 בדצמבר עד 17 בדצמבר.') // Hebrew only
  assert.ok(!sent[0].html.includes('dir="ltr"'))
})

test('body: Noam\'s Hebrew sentence only (rtl, dates only); English is used only if the Hebrew text is empty', async () => {
  const a = fakeTransport()
  await sendWeeklyReport(input, { env, transport: a.transport })
  assert.match(a.sent[0].html, /<div dir="rtl"[^>]*>מצורף דוח השימוש השבועי באפליקציית נעלה עבור התאריכים 10 בדצמבר עד 17 בדצמבר\.<\/div>/)
  assert.match(a.sent[0].text, /^מצורף דוח השימוש השבועי באפליקציית נעלה עבור התאריכים 10 בדצמבר עד 17 בדצמבר\.$/)
  const empty = fakeTransport()
  await sendWeeklyReport(input, { env, transport: empty.transport, strings: { en, he: { ...he, L: { ...he.L, email: { body: () => '', headline: { send: '', preflight: '' }, alertSubject: { send: '', preflight: '' } } } } } })
  assert.ok(!empty.sent[0].html.includes('dir="rtl"'))
  assert.match(empty.sent[0].text, /^Attached is the Naale App weekly usage report for 10 Dec 20:00 – 17 Dec 20:00/) // English fallback
  const b = fakeTransport()
  await sendWeeklyReport(input, { env, transport: b.transport, strings: { en, he: filledHe } })
  assert.match(b.sent[0].html, /<div dir="rtl"[^>]*>HE-BODY /)
  assert.match(b.sent[0].text, /HE-BODY /)
  assert.equal(b.sent[0].subject, 'אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)') // the subject is Hebrew whatever the body strings are
})

test('empty recipient list sends nothing and says so; Gmail is not needed for that', async t => {
  const out = logs(t)
  const { sent, transport } = fakeTransport()
  assert.deepEqual(await sendWeeklyReport({ ...input, recipients: [] }, { env: {}, transport }), { status: 'skipped', reason: 'no-recipients' })
  assert.equal(sent.length, 0)
  assert.ok(out.some(l => l.includes(ENV.recipients)))
})

test('a list with only invalid addresses is a configuration error, not a silent skip', async t => {
  logs(t)
  const { sent, transport } = fakeTransport()
  await assert.rejects(sendWeeklyReport({ ...input, recipients: ['nonsense'] }, { env, transport }), (e: unknown) => e instanceof EmailError && e.step === 'config' && /nonsense/.test(e.message))
  assert.equal(sent.length, 0)
})

test('missing Gmail variable with recipients: EmailError("config") naming it, logged, nothing sent', async t => {
  const out = logs(t)
  const { sent } = fakeTransport()
  await assert.rejects(sendWeeklyReport(input, { env: { GMAIL_USER: 'naale@example.com' } }), (e: unknown) => e instanceof EmailError && e.step === 'config' && /GMAIL_APP_PASSWORD/.test(e.message))
  assert.equal(sent.length, 0)
  assert.ok(out.some(l => l.includes('GMAIL_APP_PASSWORD')))
})

test('transport failure: EmailError("send") with the cause; the app password is nowhere in the message or the logs', async t => {
  const out = logs(t)
  const { transport } = fakeTransport(new Error(`Invalid login: ${SECRET} rejected`))
  await assert.rejects(sendWeeklyReport(input, { env, transport }), (e: unknown) => {
    assert.ok(e instanceof EmailError && e.step === 'send' && e.cause instanceof Error)
    assert.ok(!(e as Error).message.includes(SECRET))
    return true
  })
  assert.ok(out.length > 0 && out.every(l => !l.includes(SECRET)))
})

test('ignored addresses are returned in the result and logged', async t => {
  const out = logs(t)
  const { transport } = fakeTransport()
  const r = await sendWeeklyReport({ ...input, recipients: ['a@x.com', 'oops', 'A@x.com'] }, { env, transport })
  assert.deepEqual(r, { status: 'sent', recipients: 1, ignored: ['oops'], messageId: 'id-1' })
  assert.ok(out.some(l => l.includes('oops')))
})

// ---------------------------------------------------------------- alerts

test('alert: with a weekKey it tells you the exact command to send that week by hand; without one it does not', async () => {
  const a = fakeTransport()
  await sendAlert({ kind: 'send', detail: 'x', weekKey: '2026-12-17' }, { env, transport: a.transport })
  assert.ok(a.sent[0].text.includes('npx tsx --env-file=.env.local scripts/send-weekly-report.ts --send 2026-12-17 --yes'))
  assert.ok(a.sent[0].html.includes('--send 2026-12-17 --yes'))
  const b = fakeTransport()
  await sendAlert({ kind: 'send', detail: 'x' }, { env, transport: b.transport })
  assert.ok(!b.sent[0].text.includes('send-weekly-report.ts'))
})

test('alert: plain-language first line in text and html, English subject, technical detail below', async () => {
  const { sent, transport } = fakeTransport()
  assert.deepEqual(await sendAlert({ kind: 'send', detail: 'PdfError(timeout): print the report' }, { env, transport }), { status: 'sent' })
  assert.deepEqual(sent[0].to, ['drei@x.com', 'noam@x.com'])
  assert.equal(sent[0].subject, 'Naale weekly report did not go out')
  assert.ok(sent[0].text.startsWith("This week's Naale usage report did not go out."))
  assert.ok(sent[0].text.indexOf('PdfError(timeout)') > sent[0].text.indexOf('did not go out'))
  assert.ok(sent[0].html.includes("This week's Naale usage report did not go out."))
  const pre = fakeTransport()
  await sendAlert({ kind: 'preflight', detail: 'x' }, { env, transport: pre.transport })
  assert.match(pre.sent[0].text, /^The 19:00 check of this week's Naale usage report failed/)
})

test('alert: the Hebrew first line (rtl) is added when the Hebrew table has text, and left out when it is empty; the subject stays English', async () => {
  const a = fakeTransport()
  await sendAlert({ kind: 'send', detail: 'x' }, { env, transport: a.transport })
  assert.match(a.sent[0].html, /<div dir="rtl"[^>]*>הדוח השבועי של נעלה לא נשלח השבוע\.<\/div>/) // the real Hebrew table
  const empty = fakeTransport()
  const emptyHe: Strings = { ...he, L: { ...he.L, email: { body: () => '', headline: { send: '', preflight: '' }, alertSubject: { send: '', preflight: '' } } } }
  await sendAlert({ kind: 'send', detail: 'x' }, { env, transport: empty.transport, strings: { en, he: emptyHe } })
  assert.ok(!empty.sent[0].html.includes('dir="rtl"'))
  const b = fakeTransport()
  await sendAlert({ kind: 'send', detail: 'x' }, { env, transport: b.transport, strings: { en, he: filledHe } })
  assert.match(b.sent[0].html, /<div dir="rtl"[^>]*>HE-HEADLINE-SEND/)
  assert.match(b.sent[0].text, /HE-HEADLINE-SEND/)
  assert.equal(b.sent[0].subject, 'Naale weekly report did not go out')
})

test('alert detail is truncated to 2000 characters, HTML-escaped, and never contains the app password', async () => {
  const { sent, transport } = fakeTransport()
  await sendAlert({ kind: 'send', detail: `<script>x</script>${SECRET}` + 'y'.repeat(5000) }, { env, transport })
  assert.ok(!sent[0].html.includes('<script>'))
  assert.ok(sent[0].html.includes('&lt;script&gt;'))
  assert.ok(!sent[0].text.includes(SECRET) && !sent[0].html.includes(SECRET))
  assert.ok(sent[0].text.length < 2000 + 400)
})

test('alert never throws: a transport failure and missing Gmail are logged with console.error and returned', async t => {
  const out = logs(t)
  const failing = fakeTransport(new Error('smtp down'))
  const r1 = await sendAlert({ kind: 'send', detail: 'x' }, { env, transport: failing.transport })
  assert.equal(r1.status, 'failed')
  const r2 = await sendAlert({ kind: 'send', detail: 'x' }, { env: { [ENV.alerts]: 'drei@x.com' } })
  assert.equal(r2.status, 'failed')
  assert.ok(out.some(l => l.includes('smtp down')) && out.some(l => l.includes('GMAIL_USER')))
})

test('alert with an empty alert list is loud (console.error) and returns skipped', async t => {
  const out = logs(t)
  const { sent, transport } = fakeTransport()
  const r = await sendAlert({ kind: 'send', detail: 'x' }, { env: { GMAIL_USER: 'a@b.com', GMAIL_APP_PASSWORD: 'p' }, transport })
  assert.equal(r.status, 'skipped')
  assert.equal(sent.length, 0)
  assert.ok(out.some(l => l.includes(ENV.alerts)))
})

test('subjectPrefix ("[TEST] ") is added to the subject; without it the subject is unchanged', async () => {
  const a = fakeTransport()
  await sendWeeklyReport({ ...input, subjectPrefix: '[TEST] ' }, { env, transport: a.transport })
  assert.equal(a.sent[0].subject, '[TEST] אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)')
  const b = fakeTransport()
  await sendWeeklyReport(input, { env, transport: b.transport })
  assert.equal(b.sent[0].subject, 'אפליקציית נעלה – דוח שימוש שבועי (10 בדצמבר עד 17 בדצמבר 2026)')
})
