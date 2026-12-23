import { addDays, calendarOf, calendars, schedule, variance, workingDaysBetween, type Task, inactiveIds } from './schedule'
import type { Book, Project } from './storage'

export type Status = 'done' | 'late' | 'running' | 'todo'

/** Tasks in the order the tree shows them, each with how deep it sits. */
export function outline(tasks: Task[]): { task: Task; depth: number }[] {
  const walk = (parentId: string | undefined, depth: number): { task: Task; depth: number }[] =>
    tasks.filter((t) => t.parentId === parentId).flatMap((task) => [{ task, depth }, ...walk(task.id, depth + 1)])
  return walk(undefined, 0)
}

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

/** The numbers a project manager looks at first, as of `today` (YYYY-MM-DD). */
/** Every project of the file as one, each under a group with its name, so the summary breaks down by project. */
export function portfolio(book: Book): Project {
  return {
    name: '',
    holidays: book.holidays,
    tasks: book.projects.flatMap((p, i) => [
      { id: `p${i}`, name: p.name, start: p.tasks[0]?.start ?? '2000-01-01', duration: 0, progress: 0, deps: [], group: true },
      // ids are only unique inside a project
      ...p.tasks.map((t) => ({ ...t, id: `${i}/${t.id}`, deps: t.deps.map((d) => `${i}/${d}`), parentId: t.parentId ? `${i}/${t.parentId}` : `p${i}` })),
    ]),
  }
}

