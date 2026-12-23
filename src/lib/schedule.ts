// Working-day scheduling. Dates are "YYYY-MM-DD" strings (same form as the JSON
// file and <input type="date">), which also compare correctly as strings.

export interface Task {
  id: string
  name: string
  /** Earliest start; the real start may be later (non-working day, predecessors). */
  start: string
  /** Working days; 0 = milestone. */
  duration: number
  /** 0-100 */
  progress: number
  /** Predecessor ids (finish-to-start). */
  deps: string[]
  parentId?: string
  color?: string
  /** Person responsible. The project's list of people is simply every distinct name used here. */
  assignee?: string
  /**
   * A group only gathers other tasks: its dates are calculated from what is
   * inside it, and its own start, duration, progress and deps are ignored.
   * Only groups can be a parentId.
   */
  group?: boolean
  /**
   * Working days the task ran past its planned end. While the task is not done this is recalculated from today
   * (see `withDelays`); once it reaches 100% the number stays as the record of how late it finished.
   */
  delay?: number
  /**
   * Kept in the list but out of the plan: it is never late, pushes nothing after it and does not count in the
   * groups above it or in the dashboard. On a group it covers everything inside (see `inactiveIds`).
   */
  inactive?: boolean
}

/** Every task and group that is out of the plan: marked inactive itself, or inside an inactive group at any depth. */
export function inactiveIds(tasks: Task[]): Set<string> {
  const off = new Set(tasks.filter((t) => t.inactive).map((t) => t.id))
  // children come after their parent often but not always, so loop until stable
  for (let before = -1; off.size && before !== off.size; ) {
    before = off.size
    for (const t of tasks) if (t.parentId !== undefined && off.has(t.parentId)) off.add(t.id)
  }
  return off
}

export const DEFAULT_COLOR = '#3b82f6'

export interface Holiday {
  date: string
  name: string
  /** A day off of this person only (the name used as a task's assignee); absent = nobody works. */
  person?: string
  /** Last day, when it is a stretch of days in a row (vacation, leave); absent = one day. */
  until?: string
}

/** Every day a holiday covers. */
export function daysOf(h: Holiday): string[] {
  const days = [h.date]
  // capped: a wrong year in a file must not hang the page
  for (let d = addDays(h.date, 1); h.until && d <= h.until && days.length < 400; d = addDays(d, 1)) days.push(d)
  return days
}

/** For each person with days off of their own: those days plus the general holidays. */
export type Personal = ReadonlyMap<string, ReadonlySet<string>>

/** The holidays split into the days nobody works and each person's own calendar. */
export function calendars(holidays: Holiday[]): { general: Set<string>; personal: Map<string, Set<string>> } {
  const general = new Set(holidays.filter((h) => !h.person).flatMap(daysOf))
  const personal = new Map<string, Set<string>>()
  for (const h of holidays) {
    if (!h.person) continue
    const own = personal.get(h.person) ?? new Set(general)
    for (const day of daysOf(h)) own.add(day)
    personal.set(h.person, own)
  }
  return { general, personal }
}

/** The non-working days that apply to a task: its assignee's when that person has days off, else the general ones. */
export const calendarOf = (t: Task, general: ReadonlySet<string>, personal?: Personal): ReadonlySet<string> =>
  (t.assignee && personal?.get(t.assignee)) || general

export interface Scheduled {
  start: string
  /** Last working day (inclusive), delay included. Equals start for milestones that are not late. */
  end: string
  /** Last working day as planned, before any delay. */
  due: string
  /** Working days between `due` and `end`. */
  delay: number
}

/**
 * A day the scheduler accepts. Everything that comes from outside (a file, a sheet, a typed field) passes here:
 * a year like 0001 or 9999 would otherwise make every calculation span millennia.
 */
export const validDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900-01-01' && v <= '2200-12-31' && !Number.isNaN(Date.parse(v))

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const toIso = (d: Date) => d.toISOString().slice(0, 10)

export function addDays(iso: string, n: number): string {
  const d = toDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toIso(d)
}

export function isWorkingDay(iso: string, holidays: ReadonlySet<string>): boolean {
  const dow = toDate(iso).getUTCDay()
  return dow !== 0 && dow !== 6 && !holidays.has(iso)
}

