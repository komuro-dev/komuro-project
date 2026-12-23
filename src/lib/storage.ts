import { tr } from './i18n'
import { calendars, validDate as isDate, type Holiday, type Task } from './schedule'

/** One schedule with the calendar it runs on: what the chart, the dashboard and the exports work with. */
/** The plan as it stood on one day, kept to compare with what it became. */
export interface Baseline {
  date: string
  /** The start and the last day each task had then, by task id. */
  tasks: Record<string, [string, string]>
}

export interface Project {
  name: string
  tasks: Task[]
  holidays: Holiday[]
  baseline?: Baseline
}

/** What a file holds: one or more projects (the tabs), all on the same calendar. */
export interface Book {
  holidays: Holiday[]
  projects: { name: string; tasks: Task[]; baseline?: Baseline }[]
}

export const projectOf = (book: Book, index: number): Project => ({ ...book.projects[index], holidays: book.holidays })

const APP = 'komuro-project'
const AUTOSAVE_KEY = 'kp:autosave'

export const emptyBook = (): Book => ({ holidays: [], projects: [{ name: tr('Novo projeto'), tasks: [] }] })

export const serialize = (b: Book) => JSON.stringify({ app: APP, version: 2, projects: b.projects, holidays: b.holidays }, null, 2)

// Far above any real plan: a file past these is made to hang the page, not to be worked on.
const MAX = { chars: 30e6, projects: 200, tasks: 5000, links: 50000, depth: 50, holidays: 2000, calendarDays: 2e6 }
const int = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || 0))

/**
 * Parses and validates a file; it comes from outside, so nothing in it is trusted.
 * Files from before tabs existed have one project, with "name" and "tasks" at the top.
 */
export function parseBook(text: string): Book {
  const bad = () => new Error(tr('Este arquivo não é um projeto válido do Komuro Project.'))
  let d: any
  try {
    if (text.length > MAX.chars) throw bad()
    d = JSON.parse(text)
  } catch {
    throw bad()
  }
  const raw: any[] = Array.isArray(d?.projects) ? d.projects : [d]
  if (d?.app !== APP || !Array.isArray(d.holidays) || !raw.length || raw.some((p) => !Array.isArray(p?.tasks))) throw bad()
  if (raw.length > MAX.projects || d.holidays.length > MAX.holidays || raw.reduce((n, p) => n + p.tasks.length, 0) > MAX.tasks) throw bad()

  const projects = raw.map((p) => ({ name: String(p.name ?? 'Projeto'), tasks: parseTasks(p.tasks, bad), baseline: parseBaseline(p.baseline) }))
  const holidays: Holiday[] = d.holidays
    .filter((h: any) => isDate(h?.date))
    .map((h: any) => ({ date: h.date, name: String(h.name ?? ''), person: (typeof h.person === 'string' && h.person.trim()) || undefined, until: isDate(h.until) && h.until > h.date ? h.until : undefined }))
  if (projects.reduce((n, p) => n + p.tasks.reduce((m, t) => m + t.deps.length, 0), 0) > MAX.links) throw bad()
  // each person with days off carries a copy of the general calendar
  const { general, personal } = calendars(holidays)
  if (general.size * (personal.size + 1) > MAX.calendarDays) throw bad()
  return { holidays, projects }
}

function parseBaseline(b: any): Baseline | undefined {
  if (!isDate(b?.date) || !b.tasks || typeof b.tasks !== 'object') return undefined
  const kept = Object.entries<any>(b.tasks).filter(([, v]) => Array.isArray(v) && isDate(v[0]) && isDate(v[1]))
  return { date: b.date, tasks: Object.fromEntries(kept.map(([id, v]) => [id, [v[0], v[1]]])) }
}

