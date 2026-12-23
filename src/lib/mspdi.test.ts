import { expect, test } from 'vitest'
import { toMspdi } from './mspdi'
import type { Task } from './schedule'

const task = (t: Partial<Task> & { id: string }): Task => ({ name: t.id, start: '2026-12-01', duration: 1, progress: 0, deps: [], ...t })

// Mon 2026-12-21; Christmas (Fri 25) is a holiday. The group is listed after its
// children on purpose: the XML must still come out in outline order.
const xml = toMspdi({
  name: 'Site <novo> & "cia"',
  holidays: [{ date: '2026-12-25', name: "Natal d'ouro <&>" }],
  tasks: [
    task({ id: 'a', name: 'Análise & <desenho>', start: '2026-12-21', duration: 4, progress: 100, parentId: 'g', assignee: 'Ana & Cia' }),
    task({ id: 'b', name: 'Desenvolvimento', duration: 3, progress: 40, deps: ['a', 'a', 'g', 'gone'], parentId: 'g', assignee: 'Ana & Cia' }),
    task({ id: 'g', name: 'Fase 1', group: true }),
    task({ id: 'm', name: 'Entrega', duration: 0, deps: ['b'] }),
    task({ id: 'e', name: 'Vazio', group: true, start: '2026-12-26' }),
  ],
})
const tasks = [...xml.matchAll(/<Task>.*?<\/Task>/g)].map((m) => m[0])
const field = (t: string, name: string) => t.match(new RegExp(`<${name}>(.*?)</${name}>`))?.[1]

test('project, escaping and calendar', () => {
  expect(xml).toContain('<Project xmlns="http://schemas.microsoft.com/project">')
  expect(xml).toContain('<Name>Site &lt;novo&gt; &amp; &quot;cia&quot;</Name>')
  expect(xml).toContain('<StartDate>2026-12-21T08:00:00</StartDate><FinishDate>2026-12-30T17:00:00</FinishDate>')
  expect(xml).toContain('<WeekDay><DayType>1</DayType><DayWorking>0</DayWorking></WeekDay>')
  expect(xml).toContain('<WeekDay><DayType>7</DayType><DayWorking>0</DayWorking></WeekDay>')
  expect(xml.match(/<DayWorking>1<\/DayWorking>/g)).toHaveLength(5)
  expect(xml).toContain('<WeekDay><DayType>0</DayType><DayWorking>0</DayWorking><TimePeriod><FromDate>2026-12-25T00:00:00</FromDate>')
  expect(xml).toContain('<Name>Natal d&apos;ouro &lt;&amp;&gt;</Name><Type>1</Type><DayWorking>0</DayWorking></Exception>')
  expect(xml).not.toMatch(/&(?!(amp|lt|gt|quot|apos);)/)
})

test('tasks: outline, scheduled dates, links, milestone', () => {
  expect(tasks.map((t) => [field(t, 'UID'), field(t, 'WBS'), field(t, 'OutlineLevel'), field(t, 'Name')])).toEqual([
    ['1', '1', '1', 'Fase 1'],
    ['2', '1.1', '2', 'Análise &amp; &lt;desenho&gt;'],
    ['3', '1.2', '2', 'Desenvolvimento'],
    ['4', '2', '1', 'Entrega'],
    ['5', '3', '1', 'Vazio'],
  ])
  const [group, a, b, m, empty] = tasks

  expect([field(group, 'Summary'), field(group, 'Type'), field(group, 'PercentComplete')]).toEqual(['1', '1', undefined])
  expect([field(empty, 'Summary'), field(empty, 'Start'), field(empty, 'Finish')]).toEqual(['1', '2026-12-28T08:00:00', '2026-12-28T17:00:00'])
  expect(field(a, 'Type')).toBe('0')
  expect([field(group, 'Start'), field(group, 'Finish')]).toEqual(['2026-12-21T08:00:00', '2026-12-30T17:00:00'])
  expect(group).not.toContain('PredecessorLink')

  expect([field(a, 'Start'), field(a, 'Finish'), field(a, 'Duration')]).toEqual(['2026-12-21T08:00:00', '2026-12-24T17:00:00', 'PT32H0M0S'])
  expect([field(a, 'PercentComplete'), field(a, 'ConstraintType'), field(a, 'ConstraintDate')]).toEqual(['100', '4', '2026-12-21T08:00:00'])

  // scheduled after "a" and over the holiday and weekend, not on its stored 2026-12-01
  expect([field(b, 'Start'), field(b, 'Finish'), field(b, 'Duration')]).toEqual(['2026-12-28T08:00:00', '2026-12-30T17:00:00', 'PT24H0M0S'])
  expect([field(b, 'PercentComplete'), field(b, 'ConstraintType'), field(b, 'Milestone')]).toEqual(['40', '0', '0'])
  // finish-to-start to "a" once; the group and the unknown id are dropped
  expect(b.match(/<PredecessorLink>.*?<\/PredecessorLink>/g)).toEqual([
    '<PredecessorLink><PredecessorUID>2</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag><LagFormat>7</LagFormat></PredecessorLink>',
  ])

  expect([field(m, 'Milestone'), field(m, 'Duration'), field(m, 'Start'), field(m, 'Finish')]).toEqual(['1', 'PT0H0M0S', '2026-12-30T17:00:00', '2026-12-30T17:00:00'])
  expect(m).toContain('<PredecessorUID>3</PredecessorUID>')
})

