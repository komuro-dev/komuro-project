import { expect, test } from 'vitest'

import { outline, portfolio, summarize } from './dashboard'
import type { Task } from './schedule'

const task = (id: string, extra: Partial<Task>): Task => ({ id, name: id, start: '2026-12-07', duration: 5, progress: 0, deps: [], ...extra })

// Mon 7 Dec – Fri 18 Dec 2026; "today" is Wed 16 Dec
const project = {
  name: 'P',
  holidays: [],
  tasks: [
    task('g', { group: true }),
    task('done', { parentId: 'g', progress: 100, assignee: 'Ana' }), // 7–11
    task('late', { parentId: 'g', progress: 40, assignee: 'Ana' }), // 7–11, not finished
    task('running', { start: '2026-12-14', progress: 20, assignee: 'Bia' }), // 14–18
    task('todo', { start: '2026-12-17', duration: 2 }), // 17–18
    task('ms', { start: '2026-12-18', duration: 0 }),
  ],
}

test('summarizes status, progress, deadline, groups and people', () => {
  const s = summarize(project, '2026-12-16')
  expect(s.counts).toEqual({ done: 1, late: 1, running: 1, todo: 2 })
  expect([s.start, s.end, s.totalDays, s.elapsedDays, s.remainingDays]).toEqual(['2026-12-07', '2026-12-18', 10, 8, 2])
  // (5×100 + 5×40 + 5×20 + 2×0) / 17 and (5 + 5 + 5×2/5 + 0) / 17
  expect([s.progress, s.planned]).toEqual([47, 71])
  expect(s.late.map((l) => [l.name, l.group, l.daysLate])).toEqual([['late', 'g', 3]])
  expect(s.upcoming.map((l) => l.name)).toEqual(['todo'])
  expect(s.milestones.map((l) => [l.name, l.end])).toEqual([['ms', '2026-12-18']])
  // the late task now runs until today, and so does its group
  // the group, then what opening it shows; loose tasks at the top are not listed
  expect(s.tree).toEqual([
    { id: 'g', name: 'g', parent: undefined, depth: 0, kind: 'group', start: '2026-12-07', end: '2026-12-16', total: 2, done: 1, late: 1, progress: 70 },
    { id: 'done', name: 'done', parent: 'g', depth: 1, kind: 'task', start: '2026-12-07', end: '2026-12-11', progress: 100, status: 'done' },
    { id: 'late', name: 'late', parent: 'g', depth: 1, kind: 'task', start: '2026-12-07', end: '2026-12-16', progress: 40, status: 'late' },
  ])
  // a sub-group counts in every group above it, and an empty one is left out
  const nested = summarize({ name: 'N', holidays: [], tasks: [task('a', { group: true }), task('b', { group: true, parentId: 'a' }), task('x', { parentId: 'b', progress: 100 }), task('y', { parentId: 'a' }), task('empty', { group: true, parentId: 'a' })] }, '2026-12-08')
  expect(nested.tree.map((r) => [r.id, r.depth, r.parent, r.kind === 'group' ? `${r.done}/${r.total}` : r.status, r.progress])).toEqual([['a', 0, undefined, '1/2', 50], ['b', 1, 'a', '1/1', 100], ['x', 2, 'b', 'done', 100], ['y', 1, 'a', 'running', 0]])
  expect(s.people.map((p) => [p.name, p.total, p.late, p.remainingDays])).toEqual([['Ana', 2, 1, 3], ['Bia', 1, 0, 4], ['', 2, 0, 2]])
})

test('an empty project gives zeros, and outline follows the tree', () => {
  expect(summarize({ name: '', tasks: [], holidays: [] }, '2026-12-16')).toMatchObject({ total: 0, progress: 0, planned: 0 })
  expect(outline(project.tasks).map((r) => `${r.depth}${r.task.id}`).slice(0, 4)).toEqual(['0g', '1done', '1late', '0running'])
})

test('the whole file is summarized as one, broken down by project', () => {
  // the same project twice: the same ids on both sides must not mix
  const s = summarize(portfolio({ holidays: [], projects: [{ name: 'Um', tasks: project.tasks }, { name: 'Dois', tasks: project.tasks }, { name: 'Vazio', tasks: [] }] }), '2026-12-16')
  expect(s.total).toBe(10)
  expect(s.counts).toEqual({ done: 2, late: 2, running: 2, todo: 4 })
  expect([s.progress, s.planned]).toEqual([47, 71])
  expect(s.tree.filter((g) => g.kind === 'group' && !g.depth).map((g) => g.kind === 'group' && [g.name, g.total, g.done, g.late])).toEqual([['Um', 5, 1, 1], ['Dois', 5, 1, 1]])
  expect(s.late.map((l) => [l.name, l.group])).toEqual([['late', 'Um'], ['late', 'Dois']])
  expect(s.people.map((p) => [p.name, p.total])).toEqual([['Ana', 4], ['Bia', 2], ['', 4]])
})

test('the baseline tells how far the end of the project moved', () => {
  // the plan kept on 1 Dec ended Fri 11; the project now ends Fri 18: five working days later
  const s = summarize({ ...project, baseline: { date: '2026-12-01', tasks: { done: ['2026-12-07', '2026-12-11'], late: ['2026-12-07', '2026-12-11'], gone: ['2026-12-07', '2027-06-01'] } } }, '2026-12-16')
  expect(s.baseline).toEqual({ date: '2026-12-01', end: '2026-12-11', variance: 5 })
  expect(summarize(project, '2026-12-16').baseline).toBeUndefined()
})

test('inactive tasks are counted apart and left out of every number', () => {
  const t = (id: string, x: Partial<Task> = {}): Task => ({ id, name: id, start: '2026-12-01', duration: 1, progress: 0, deps: [], ...x })
  const s = summarize({ name: 'P', holidays: [], tasks: [t('g', { group: true, inactive: true }), t('a', { parentId: 'g' }), t('b', { progress: 100 }), t('c', { inactive: true })] }, '2026-12-23')
  expect(s).toMatchObject({ total: 1, inactive: 2, progress: 100, counts: { late: 0, done: 1 } })
  expect(s.tree).toEqual([])
})
