import type { ReportData } from '../compute'
import { renderReport } from '../layout/render'
import type { Strings } from '../strings/types'
import { esc, rangeText } from '../wording'
import { HEEBO_CSS } from './font.generated'

/**
 * Prints report HTML to A4 PDFs with headless Chrome (weekly-report R20). One browser per call, always closed; every step is
 * time-bounded and a failure is a PdfError (the runner turns it into an alert), never a hang.
 */

export interface PageLike {
  setContent(html: string): Promise<void>
  fontsReady(): Promise<void>
  pdf(o: { footerTemplate: string }): Promise<Uint8Array>
  close(): Promise<void>
}
export interface BrowserLike {
  newPage(): Promise<PageLike>
  close(): Promise<void>
  /** Hard stop, used only when close() does not return. */
  kill(): void
}
export type Launch = (timeoutMs: number) => Promise<BrowserLike>

export interface PdfJob { key: string; html: string; footer: string }
export interface PdfOptions { launchTimeoutMs: number; pageTimeoutMs: number; closeTimeoutMs: number; totalTimeoutMs: number }
export const DEFAULTS: PdfOptions = { launchTimeoutMs: 30_000, pageTimeoutMs: 60_000, closeTimeoutMs: 5_000, totalTimeoutMs: 150_000 }

export class PdfError extends Error {
  constructor(public step: 'launch' | 'render' | 'timeout' | 'input', message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'PdfError'
  }
}
const asPdfError = (step: 'launch' | 'render', e: unknown): PdfError =>
  e instanceof PdfError ? e : new PdfError(step, e instanceof Error ? e.message : String(e), { cause: e })

/** Rejects with PdfError('timeout') when `p` has not settled in `ms`. The timer is always cleared; a late rejection of `p` is swallowed. */
function bounded<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  p.catch(() => {})
  let timer: ReturnType<typeof setTimeout>
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PdfError('timeout', `timed out after ${ms} ms: ${what}`)), ms)
  })
  return Promise.race([p, deadline]).finally(() => clearTimeout(timer))
}

export async function printPdfs(jobs: PdfJob[], opts: Partial<PdfOptions> = {}, launch: Launch = launchChrome) {
  if (!jobs.length) throw new PdfError('input', 'no PDF jobs given')
  const o = { ...DEFAULTS, ...opts }
  const t0 = Date.now()

  const launched = launch(o.launchTimeoutMs)
  let browser: BrowserLike
  try {
    browser = await bounded(launched, o.launchTimeoutMs, 'launch Chrome')
  } catch (e) {
    // a launch that finishes after we gave up must not leave a browser running
    launched.then(b => b.close().catch(() => b.kill()), () => {})
    throw asPdfError('launch', e)
  }
  const launchMs = Date.now() - t0

  try {
    const pdfs: Record<string, Buffer> = {}
    const renderMs: Record<string, number> = {}
    const all = (async () => {
      for (const j of jobs) {
        const t1 = Date.now()
        const one = (async () => {
          const page = await browser.newPage()
          try {
            await page.setContent(j.html)
            await page.fontsReady()
            pdfs[j.key] = Buffer.from(await page.pdf({ footerTemplate: j.footer }))
          } finally {
            await page.close().catch(() => {})
          }
        })()
        await bounded(one, o.pageTimeoutMs, `print the "${j.key}" PDF`).catch(e => { throw asPdfError('render', e) })
        renderMs[j.key] = Date.now() - t1
      }
    })()
    await bounded(all, o.totalTimeoutMs, 'print the report')
    const pages = Object.fromEntries(Object.entries(pdfs).map(([k, b]) => [k, countPdfPages(b)]))
    return { pdfs, pages, timings: { launchMs, renderMs, totalMs: Date.now() - t0 } }
  } finally {
    // never leave Chrome running: ask nicely, then kill by its own pid
    await bounded(browser.close(), o.closeTimeoutMs, 'close Chrome').catch(() => { try { browser.kill() } catch { /* already gone */ } })
  }
}

/** The real launcher: pinned puppeteer-core + @sparticuz/chromium, loaded on first use so importing this file does not need Chrome. */
async function launchChrome(timeoutMs: number): Promise<BrowserLike> {
  const [{ default: chromium }, { default: puppeteer }] = await Promise.all([import('@sparticuz/chromium'), import('puppeteer-core')])
  const browser = await puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
    executablePath: await chromium.executablePath(),
    headless: 'shell',
    timeout: timeoutMs,
  })
  return {
    async newPage() {
      const page = await browser.newPage()
      return {
        setContent: html => page.setContent(html, { waitUntil: 'load', timeout: 30_000 }),
        fontsReady: async () => { await page.evaluateHandle('document.fonts.ready') },
        pdf: o => page.pdf({
          preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true,
          headerTemplate: '<span></span>', footerTemplate: o.footerTemplate, timeout: 60_000,
        }),
        close: () => page.close(),
      }
    },
    close: () => browser.close(),
    kill: () => { browser.process()?.kill('SIGKILL') },
  }
}

/** Chrome's footer template does not inherit page fonts, so the embedded font css goes in here too (spike finding). */
export function footerHtml(s: Strings, range: string): string {
  const page = s.L.page({ n: '<span class="pageNumber"></span>', of: '<span class="totalPages"></span>' })
  return (
    `<style>${HEEBO_CSS}</style>` +
    `<div dir="${s.dir}" style="font-family:Heebo,Arial,sans-serif;font-size:7px;color:#64748b;width:100%;padding:0 14mm;display:flex;justify-content:space-between">` +
    `<span>${esc(s.L.footer({ range }))}</span><span>${page}</span></div>`
  )
}

/** One language's report as a print job: key = language, html with the embedded font, footer from the same table. */
export function reportPdfJob(d: ReportData, s: Strings): PdfJob {
  return { key: s.lang, html: renderReport(d, s, { fontCss: HEEBO_CSS }), footer: footerHtml(s, rangeText(d, s)) }
}

/** Chrome writes one "/Type /Page" object per page ("/Type /Pages" is the page tree). Cross-checked with PyMuPDF in the local check. */
export const countPdfPages = (pdf: Buffer): number => (pdf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length
