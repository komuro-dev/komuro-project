import { expect, test } from 'vitest'
import { calendars, daysOf, variance, duplicate, groupProgress, inactiveIds, parseTaskLines, endDate, nextWorkingDay, schedule, withDelays, workingDaysBetween, wouldCycle, type Task } from './schedule'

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
  expect(s.get('a')).toMatchObject({ start: '2026-12-17', end: '2026-12-18' })
  expect(s.get('b')).toMatchObject({ start: '2026-12-21', end: '2026-12-22' })
})

test('own start wins when later than predecessors; milestone sits on the last day of its predecessor', () => {
  const s = schedule([task('a', '2026-12-17', 1), task('m', '2026-12-01', 0, ['a']), task('c', '2026-12-01', 1, ['m']), task('late', '2026-12-30', 1, ['a'])], none)
  expect(s.get('m')).toMatchObject({ start: '2026-12-17', end: '2026-12-17' })
  expect(s.get('c')!.start).toBe('2026-12-18')
  expect(s.get('late')!.start).toBe('2026-12-30')
})

test('cycles do not hang; a group spans what is inside it', () => {
  const tasks = [task('a', '2026-12-17', 1, ['b']), task('b', '2026-12-17', 1, ['a']), { ...task('g', '2026-12-01', 1), group: true }, task('child', '2026-12-17', 2, [], 'g'), { ...task('empty', '2026-12-01', 1), group: true }]
  const s = schedule(tasks, none)
  expect(s.has('a') && s.has('b') && s.has('child')).toBe(true)
  expect(s.get('g')).toMatchObject({ start: '2026-12-17', end: '2026-12-18' })
  expect(s.has('empty')).toBe(false)
  expect(wouldCycle(tasks, 'child', 'a')).toBe(false)
  expect(wouldCycle([task('a', '2026-12-17', 1), task('b', '2026-12-17', 1, ['a'])], 'a', 'b')).toBe(true)
})

import { parseBook, serialize } from './storage'