export function summarize(project: Project, today: string) {
  const { general: holidays, personal } = calendars(project.holidays)
  // delays as of today, whatever the file had stored
  const sched = schedule(project.tasks, holidays, today, personal)
  const byId = new Map(project.tasks.map((t) => [t.id, t]))
  const rootOf = (t: Task): Task => {
    const seen = new Set<string>()
    while (t.parentId && byId.has(t.parentId) && !seen.has(t.id)) {
      seen.add(t.id)
      t = byId.get(t.parentId)!
    }
    return t
  }

  const off = inactiveIds(project.tasks)
  const leaves = project.tasks.flatMap((task) => {
    const s = sched.get(task.id)
    // what is out of the plan is counted apart and left out of every number
    if (task.group || !s || off.has(task.id)) return []
    const status: Status =
      task.progress >= 100 ? 'done' : s.due < today ? 'late' : s.start <= today || task.progress > 0 ? 'running' : 'todo'
    // share of the task that should be done by the end of yesterday
    const planned =
      today > s.due ? 1 : today <= s.start || !task.duration ? 0 : workingDaysBetween(s.start, addDays(today, -1), calendarOf(task, holidays, personal)) / task.duration
    const root = rootOf(task)
    return [{ task, ...s, status, planned, group: root !== task && root.group ? root : undefined }]
  })

  // longer tasks weigh more; when every task is a milestone they all weigh the same
  const weighted = leaves.some((l) => l.task.duration > 0)
  const weight = (l: (typeof leaves)[number]) => (weighted ? l.task.duration : 1)
  const progressOf = (list: typeof leaves) =>
    pct(list.reduce((n, l) => n + weight(l) * l.task.progress, 0), list.reduce((n, l) => n + weight(l), 0) * 100)
  const count = (list: typeof leaves, status: Status) => list.filter((l) => l.status === status).length
  const span = (list: typeof leaves) => ({
    start: list.reduce((d, l) => (l.start < d ? l.start : d), list[0]?.start ?? today),
    end: list.reduce((d, l) => (l.end > d ? l.end : d), list[0]?.end ?? today),
  })

  const { start, end } = span(leaves)
  const totalDays = workingDaysBetween(start, end, holidays)
  const elapsedDays = today < start ? 0 : workingDaysBetween(start, today < end ? today : end, holidays)
  const soon = addDays(today, 14)
  const row = (l: (typeof leaves)[number]) => ({
    id: l.task.id, name: l.task.name, group: l.group?.name, assignee: l.task.assignee, start: l.start, end: l.end, progress: l.task.progress,
  })
  const collect = <K,>(key: (l: (typeof leaves)[number]) => K | undefined) => {
    const map = new Map<K, typeof leaves>()
    for (const l of leaves) {
      const k = key(l)
      if (k !== undefined) map.set(k, [...(map.get(k) ?? []), l])
    }
    return [...map]
  }

  // The groups as a tree, for opening one and seeing what is inside: every group with tasks in it at any depth,
  // followed by its sub-groups and tasks. Loose tasks at the top are not listed.
  const inside = new Map<string, typeof leaves>()
  const children = new Map<string | undefined, Task[]>()
  for (const t of project.tasks) {
    const parent = t.parentId !== undefined && byId.has(t.parentId) ? t.parentId : undefined
    children.set(parent, [...(children.get(parent) ?? []), t])
  }
  for (const l of leaves) {
    const seen = new Set<string>()
    for (let p = l.task.parentId; p !== undefined && byId.has(p) && !seen.has(p); p = byId.get(p)!.parentId) {
      seen.add(p)
      inside.set(p, [...(inside.get(p) ?? []), l])
    }
  }
  const leafOf = new Map(leaves.map((l) => [l.task.id, l]))
  type Row = { id: string; name: string; parent?: string; depth: number; start: string; end: string; progress: number } & (
    | { kind: 'group'; total: number; done: number; late: number }
    | { kind: 'task'; status: Status }
  )
  const tree = (parent: string | undefined, depth: number): Row[] =>
    (children.get(parent) ?? []).flatMap((t): Row[] => {
      const at = { id: t.id, name: t.name, parent, depth }
      const list = inside.get(t.id)
      if (t.group) return list ? [{ ...at, kind: 'group', ...span(list), total: list.length, done: count(list, 'done'), late: count(list, 'late'), progress: progressOf(list) }, ...tree(t.id, depth + 1)] : []
      const l = leafOf.get(t.id)
      return l && depth ? [{ ...at, kind: 'task', start: l.start, end: l.end, progress: t.progress, status: l.status }] : []
    })

  // where the plan kept as the baseline ended, against where it ends now
  const kept = leaves.flatMap((l) => (project.baseline && Object.hasOwn(project.baseline.tasks, l.task.id) ? project.baseline.tasks[l.task.id][1] : []))
  const baselineEnd = kept.reduce((d, e) => (e > d ? e : d), '')

  return {
    name: project.name,
    baseline: project.baseline && baselineEnd ? { date: project.baseline.date, end: baselineEnd, variance: variance(baselineEnd, end, holidays) } : undefined,
    today,
    start,
    end,
    totalDays,
    elapsedDays,
    remainingDays: totalDays - elapsedDays,
    total: leaves.length,
    inactive: project.tasks.filter((t) => !t.group && off.has(t.id)).length,
    progress: progressOf(leaves),
    planned: pct(leaves.reduce((n, l) => n + weight(l) * l.planned, 0), leaves.reduce((n, l) => n + weight(l), 0)),
    counts: { done: count(leaves, 'done'), late: count(leaves, 'late'), running: count(leaves, 'running'), todo: count(leaves, 'todo') },
    late: leaves
      .filter((l) => l.status === 'late')
      .sort((a, b) => a.due.localeCompare(b.due))
      // `end` here is the planned end, the date that was missed
      .map((l) => ({ ...row(l), end: l.due, daysLate: l.delay })),
    upcoming: leaves
      .filter((l) => l.status === 'todo' && l.task.duration > 0 && l.start <= soon)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(row),
    milestones: leaves
      .filter((l) => l.task.duration === 0)
      .sort((a, b) => a.end.localeCompare(b.end))
      .map((l) => ({ ...row(l), status: l.status })),
    tree: tree(undefined, 0),
    people: collect((l) => l.task.assignee ?? '')
      .map(([name, list]) => ({
        name,
        total: list.length,
        done: count(list, 'done'),
        late: count(list, 'late'),
        // working days of effort still to do
        remainingDays: Math.round(list.reduce((n, l) => n + (l.task.duration * (100 - l.task.progress)) / 100, 0)),
      }))
      .sort((a, b) => (a.name === '' ? 1 : b.name === '' ? -1 : a.name.localeCompare(b.name))),
  }
}

export type Summary = ReturnType<typeof summarize>