// Working days are counted with arithmetic on day numbers, never by walking the calendar: a task that is years
// late, or a file made to be slow, costs the same as any other.
const DAY = 864e5
const num = (iso: string) => Math.round(Date.parse(iso) / DAY)
/** Weekdays (Mon-Fri) among the day numbers below `n`, counted from a Monday long before any accepted date. */
const weekdaysBefore = (n: number) => {
  const m = n + 3 + 7 * 100000 // day -3 (1969-12-29) is a Monday
  return Math.floor(m / 7) * 5 + Math.min(m % 7, 5)
}
/** Index of the first number >= x in a sorted list. */
const firstAtLeast = (sorted: number[], x: number) => {
  let lo = 0
  for (let hi = sorted.length; lo < hi; ) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] < x) lo = mid + 1
    else hi = mid
  }
  return lo
}
// the weekday holidays of a calendar as sorted day numbers; calendars are built once and not changed afterwards
const offDays = new WeakMap<ReadonlySet<string>, number[]>()
const offOf = (holidays: ReadonlySet<string>) => {
  let off = offDays.get(holidays)
  if (!off) {
    const weekday = (n: number) => Number.isFinite(n) && weekdaysBefore(n + 1) > weekdaysBefore(n)
    off = [...new Set([...holidays].map(num))].filter(weekday).sort((a, b) => a - b)
    offDays.set(holidays, off)
  }
  return off
}
/** Working days among the day numbers a..b, both inclusive. */
const working = (a: number, b: number, off: number[]) => weekdaysBefore(b + 1) - weekdaysBefore(a) - (firstAtLeast(off, b + 1) - firstAtLeast(off, a))

/** The day reached `n` working days after `start` (which itself does not count). */
export function addWorkingDays(start: string, n: number, holidays: ReadonlySet<string>): string {
  if (n <= 0) return start
  const a = num(start)
  const off = offOf(holidays)
  let lo = a + n
  let hi = a + 2 * n + 14
  while (working(a + 1, hi, off) < n) hi += hi - a // a long run of holidays
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (working(a + 1, mid, off) >= n) hi = mid
    else lo = mid + 1
  }
  return toIso(new Date(lo * DAY))
}

/** `iso` itself if it is a working day, else the next one. */
export const nextWorkingDay = (iso: string, holidays: ReadonlySet<string>): string =>
  isWorkingDay(iso, holidays) ? iso : addWorkingDays(iso, 1, holidays)

/** Last working day of a task starting on working day `start` lasting `duration` working days. */
export const endDate = (start: string, duration: number, holidays: ReadonlySet<string>): string => addWorkingDays(start, duration - 1, holidays)

/** Working days in [start, end], both inclusive. */
export const workingDaysBetween = (start: string, end: string, holidays: ReadonlySet<string>): number =>
  start <= end ? working(num(start), num(end), offOf(holidays)) : 0

/** Working days from a planned end to the actual one: positive when later, negative when earlier. */
export const variance = (planned: string, actual: string, holidays: ReadonlySet<string>): number =>
  actual >= planned ? workingDaysBetween(addDays(planned, 1), actual, holidays) : -workingDaysBetween(addDays(actual, 1), planned, holidays)

/**
 * Real dates for every task: start = first working day >= own start and after
 * every predecessor's end. A group runs from its earliest to its latest
 * descendant; an empty group gets no entry.
 * A delay stretches the task past its planned end and pushes what comes after it. With `today`, the delay of
 * every task that is not done is worked out fresh: the working days since its planned end.
 * With `personal`, a task assigned to someone also skips that person's own days off; groups count general days.
 */
export function schedule(tasks: Task[], general: ReadonlySet<string>, today?: string, personal?: Personal): Map<string, Scheduled> {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const out = new Map<string, Scheduled>()
  const off = inactiveIds(tasks)
  // where each task would end if nothing had ever been late: what a group's delay is measured against
  const plan = new Map<string, string>()

  // called once every predecessor that can be placed has been
  const place = (t: Task) => {
    let start = t.start
    let planStart = t.start
    for (const depId of t.deps) {
      // not placed: a group, a missing task, or a task further up a cycle. Ignored as predecessor.
      const s = out.get(depId)
      // an inactive task holds nothing back, unless both are out of the plan together
      if (!s || (off.has(depId) && !off.has(t.id))) continue
      // a milestone marks the end of its day, so it sits on its predecessor's last day
      const after = t.duration === 0 ? s.end : addDays(s.end, 1)
      if (after > start) start = after
      const planAfter = t.duration === 0 ? plan.get(depId)! : addDays(plan.get(depId)!, 1)
      if (planAfter > planStart) planStart = planAfter
    }
    const holidays = calendarOf(t, general, personal)
    start = nextWorkingDay(start, holidays)
    const due = endDate(start, t.duration, holidays)
    const delay = off.has(t.id) ? 0 : today && t.progress < 100 ? (due < today ? workingDaysBetween(addDays(due, 1), today, holidays) : 0) : (t.delay ?? 0)
    out.set(t.id, { start, end: addWorkingDays(due, delay, holidays), due, delay })
    plan.set(t.id, endDate(nextWorkingDay(planStart, holidays), t.duration, holidays))
  }

  // predecessors first, without recursion: a chain of thousands of tasks must not overflow the stack
  const seen = new Set<string>()
  for (const root of tasks) {
    const stack: [Task, number][] = [[root, 0]]
    while (stack.length) {
      const top = stack[stack.length - 1]
      const t = top[0]
      if (top[1] === 0 && (seen.has(t.id) || t.group)) {
        stack.pop()
        continue
      }
      seen.add(t.id)
      const dep = byId.get(t.deps[top[1]++])
      if (top[1] > t.deps.length) {
        stack.pop()
        place(t)
      } else if (dep && !seen.has(dep.id)) stack.push([dep, 0])
    }
  }

  for (const t of tasks) {
    const s = t.group ? undefined : out.get(t.id)
    if (!s) continue
    const seen = new Set<string>()
    for (let p = t.parentId; p && !seen.has(p); p = byId.get(p)?.parentId) {
      seen.add(p)
      // an inactive task shows only in groups that are out of the plan with it
      if (off.has(t.id) && !off.has(p)) continue
      const span = out.get(p)
      const planned = plan.get(t.id)!
      out.set(p, span ? { ...span, start: s.start < span.start ? s.start : span.start, end: s.end > span.end ? s.end : span.end, due: planned > span.due ? planned : span.due } : { ...s, due: planned })
    }
  }
  // a group is late by however far it now runs past the end it would have had with nothing late inside it
  for (const t of tasks) {
    const s = t.group && out.get(t.id)
    if (s) s.delay = workingDaysBetween(addDays(s.due, 1), s.end, general)
  }
  return out
}

