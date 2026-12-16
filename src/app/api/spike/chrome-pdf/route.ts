// THROWAWAY (chrome-spike). Never merged. Guarded by CHROME_SPIKE_TOKEN; emails only CHROME_SPIKE_TO.
import nodemailer from 'nodemailer'
import { timingSafeEqual } from 'node:crypto'
import { printPdfs } from '@/lib/spike/chrome-pdf/pdf'

export const runtime = 'nodejs'
export const maxDuration = 120
export const dynamic = 'force-dynamic'

function authorized(request: Request): boolean {
  const expected = process.env.CHROME_SPIKE_TOKEN
  if (!expected) return false
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '')
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response('Unauthorized', { status: 401 })
  const url = new URL(request.url)
  const { pdfs, timings } = await printPdfs()

  if (url.searchParams.get('send') === '1') {
    const to = process.env.CHROME_SPIKE_TO
    if (!to || !process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
      return Response.json({ error: 'CHROME_SPIKE_TO / GMAIL_USER / GMAIL_APP_PASSWORD missing in this environment', timings }, { status: 500 })
    }
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    })
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to,
      subject: 'Chrome PDF spike (throwaway)',
      text: 'English and Hebrew sample PDFs from the Vercel preview.',
      attachments: [
        { filename: 'spike-en.pdf', content: pdfs.en, contentType: 'application/pdf' },
        { filename: 'spike-he.pdf', content: pdfs.he, contentType: 'application/pdf' },
      ],
    })
    return Response.json({ sent: true, timings })
  }

  const lang = url.searchParams.get('lang') === 'he' ? 'he' : 'en'
  return new Response(new Uint8Array(pdfs[lang]), {
    headers: { 'content-type': 'application/pdf', 'x-spike-timings': JSON.stringify(timings) },
  })
}
