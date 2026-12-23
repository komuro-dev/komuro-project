import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

import { DICTIONARIES, tr } from './i18n'
import { IMPORT_COLUMNS } from './import-excel'
import { RELEASES } from './releases'

// every text the code passes to tr(), read from the source itself
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (['reui', 'locales'].includes(e.name) ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) && !e.name.includes('.test.') ? [join(dir, e.name)] : [],
  )
const used = new Set(files('src').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\btr\(\s*'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])))
for (const r of RELEASES) for (const text of [...r.features, ...r.fixes]) used.add(text)
for (const c of IMPORT_COLUMNS) for (const text of [c.about, c.fallback, c.title]) if (/[a-z]/i.test(text) && !/^id(Link)?$/.test(text)) used.add(text)

const placeholders = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort()

test('every text has a translation, with the same placeholders, in every language', () => {
  expect(used.size).toBeGreaterThan(150)
  for (const [language, dictionary] of Object.entries(DICTIONARIES)) {
    if (language === 'pt-BR') continue
    expect([...used].filter((key) => !dictionary[key]), `missing in ${language}`).toEqual([])
    expect(Object.keys(dictionary).filter((key) => !used.has(key)), `unused in ${language}`).toEqual([])
    for (const [key, value] of Object.entries(dictionary)) expect(placeholders(value), `${language}: ${key}`).toEqual(placeholders(key))
  }
})

test('tr fills placeholders and falls back to the Portuguese text', () => {
  expect(tr('{n} dias', { n: 3 })).toBe('3 dias')
  expect(tr('texto sem tradução')).toBe('texto sem tradução')
})

test('the publications are listed newest first, each with something in it', () => {
  expect(RELEASES.map((r) => r.date)).toEqual(RELEASES.map((r) => r.date).sort().reverse())
  for (const r of RELEASES) expect(/^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.features.length + r.fixes.length > 0).toBe(true)
})
