import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

import { AI_PROMPTS } from './ai-prompt'
import { LANGUAGES } from './i18n'
import { parseBook } from './storage'

test('every language has a prompt that names every field of the file', () => {
  for (const lang of Object.keys(LANGUAGES) as (keyof typeof LANGUAGES)[])
    for (const field of ['app', 'version', 'projects', 'name', 'tasks', 'holidays', 'id', 'start', 'duration', 'progress', 'delay', 'deps', 'parentId', 'assignee', 'color', 'group', 'date', 'person', 'until', 'baseline'])
      expect(AI_PROMPTS[lang], `${lang}: ${field}`).toContain(`"${field}"`)
})

test('the example inside each prompt is a file the site accepts', () => {
  for (const prompt of Object.values(AI_PROMPTS)) {
    const p = parseBook(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n}\n') + 2))
    expect(p.projects).toHaveLength(1)
    expect(p.projects[0].tasks.map((t) => [t.id, !!t.group, t.duration, t.deps])).toEqual([
      ['1', true, 0, []],
      ['2', false, 5, []],
      ['3', false, 0, ['2']],
    ])
    expect(p.holidays).toHaveLength(1)
  }
})

test('the README shows the same prompt as the site', () => {
  expect(readFileSync('README.md', 'utf8')).toContain(AI_PROMPTS['pt-BR'])
})
