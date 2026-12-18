import { expect, test } from 'vitest'

import { parseTypedDate, visibleIds } from './filter'
import { schedule, type Task } from './schedule'

test('typed dates are day first and borrow what is missing from today', () => {
  const today = '2026-12-18'
  expect(parseTypedDate('7', today)).toBe('2026-12-07')
  expect(parseTypedDate('17', today)).toBe('2026-12-17')
  expect(parseTypedDate('05/03', today)).toBe('2026-03-05')
  expect(parseTypedDate('5/3/27', today)).toBe('2027-03-05')
  expect(parseTypedDate('17/12/2026', today)).toBe('2026-12-17')
  expect(parseTypedDate('17-12-26', today)).toBe('2026-12-17')
  expect(parseTypedDate('29/02/28', today)).toBe('2028-02-29')
  expect(parseTypedDate('0503', today)).toBe('2026-03-05')
  expect(parseTypedDate('050327', today)).toBe('2027-03-05')
  expect(parseTypedDate('05032027', today)).toBe('2027-03-05')
  for (const bad of ['', 'abc', '31/02', '29/02/27', '0', '32', '1/13', '1/2/3', '1/2/026', '1/2/3/4', '12/17/26', '123', '12345', '1234567', '3102', '171326'])
    expect(parseTypedDate(bad, today), bad).toBeNull()
})

const task = (id: string, name: string, extra: Partial<Task> = {}): Task => ({ id, name, start: '2026-12-17', duration: 1, progress: 0, deps: [], ...extra })
const tasks: Task[] = [
  task('g', 'IND-CAP-001 Orçamento', { group: true }),
  task('a', 'Ficha técnica', { parentId: 'g', assignee: 'Mariana Primo', duration: 7 }),
  task('b', 'Ficha Upstream', { parentId: 'g', progress: 100 }),
  task('c', 'Contrato', { parentId: 'g', start: '2026-12-18', duration: 10 }),
  task('e', 'Vazio', { group: true }),
  task('z', 'Solta', { assignee: 'Caio' }),
]
const show = (filters: Parameters<typeof visibleIds>[2]) => {
  const ids = visibleIds(tasks, schedule(tasks, new Set()), filters)
  return ids && [...ids].sort().join('')
}

test('no filter means everything', () => {
  expect(show({})).toBeNull()
  expect(show({ name: '  ' })).toBeNull()
})

test('each column filters the tasks and keeps their groups', () => {
  expect(show({ name: 'FICHA' })).toBe('abg')
  expect(show({ name: 'tecnica' })).toBe('ag') // accents do not matter
  expect(show({ name: 'ind-cap' })).toBe('abcg') // a group's name brings what is inside it
  expect(show({ name: 'vazio' })).toBe('e')
  expect(show({ assignee: 'primo' })).toBe('ag')
  expect(show({ start: '18/12' })).toBe('cg')
  expect(show({ start: '17/12/2026' })).toBe('abgz')
  expect(show({ end: '25/12' })).toBe('ag')
  expect(show({ days: '1' })).toBe('bgz') // exactly 1, not 10
  expect(show({ progress: '100%' })).toBe('bg')
  expect(show({ progress: '0' })).toBe('acgz')
  expect(show({ name: 'ficha', days: '7' })).toBe('ag')
  expect(show({ name: 'nada disso' })).toBe('')
  expect(show({ days: 'x' })).toBe('')
})

test('the name filter can look only at groups or only at tasks', () => {
  const scoped = (name: string, scope: 'group' | 'task') => {
    const ids = visibleIds(tasks, schedule(tasks, new Set()), { name }, scope)
    return ids && [...ids].sort().join('')
  }
  expect(scoped('ind-cap', 'group')).toBe('abcg') // the group and everything inside it
  expect(scoped('ficha', 'group')).toBe('') // a task's name does not count
  expect(scoped('vazio', 'group')).toBe('e')
  expect(scoped('ficha', 'task')).toBe('abg')
  expect(scoped('ind-cap', 'task')).toBe('') // a group's name does not count
})
