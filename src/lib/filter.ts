import type { Task } from './schedule'

export type FilterField = 'name' | 'assignee' | 'start' | 'end' | 'days' | 'delay' | 'progress'
export type Filters = Partial<Record<FilterField, string>>
/** Where the name filter looks: everywhere, only in group names, or only in the task's own name. */
export type NameScope = 'all' | 'group' | 'task'

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/**
 * Reads a date the way people type it here, always day first: "7", "07/03", "07/03/26", "07/03/2026".
 * Digits alone work too, two per part: "0703", "070326", "07032026".
 * Whatever is left out comes from `today` (YYYY-MM-DD). Returns YYYY-MM-DD, or null when it is not a real date.
 */
export function parseTypedDate(text: string, today: string): string | null {
  const digits = /^(\d\d)(\d\d)(\d\d|\d{4})?$/.exec(text.trim())
  const parts = digits ? digits.slice(1).filter(Boolean) : text.trim().split(/[/.\-\s]+/)
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null
  const [d, m = today.slice(5, 7), y = today.slice(0, 4)] = parts
  if (d.length > 2 || m.length > 2 || (y.length !== 2 && y.length !== 4)) return null
  const iso = `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const date = new Date(`${iso}T00:00:00Z`)
  // an impossible day (31/02) either fails to parse or rolls over into another month
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null
}

/** Text typed in a date filter matches the date as shown: any piece of dd/mm/yy or dd/mm/yyyy. */
const dateMatches = (iso: string, text: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y.slice(2)}`.includes(text) || `${d}/${m}/${y}`.includes(text)
}

/**
 * Ids of the rows to show, or null when no filter is filled in.
 * Filters apply to tasks; a group shows when something inside it shows.
 * A name also matches through the groups above a task, so typing a group's name shows what is inside it.
 * `scope` narrows that: 'group' looks only at group names (and shows everything inside), 'task' only at the task's own name.
 */
export function visibleIds(tasks: Task[], sched: ReadonlyMap<string, { start: string; end: string; delay?: number }>, filters: Filters, scope: NameScope = 'all'): Set<string> | null {
  const f = Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, plain(v ?? '')]).filter(([, v]) => v)) as Filters
  const fields = Object.keys(f)
  if (!fields.length) return null

  const byId = new Map(tasks.map((t) => [t.id, t]))
  const ancestors = (t: Task) => {
    const up: Task[] = []
    // the length check stops a parent loop from spinning forever
    for (let p = t.parentId && byId.get(t.parentId); p && up.length <= tasks.length; p = p.parentId && byId.get(p.parentId)) up.push(p)
    return up
  }
  const named = (t: Task) =>
    !f.name ||
    (scope === 'task' ? (t.group ? [] : [t]) : [t, ...ancestors(t)].filter((x) => scope === 'all' || x.group)).some((x) => plain(x.name).includes(f.name!))
  const number = (text: string | undefined, value: number) => text === undefined || Number(text.replace('%', '')) === value

  const shown = new Set<string>()
  for (const t of tasks) {
    const s = sched.get(t.id)
    const ok = t.group
      ? fields.length === 1 && !!f.name && named(t) // an empty group can still be found by its name
      : named(t) &&
        (!f.assignee || plain(t.assignee ?? '').includes(f.assignee)) &&
        (!f.start || (!!s && dateMatches(s.start, f.start))) &&
        (!f.end || (!!s && dateMatches(s.end, f.end))) &&
        number(f.days, t.duration) &&
        number(f.delay, s?.delay ?? 0) &&
        number(f.progress, t.progress)
    if (ok) for (const x of [t, ...ancestors(t)]) shown.add(x.id)
  }
  return shown
}