function parseTasks(list: any[], bad: () => Error): Task[] {
  const ids = new Set<string>()
  const tasks: Task[] = list.map((t: any) => {
    if (typeof t?.id !== 'string' || ids.has(t.id) || !isDate(t.start)) throw bad()
    ids.add(t.id)
    return {
      id: t.id,
      name: String(t.name ?? ''),
      start: t.start,
      duration: int(t.duration, 0, 10000),
      progress: int(t.progress, 0, 100),
      delay: int(t.delay, 0, 10000) || undefined,
      deps: Array.isArray(t.deps) ? t.deps.filter((x: unknown) => typeof x === 'string') : [],
      parentId: typeof t.parentId === 'string' ? t.parentId : undefined,
      assignee: (typeof t.assignee === 'string' && t.assignee.trim()) || undefined,
      color: typeof t.color === 'string' && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : undefined,
      inactive: t.inactive === true || undefined,
    }
  })
  // a parent that is missing or loops back would hide the task from the tree
  const byId = new Map(tasks.map((t) => [t.id, t]))
  for (const t of tasks) {
    const seen = new Set([t.id])
    for (let p = t.parentId; p; p = byId.get(p)?.parentId) {
      if (!byId.has(p) || seen.has(p)) {
        t.parentId = undefined
        break
      }
      seen.add(p)
      if (seen.size > MAX.depth) throw bad()
    }
  }

  // only groups hold other tasks, and a group has no predecessors of its own
  const marked = new Set(list.filter((t: any) => t.group === true).map((t: any) => t.id))
  const parents = new Set(tasks.map((t) => t.parentId))
  for (const t of tasks) {
    if (!marked.has(t.id) && !parents.has(t.id)) continue
    t.group = true
    t.deps = []
  }
  return tasks
}

export function loadAutosave(): Book | undefined {
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY)
    return text ? parseBook(text) : undefined
  } catch {
    return undefined
  }
}

/** Throws when the browser storage is full or blocked. */
export const saveAutosave = (b: Book) => localStorage.setItem(AUTOSAVE_KEY, serialize(b))

// File System Access API (Chromium): lets us keep writing to the file the user picked.
type Handle = FileSystemFileHandle & {
  queryPermission?: (o: object) => Promise<string>
  requestPermission?: (o: object) => Promise<string>
}
const fs = globalThis as unknown as {
  showOpenFilePicker?: (o: object) => Promise<Handle[]>
  showSaveFilePicker?: (o: object) => Promise<Handle>
}
const FORMATS = {
  json: { description: 'Komuro Project', mime: 'application/json' },
  xml: { description: 'Microsoft Project (XML)', mime: 'application/xml' },
  html: { description: 'HTML - Report', mime: 'text/html' },
  xlsx: { description: 'Excel', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
}
type Format = keyof typeof FORMATS
const pickerTypes = (format: Format) => [
  { description: FORMATS[format].description, accept: { [FORMATS[format].mime]: [`.${format}`] } },
]
const aborted = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** Resolves undefined when the user cancels. */
export async function openFile(): Promise<{ text: string; handle?: FileSystemFileHandle } | undefined> {
  if (fs.showOpenFilePicker) {
    try {
      // a project file, or a report exported from one
      const [handle] = await fs.showOpenFilePicker({ types: [{ description: 'Komuro Project', accept: { 'application/json': ['.json'], 'text/html': ['.html', '.htm'] } }] })
      const text = await (await handle.getFile()).text()
      // a report is only read: autosave must never write the project over it
      if (!/\.json$/i.test(handle.name)) return { text }
      // asked now, while we still have the click, so autosave can write to this file later
      await handle.requestPermission?.({ mode: 'readwrite' }).catch(() => undefined)
      return { text, handle }
    } catch (e) {
      if (aborted(e)) return undefined
      throw e
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json,.html,.htm,text/html'
    input.onchange = async () => resolve(input.files?.[0] ? { text: await input.files[0].text() } : undefined)
    input.oncancel = () => resolve(undefined)
    input.click()
  })
}

export async function writeHandle(handle: FileSystemFileHandle, text: string | ArrayBuffer) {
  const stream = await handle.createWritable()
  await stream.write(text)
  await stream.close()
}

export const canWrite = async (handle: Handle) =>
  !handle.queryPermission || (await handle.queryPermission({ mode: 'readwrite' })) === 'granted'

/**
 * Saves to `handle`, or asks where to save, or (browsers without the file API)
 * downloads the file. Returns the handle to keep saving to, if any; null when cancelled.
 */
export async function saveFile(text: string | ArrayBuffer, name: string, handle?: FileSystemFileHandle, format: Format = 'json') {
  const fileName = `${name.replace(/[\\/:*?"<>|]/g, '').trim() || 'projeto'}.${format}`
  if (!handle && fs.showSaveFilePicker) {
    try {
      handle = await fs.showSaveFilePicker({ suggestedName: fileName, types: pickerTypes(format) })
    } catch (e) {
      if (aborted(e)) return null
      throw e
    }
  }
  if (handle) {
    await writeHandle(handle, text)
    return handle
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: FORMATS[format].mime }))
  a.download = fileName
  a.click()
  URL.revokeObjectURL(a.href)
  return undefined
}
