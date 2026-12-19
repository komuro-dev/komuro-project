// The HTML report is the app itself, in one file that opens anywhere without the site or the internet:
// the compiled script and styles are written into the page together with the project, and an app that
// finds a project in its own page only shows it (see REPORT in App.tsx).

import { getLanguage, tr } from './i18n'
import { escapeXml } from './mspdi'
import { emptyBook, parseBook, serialize, type Book } from './storage'

const ID = 'kp-report'

/** Script text that cannot close its own <script> or open an HTML comment, wherever the "<" sits (string, template or regex). */
export const inert = (js: string) => js.replace(/<(?=\/script|script|!--)/gi, '\\x3c')

/** The projects a report file carries, checked like any opened file; null on the site itself. */
export function embedded(): { book: Book; date: string } | null {
  const el = typeof document === 'undefined' ? null : document.getElementById(ID)
  if (!el) return null
  // the day the report was exported: everything in it is shown as of that day
  const date = /^\d{4}-\d{2}-\d{2}$/.test(el.dataset.date ?? '') ? el.dataset.date! : ''
  try {
    return { book: parseBook(el.textContent ?? ''), date }
  } catch {
    return { book: emptyBook(), date }
  }
}

/**
 * The project file inside a report, so "Abrir" takes a report as well. Only the text is picked out:
 * the page is never run or drawn, and what comes out goes through parseBook like any other file.
 */
export function fromReport(html: string): string {
  const found = html.match(new RegExp(`<script type="application/json" id="${ID}"[^>]*>([\\s\\S]*?)</script>`))
  // reports exported before the project went inside them have nothing to open
  if (!found) throw new Error(tr('Este HTML não traz um projeto do Komuro Project dentro dele. Só os relatórios exportados pelo KP podem ser abertos.'))
  return found[1]
}

/** The report page. `js` and `css` are the app's own compiled files; everything from the project is escaped. */
export function reportPage({ book, today, language, js, css }: { book: Book; today: string; language: string; js: string; css: string }): string {
  return `<!doctype html>
<html lang="${escapeXml(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeXml(book.projects.map((p) => p.name).join(', '))}</title>
<script>
try { var t = localStorage.getItem('kp:theme') } catch (e) {}
if (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.classList.add('dark')
</script>
<style>${css.replaceAll('</style', '<\\/style')}</style>
</head>
<body>
<div id="root"></div>
<script type="application/json" id="${ID}" data-date="${escapeXml(today)}" data-lang="${escapeXml(language)}">${serialize(book).replaceAll('<', '\\u003c')}</script>
<script type="module">${inert(js.replace(/\n\/\/# sourceMappingURL=.*\s*$/, ''))}</script>
</body>
</html>
`
}

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/** The report for the whole file, built from the files this very page is running. */
export async function reportHtml(book: Book, today: string): Promise<string> {
  const script = document.querySelector<HTMLScriptElement>('script[type=module][src]')
  const sheet = document.querySelector<HTMLLinkElement>('link[rel=stylesheet][href]')
  // the development server has no single compiled file to copy
  if (!script || !sheet) throw new Error(tr('O relatório só pode ser gerado na versão publicada do site.'))
  const get = async (url: string) => {
    const response = await fetch(url).catch(() => null)
    if (!response?.ok) throw new Error(tr('Não foi possível montar o relatório. Verifique a conexão e tente de novo.'))
    return response
  }
  const [js, sheetText] = await Promise.all([get(script.src).then((r) => r.text()), get(sheet.href).then((r) => r.text())])
  // the fonts go inside the file too: a page opened from disk cannot fetch them
  let css = sheetText
  for (const url of new Set([...sheetText.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]))) {
    if (url.startsWith('data:')) continue
    const font = await get(new URL(url.replace(/["']/g, ''), sheet.href).href)
    css = css.replaceAll(`url(${url})`, `url(${await dataUrl(await font.blob())})`)
  }
  const page = reportPage({ book, today, language: getLanguage(), js, css })
  // The report may run the two scripts it was exported with and nothing else, and may not reach the network:
  // even a flaw in how the project's text is embedded could not run code or send the project anywhere.
  const hashes = await Promise.all(
    [...page.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map(async (m) => {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[1]))
      return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`
    }),
  )
  const policy = `default-src 'none'; script-src ${hashes.join(' ')}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'`
  return page.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
}