test('people become resources assigned to their tasks', () => {
  expect(xml).toContain('<Resources><Resource><UID>1</UID><ID>1</ID><Name>Ana &amp; Cia</Name><Type>1</Type></Resource></Resources>')
  expect(xml).toContain(
    '<Assignments><Assignment><UID>1</UID><TaskUID>2</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units></Assignment>' +
      '<Assignment><UID>2</UID><TaskUID>3</TaskUID><ResourceUID>1</ResourceUID><Units>1</Units></Assignment></Assignments>',
  )
})

test('empty project still exports', () => {
  const empty = toMspdi({ name: '', tasks: [], holidays: [] })
  expect(empty).toContain('<Tasks>')
  expect(empty).not.toContain('StartDate')
  expect(empty).not.toContain('Resources')
})

test("a person's days off become that resource's own calendar", () => {
  const out = toMspdi({
    name: 'x',
    holidays: [{ date: '2026-12-25', name: 'Natal' }, { date: '2026-12-22', name: 'Folga', person: 'Ana' }],
    tasks: [task({ id: 'a', start: '2026-12-21', duration: 4, assignee: 'Ana' }), task({ id: 'b', start: '2026-12-21', duration: 4, assignee: 'Bia' })],
  })
  const calendars = [...out.matchAll(/<Calendar>.*?<\/Calendar>/g)].map((m) => m[0])
  expect(calendars).toHaveLength(2)
  expect(calendars[0]).not.toContain('2026-12-22')
  expect(calendars[1]).toContain('<UID>2</UID><Name>Ana</Name><IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>1</BaseCalendarUID>')
  expect(calendars[1]).toContain('<FromDate>2026-12-22T00:00:00</FromDate>')
  expect(out).toContain('<Name>Ana</Name><Type>1</Type><CalendarUID>2</CalendarUID></Resource>')
  expect(out).toContain('<Name>Bia</Name><Type>1</Type></Resource>')
  // Ana ends Mon 28 (her day off, Christmas and the weekend skipped); Bia on Thu 24
  expect([...out.matchAll(/<Finish>(.*?)T/g)].map((m) => m[1])).toEqual(['2026-12-28', '2026-12-24'])
})

test('inactive tasks leave as inactive, with everything inside an inactive group', () => {
  const t = (id: string, x: Partial<Task> = {}): Task => ({ id, name: id, start: '2026-12-14', duration: 1, progress: 0, deps: [], ...x })
  const xml = toMspdi({ name: 'P', holidays: [], tasks: [t('g', { group: true, inactive: true }), t('a', { parentId: 'g' }), t('b'), t('c', { inactive: true })] })
  const active = [...xml.matchAll(/<Name>(\w)<\/Name>.*?<Active>(\d)<\/Active>/g)].map((m) => m[1] + m[2])
  expect(active).toEqual(['g0', 'a0', 'b1', 'c0'])
})
