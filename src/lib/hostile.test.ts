// Files made to break the page: each must be refused or handled quickly, never hang, crash or reach Object.prototype.
import { expect, test } from 'vitest'
import { rowsToTasks } from './import-excel'
import { parseTypedDate } from './filter'
import { addDays, addWorkingDays, calendars, endDate, isWorkingDay, schedule, validDate, withDelays, workingDaysBetween, wouldCycle, type Task } from './schedule'
import { parseBook } from './storage'

const t = (id: string, x: object = {}) => ({ id, name: id, start: '2026-12-14', duration: 2, progress: 0, deps: [], ...x })
const file = (tasks: unknown[], holidays: unknown[] = []) => JSON.stringify({ app: 'komuro-project', version: 2, holidays, projects: [{ name: 'x', tasks }] })
const many = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i))

test('dates outside 1900-2200 are refused wherever they come in', () => {
  for (const d of ['0001-01-01', '1899-12-31', '2201-01-01', '9999-12-31', '2026-13-01', '2026-1-1', 20261214, null]) expect(validDate(d)).toBe(false)
  expect(validDate('1900-01-01') && validDate('2200-12-31')).toBe(true)
  expect(() => parseBook(file([t('a', { start: '0001-01-01' })]))).toThrow()
  expect(() => parseBook(file([t('a', { start: '9999-12-01' })]))).toThrow()
  expect(parseBook(file([t('a')], [{ date: '0001-01-01', name: 'x' }, { date: '2026-01-01', name: 'y', until: '9999-12-31' }])).holidays).toEqual([{ date: '2026-01-01', name: 'y' }])
  expect(() => rowsToTasks([['Tarefa', 'Início'], ['x', '01/01/0001']], '2026-12-19')).toThrow()
  expect(parseTypedDate('01/01/0001', '2026-12-19')).toBeNull()
  expect(parseTypedDate('01019999', '2026-12-19')).toBeNull()
})

test('files past the size limits are refused', () => {
  expect(() => parseBook(file(many(5001, (i) => t('a' + i))))).toThrow()
  expect(() => parseBook(file(many(400, (i) => t('a' + i, { deps: many(i, (j) => 'a' + j) }))))).toThrow() // 79 800 links
  expect(() => parseBook(file(many(60, (i) => t('a' + i, { group: true, parentId: i ? 'a' + (i - 1) : undefined }))))).toThrow() // 60 levels deep
  expect(() => parseBook(file([t('a')], many(2001, () => ({ date: '2026-01-01', name: 'x' }))))).toThrow()
  // 1 000 general stretches of 400 days, copied into 1 000 personal calendars
  expect(() => parseBook(file([t('a')], many(2000, (i) => ({ date: addDays('1950-01-01', (i >> 1) * 400), until: addDays('1950-01-01', (i >> 1) * 400 + 399), name: 'x', person: i % 2 ? 'p' + i : undefined }))))).toThrow()
})

test('the largest file accepted is scheduled quickly, whatever its dates and durations', () => {
  const started = performance.now()
  // a chain as long as the limit, in reverse order, every task as old and as long as allowed
  const book = parseBook(file(many(5000, (i) => t('a' + i, { start: '1900-01-01', duration: 10000, delay: 10000, deps: i ? ['a' + (i - 1)] : [] })).reverse()))
  const { general, personal } = calendars(book.holidays)
  const tasks = withDelays(book.projects[0].tasks, general, '2026-12-19', personal)
  const sched = schedule(tasks, general, undefined, personal)
  expect(sched.size).toBe(5000)
  expect(wouldCycle(tasks, 'a0', 'a4999')).toBe(true)
  expect(performance.now() - started).toBeLessThan(5000)
})

test('names of Object.prototype members are plain data', () => {
  const book = parseBook(
    JSON.stringify({
      app: 'komuro-project',
      holidays: [{ date: '2026-12-25', name: '__proto__', person: '__proto__' }],
      projects: [{ name: '__proto__', tasks: [t('__proto__', { assignee: '__proto__' }), t('constructor', { deps: ['__proto__'], parentId: 'toString' }), t('toString', { group: true })], baseline: JSON.parse('{"date":"2026-01-01","tasks":{"__proto__":["2026-01-01","2026-01-02"],"constructor":["2026-01-01","2026-01-02"]}}') }],
    }),
  )
  const { general, personal } = calendars(book.holidays)
  expect(schedule(book.projects[0].tasks, general, '2026-12-19', personal).size).toBe(3)
  expect(Object.keys(book.projects[0].baseline!.tasks).sort()).toEqual(['__proto__', 'constructor'])
  expect(rowsToTasks([['__proto__', 'constructor', 'Tarefa', 'toString'], ['1', '2', 'x', '3']], '2026-12-19')).toHaveLength(1)
  expect(({} as Record<string, unknown>).date).toBeUndefined()
  expect(Object.prototype).not.toHaveProperty('0')
})

test('working days by arithmetic match walking the calendar day by day', () => {
  let seed = 7
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n
  for (let round = 0; round < 300; round++) {
    const holidays = new Set(many(rnd(40), () => addDays('2026-01-01', rnd(500))) as unknown as string[])
    const start = addDays('2025-12-20', rnd(450))
    const n = rnd(120)
    let walked = start
    for (let left = n; left > 0; left--) do walked = addDays(walked, 1); while (!isWorkingDay(walked, holidays))
    expect(addWorkingDays(start, n, holidays)).toBe(walked)
    const end = addDays(start, rnd(200) - 20)
    let count = 0
    for (let d = start; d <= end; d = addDays(d, 1)) if (isWorkingDay(d, holidays)) count++
    expect(workingDaysBetween(start, end, holidays)).toBe(count)
    if (isWorkingDay(start, holidays)) expect(workingDaysBetween(start, endDate(start, n + 1, holidays), holidays)).toBe(n + 1)
  }
  const tasks: Task[] = [t('a')]
  expect(schedule(tasks, new Set()).get('a')).toEqual({ start: '2026-12-14', end: '2026-12-15', due: '2026-12-15', delay: 0 })
})
