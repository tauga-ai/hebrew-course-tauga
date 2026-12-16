import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { printPdfs, PdfError, footerHtml, reportPdfJob, countPdfPages, type BrowserLike, type PageLike, type Launch } from '@/lib/naale/weekly-report/pdf/render-pdf'
import { computeReport } from '@/lib/naale/weekly-report/compute'
import { en } from '@/lib/naale/weekly-report/strings/en'
import { he } from '@/lib/naale/weekly-report/strings/he'
import { NOW, baseFixture } from './helpers/weekly-report-fixture'

const never = () => new Promise<never>(() => {})
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const PDF = Buffer.from('%PDF-1.4 /Type /Catalog /Type /Pages /Type /Page /Type /Page')

function fake(over: Partial<PageLike> = {}, browserOver: Partial<BrowserLike> = {}) {
  const log: string[] = []
  const browser: BrowserLike = {
    async newPage() {
      log.push('newPage')
      return {
        async setContent(html) { log.push(`setContent:${html.length}`) },
        async fontsReady() { log.push('fonts') },
        async pdf(o) { log.push(`pdf:${o.footerTemplate}`); return new Uint8Array(PDF) },
        async close() { log.push('pageClose') },
        ...over,
      }
    },
    async close() { log.push('browserClose') },
    kill() { log.push('kill') },
    ...browserOver,
  }
  const launch: Launch = async () => { log.push('launch'); return browser }
  return { log, launch }
}
const jobs = [{ key: 'en', html: '<p>en</p>', footer: 'F-EN' }, { key: 'he', html: '<p>he</p>', footer: 'F-HE' }]
const quick = { launchTimeoutMs: 50, pageTimeoutMs: 50, closeTimeoutMs: 30, totalTimeoutMs: 500 }

test('prints every job with one browser, in order, and closes the browser once', async () => {
  const { log, launch } = fake()
  await printPdfs(jobs, quick, launch)
  assert.deepEqual(log, ['launch', 'newPage', 'setContent:9', 'fonts', 'pdf:F-EN', 'pageClose', 'newPage', 'setContent:9', 'fonts', 'pdf:F-HE', 'pageClose', 'browserClose'])
})

test('returns a Buffer per key, the page count of each, and timings', async () => {
  const { launch } = fake()
  const r = await printPdfs(jobs, quick, launch)
  assert.ok(Buffer.isBuffer(r.pdfs.en) && Buffer.isBuffer(r.pdfs.he))
  assert.deepEqual(r.pages, { en: 2, he: 2 })
  assert.ok(r.timings.totalMs >= 0 && r.timings.launchMs >= 0 && 'en' in r.timings.renderMs)
})

test('a page that throws: the page and the browser are closed and a PdfError("render") comes out', async () => {
  const { log, launch } = fake({ async pdf() { throw new Error('boom') } })
  await assert.rejects(printPdfs(jobs, quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'render' && /boom/.test(e.message))
  assert.ok(log.includes('pageClose') && log[log.length - 1] === 'browserClose')
})

test('a page that never finishes is cut off by the page timeout, quickly, with the browser closed', async () => {
  const { log, launch } = fake({ pdf: never })
  const t0 = Date.now()
  await assert.rejects(printPdfs(jobs, quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'timeout')
  assert.ok(Date.now() - t0 < 400)
  assert.equal(log[log.length - 1], 'browserClose')
})

test('a launch that never finishes is cut off by the launch timeout', async () => {
  const t0 = Date.now()
  await assert.rejects(printPdfs(jobs, quick, never), (e: unknown) => e instanceof PdfError && e.step === 'timeout' && /launch/.test(e.message))
  assert.ok(Date.now() - t0 < 400)
})

test('a browser that launches after the launch timeout is closed, not left running', async () => {
  const { log } = fake()
  const browser: BrowserLike = { async newPage() { throw new Error('unused') }, async close() { log.push('lateClose') }, kill() { log.push('lateKill') } }
  const launch: Launch = async () => { await sleep(80); return browser }
  await assert.rejects(printPdfs(jobs, quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'timeout')
  await sleep(120)
  assert.deepEqual(log, ['lateClose'])
})

test('a launch error is a PdfError("launch") and nothing else is called', async () => {
  const log: string[] = []
  const launch: Launch = async () => { log.push('launch'); throw new Error('no chrome') }
  await assert.rejects(printPdfs(jobs, quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'launch' && /no chrome/.test(e.message))
  assert.deepEqual(log, ['launch'])
})

test('the overall deadline stops a run whose steps are each inside their own limit', async () => {
  const { log, launch } = fake({ async pdf() { await sleep(60); return new Uint8Array(PDF) } })
  await assert.rejects(printPdfs(jobs, { ...quick, pageTimeoutMs: 1000, totalTimeoutMs: 80 }, launch), (e: unknown) => e instanceof PdfError && e.step === 'timeout' && /print the report/.test(e.message))
  assert.equal(log[log.length - 1], 'browserClose')
})

test('if close() hangs, the process is killed after the close timeout and the first error still surfaces', async () => {
  const { log, launch } = fake({ async pdf() { throw new Error('boom') } }, { close: never })
  await assert.rejects(printPdfs(jobs, quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'render')
  assert.ok(log.includes('kill'))
})

test('no jobs is an error, not an empty success, and Chrome is never launched', async () => {
  const { log, launch } = fake()
  await assert.rejects(printPdfs([], quick, launch), (e: unknown) => e instanceof PdfError && e.step === 'input')
  assert.deepEqual(log, [])
})

// ---------------------------------------------------------------- footer, jobs, page count

test('footerHtml: embeds the font css, the table text, and Chrome page-number placeholders', () => {
  const f = footerHtml(en, '10 Dec 20:00 – 17 Dec 20:00')
  assert.ok(f.includes('@font-face'))
  assert.ok(f.includes('Naale App — Weekly Usage Report (10 Dec 20:00 – 17 Dec 20:00)'))
  assert.match(f, /Page <span class="pageNumber"><\/span> of <span class="totalPages"><\/span>/)
  assert.match(f, /dir="ltr"/)
  assert.match(footerHtml(he, 'x'), /dir="rtl"/)
})

test('reportPdfJob: key is the language, html carries the embedded font, footer uses the same range', () => {
  const d = computeReport(baseFixture(), NOW)
  const j = reportPdfJob(d, en)
  assert.equal(j.key, 'en')
  assert.ok(j.html.startsWith('<!doctype html>') && j.html.includes("font-family: 'Heebo'"))
  assert.ok(j.footer.includes('10 Dec 20:00 – 17 Dec 20:00'))
  assert.equal(reportPdfJob(d, he).key, 'he')
})

test('countPdfPages counts the pages of a real Chrome PDF, and 0 for junk', () => {
  assert.equal(countPdfPages(readFileSync(new URL('./fixtures/chrome-two-pages.pdf', import.meta.url))), 2)
  assert.equal(countPdfPages(Buffer.from('not a pdf')), 0)
})
