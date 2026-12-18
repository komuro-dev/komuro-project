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
}

export const DEFAULT_COLOR = '#3b82f6'

export interface Holiday {
  date: string
  name: string
}

export interface Scheduled {
  start: string
  /** Last working day (inclusive). Equals start for milestones. */
  end: string
}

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

/** `iso` itself if it is a working day, else the next one. */
export function nextWorkingDay(iso: string, holidays: ReadonlySet<string>): string {
  while (!isWorkingDay(iso, holidays)) iso = addDays(iso, 1)
  return iso
}

/** Last working day of a task starting on working day `start` lasting `duration` working days. */
export function endDate(start: string, duration: number, holidays: ReadonlySet<string>): string {
  let end = start
  for (let left = duration - 1; left > 0; left--) end = nextWorkingDay(addDays(end, 1), holidays)
  return end
}

/** Working days in [start, end], both inclusive. */
export function workingDaysBetween(start: string, end: string, holidays: ReadonlySet<string>): number {
  let n = 0
  for (let d = start; d <= end; d = addDays(d, 1)) if (isWorkingDay(d, holidays)) n++
  return n
}

/**
 * Real dates for every task: start = first working day >= own start and after
 * every predecessor's end. A group runs from its earliest to its latest
 * descendant; an empty group gets no entry.
 */
export function schedule(tasks: Task[], holidays: ReadonlySet<string>): Map<string, Scheduled> {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const out = new Map<string, Scheduled>()
  const visiting = new Set<string>()

  const visit = (t: Task): Scheduled | undefined => {
    const done = out.get(t.id)
    if (done) return done
    if (visiting.has(t.id) || t.group) return undefined // cycle or group: ignore as predecessor
    visiting.add(t.id)
    let start = t.start
    for (const depId of t.deps) {
      const dep = byId.get(depId)
      const s = dep && visit(dep)
      if (!s || !dep) continue
      // a milestone marks the end of its day, so it sits on its predecessor's last day
      const after = t.duration === 0 ? s.end : addDays(s.end, 1)
      if (after > start) start = after
    }
    visiting.delete(t.id)
    start = nextWorkingDay(start, holidays)
    const s = { start, end: endDate(start, t.duration, holidays) }
    out.set(t.id, s)
    return s
  }

  for (const t of tasks) visit(t)

  for (const t of tasks) {
    const s = t.group ? undefined : out.get(t.id)
    if (!s) continue
    const seen = new Set<string>()
    for (let p = t.parentId; p && !seen.has(p); p = byId.get(p)?.parentId) {
      seen.add(p)
      const span = out.get(p)
      out.set(p, span ? { start: s.start < span.start ? s.start : span.start, end: s.end > span.end ? s.end : span.end } : { ...s })
    }
  }
  return out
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
  const reaches = (id: string): boolean => {
    if (id === taskId) return true
    if (seen.has(id)) return false
    seen.add(id)
    return (byId.get(id)?.deps ?? []).some(reaches)
  }
  return reaches(depId)
}
