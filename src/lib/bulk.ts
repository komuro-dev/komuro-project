// Changes to several rows at once. A selection holds tasks and groups as they were clicked;
// each function decides what that means for it (the rows themselves, or the tasks inside them).
import { addDays, addWorkingDays, calendarOf, isWorkingDay, nextWorkingDay, type Personal, type Task } from './schedule'

/** The ids given plus everything inside the groups among them, at any depth. */
export function within(tasks: Task[], ids: Iterable<string>): Set<string> {
  const all = new Set(ids)
  // children come after their parent often but not always, so loop until stable
  for (let before = -1; before !== all.size; ) {
    before = all.size
    for (const t of tasks) if (t.parentId !== undefined && all.has(t.parentId)) all.add(t.id)
  }
  return all
}

/** The ids that are not inside another selected row: what moves, is copied or is deleted as a unit. */
export function tops(tasks: Task[], ids: Iterable<string>): string[] {
  const picked = new Set(ids)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const covered = (t: Task) => {
    const seen = new Set<string>()
    for (let p = t.parentId; p !== undefined && !seen.has(p); p = byId.get(p)?.parentId) {
      if (picked.has(p)) return true
      seen.add(p)
    }
    return false
  }
  return tasks.filter((t) => picked.has(t.id) && !covered(t)).map((t) => t.id)
}

/** The tasks (never groups) a change of assignee, progress, color or dates applies to. */
export const tasksIn = (tasks: Task[], ids: Iterable<string>): Set<string> => {
  const all = within(tasks, ids)
  return new Set(tasks.filter((t) => all.has(t.id) && !t.group).map((t) => t.id))
}

export const patchTasks = (tasks: Task[], ids: Iterable<string>, patch: (t: Task) => Partial<Task>): Task[] => {
  const target = tasksIn(tasks, ids)
  return tasks.map((t) => (target.has(t.id) ? { ...t, ...patch(t) } : t))
}

/** Without the rows given, what is inside them, and every link that pointed at something removed. */
export function removeTasks(tasks: Task[], ids: Iterable<string>): Task[] {
  const gone = within(tasks, ids)
  return tasks.filter((t) => !gone.has(t.id)).map((t) => (t.deps.some((d) => gone.has(d)) ? { ...t, deps: t.deps.filter((d) => !gone.has(d)) } : t))
}

/** Puts the rows inside `parentId` (undefined = out of every group). A group never goes inside itself. */
export function moveInto(tasks: Task[], ids: Iterable<string>, parentId: string | undefined): Task[] {
  const moving = new Set(tops(tasks, ids))
  if (parentId !== undefined && within(tasks, moving).has(parentId)) return tasks
  return tasks.map((t) => (moving.has(t.id) ? { ...t, parentId } : t))
}

/**
 * Gathers the rows in a new group, placed where the first of them was.
 * The group stays inside the group they all shared, if they shared one.
 */
export function groupTogether(tasks: Task[], ids: Iterable<string>, group: Task): Task[] {
  const moving = new Set(tops(tasks, ids))
  const members = tasks.filter((t) => moving.has(t.id))
  if (!members.length) return tasks
  const shared = members.every((t) => t.parentId === members[0].parentId) ? members[0].parentId : undefined
  const at = tasks.indexOf(members[0])
  const moved = tasks.map((t) => (moving.has(t.id) ? { ...t, parentId: group.id } : t))
  return [...moved.slice(0, at), { ...group, group: true, deps: [], parentId: shared }, ...moved.slice(at)]
}

/** Moves the earliest start of each task by `days` working days of its own calendar (negative = earlier). */
export function shiftDates(tasks: Task[], ids: Iterable<string>, days: number, general: ReadonlySet<string>, personal?: Personal): Task[] {
  return patchTasks(tasks, ids, (t) => {
    const off = calendarOf(t, general, personal)
    let start = nextWorkingDay(t.start, off)
    if (days > 0) start = addWorkingDays(start, days, off)
    // going back is walked day by day: the number is typed by hand and small
    for (let left = -days; left > 0; left--) do start = addDays(start, -1)
    while (!isWorkingDay(start, off))
    return { start }
  })
}
