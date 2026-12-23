// Export to MSPDI, the Microsoft Project XML format (also read by ProjectLibre and GanttProject).
// Export only: the JSON file stays the format the site reopens.
import { calendarOf, calendars, daysOf, nextWorkingDay, schedule, workingDaysBetween, type Task, inactiveIds } from './schedule'
import type { Project } from './storage'

// Standard MS Project day: 08:00-12:00 and 13:00-17:00, 8 hours.
const DAY_START = 'T08:00:00'
const DAY_END = 'T17:00:00'
const HOURS_PER_DAY = 8

/** Escapes text for XML and drops the control characters XML 1.0 forbids. */
export const escapeXml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

interface Row {
  task: Task
  uid: number
  outline: string
  level: number
  summary: boolean
  start: string
  end: string
  delay: number
}

export function toMspdi(project: Project): string {
  const { general: holidays, personal } = calendars(project.holidays)
  const sched = schedule(project.tasks, holidays, undefined, personal)
  // one entry per day, so a stretch of days off needs nothing special below
  const daily = project.holidays.flatMap((h) => daysOf(h).map((date) => ({ ...h, date })))
  const everyone = daily.filter((h) => !h.person)

  // Rows in outline order: MS Project reads the hierarchy from each summary task
  // being followed by its children one OutlineLevel deeper.
  const rows: Row[] = []
  const walk = (parentId: string | undefined, prefix: string, level: number) =>
    project.tasks
      .filter((t) => t.parentId === parentId)
      .forEach((task, i) => {
        const outline = `${prefix}${i + 1}`
        // an empty group has no dates of its own; give it one day so the file stays valid
        const day = nextWorkingDay(task.start, holidays)
        const span = sched.get(task.id) ?? { start: day, end: day, due: day, delay: 0 }
        rows.push({ task, uid: rows.length + 1, outline, level, summary: !!task.group, ...span })
        walk(task.id, `${outline}.`, level + 1)
      })
  walk(undefined, '', 1)
  const whole = {
    start: rows.reduce((min, r) => (!min || r.start < min ? r.start : min), ''),
    end: rows.reduce((max, r) => (r.end > max ? r.end : max), ''),
  }
  const idle = inactiveIds(rows.map((r) => r.task))
  const uidOf = new Map(rows.filter((r) => !r.summary).map((r) => [r.task.id, r.uid]))

  const tag = (name: string, value: string | number) => `<${name}>${typeof value === 'string' ? escapeXml(value) : value}</${name}>`

  const weekDays = [1, 2, 3, 4, 5, 6, 7] // 1 = Sunday ... 7 = Saturday
    .map((day) =>
      day === 1 || day === 7
        ? `<WeekDay>${tag('DayType', day)}${tag('DayWorking', 0)}</WeekDay>`
        : `<WeekDay>${tag('DayType', day)}${tag('DayWorking', 1)}<WorkingTimes>` +
          `<WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime>` +
          `<WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime>` +
          `</WorkingTimes></WeekDay>`,
    )
    .join('')
  const period = (date: string) => `<TimePeriod>${tag('FromDate', `${date}T00:00:00`)}${tag('ToDate', `${date}T23:59:00`)}</TimePeriod>`
  // Holidays twice on purpose: DayType 0 is what Project 2003 and several
  // importers read, <Exceptions> is what Project 2007+ reads (and it keeps the name).
  const legacyHolidays = everyone
    .map((h) => `<WeekDay>${tag('DayType', 0)}${tag('DayWorking', 0)}${period(h.date)}</WeekDay>`)
    .join('')
  const exception = (h: { date: string; name: string }) =>
    `<Exception>${tag('EnteredByOccurrences', 0)}${period(h.date)}${tag('Occurrences', 1)}` +
    `${tag('Name', h.name || 'Feriado')}${tag('Type', 1)}${tag('DayWorking', 0)}</Exception>`
  const exceptions = everyone.map(exception).join('')

  const tasks = rows
    .map((r) => {
      const t = r.task
      // a late milestone has run for its delay, so it leaves as a short task
      const milestone = !r.summary && t.duration === 0 && !r.delay
      const days = r.summary ? workingDaysBetween(r.start, r.end, holidays) : t.duration + r.delay
      // a milestone marks the end of its day
      const start = `${r.start}${milestone ? DAY_END : DAY_START}`
      // "Start no earlier than" only where the task's own date is what holds it there;
      // tasks pushed by a predecessor stay "as soon as possible" so Project can move them.
      const pinned = !r.summary && r.start === nextWorkingDay(t.start, calendarOf(t, holidays, personal))
      const links = r.summary
        ? ''
        : [...new Set(t.deps)]
            .flatMap((id) => uidOf.get(id) ?? [])
            .map((uid) => `<PredecessorLink>${tag('PredecessorUID', uid)}${tag('Type', 1)}${tag('LinkLag', 0)}${tag('LagFormat', 7)}</PredecessorLink>`)
            .join('')
      return (
        // Type 1 (fixed duration) is how MS Project itself writes summary tasks
        `<Task>${tag('UID', r.uid)}${tag('ID', r.uid)}${tag('Name', t.name)}${tag('Type', r.summary ? 1 : 0)}${tag('IsNull', 0)}` +
        `${tag('WBS', r.outline)}${tag('OutlineNumber', r.outline)}${tag('OutlineLevel', r.level)}` +
        `${tag('Start', start)}${tag('Finish', `${r.end}${DAY_END}`)}` +
        `${tag('Duration', `PT${days * HOURS_PER_DAY}H0M0S`)}${tag('DurationFormat', 7)}${tag('Estimated', 0)}` +
        `${tag('Milestone', milestone ? 1 : 0)}${tag('Summary', r.summary ? 1 : 0)}` +
        (r.summary ? '' : tag('PercentComplete', t.progress)) +
        `${tag('ConstraintType', pinned ? 4 : 0)}${tag('CalendarUID', -1)}` +
        (pinned ? tag('ConstraintDate', start) : '') +
        // MS Project marks every task inside an inactive summary as inactive too, so each one carries it
        `${tag('Active', idle.has(t.id) ? 0 : 1)}${links}</Task>`
      )
    })
    .join('\n')

  // People become work resources, each assigned full time to their tasks.
  const people = [...new Set(rows.flatMap((r) => (!r.summary && r.task.assignee) || []))]
  // someone with days off of their own gets a calendar on top of the standard one (UID 2 onwards)
  const off = people.filter((name) => personal.has(name))
  const ownCalendars = off
    .map((name, i) => {
      const days = daily.filter((h) => h.person === name)
      return (
        `<Calendar>${tag('UID', i + 2)}${tag('Name', name)}${tag('IsBaseCalendar', 0)}${tag('BaseCalendarUID', 1)}<WeekDays>` +
        days.map((h) => `<WeekDay>${tag('DayType', 0)}${tag('DayWorking', 0)}${period(h.date)}</WeekDay>`).join('') +
        `</WeekDays><Exceptions>${days.map(exception).join('')}</Exceptions></Calendar>`
      )
    })
    .join('')
  const resources = people
    .map((name, i) => `<Resource>${tag('UID', i + 1)}${tag('ID', i + 1)}${tag('Name', name)}${tag('Type', 1)}${off.includes(name) ? tag('CalendarUID', off.indexOf(name) + 2) : ''}</Resource>`)
    .join('')
  const assignments = rows
    .filter((r) => !r.summary && r.task.assignee)
    .map((r, i) => `<Assignment>${tag('UID', i + 1)}${tag('TaskUID', r.uid)}${tag('ResourceUID', people.indexOf(r.task.assignee!) + 1)}${tag('Units', 1)}</Assignment>`)
    .join('')

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Project xmlns="http://schemas.microsoft.com/project">',
    `${tag('SaveVersion', 14)}${tag('Name', project.name)}${tag('Title', project.name)}${tag('ScheduleFromStart', 1)}` +
      (whole.start ? `${tag('StartDate', whole.start + DAY_START)}${tag('FinishDate', whole.end + DAY_END)}` : '') +
      `${tag('CalendarUID', 1)}<DefaultStartTime>08:00:00</DefaultStartTime><DefaultFinishTime>17:00:00</DefaultFinishTime>` +
      `${tag('MinutesPerDay', HOURS_PER_DAY * 60)}${tag('MinutesPerWeek', HOURS_PER_DAY * 60 * 5)}${tag('DaysPerMonth', 20)}`,
    `<Calendars><Calendar>${tag('UID', 1)}${tag('Name', 'Standard')}${tag('IsBaseCalendar', 1)}${tag('BaseCalendarUID', -1)}` +
      `<WeekDays>${weekDays}${legacyHolidays}</WeekDays>${exceptions ? `<Exceptions>${exceptions}</Exceptions>` : ''}</Calendar>${ownCalendars}</Calendars>`,
    `<Tasks>\n${tasks}\n</Tasks>`,
    ...(people.length ? [`<Resources>${resources}</Resources>`, `<Assignments>${assignments}</Assignments>`] : []),
    '</Project>',
    '',
  ].join('\n')
}
