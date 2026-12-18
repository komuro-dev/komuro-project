import { expect, test } from 'vitest'
import { duplicate, parseTaskLines, endDate, nextWorkingDay, schedule, workingDaysBetween, wouldCycle, type Task } from './schedule'

const none = new Set<string>()
const task = (id: string, start: string, duration: number, deps: string[] = [], parentId?: string): Task => ({
  id, name: id, start, duration, progress: 0, deps, parentId,
})

// 2026-12-18 is a Friday; 2026-12-25 (Fri) is Christmas.
test('weekends are skipped', () => {
  expect(nextWorkingDay('2026-12-19', none)).toBe('2026-12-21')
  expect(endDate('2026-12-18', 1, none)).toBe('2026-12-18')
  expect(endDate('2026-12-18', 3, none)).toBe('2026-12-22')
  expect(workingDaysBetween('2026-12-18', '2026-12-22', none)).toBe(3)
})

test('holidays are skipped', () => {
  const h = new Set(['2026-12-25'])
  expect(nextWorkingDay('2026-12-25', h)).toBe('2026-12-28')
  expect(endDate('2026-12-24', 2, h)).toBe('2026-12-28')
})

test('successor starts the working day after its predecessor ends', () => {
  const s = schedule([task('b', '2026-12-01', 2, ['a']), task('a', '2026-12-17', 2)], none)
  expect(s.get('a')).toEqual({ start: '2026-12-17', end: '2026-12-18' })
  expect(s.get('b')).toEqual({ start: '2026-12-21', end: '2026-12-22' })
})

test('own start wins when later than predecessors; milestone sits on the last day of its predecessor', () => {
  const s = schedule([task('a', '2026-12-17', 1), task('m', '2026-12-01', 0, ['a']), task('c', '2026-12-01', 1, ['m']), task('late', '2026-12-30', 1, ['a'])], none)
  expect(s.get('m')).toEqual({ start: '2026-12-17', end: '2026-12-17' })
  expect(s.get('c')!.start).toBe('2026-12-18')
  expect(s.get('late')!.start).toBe('2026-12-30')
})

test('cycles do not hang; a group spans what is inside it', () => {
  const tasks = [task('a', '2026-12-17', 1, ['b']), task('b', '2026-12-17', 1, ['a']), { ...task('g', '2026-12-01', 1), group: true }, task('child', '2026-12-17', 2, [], 'g'), { ...task('empty', '2026-12-01', 1), group: true }]
  const s = schedule(tasks, none)
  expect(s.has('a') && s.has('b') && s.has('child')).toBe(true)
  expect(s.get('g')).toEqual({ start: '2026-12-17', end: '2026-12-18' })
  expect(s.has('empty')).toBe(false)
  expect(wouldCycle(tasks, 'child', 'a')).toBe(false)
  expect(wouldCycle([task('a', '2026-12-17', 1), task('b', '2026-12-17', 1, ['a'])], 'a', 'b')).toBe(true)
})

import { parseProject, serialize } from './storage'

test('project file round-trips and bad files are rejected', () => {
  const p = { name: 'X', holidays: [{ date: '2026-12-25', name: 'Natal' }], tasks: [{ ...task('a', '2026-12-17', 2), group: true }, { ...task('b', '2026-12-17', 1, [], 'a'), assignee: 'Ana' }] }
  expect(parseProject(serialize(p))).toEqual({ ...p, tasks: p.tasks.map((t) => ({ ...t, color: undefined })) })
  // files from before groups existed: whatever has tasks inside it is a group
  const old = { ...p, tasks: [{ ...task('a', '2026-12-17', 2, ['b']) }, task('b', '2026-12-17', 1, [], 'a')] }
  expect(parseProject(serialize(old)).tasks[0]).toMatchObject({ group: true, deps: [] })
  expect(() => parseProject('{"tasks":[]}')).toThrow()
  expect(() => parseProject('not json')).toThrow()
  const loop = { app: 'komuro-project', holidays: [], tasks: [{ id: 'a', start: '2026-01-01', parentId: 'b' }, { id: 'b', start: '2026-01-01', parentId: 'a' }, { id: 'c', start: '2026-01-01', parentId: 'zz', color: 'red;x' }] }
  const parsed = parseProject(JSON.stringify(loop)).tasks
  expect(parsed.filter((t) => t.parentId).length).toBeLessThan(2)
  expect(parsed[2]).toMatchObject({ parentId: undefined, color: undefined })
})

test('duplicating a group copies what is inside and keeps the links between the copies', () => {
  const g: Task = { ...task('g', '2026-12-17', 0), group: true }
  const tasks = [task('x', '2026-12-17', 1), g, { ...task('a', '2026-12-17', 2, ['x']), parentId: 'g' }, { ...task('b', '2026-12-17', 1, ['a']), parentId: 'g' }, task('z', '2026-12-17', 1, ['b'])]
  let n = 0
  const out = duplicate(tasks, 'g', (name) => `${name} 2`, () => `n${++n}`)
  expect(out.map((t) => t.id)).toEqual(['x', 'g', 'a', 'b', 'n1', 'n2', 'n3', 'z'])
  expect(out[4]).toMatchObject({ name: 'g 2', group: true, parentId: undefined })
  expect(out[5]).toMatchObject({ name: 'a', parentId: 'n1', deps: ['x'] }) // outside link kept
  expect(out[6]).toMatchObject({ name: 'b', parentId: 'n1', deps: ['n2'] }) // inside link follows the copy
  expect(out[7].deps).toEqual(['b']) // nothing else changed
  expect(tasks).toHaveLength(5)
  expect(schedule(out, new Set()).size).toBe(8) // no cycle was created

  const one = duplicate(tasks, 'a', (name) => `${name} 2`, () => 'c')
  expect(one.map((t) => t.id)).toEqual(['x', 'g', 'a', 'c', 'b', 'z'])
  expect(one[3]).toMatchObject({ name: 'a 2', parentId: 'g', deps: ['x'] })
  expect(duplicate(tasks, 'nope', (x) => x, () => 'c')).toEqual(tasks)
})

test('lines typed in bulk: >> opens a group, >>> goes inside it, the rest are loose tasks', () => {
  const text = '>> Grupo 1\n>>> item 1\n>>>item 2\n\ntarefa solta\n  >>   Grupo 2  \n>>> item 3\n>>\n'
  expect(parseTaskLines(text).map((l) => `${l.kind}:${l.name}`)).toEqual([
    'group:Grupo 1', 'inside:item 1', 'inside:item 2', 'task:tarefa solta', 'group:Grupo 2', 'inside:item 3',
  ])
  // nothing to be inside of yet
  expect(parseTaskLines('>>> sem grupo\nsolta')).toEqual([{ name: 'sem grupo', kind: 'task' }, { name: 'solta', kind: 'task' }])
})
