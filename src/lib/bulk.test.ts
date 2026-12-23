import { expect, test } from 'vitest'

import { groupTogether, moveInto, patchTasks, removeTasks, shiftDates, tasksIn, tops, within } from './bulk'
import type { Task } from './schedule'

const t = (id: string, x: Partial<Task> = {}): Task => ({ id, name: id, start: '2026-12-14', duration: 1, progress: 0, deps: [], ...x })
// g1 [a, sub [b]], c, g2 [d]
const tasks = [t('g1', { group: true }), t('a', { parentId: 'g1' }), t('sub', { group: true, parentId: 'g1' }), t('b', { parentId: 'sub', deps: ['a'] }), t('c', { deps: ['b'] }), t('g2', { group: true }), t('d', { parentId: 'g2' })]
const shape = (list: Task[]) => list.map((x) => `${x.id}${x.parentId ? `<${x.parentId}` : ''}`)

test('a selected group stands for everything inside it', () => {
  expect([...within(tasks, ['g1'])]).toEqual(['g1', 'a', 'sub', 'b'])
  expect([...tasksIn(tasks, ['g1', 'c'])]).toEqual(['a', 'b', 'c'])
  // a row inside another selected row is not handled twice
  expect(tops(tasks, ['b', 'g1', 'c', 'sub'])).toEqual(['g1', 'c'])
  expect(patchTasks(tasks, ['sub', 'd'], () => ({ progress: 100 })).filter((x) => x.progress === 100).map((x) => x.id)).toEqual(['b', 'd'])
})

test('deleting takes what is inside and the links that pointed there', () => {
  const left = removeTasks(tasks, ['sub', 'd'])
  expect(shape(left)).toEqual(['g1', 'a<g1', 'c', 'g2'])
  expect(left.find((x) => x.id === 'c')!.deps).toEqual([])
})

test('moving rows into a group, out of every group, and never a group into itself', () => {
  expect(shape(moveInto(tasks, ['a', 'c'], 'g2'))).toEqual(['g1', 'a<g2', 'sub<g1', 'b<sub', 'c<g2', 'g2', 'd<g2'])
  expect(shape(moveInto(tasks, ['b'], undefined))).toContain('b')
  expect(moveInto(tasks, ['g1'], 'sub')).toBe(tasks)
  // only the top of what was picked moves; what is inside goes along untouched
  expect(shape(moveInto(tasks, ['g1', 'a'], 'g2')).slice(0, 2)).toEqual(['g1<g2', 'a<g1'])
})

test('a new group gathers the selection where its first row was', () => {
  const fresh = t('new', { name: 'Novo' })
  // rows of different groups: the new group goes to the top level
  expect(shape(groupTogether(tasks, ['a', 'c'], fresh))).toEqual(['g1', 'new', 'a<new', 'sub<g1', 'b<sub', 'c<new', 'g2', 'd<g2'])
  // rows that shared a group: the new one stays inside it
  expect(shape(groupTogether(tasks, ['a', 'sub'], fresh)).slice(0, 5)).toEqual(['g1', 'new<g1', 'a<new', 'sub<new', 'b<sub'])
  expect(groupTogether(tasks, ['nope'], fresh)).toBe(tasks)
})

test('dates shift by working days of each task, forwards and back', () => {
  const natal = new Set(['2026-12-25'])
  const ana = new Map([['Ana', new Set(['2026-12-25', '2026-12-15'])]])
  const list = [t('x', { start: '2026-12-24' }), t('y', { assignee: 'Ana' }), t('g', { group: true }), t('z', { parentId: 'g' })]
  const later = shiftDates(list, ['x', 'y', 'g'], 2, natal, ana)
  // Thu 24 + 2 skips Christmas and the weekend; Ana also skips the 15th
  expect(later.map((x) => x.start)).toEqual(['2026-12-29', '2026-12-17', '2026-12-14', '2026-12-16'])
  expect(shiftDates(later, ['x', 'y', 'g'], -2, natal, ana).map((x) => x.start)).toEqual(list.map((x) => x.start))
})