/**
 * How far along each group is: the progress of the tasks inside it (at any depth), longer tasks weighing more.
 * When everything inside is a milestone they all weigh the same. An empty group has no entry.
 */
export function groupProgress(tasks: Task[]): Map<string, number> {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const off = inactiveIds(tasks)
  const sums = new Map<string, { weighted: number; weight: number; plain: number; count: number }>()
  for (const t of tasks) {
    if (t.group) continue
    const seen = new Set<string>()
    for (let p = t.parentId; p && !seen.has(p); p = byId.get(p)?.parentId) {
      seen.add(p)
      if (off.has(t.id) && !off.has(p)) continue
      const s = sums.get(p) ?? { weighted: 0, weight: 0, plain: 0, count: 0 }
      s.weighted += t.duration * t.progress
      s.weight += t.duration
      s.plain += t.progress
      s.count++
      sums.set(p, s)
    }
  }
  return new Map([...sums].map(([id, s]) => [id, Math.round(s.weight ? s.weighted / s.weight : s.plain / s.count)]))
}

/**
 * The same tasks with `delay` brought up to `today` for the ones that are not done (finished tasks keep theirs).
 * Returns the array it was given when nothing changed.
 */
export function withDelays(tasks: Task[], holidays: ReadonlySet<string>, today: string, personal?: Personal): Task[] {
  const sched = schedule(tasks, holidays, today, personal)
  const off = inactiveIds(tasks)
  let changed = false
  const next = tasks.map((t) => {
    // out of the plan: whatever delay it had recorded stays as it was, for when it comes back
    if (off.has(t.id)) return t
    const delay = t.group ? 0 : (sched.get(t.id)?.delay ?? 0)
    if ((t.delay ?? 0) === delay) return t
    changed = true
    return { ...t, delay: delay || undefined }
  })
  return changed ? next : tasks
}

/** True if making `depId` a predecessor of `taskId` would create a loop. */
/**
 * Copies a task, or a group with everything inside it, right after the original.
 * Links between the copied tasks point at the copies; links to tasks outside stay as they are.
 */
export function duplicate(tasks: Task[], id: string, rename: (name: string) => string, newId: () => string): Task[] {
  const copied = new Map<string, string>()
  if (tasks.some((t) => t.id === id)) copied.set(id, newId())
  // children come after their parent often but not always, so loop until stable
  for (let before = 0; before !== copied.size; ) {
    before = copied.size
    for (const t of tasks) if (t.parentId && copied.has(t.parentId) && !copied.has(t.id)) copied.set(t.id, newId())
  }
  const copies = tasks
    .filter((t) => copied.has(t.id))
    .map((t) => ({
      ...t,
      id: copied.get(t.id)!,
      name: t.id === id ? rename(t.name) : t.name,
      parentId: t.id === id ? t.parentId : copied.get(t.parentId!),
      deps: t.deps.map((d) => copied.get(d) ?? d),
    }))
  const last = tasks.reduce((at, t, i) => (copied.has(t.id) ? i : at), -1)
  return [...tasks.slice(0, last + 1), ...copies, ...tasks.slice(last + 1)]
}

/**
 * Lines typed to add several tasks at once, in order. ">> name" opens a group, ">>> name" is a task inside the
 * last group opened, anything else is a loose task. Empty lines are skipped; ">>>" before any group is a loose task.
 */
export function parseTaskLines(text: string): { name: string; kind: 'group' | 'inside' | 'task' }[] {
  let open = false
  return text.split('\n').flatMap((line) => {
    const [, marks = '', name] = /^\s*(>>>?)?\s*(.*?)\s*$/.exec(line)!
    if (!name) return []
    if (marks === '>>') open = true
    return [{ name, kind: marks === '>>' ? 'group' : marks && open ? 'inside' : 'task' } as const]
  })
}

export function wouldCycle(tasks: Task[], taskId: string, depId: string): boolean {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const seen = new Set<string>()
  const todo = [depId]
  while (todo.length) {
    const id = todo.pop()!
    if (id === taskId) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const d of byId.get(id)?.deps ?? []) todo.push(d)
  }
  return false
}
