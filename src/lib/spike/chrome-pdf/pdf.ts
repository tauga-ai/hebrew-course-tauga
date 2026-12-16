// THROWAWAY (chrome-spike). Never merged.
import chromium from '@sparticuz/chromium'
import puppeteer from 'puppeteer-core'
import { pageHtml, type Lang } from './html'
import { HEEBO_CSS } from './font.generated'

// עמוד = "Page", מתוך = "of" (spike sample wording, not approved)
const FOOTER_WORDS = { en: ['Page', 'of'], he: ['עמוד', 'מתוך'] } as const
const footer = (lang: Lang) =>
  `<style>${HEEBO_CSS}</style><div style="font-family:Heebo,sans-serif;font-size:8px;width:100%;text-align:center">${FOOTER_WORDS[lang][0]} <span class="pageNumber"></span> ${FOOTER_WORDS[lang][1]} <span class="totalPages"></span></div>`

let warm = false // true after the first invocation on this instance

export async function printPdfs() {
  const t0 = Date.now()
  const browser = await puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
    executablePath: await chromium.executablePath(),
    headless: 'shell',
  })
  const launchMs = Date.now() - t0
  try {
    const pdfs = {} as Record<Lang, Buffer>
    const renderMs: Record<string, number> = {}
    for (const lang of ['en', 'he'] as const) {
      const t1 = Date.now()
      const page = await browser.newPage()
      await page.setContent(pageHtml(lang), { waitUntil: 'load' })
      await page.evaluateHandle('document.fonts.ready')
      pdfs[lang] = Buffer.from(await page.pdf({
        format: 'A4',
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: footer(lang),
      }))
      await page.close()
      renderMs[lang] = Date.now() - t1
    }
    const wasWarm = warm
    warm = true
    return {
      pdfs,
      timings: {
        cold: !wasWarm, launchMs, renderMs, totalMs: Date.now() - t0,
        rssMb: Math.round(process.memoryUsage().rss / 1048576),
        bytes: { en: pdfs.en.length, he: pdfs.he.length },
      },
    }
  } finally {
    await browser.close() // always, even on error
  }
}