test('file round-trips, files from before tabs still open, and bad files are rejected', () => {
  const tasks = [{ ...task('a', '2026-12-17', 2), group: true }, { ...task('b', '2026-12-17', 1, [], 'a'), assignee: 'Ana' }]
  const holidays = [{ date: '2026-12-25', name: 'Natal' }]
  const clean = tasks.map((t) => ({ ...t, color: undefined, delay: undefined }))
  // the same ids in two projects are fine: they only have to be unique inside one
  const book = { holidays, projects: [{ name: 'X', tasks }, { name: 'Y', tasks }] }
  expect(parseBook(serialize(book))).toEqual({ holidays: [{ ...holidays[0], person: undefined }], projects: [{ name: 'X', tasks: clean }, { name: 'Y', tasks: clean }] })
  // version 1: one project, with its name and tasks at the top
  const v1 = (t: unknown[]) => JSON.stringify({ app: 'komuro-project', version: 1, name: 'Antigo', tasks: t, holidays })
  expect(parseBook(v1(tasks))).toMatchObject({ projects: [{ name: 'Antigo', tasks: [{ id: 'a' }, { id: 'b' }] }], holidays: [{ date: '2026-12-25' }] })
  // files from before groups existed: whatever has tasks inside it is a group
  expect(parseBook(v1([{ ...task('a', '2026-12-17', 2, ['b']) }, task('b', '2026-12-17', 1, [], 'a')])).projects[0].tasks[0]).toMatchObject({ group: true, deps: [] })
  expect(() => parseBook('{"tasks":[]}')).toThrow()
  expect(() => parseBook('not json')).toThrow()
  expect(() => parseBook(JSON.stringify({ app: 'komuro-project', holidays: [], projects: [] }))).toThrow()
  expect(() => parseBook(JSON.stringify({ app: 'komuro-project', holidays: [], projects: [{ name: 'x' }] }))).toThrow()
  expect(() => parseBook(v1([task('a', '2026-12-17', 1), task('a', '2026-12-17', 1)]))).toThrow()
  const loop = { app: 'komuro-project', holidays: [], tasks: [{ id: 'a', start: '2026-01-01', parentId: 'b' }, { id: 'b', start: '2026-01-01', parentId: 'a' }, { id: 'c', start: '2026-01-01', parentId: 'zz', color: 'red;x' }] }
  const parsed = parseBook(JSON.stringify(loop)).projects[0].tasks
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

test('a task not done by its end is late: it stretches to today and pushes what follows', () => {
  // 2026-12-14 is a Monday; today is Friday the 18th
  const tasks: Task[] = [
    task('a', '2026-12-14', 2), // planned end Tue 15, three working days late
    task('b', '2026-12-01', 2, ['a']),
    { ...task('done', '2026-12-07', 2), progress: 100, delay: 4 }, // finished late: the record stays
    { ...task('fine', '2026-12-07', 2), progress: 100 },
    { ...task('m', '2026-12-16', 0) }, // milestone not reached
    { ...task('g', '2026-12-01', 0), group: true },
    task('child', '2026-12-10', 1, [], 'g'),
  ]
  const fresh = withDelays(tasks, none, '2026-12-18')
  expect(fresh.map((t) => t.delay ?? 0)).toEqual([3, 0, 4, 0, 2, 0, 6])
  const s = schedule(fresh, none)
  expect(s.get('a')).toEqual({ start: '2026-12-14', end: '2026-12-18', due: '2026-12-15', delay: 3 })
  expect(s.get('b')!.start).toBe('2026-12-21') // after the late end, so it is not late itself
  expect(s.get('done')).toMatchObject({ due: '2026-12-08', end: '2026-12-14', delay: 4 })
  expect(s.get('m')).toMatchObject({ due: '2026-12-16', end: '2026-12-18' })
  expect(s.get('g')).toMatchObject({ start: '2026-12-10', due: '2026-12-10', end: '2026-12-18', delay: 6 })
  // a group is late by what the delays inside it cost, even when its last task is one that was only pushed
  const chain = withDelays([{ ...task('g', '2026-12-01', 0), group: true }, task('a', '2026-12-14', 2, [], 'g'), task('b', '2026-12-01', 2, ['a'], 'g')], none, '2026-12-18')
  expect(schedule(chain, none).get('g')).toEqual({ start: '2026-12-14', end: '2026-12-22', due: '2026-12-17', delay: 3 })
  // nothing to update the second time, and a task fixed by a longer plan stops being late
  expect(withDelays(fresh, none, '2026-12-18')).toBe(fresh)
  expect(withDelays(fresh.map((t) => (t.id === 'a' ? { ...t, duration: 5 } : t)), none, '2026-12-18')[0].delay).toBeUndefined()
  // on a weekend nothing gets later than it was on Friday
  expect(withDelays(tasks, none, '2026-12-20')[0].delay).toBe(3)
})

test("a person's day off is skipped only in that person's tasks", () => {
  // Mon 2026-12-21 is Ana's day off; Fri 25 is a holiday for everyone
  const { general, personal } = calendars([{ date: '2026-12-25', name: 'Natal' }, { date: '2026-12-21', name: 'Férias', person: 'Ana' }])
  expect([...general]).toEqual(['2026-12-25'])
  const tasks = [
    { ...task('ana', '2026-12-21', 4), assignee: 'Ana' },
    { ...task('bia', '2026-12-21', 4), assignee: 'Bia' },
    task('nobody', '2026-12-21', 4),
    task('after', '2026-12-01', 1, ['ana']),
  ]
  const s = schedule(tasks, general, undefined, personal)
  // Ana: Tue 22, Wed 23, Thu 24, then over Christmas and the weekend to Mon 28
  expect(s.get('ana')).toMatchObject({ start: '2026-12-22', end: '2026-12-28' })
  expect(s.get('bia')).toMatchObject({ start: '2026-12-21', end: '2026-12-24' })
  expect(s.get('nobody')).toMatchObject({ start: '2026-12-21', end: '2026-12-24' })
  expect(s.get('after')).toMatchObject({ start: '2026-12-29' })
  // her day off is not a day of delay either
  expect(schedule([{ ...task('x', '2026-12-18', 1), assignee: 'Ana' }], general, '2026-12-22', personal).get('x')).toMatchObject({ delay: 1 })
})

test('a stretch of days off covers every day up to "until", for everyone or for one person', () => {
  expect(daysOf({ date: '2026-12-30', name: '' })).toEqual(['2026-12-30'])
  expect(daysOf({ date: '2026-12-30', name: '', until: '2027-01-02' })).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  // a wrong year must not hang the page
  expect(daysOf({ date: '2026-01-01', name: '', until: '9999-01-01' }).length).toBe(400)
  const { general, personal } = calendars([{ date: '2026-12-24', name: 'Recesso', until: '2026-12-25' }, { date: '2026-12-21', name: 'Férias', person: 'Ana', until: '2026-12-23' }])
  expect([...general]).toEqual(['2026-12-24', '2026-12-25'])
  // Ana is away Mon 21 to Wed 23, then the break and the weekend: her 2 days run Mon 28 and Tue 29
  const s = schedule([{ ...task('a', '2026-12-21', 2), assignee: 'Ana' }, task('b', '2026-12-21', 2)], general, undefined, personal)
  expect(s.get('a')).toMatchObject({ start: '2026-12-28', end: '2026-12-29' })
  expect(s.get('b')).toMatchObject({ start: '2026-12-21', end: '2026-12-22' })
})

test('variance counts working days, later or earlier', () => {
  // Fri 18 to Tue 22 is two working days later; the other way round, two earlier
  expect(variance('2026-12-18', '2026-12-22', none)).toBe(2)
  expect(variance('2026-12-22', '2026-12-18', none)).toBe(-2)
  expect(variance('2026-12-18', '2026-12-18', none)).toBe(0)
})

test('baseline and day-off stretches survive the file, and what is malformed in them is dropped', () => {
  const file = (extra: object, holiday: object) => JSON.stringify({ app: 'komuro-project', version: 2, holidays: [{ date: '2026-12-24', name: 'x', ...holiday }], projects: [{ name: 'P', tasks: [task('a', '2026-12-17', 2)], ...extra }] })
  const ok = parseBook(file({ baseline: { date: '2026-12-01', tasks: { a: ['2026-12-17', '2026-12-18'], bad: ['x', 'y'], worse: 5 } } }, { until: '2026-12-26' }))
  expect(ok.projects[0].baseline).toEqual({ date: '2026-12-01', tasks: { a: ['2026-12-17', '2026-12-18'] } })
  expect(ok.holidays[0].until).toBe('2026-12-26')
  expect(parseBook(serialize(ok))).toEqual(ok)
  const bad = parseBook(file({ baseline: { date: 'yesterday', tasks: {} } }, { until: '2026-12-01' }))
  expect(bad.projects[0].baseline).toBeUndefined()
  expect(bad.holidays[0].until).toBeUndefined()
})

test('a group shows the progress of what is inside it, longer tasks weighing more', () => {
  const t = (id: string, x: Partial<Task>): Task => ({ id, name: id, start: '2026-12-14', duration: 1, progress: 0, deps: [], ...x })
  const pct = groupProgress([
    t('fase', { group: true }),
    t('sub', { group: true, parentId: 'fase' }),
    t('a', { parentId: 'fase', duration: 1, progress: 100 }),
    t('b', { parentId: 'sub', duration: 3, progress: 0 }),
    t('marcos', { group: true }),
    t('m1', { parentId: 'marcos', duration: 0, progress: 100 }),
    t('m2', { parentId: 'marcos', duration: 0, progress: 0 }),
    t('vazio', { group: true }),
  ])
  expect([...pct]).toEqual([['fase', 25], ['sub', 0], ['marcos', 50]])
})

test('an inactive task or group stays in the list but out of the plan', () => {
  const none = new Set<string>()
  const t = (id: string, x: Partial<Task> = {}): Task => ({ id, name: id, start: '2026-12-14', duration: 2, progress: 0, deps: [], ...x })
  // g [a (inactive), b after a], h (inactive group) [c, sub [d after c]]
  const tasks = [
    t('g', { group: true }), t('a', { parentId: 'g', inactive: true, duration: 5 }), t('b', { parentId: 'g', deps: ['a'], progress: 50 }),
    t('h', { group: true, inactive: true }), t('c', { parentId: 'h' }), t('sub', { group: true, parentId: 'h' }), t('d', { parentId: 'sub', deps: ['c'], delay: 3, progress: 100 }),
  ]
  expect([...inactiveIds(tasks)].sort()).toEqual(['a', 'c', 'd', 'h', 'sub'])
  const s = schedule(tasks, none, '2026-12-23')
  // never late, even with the planned end long past
  expect(s.get('a')).toMatchObject({ start: '2026-12-14', end: '2026-12-18', delay: 0 })
  // b is not pushed by the inactive a, and is late on its own account
  expect(s.get('b')).toMatchObject({ start: '2026-12-14', due: '2026-12-15', delay: 6 })
  // the group counts only b
  expect(s.get('g')).toMatchObject({ start: '2026-12-14', end: '2026-12-23' })
  expect(groupProgress(tasks).get('g')).toBe(50)
  // inside the inactive group the tasks still follow each other, and the group shows their dates
  expect(s.get('d')).toMatchObject({ start: '2026-12-16', end: '2026-12-17', delay: 0 })
  expect(s.get('h')).toMatchObject({ start: '2026-12-14', end: '2026-12-17', delay: 0 })
  expect(groupProgress(tasks).get('sub')).toBe(100)
  // the delay recorded on d is kept for when it comes back; b gets today's
  const fresh = withDelays(tasks, none, '2026-12-23')
  expect(fresh.find((x) => x.id === 'd')!.delay).toBe(3)
  expect(fresh.find((x) => x.id === 'a')!.delay).toBeUndefined()
  expect(fresh.find((x) => x.id === 'b')!.delay).toBe(6)
})
