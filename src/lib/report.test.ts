import { expect, test } from 'vitest'
import { fromReport, inert, reportPage } from './report'
import { parseBook } from './storage'

test('script text cannot close its tag or open a comment, and still means the same', () => {
  const js = 'const a = "</script>", b = `<!-- <SCRIPT>`, c = /<\\/script/.test(a), d = 1 < 2'
  const safe = inert(js)
  expect(safe).not.toMatch(/<\/script|<script|<!--/i)
  expect(new Function(`${safe}; return [a, b, c, d]`)()).toEqual(['</script>', '<!-- <SCRIPT>', true, true])
})

test('nothing typed in the project can break out of the report page', () => {
  const evil = '</script><script>alert(1)</script><!--'
  const book = { holidays: [{ date: '2026-12-25', name: evil, person: evil }], projects: [{ name: evil, tasks: [{ id: 'a', name: evil, start: '2026-12-21', duration: 1, progress: 0, deps: [], assignee: evil }] }] }
  const html = reportPage({ book, today: '2026-12-19"><script>', language: 'pt-BR', js: 'run("</script>")', css: 'a{}</style>b{}' })
  // only the page's own three scripts and one style
  expect(html.match(/<script/g)).toHaveLength(3)
  expect(html.match(/<\/script>/g)).toHaveLength(3)
  expect(html.match(/<\/style/g)).toHaveLength(1)
  expect(html).not.toContain('<!--')
  // and the project comes back whole
  const json = fromReport(html)
  expect(parseBook(json)).toMatchObject({ projects: [{ name: evil, tasks: [{ name: evil, assignee: evil }] }], holidays: [{ name: evil, person: evil }] })
})

test('a page that is not a KP report has nothing to open', () => {
  expect(() => fromReport('<!doctype html><html><body><script>alert(1)</script></body></html>')).toThrow()
})
