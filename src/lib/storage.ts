import { tr } from './i18n'
import type { Holiday, Task } from './schedule'

export interface Project {
  name: string
  tasks: Task[]
  holidays: Holiday[]
}

const APP = 'komuro-project'
const AUTOSAVE_KEY = 'kp:autosave'

export const emptyProject = (): Project => ({ name: tr('Novo projeto'), tasks: [], holidays: [] })

export const serialize = (p: Project) => JSON.stringify({ app: APP, version: 1, ...p }, null, 2)

const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const int = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || 0))

/** Parses and validates a project file; the file comes from outside, so nothing in it is trusted. */
export function parseProject(text: string): Project {
  const bad = () => new Error(tr('Este arquivo não é um projeto válido do Komuro Project.'))
  let d: any
  try {
    d = JSON.parse(text)
  } catch {
    throw bad()
  }
  if (d?.app !== APP || !Array.isArray(d.tasks) || !Array.isArray(d.holidays)) throw bad()

  const ids = new Set<string>()
  const tasks: Task[] = d.tasks.map((t: any) => {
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
    }
  }

  // only groups hold other tasks, and a group has no predecessors of its own
  const marked = new Set(d.tasks.filter((t: any) => t.group === true).map((t: any) => t.id))
  const parents = new Set(tasks.map((t) => t.parentId))
  for (const t of tasks) {
    if (!marked.has(t.id) && !parents.has(t.id)) continue
    t.group = true
    t.deps = []
  }

  const holidays: Holiday[] = d.holidays
    .filter((h: any) => isDate(h?.date))
    .map((h: any) => ({ date: h.date, name: String(h.name ?? ''), person: (typeof h.person === 'string' && h.person.trim()) || undefined }))
  return { name: String(d.name ?? 'Projeto'), tasks, holidays }
}

export function loadAutosave(): Project | undefined {
  try {
    const text = localStorage.getItem(AUTOSAVE_KEY)
    return text ? parseProject(text) : undefined
  } catch {
    return undefined
  }
}

/** Throws when the browser storage is full or blocked. */
export const saveAutosave = (p: Project) => localStorage.setItem(AUTOSAVE_KEY, serialize(p))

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
      const [handle] = await fs.showOpenFilePicker({ types: pickerTypes('json') })
      const text = await (await handle.getFile()).text()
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
    input.accept = '.json,application/json'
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
