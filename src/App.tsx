import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { addDays as addDaysToDate, format } from 'date-fns'
import { enUS, es, ja, ptBR, zhCN } from 'date-fns/locale'
import { ChartNoAxesGanttIcon, ChevronDownIcon, LayoutDashboardIcon, ChevronsDownUpIcon, ChevronsUpDownIcon, FileDownIcon, FilterXIcon, FileSpreadsheetIcon, FolderOpenIcon, FolderPlusIcon, BellIcon, PowerIcon, PowerOffIcon, CheckIcon, CopyIcon, DiamondIcon, FolderInputIcon, MoveHorizontalIcon, PaletteIcon, PencilIcon, RotateCcwIcon, Trash2Icon, UserIcon, UnlinkIcon, ListChecksIcon, MoonIcon, PlusIcon, SaveIcon, SettingsIcon, SparklesIcon, SunIcon, FilePlusIcon, XIcon, HistoryIcon, SnowflakeIcon } from 'lucide-react'

import { Gantt, type GanttColumn } from '@/components/reui/gantt/gantt'
import { GanttNav } from '@/components/reui/gantt/gantt-nav'
import { ganttClock } from '@/components/reui/gantt/gantt-lib'
import type { GanttEvent, GanttProposedUpdate, GanttResource } from '@/components/reui/gantt/gantt-types'
import { GanttView } from '@/components/reui/gantt/gantt-view'
import { Dashboard } from '@/components/dashboard'
import { AiDialog } from '@/components/ai-dialog'
import { ImportDialog } from '@/components/import-dialog'
import { SettingsDialog } from '@/components/settings-dialog'
import { AboutDialog } from '@/components/about-dialog'
import { ColorDialog, MenuEntries, ShiftDialog, taskColors, type Entry } from '@/components/row-menu'
import { TaskDialog } from '@/components/task-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DEFAULT_APPEARANCE, loadAppearance, saveAppearance, type Theme } from '@/lib/appearance'
import { cn } from '@/lib/utils'
import { portfolio, summarize } from '@/lib/dashboard'
import { getLanguage, setLanguage, tr, type Language } from '@/lib/i18n'
import { parseTypedDate, visibleIds, type FilterField, type Filters, type NameScope } from '@/lib/filter'
import { toMspdi } from '@/lib/mspdi'
import { groupTogether, moveInto, patchTasks, removeTasks, shiftDates, tasksIn, tops } from '@/lib/bulk'
import { RELEASES } from '@/lib/releases'
import { embedded, fromReport, reportHtml } from '@/lib/report'
import { duplicate, groupProgress, parseTaskLines, addDays, calendarOf, calendars, daysOf, variance, DEFAULT_COLOR, nextWorkingDay, schedule, withDelays, workingDaysBetween, wouldCycle, type Scheduled, type Task, inactiveIds } from '@/lib/schedule'
import {
  canWrite, emptyBook, loadAutosave, openFile, parseBook, projectOf, saveAutosave, saveFile, serialize, writeHandle,
  type Book, type Project,
} from '@/lib/storage'

const REPO_URL = 'https://github.com/komuro-dev/komuro-project'

const toIso = (d: Date) => format(d, 'yyyy-MM-dd')
const toLocalDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const shortDate = (iso: string) => format(toLocalDate(iso), 'dd/MM/yy')
const clock = () => format(new Date(), 'HH:mm:ss')

const DATE_LOCALES = { 'pt-BR': ptBR, en: enUS, es, ja, zh: zhCN }

const ganttI18n = () => ({
  labels: {
    today: tr('Hoje'), previous: tr('Anterior'), next: tr('Próximo'), addTask: tr('Adicionar tarefa'), resources: tr('Tarefas'),
    goToDate: tr('Ir para a data'), reorder: tr('Reordenar'), selectView: tr('Escala'), zoomIn: tr('Aproximar'), zoomOut: tr('Afastar'),
    resizePanel: tr('Redimensionar painel'), milestone: tr('Marco'), loading: tr('Carregando'),
    progress: (p: number) => tr('{n}% concluído', { n: p }),
    planned: (range: string) => tr('Linha de base: {range}', { range }),
    durationDays: (d: number) => (d === 1 ? tr('1 dia') : tr('{n} dias', { n: d })),
    jumpToBar: (title: string) => tr('Ir para {name}', { name: title }),
    scales: { day: tr('Dia'), week: tr('Semana'), month: tr('Mês'), quarter: tr('Trimestre'), year: tr('Ano') },
  },
})

// Width of a day in the month scale (rem at zoom 1); narrow enough to show several weeks at once.
const DAY_WIDTHS = { compact: 1.25, normal: 1.75, wide: 3 }
const DEFAULT_AUTOSAVE_SECONDS = 30
const systemIsDark = () => matchMedia('(prefers-color-scheme: dark)').matches

// Widths of the list columns; "name" is the built-in task name column.
const INACTIVE_COLOR = '#9ca3af'
const COLUMN_WIDTHS = { name: 230, assignee: 150, start: 84, end: 84, days: 56, delay: 62, progress: 62, variance: 66 }
type ColumnId = keyof typeof COLUMN_WIDTHS
// titles are translated where they are drawn
const FILTER_COLUMNS: { id: Exclude<FilterField, 'name'>; title: string; end?: boolean }[] = [
  { id: 'assignee', title: 'Atribuído para' },
  { id: 'start', title: 'Início', end: true },
  { id: 'end', title: 'Fim', end: true },
  { id: 'days', title: 'Dias', end: true },
  { id: 'delay', title: 'Atraso', end: true },
  { id: 'progress', title: '%', end: true },
]
// The columns that can be hidden in the settings (the task name always stays).
const LIST_COLUMNS = [
  { id: 'assignee', title: 'Atribuído para' },
  { id: 'start', title: 'Início' },
  { id: 'end', title: 'Fim' },
  { id: 'days', title: 'Dias' },
  { id: 'delay', title: 'Atraso' },
  { id: 'progress', title: '%' },
  { id: 'variance', title: 'Desvio' },
]
const MIN_COLUMN_WIDTH = 40
/** Set when this page is a report file: the project it carries is shown and nothing can be changed. */
const REPORT = embedded()
/** A report is frozen on the day it was exported: delays, the dashboard and the chart's "today" are that day's. */
const today = () => REPORT?.date || toIso(new Date())
if (REPORT?.date) ganttClock.now = new Date(`${REPORT.date}T12:00:00`)
const dayMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`)

/** The file with every unfinished task's delay brought up to today; the same object when nothing is late. */
const fresh = (b: Book): Book => {
  const { general, personal } = calendars(b.holidays)
  const projects = b.projects.map((p) => {
    const tasks = withDelays(p.tasks, general, today(), personal)
    return tasks === p.tasks ? p : { ...p, tasks }
  })
  return projects.every((p, i) => p === b.projects[i]) ? b : { ...b, projects }
}

/** Drag handle on a column header's edge; also works with the arrow keys, and a double click restores the default. */
/** A list cell that turns into a field on click, so a value changes without opening the task dialog. */
/** A menu's lines, worked out only when the menu is drawn. */
/** Keeps one identity while always running the latest version: for handlers, which only matter when called. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function useEvent<F extends (...args: any[]) => any>(fn: F): F {
  const latest = useRef(fn)
  latest.current = fn
  return useCallback(((...args) => latest.current(...args)) as F, [])
}
const never = () => false
// the date alone would miss a second publication on the same day
const NEWEST = `${RELEASES[0].date}/${RELEASES[0].features.length + RELEASES[0].fixes.length}`
/** A project comes on screen with its groups closed: only what is open is drawn, which keeps a large project light. */
const groupIds = (tasks: Task[] = []) => tasks.filter((t) => t.group).map((t) => t.id)
const CHART_CLASSES = { dependencies: 'z-[5]' }

function InlineCell({ label, text, value, type = 'text', options, max, align = 'end', onCommit }: {
  label: string
  /** What the cell shows while not being edited. */
  text: string
  value: string
  type?: 'text' | 'date' | 'number'
  /** Known values: the cell opens as a list of all of them, with a way out to type a new one. */
  options?: string[]
  max?: number
  align?: 'start' | 'end'
  onCommit: (value: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [typing, setTyping] = useState(false)
  const cancelled = useRef(false)
  // the row itself reacts to drag, double click and keys; none of that should fire from the field
  const quiet = { onPointerDown: stop, onMouseDown: stop, onClick: stop, onDoubleClick: stop }
  if (draft === null)
    return (
      <button
        type="button"
        {...quiet}
        title={tr('{field}: clique para alterar', { field: label })}
        aria-label={`${label}: ${text || tr('vazio')}`}
        className={cn('hover:bg-accent focus-visible:ring-ring h-6 w-full min-w-0 cursor-text truncate rounded px-1 tabular-nums outline-none focus-visible:ring-2', align === 'end' ? 'text-end' : 'text-start')}
        onClick={(e) => {
          e.stopPropagation()
          cancelled.current = false
          setTyping(!options?.length)
          // a date is typed the way it is shown (dd/mm/yy), not in the browser's own order
          setDraft(type === 'date' ? text : value)
        }}
      >
        {text}
      </button>
    )
  const commit = () => {
    setDraft(null)
    if (cancelled.current) return
    if (type === 'date') {
      const iso = parseTypedDate(draft, toIso(new Date()))
      if (iso && iso !== value) onCommit(iso)
      return
    }
    if (draft === value) return
    const n = Number(draft)
    if (type === 'number' && (draft === '' || !Number.isInteger(n) || n < 0 || n > (max ?? Infinity))) return
    onCommit(draft)
  }
  if (!typing)
    return (
      <select
        {...quiet}
        autoFocus
        aria-label={label}
        value={value}
        className="bg-background ring-ring h-6 w-full min-w-0 rounded px-1 outline-none ring-2"
        // opens the list right away, so one click is enough
        onFocus={(e) => {
          try {
            e.currentTarget.showPicker()
          } catch {
            // not supported or not allowed: the closed list still works
          }
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') setDraft(null)
        }}
        onChange={(e) => {
          if (e.target.value === NEW_VALUE) {
            setDraft('')
            return setTyping(true)
          }
          setDraft(null)
          if (e.target.value !== value) onCommit(e.target.value)
        }}
      >
        <option value="">{tr('(ninguém)')}</option>
        {options?.map((o) => (
          <option key={o}>{o}</option>
        ))}
        <option value={NEW_VALUE}>{tr('Outro nome…')}</option>
      </select>
    )
  return (
    <input
      {...quiet}
      autoFocus
      aria-label={label}
      type={type === 'date' ? 'text' : type}
      inputMode={type === 'date' ? 'numeric' : undefined}
      placeholder={type === 'date' ? tr('dd/mm/aa') : undefined}
      min={type === 'number' ? 0 : undefined}
      max={max}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') cancelled.current = true
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
      className={cn(
        'bg-background ring-ring h-6 w-full min-w-0 rounded px-1 tabular-nums outline-none ring-2',
        // no room for the spinner in these narrow columns
        '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none',
        // room for a full dd/mm/yyyy, wider than the column: it grows over the column before it
        type === 'date' && 'absolute end-1 top-1/2 z-10 w-28 -translate-y-1/2',
        align === 'end' ? 'text-end' : 'text-start',
      )}
    />
  )
}
/** The dot at the end of a bar: drag it onto another bar and that task starts after this one. */
function LinkHandle({ milestone, onLink }: { milestone: boolean; onLink: (targetId: string) => void }) {
  const [line, setLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  // the bar under the pointer while dragging, lit up so it is clear where the link will land
  const target = useRef<Element | null>(null)
  const aim = (bar: Element | null) => {
    if (bar === target.current) return
    target.current?.removeAttribute('data-link-target')
    bar?.setAttribute('data-link-target', '')
    target.current = bar
  }
  const barAt = (e: React.PointerEvent) => {
    const own = e.currentTarget.closest('[data-event-id]')
    return document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest('[data-event-id]')).find((bar) => bar && bar !== own) ?? null
  }
  return (
    <span
      // mouse only: with the keyboard the same link is made in the task dialog ("Começa depois de")
      aria-hidden
      data-slot="kp-link-handle"
      title={tr('Arraste até outra tarefa para ligar: ela começará depois desta')}
      // a shade of the bar's own color: darker on the light theme, lighter on the dark one, so it stands out on the bar
      className={cn(milestone ? 'left-1/2 size-1.5 -translate-x-1/2' : 'end-3 size-2', "ring-background absolute bg-[color-mix(in_oklab,var(--gantt-event-color)_60%,black)] dark:bg-[color-mix(in_oklab,var(--gantt-event-color)_55%,white)] top-1/2 -translate-y-1/2 cursor-crosshair touch-none rounded-full opacity-0 ring-1 group-hover/gantt-bar-group:opacity-100 hover:scale-150 pointer-coarse:opacity-100")}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={(e) => {
        // not a move of the bar
        e.stopPropagation()
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        const r = e.currentTarget.getBoundingClientRect()
        setLine({ x1: r.left + r.width / 2, y1: r.top + r.height / 2, x2: e.clientX, y2: e.clientY })
      }}
      onPointerMove={(e) => {
        if (!line) return
        setLine({ ...line, x2: e.clientX, y2: e.clientY })
        aim(barAt(e))
      }}
      onPointerCancel={() => {
        setLine(null)
        aim(null)
      }}
      onPointerUp={(e) => {
        if (!line) return
        setLine(null)
        aim(null)
        const id = barAt(e)?.getAttribute('data-event-id')
        if (id) onLink(id)
      }}
    >
      {line &&
        createPortal(
          <svg className="text-primary pointer-events-none fixed inset-0 z-50 size-full">
            <line {...line} stroke="currentColor" strokeWidth={2} strokeDasharray="5 4" />
            <circle cx={line.x2} cy={line.y2} r={4} fill="currentColor" />
          </svg>,
          document.body,
        )}
    </span>
  )
}

const NEW_VALUE = '\u0000new'
const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

function ColumnResizer({ label, side, width, onWidth, onReset }: {
  label: string
  side: 'start' | 'end'
  width: number
  onWidth: (width: number) => void
  onReset: () => void
}) {
  const drag = useRef<{ x: number; width: number } | null>(null)
  const set = (w: number) => onWidth(Math.max(MIN_COLUMN_WIDTH, Math.round(w)))
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      aria-label={tr('Largura da coluna {name}', { name: label })}
      aria-valuenow={width}
      tabIndex={0}
      title={tr('Arraste para mudar a largura')}
      className={`hover:bg-primary/40 focus-visible:bg-primary/60 active:bg-primary/60 absolute inset-y-1 z-10 w-1.5 cursor-col-resize touch-none rounded-full outline-none ${side === 'end' ? '-end-0.5' : '-start-1'}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, width }
      }}
      onPointerMove={(e) => drag.current && set(drag.current.width + e.clientX - drag.current.x)}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') set(width - 10)
        else if (e.key === 'ArrowRight') set(width + 10)
      }}
    />
  )
}

export default function App() {
  const [restored] = useState(() => (REPORT ? undefined : loadAutosave()))
  const [book, setBook] = useState<Book>(() => fresh(REPORT?.book ?? restored ?? emptyBook()))
  // the tab on screen; every edit, import and export of one project is about this one
  const [tab, setTab] = useState(0)
  const active = Math.min(tab, book.projects.length - 1)
  const project = useMemo(() => projectOf(book, active), [book, active])
  // the dashboard shows the whole file until a tab is picked there
  const [wholeFile, setWholeFile] = useState(true)
  const [autosaveSeconds, setAutosaveSeconds] = useState(() => Number(localStorage.getItem('kp:autosaveSeconds')) || DEFAULT_AUTOSAVE_SECONDS)
  // 'kp:theme' is also read by index.html before the first paint; no entry means "same as the system"
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem('kp:theme')
    return stored === 'dark' || stored === 'light' ? stored : 'system'
  })
  const dark = theme === 'dark' || (theme === 'system' && systemIsDark())
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    if (theme === 'system') localStorage.removeItem('kp:theme')
    else localStorage.setItem('kp:theme', theme)
  }, [theme, dark])
  const [appearance, setAppearance] = useState(loadAppearance)
  // tr() reads the language from its module; this state only makes the screen draw again
  const [lang, setLang] = useState(getLanguage)
  const changeLanguage = (language: Language) => {
    setLanguage(language)
    setLang(language)
  }
  const i18n = useMemo(ganttI18n, [lang])
  useEffect(() => saveAppearance(appearance), [appearance])
  const [editing, setEditing] = useState<Task | null>(null)
  // where the task or group being created goes when it is saved: after a row, or around the rows picked
  const placing = useRef<{ id: string; after?: string; around?: string[] } | null>(null)
  // rows picked for a change in bulk, tasks and groups as clicked; `anchor` is where a Shift+click starts from
  const [selected, setSelected] = useState<string[]>([])
  const anchor = useRef<string | null>(null)
  const [colorFor, setColorFor] = useState<string[] | null>(null)
  const [shiftFor, setShiftFor] = useState<string[] | null>(null)
  const [rowMenu, setRowMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  const [linkMenu, setLinkMenu] = useState<{ fromId: string; toId: string; x: number; y: number } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  // the newest publication this browser has opened "Novidades" on; a dot marks one not seen yet
  const [seenRelease, setSeenRelease] = useState(() => {
    try {
      return localStorage.getItem('kp:seenRelease')
    } catch {
      return null
    }
  })
  const unseen = seenRelease !== NEWEST
  const openAbout = () => {
    setAboutOpen(true)
    setSeenRelease(NEWEST)
    try {
      localStorage.setItem('kp:seenRelease', NEWEST)
    } catch {
      // storage blocked: the dot simply comes back next visit
    }
  }
  const [importOpen, setImportOpen] = useState(false)
  const [filters, setFilters] = useState<Filters>({})
  const [nameScope, setNameScope] = useState<NameScope>('all')
  const [aiOpen, setAiOpen] = useState(false)
  const [view, setView] = useState<'gantt' | 'dashboard'>(REPORT ? 'dashboard' : 'gantt')
  const [selectedLink, setSelectedLink] = useState<{ fromId: string; toId: string } | null>(null)
  const [collapsed, setCollapsed] = useState<string[]>(() => groupIds(book.projects[0]?.tasks))
  const [widths, setWidths] = useState<typeof COLUMN_WIDTHS>(() => {
    try {
      return { ...COLUMN_WIDTHS, ...JSON.parse(localStorage.getItem('kp:columns') ?? '{}') }
    } catch {
      return COLUMN_WIDTHS
    }
  })
  useEffect(() => localStorage.setItem('kp:columns', JSON.stringify(widths)), [widths])
  // read once: the chart keeps the live width itself; `|| undefined` drops a missing or broken entry
  const [panelWidth] = useState(() => Number(localStorage.getItem('kp:panel')) || undefined)
  const [status, setStatus] = useState(restored ? tr('Trabalho anterior restaurado do salvamento automático.') : '')
  const [error, setError] = useState('')

  const fileHandle = useRef<FileSystemFileHandle | undefined>(undefined)
  const dirty = useRef(false)
  const latest = useRef(book)
  useEffect(() => {
    latest.current = book
  }, [book])

  const changeBook = (fn: (b: Book) => Book) => {
    // the one door every edit goes through
    if (REPORT) return
    dirty.current = true
    // every change re-reads who is late, so the delay on screen and in the file is never stale
    setBook((b) => {
      const next = fn(b)
      // what is on screen must always be a file the app itself would open, or the autosave could not come back
      try {
        parseBook(serialize(next))
      } catch {
        queueMicrotask(() => setStatus(tr('Alteração recusada: a data precisa estar entre 1900 e 2200, e o arquivo não pode passar de 5 mil tarefas.')))
        return b
      }
      return fresh(next)
    })
  }
  // an edit of the project on screen; its holidays are the file's
  const change = (fn: (p: Project) => Project) =>
    changeBook((b) => {
      const { holidays, ...own } = fn(projectOf(b, active))
      return { holidays, projects: b.projects.map((p, i) => (i === active ? own : p)) }
    })

  // Autosave: always to the browser's storage (survives a crash, a closed tab or
  // no internet), and also to the project file when the browser lets us.
  useEffect(() => {
    if (REPORT) return
    const save = async () => {
      if (!dirty.current) return
      dirty.current = false
      try {
        saveAutosave(latest.current)
        const handle = fileHandle.current
        const toFile = !!handle && (await canWrite(handle))
        if (toFile) await writeHandle(handle, serialize(latest.current))
        setStatus(toFile ? tr('Salvo automaticamente às {time} no arquivo.', { time: clock() }) : tr('Salvo automaticamente às {time} neste navegador.', { time: clock() }))
        setError('')
      } catch {
        dirty.current = true
        setError(tr('Falha no salvamento automático. Use “Salvar” para não perder o trabalho.'))
      }
    }
    const timer = setInterval(save, autosaveSeconds * 1000)
    const onHide = () => {
      if (!dirty.current) return
      try {
        saveAutosave(latest.current)
      } catch {
        // nothing left to do while the page is going away
      }
    }
    window.addEventListener('pagehide', onHide)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', onHide)
    }
  }, [autosaveSeconds])

  const { tasks } = project
  const { general: holidays, personal } = useMemo(() => calendars(project.holidays), [project.holidays])
  const sched = useMemo(() => schedule(tasks, holidays, undefined, personal), [tasks, holidays, personal])
  const groupPct = useMemo(() => groupProgress(tasks), [tasks])
  // a filter on a column that is not on screen would hide rows for no visible reason
  const shown = useMemo(
    () => visibleIds(tasks, sched, Object.fromEntries(Object.entries(filters).filter(([k]) => !appearance.hiddenColumns.includes(k))), nameScope),
    [tasks, sched, filters, appearance.hiddenColumns, nameScope],
  )

  const baseline = useMemo(() => new Map(Object.entries(project.baseline?.tasks ?? {})), [project.baseline])
  const resources = useMemo(() => {
    const level = (parentId?: string): GanttResource[] =>
      tasks
        .filter((t) => t.parentId === parentId && (!shown || shown.has(t.id)))
        .map((t) => {
          const children = level(t.id)
          // a group's own line of the baseline; the tasks carry theirs on their bars
          const was = t.group ? baseline.get(t.id) : undefined
          return {
            id: t.id, title: t.name || tr('(sem nome)'), children: children.length ? children : undefined,
            ...(was && { baselineStart: toLocalDate(was[0]), baselineEnd: toLocalDate(addDays(was[1], 1)) }),
          }
        })
    return level()
  }, [tasks, shown, baseline])

  const idle = useMemo(() => inactiveIds(tasks), [tasks])
  const events = useMemo(
    () =>
      tasks.flatMap((t): GanttEvent[] => {
        const s = sched.get(t.id)
        // groups own no bar: the chart draws their summary from what is inside
        if (!s || t.group || (shown && !shown.has(t.id))) return []
        const was = baseline.get(t.id)
        const wasEnd = was && toLocalDate(addDays(was[1], 1))
        return [{
          // drawn behind the bar; a milestone's is a point, like the milestone itself
          ...(was && { baselineStart: t.duration === 0 ? wasEnd : toLocalDate(was[0]), baselineEnd: wasEnd }),
          id: t.id,
          resourceId: t.id,
          title: t.name,
          // the chart's end is exclusive; a milestone is one instant, at the end of its day
          start: toLocalDate(t.duration === 0 ? addDays(s.end, 1) : s.start),
          end: toLocalDate(addDays(s.end, 1)),
          allDay: true,
          readOnly: !!REPORT,
          progress: t.progress,
          // share of the bar that is delay (the chart paints it red)
          data: { late: t.duration && s.delay ? (dayMs(s.end) - dayMs(s.due)) / (dayMs(s.end) - dayMs(s.start) + 864e5) : 0 },
          // out of the plan: drawn in grey, whatever its own color
          color: idle.has(t.id) ? INACTIVE_COLOR : (t.color ?? DEFAULT_COLOR),
          // a link from an inactive task holds nothing, so it is not drawn (it would show as a broken link)
          dependencies: t.deps.filter((d) => (!shown || shown.has(d)) && (!idle.has(d) || idle.has(t.id))),
        }]
      }),
    [tasks, sched, shown, baseline, idle],
  )

  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  // across every project: the same people work on several, and the days off are per person
  const people = useMemo(() => [...new Set(book.projects.flatMap((p) => p.tasks.flatMap((t) => t.assignee ?? [])))].sort((a, b) => a.localeCompare(b)), [book.projects])
  const columns = useMemo((): GanttColumn[] => {
    const resizer = (id: ColumnId, label: string, side: 'start' | 'end' = 'end') => (
      <ColumnResizer
        label={label}
        side={side}
        width={widths[id]}
        onWidth={(w) => setWidths((prev) => ({ ...prev, [id]: w }))}
        onReset={() => setWidths((prev) => ({ ...prev, [id]: COLUMN_WIDTHS[id] }))}
      />
    )
    const patch = (id: string, values: Partial<Task>) =>
      change((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === id ? { ...t, ...values } : t)) }))
    // `edit` gives the field for a task; groups are calculated, so they stay as plain text
    const cell = (
      id: ColumnId, title: string,
      text: (t: Task, s: Scheduled) => string,
      edit?: (t: Task, s: Scheduled) => { value: string; type: 'date' | 'number'; max?: number; commit: (v: string) => Partial<Task> } | undefined,
    ): GanttColumn => ({
      id, title, width: widths[id], align: 'end', className: 'relative',
      render: ({ resource }) => {
        const t = taskById.get(resource.id)
        const s = sched.get(resource.id)
        if (!t || !s) return null
        const e = !REPORT && !t.group && edit?.(t, s)
        if (!e) return <span className="min-w-0 truncate px-1 tabular-nums">{text(t, s)}</span>
        return <InlineCell label={tr('{field} de {task}', { field: title, task: t.name })} text={text(t, s)} value={e.value} type={e.type} max={e.max} onCommit={(v) => patch(t.id, e.commit(v))} />
      },
    })
    const all: GanttColumn[] = [
      {
        id: 'assignee', title: tr('Atribuído para'), width: widths.assignee, className: 'relative',
        render: ({ resource }) => {
          const t = taskById.get(resource.id)
          if (!t || t.group) return null
          if (REPORT) return <span className="truncate px-1">{t.assignee}</span>
          return (
            <InlineCell
              label={tr('{field} de {task}', { field: tr('Atribuído para'), task: t.name })} align="start" options={people}
              text={t.assignee ?? ''} value={t.assignee ?? ''}
              onCommit={(v) => patch(t.id, { assignee: v.trim() || undefined })}
            />
          )
        },
      },
      // the field starts from the date on screen; a task held back by a predecessor keeps following it
      cell('start', tr('Início'), (_, s) => shortDate(s.start), (_, s) => ({ value: s.start, type: 'date', commit: (v) => ({ start: v }) })),
      cell('end', tr('Fim'), (_, s) => shortDate(s.end)),
      cell('days', tr('Dias'), (t, s) => String(t.group ? workingDaysBetween(s.start, s.end, holidays) : t.duration),
        (t) => ({ value: String(t.duration), type: 'number', max: 10000, commit: (v) => ({ duration: Number(v) }) })),
      // calculated while the task is open; once it is done the number is the record, and can be corrected
      cell('delay', tr('Atraso'), (_, s) => (s.delay ? String(s.delay) : ''),
        (t) => (t.progress === 100 ? { value: String(t.delay ?? 0), type: 'number', max: 10000, commit: (v) => ({ delay: Number(v) || undefined }) } : undefined)),
      cell('progress', '%', (t) => `${t.group ? (groupPct.get(t.id) ?? 0) : t.progress}%`,
        (t) => ({ value: String(t.progress), type: 'number', max: 100, commit: (v) => ({ progress: Number(v) }) })),
    ]
    // working days the end moved since the baseline: later in red, earlier in green
    if (baseline.size)
      all.push({
        id: 'variance', title: tr('Desvio'), width: widths.variance, align: 'end', className: 'relative',
        render: ({ resource }) => {
          const was = baseline.get(resource.id)
          const s = sched.get(resource.id)
          if (!was || !s) return null
          const n = variance(was[1], s.end, holidays)
          return <span title={tr('Fim na linha de base: {date}', { date: shortDate(was[1]) })} className={cn('min-w-0 truncate px-1 tabular-nums', n > 0 ? 'text-red-600 dark:text-red-400' : n < 0 && 'text-green-600 dark:text-green-400')}>{n > 0 ? `+${n}` : n}</span>
        },
      })
    return all
      .filter((c) => !appearance.hiddenColumns.includes(c.id))
      .map((c, i) => {
        const title = String(c.title)
        // the name column's header is not ours to draw on, so its handle sits on the first column's left edge
        return { ...c, title: <>{i === 0 && resizer('name', tr('Tarefas'), 'start')}{title}{resizer(c.id as ColumnId, title)}</> }
      })
  }, [taskById, people, sched, groupPct, holidays, widths, appearance.hiddenColumns, lang, baseline])

  const filterField = (id: FilterField, title: string, end = false) => (
    <span className="relative block w-full min-w-0">
    <input
      type="search"
      value={filters[id] ?? ''}
      placeholder={tr('Filtrar')}
      title={tr('Filtrar {field}', { field: title })}
      aria-label={tr('Filtrar {field}', { field: title })}
      onChange={(e) => setFilters((f) => ({ ...f, [id]: e.target.value }))}
      // the chart has its own keyboard shortcuts
      onKeyDown={stop}
      className={cn(
        'bg-background focus-visible:ring-ring placeholder:text-muted-foreground/60 h-6 w-full min-w-0 rounded border px-1.5 text-xs font-normal outline-none focus-visible:ring-2 [&::-webkit-search-cancel-button]:hidden',
        // room for the clear button
        filters[id] && 'border-primary pe-5',
        end && 'text-end',
      )}
    />
    {filters[id] && (
      <button
        type="button"
        title={tr('Limpar filtro de {field}', { field: title })}
        aria-label={tr('Limpar filtro de {field}', { field: title })}
        // back to the field, so the next search can be typed straight away
        onClick={(e) => {
          setFilters((f) => ({ ...f, [id]: '' }))
          e.currentTarget.parentElement?.querySelector('input')?.focus()
        }}
        className="bg-muted-foreground/60 text-background hover:bg-foreground focus-visible:ring-ring absolute end-1 top-1/2 flex size-3.5 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:ring-2"
      >
        <XIcon className="size-2.5" strokeWidth={3} aria-hidden />
      </button>
    )}
    </span>
  )

  const metrics = useMemo(
    () => ({
      unitWidths: { month: DAY_WIDTHS[appearance.dayWidth] ?? DAY_WIDTHS.normal },
      ...(appearance.compactRows && { minRowHeight: 1.75, rowPadding: 0.25 }),
    }),
    [appearance.dayWidth, appearance.compactRows],
  )

  const offDays = useMemo(
    () => ({ weekendDays: [0, 6], dates: project.holidays.filter((h) => !h.person).flatMap(daysOf).map(toLocalDate) }),
    [project.holidays],
  )

  const newTask = () =>
    setEditing({
      id: crypto.randomUUID().slice(0, 8),
      name: '',
      start: nextWorkingDay(toIso(new Date()), holidays),
      duration: 5,
      progress: 0,
      deps: [],
    })

  // same blanks as a spreadsheet row with only the name filled in: starts today, 1 day, 0%
  const addTasks = (lines: ReturnType<typeof parseTaskLines>, parentId?: string) => {
    const start = nextWorkingDay(toIso(new Date()), holidays)
    let group: string | undefined
    const added: Task[] = lines.map(({ name, kind }) => {
      const id = crypto.randomUUID().slice(0, 8)
      if (kind === 'group') group = id
      return kind === 'group'
        ? { id, name, start, duration: 0, progress: 0, deps: [], parentId, group: true }
        : { id, name, start, duration: 1, progress: 0, deps: [], parentId: kind === 'inside' ? group : parentId }
    })
    change((p) => ({ ...p, tasks: [...p.tasks, ...added] }))
    setEditing(null)
    setStatus(tr('{n} tarefas adicionadas.', { n: added.filter((t) => !t.group).length }))
  }

  const newGroup = () =>
    setEditing({ id: crypto.randomUUID().slice(0, 8), name: '', start: toIso(new Date()), duration: 0, progress: 0, deps: [], group: true })

  const openTask = (id: string) => setEditing(tasks.find((t) => t.id === id) ?? null)

  const saveTask = (task: Task) => {
    // a group has no predecessors and cannot be one
    task = { ...task, assignee: task.group ? undefined : task.assignee?.trim() || undefined }
    if (task.group) {
      const links = task.deps.length + tasks.filter((t) => t.deps.includes(task.id)).length
      const text = links === 1
        ? tr('A ligação “começa depois de” desta tarefa será removida, porque um grupo não tem predecessoras nem pode ser uma. Continuar?')
        : tr('As {n} ligações “começa depois de” desta tarefa serão removidas, porque um grupo não tem predecessoras nem pode ser uma. Continuar?', { n: links })
      if (links && !confirm(text)) return
      task = { ...task, deps: [] }
    }
    change((p) => {
      const place = placing.current?.id === task.id ? placing.current : null
      const at = place?.after ? p.tasks.findIndex((t) => t.id === place.after) + 1 : 0
      const next = p.tasks.some((t) => t.id === task.id) ? p.tasks.map((t) => (t.id === task.id ? task : t))
        : place?.around ? groupTogether(p.tasks, place.around, task)
        : at ? [...p.tasks.slice(0, at), task, ...p.tasks.slice(at)]
        : [...p.tasks, task]
      return { ...p, tasks: task.group ? next.map((t) => ({ ...t, deps: t.deps.filter((d) => d !== task.id) })) : next }
    })
    setEditing(null)
  }

  const deleteTask = (id: string) => {
    const inside = tasks.filter((t) => t.parentId === id).length
    if (inside && !confirm(tr('Excluir o grupo e tudo o que está dentro dele?'))) return
    change((p) => ({ ...p, tasks: removeTasks(p.tasks, [id]) }))
    setEditing(null)
  }

  const duplicateTask = (id: string) => {
    const before = tasks.length
    const copy = duplicate(tasks, id, (name) => tr('{name} (cópia)', { name }), () => crypto.randomUUID().slice(0, 8))
    change((p) => ({ ...p, tasks: copy }))
    setEditing(null)
    setStatus(tr('{n} itens duplicados.', { n: copy.length - before }))
  }

  // ---- Right-click menus and changes to several rows at once ----
  const picked = useMemo(() => selected.filter((id) => taskById.has(id)), [selected, taskById])
  // the rows as they are on screen, top to bottom: what a Shift+click runs along
  const rowOrder = useMemo(() => {
    const out: string[] = []
    const walk = (list: GanttResource[]) => {
      for (const r of list) {
        out.push(r.id)
        if (r.children && !collapsed.includes(r.id)) walk(r.children)
      }
    }
    walk(resources)
    return out
  }, [resources, collapsed])
  const clickRow = ({ resource }: { resource: GanttResource }, e: React.MouseEvent) => {
    const id = resource.id
    const from = anchor.current ? rowOrder.indexOf(anchor.current) : -1
    if (e.shiftKey && from >= 0) {
      // the browser would also select the text between the two clicks
      getSelection()?.removeAllRanges()
      const to = rowOrder.indexOf(id)
      return setSelected(rowOrder.slice(Math.min(from, to), Math.max(from, to) + 1))
    }
    anchor.current = id
    setSelected((s) => (e.ctrlKey || e.metaKey ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : s.length === 1 && s[0] === id ? [] : [id]))
  }
  useEffect(() => setSelected([]), [active])
  useEffect(() => {
    if (!picked.length) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('input, textarea, select, [contenteditable], [role=dialog], [role=menu]')) return
      if (e.key === 'Escape') setSelected([])
      // I: the selected rows leave the plan, or come back when every one of them is already out
      if (e.key.toLowerCase() === 'i' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setInactive(picked, !tops(tasks, picked).every((id) => taskById.get(id)?.inactive))()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picked, tasks])

  // a window opened from a menu item waits for the menu to finish closing, or the two fight over the focus
  const later = (fn: () => void) => () => setTimeout(fn, 0)
  const patchMany = (ids: string[], patch: (t: Task) => Partial<Task>) => () => change((p) => ({ ...p, tasks: patchTasks(p.tasks, ids, patch) }))
  const newTaskAt = (parentId: string | undefined, after?: string) => {
    const id = crypto.randomUUID().slice(0, 8)
    placing.current = { id, after }
    setEditing({ id, name: '', start: nextWorkingDay(toIso(new Date()), holidays), duration: 5, progress: 0, deps: [], parentId })
  }
  const newGroupAt = (parentId: string | undefined, around?: string[]) => {
    const id = crypto.randomUUID().slice(0, 8)
    placing.current = { id, around }
    setEditing({ id, name: '', start: toIso(new Date()), duration: 0, progress: 0, deps: [], group: true, parentId })
  }
  const removeLink = ({ fromId, toId }: { fromId: string; toId: string }) => {
    change((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === toId ? { ...t, deps: t.deps.filter((d) => d !== fromId) } : t)) }))
    setSelectedLink(null)
    setStatus(tr('Ligação removida.'))
  }
  const duplicateMany = (ids: string[]) => {
    const before = tasks.length
    const copy = tops(tasks, ids).reduce((list, id) => duplicate(list, id, (name) => tr('{name} (cópia)', { name }), () => crypto.randomUUID().slice(0, 8)), tasks)
    change((p) => ({ ...p, tasks: copy }))
    setStatus(tr('{n} itens duplicados.', { n: copy.length - before }))
  }
  const deleteMany = (ids: string[]) => {
    const n = tops(tasks, ids).length
    if (!confirm(tr('Excluir as {n} linhas selecionadas e tudo o que está dentro delas?', { n }))) return
    change((p) => ({ ...p, tasks: removeTasks(p.tasks, ids) }))
    setSelected([])
  }
  // the pieces shared by the menu of one row and the menu of a selection
  const assignMenu = (ids: string[]): Entry => ({
    label: tr('Atribuir para'), icon: UserIcon,
    items: [{ label: tr('Ninguém'), onSelect: patchMany(ids, () => ({ assignee: undefined })) }, ...(people.length ? ['separator' as const] : []), ...people.map((name) => ({ label: name, onSelect: patchMany(ids, () => ({ assignee: name })) }))],
  })
  const moveMenu = (ids: string[]): Entry => {
    const inside = new Set(tasks.filter((t) => t.group && moveInto(tasks, ids, t.id) === tasks).map((t) => t.id))
    const groups = tasks.filter((t) => t.group && !inside.has(t.id))
    const move = (parentId: string | undefined) => () => change((p) => ({ ...p, tasks: moveInto(p.tasks, ids, parentId) }))
    return {
      label: tr('Mover para o grupo'), icon: FolderInputIcon,
      items: [{ label: tr('Fora de qualquer grupo'), onSelect: move(undefined) }, ...(groups.length ? ['separator' as const] : []), ...groups.map((g) => ({ label: g.name || tr('(sem nome)'), onSelect: move(g.id) }))],
    }
  }
  const colorMenu = (ids: string[]): Entry => ({
    label: tr('Cor'), icon: PaletteIcon,
    items: [...taskColors().map((c) => ({ label: c.label, swatch: c.value, onSelect: patchMany(ids, () => ({ color: c.value })) })), 'separator', { label: tr('Outra cor…'), icon: PaletteIcon, onSelect: later(() => setColorFor(ids)) }],
  })
  // the mark sits on the rows as picked: on a group it covers what is inside
  const setInactive = (ids: string[], on: boolean) => () => {
    const rows = new Set(tops(tasks, ids))
    change((p) => ({ ...p, tasks: p.tasks.map((t) => (rows.has(t.id) ? { ...t, inactive: on || undefined } : t)) }))
  }
  const inactiveEntry = (t: Task): Entry =>
    t.inactive ? { label: tr('Ativar'), icon: PowerIcon, shortcut: 'I', onSelect: setInactive([t.id], false) }
    : idle.has(t.id) ? { label: tr('Inativa pelo grupo acima'), icon: PowerOffIcon, disabled: true }
    : { label: tr('Desativar'), icon: PowerOffIcon, shortcut: 'I', onSelect: setInactive([t.id], true) }
  const shiftEntry = (ids: string[]): Entry => ({ label: tr('Deslocar datas…'), icon: MoveHorizontalIcon, onSelect: later(() => setShiftFor(ids)) })

  const menuFor = (id: string): Entry[] => {
    // a right-click on one of several picked rows is about all of them; anywhere else, about that row
    const ids = picked.length > 1 && picked.includes(id) ? picked : [id]
    const t = taskById.get(id)
    if (!t) return []
    if (ids.length > 1)
      return [
        { label: tr('Marcar como concluídas'), icon: CheckIcon, onSelect: patchMany(ids, () => ({ progress: 100 })) },
        { label: tr('Reabrir (0%)'), icon: RotateCcwIcon, onSelect: patchMany(ids, () => ({ progress: 0 })) },
        'separator',
        assignMenu(ids), moveMenu(ids),
        { label: tr('Criar grupo com a seleção…'), icon: FolderPlusIcon, onSelect: later(() => newGroupAt(undefined, ids)) },
        colorMenu(ids), shiftEntry(ids),
        'separator',
        { label: tr('Desativar'), icon: PowerOffIcon, shortcut: 'I', onSelect: setInactive(ids, true) },
        { label: tr('Ativar'), icon: PowerIcon, onSelect: setInactive(ids, false) },
        'separator',
        { label: tr('Duplicar'), icon: CopyIcon, onSelect: () => duplicateMany(ids) },
        'separator',
        { label: tr('Excluir'), icon: Trash2Icon, danger: true, onSelect: () => deleteMany(ids) },
      ]
    const edit: Entry = { label: tr('Editar…'), icon: PencilIcon, onSelect: later(() => openTask(id)) }
    const end: Entry[] = [{ label: tr('Duplicar'), icon: CopyIcon, onSelect: () => duplicateTask(id) }, 'separator', { label: tr('Excluir'), icon: Trash2Icon, danger: true, onSelect: () => deleteTask(id) }]
    if (t.group)
      return [
        edit,
        { label: collapsed.includes(id) ? tr('Abrir grupo') : tr('Fechar grupo'), icon: collapsed.includes(id) ? ChevronsUpDownIcon : ChevronsDownUpIcon, onSelect: () => setCollapsed((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id])) },
        'separator',
        { label: tr('Adicionar tarefa dentro'), icon: PlusIcon, onSelect: later(() => newTaskAt(id)) },
        { label: tr('Adicionar subgrupo'), icon: FolderPlusIcon, onSelect: later(() => newGroupAt(id)) },
        moveMenu(ids),
        inactiveEntry(t),
        ...end,
      ]
    return [
      edit,
      t.progress >= 100 ? { label: tr('Reabrir (0%)'), icon: RotateCcwIcon, onSelect: patchMany(ids, () => ({ progress: 0 })) } : { label: tr('Marcar como concluída'), icon: CheckIcon, onSelect: patchMany(ids, () => ({ progress: 100 })) },
      // what the row is decides which way the item goes
      t.duration === 0 ? { label: tr('Transformar em tarefa'), icon: DiamondIcon, onSelect: patchMany(ids, () => ({ duration: 1 })) } : { label: tr('Transformar em marco'), icon: DiamondIcon, onSelect: patchMany(ids, () => ({ duration: 0 })) },
      'separator',
      assignMenu(ids), moveMenu(ids), colorMenu(ids), shiftEntry(ids),
      inactiveEntry(t),
      'separator',
      { label: tr('Adicionar tarefa abaixo'), icon: PlusIcon, onSelect: later(() => newTaskAt(t.parentId, id)) },
      ...end,
    ]
  }

  // Dragging or resizing a bar: snap to working days, then let the schedule place it.
  const onEventUpdate = (u: GanttProposedUpdate) => {
    const task = tasks.find((t) => t.id === u.event.id)
    const s = sched.get(u.event.id)
    if (!task || !s) return false
    const off = calendarOf(task, holidays, personal)
    let patch: Partial<Task>
    if (u.source === 'resize-end') {
      // the bar includes the late stretch, which is not part of the planned duration
      patch = { duration: Math.max(1, workingDaysBetween(s.start, toIso(addDaysToDate(u.end, -1)), off) - s.delay) }
    } else if (u.source === 'resize-start') {
      const start = nextWorkingDay(toIso(u.start), off)
      patch = { start, duration: Math.max(1, workingDaysBetween(start, s.due, off)) }
    } else {
      // a milestone is drawn at the end of its day, so its day is the one before
      patch = { start: nextWorkingDay(toIso(addDaysToDate(u.start, task.duration === 0 ? -1 : 0)), off) }
    }
    const next = tasks.map((t) => (t.id === task.id ? { ...t, ...patch } : t))
    change((p) => ({ ...p, tasks: next }))
    const placed = schedule(next, holidays, undefined, personal).get(task.id)!
    const end = toLocalDate(addDays(placed.end, 1))
    return { start: task.duration === 0 ? end : toLocalDate(placed.start), end }
  }

  // Dropping a bar's link handle on another bar: that task now starts after this one.
  const linkTasks = (fromId: string, toId: string) => {
    const from = taskById.get(fromId)
    const to = taskById.get(toId)
    if (!from || !to || from === to || to.deps.includes(fromId)) return
    if (wouldCycle(tasks, toId, fromId)) return setError(tr('Essa ligação criaria um ciclo entre as tarefas.'))
    change((p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === toId ? { ...t, deps: [...t.deps, fromId] } : t)) }))
    setError('')
    setStatus(tr('“{task}” agora começa depois de “{after}”.', { task: to.name, after: from.name }))
  }

  // A clicked arrow stays selected until a click elsewhere; Delete or Backspace removes it.
  const selectLink = (link: { fromId: string; toId: string }) => {
    setSelectedLink(link)
    setError('')
    setStatus(tr('Ligação selecionada: “{from}” → “{to}”. Pressione Delete para remover.', { from: taskById.get(link.fromId)?.name ?? '', to: taskById.get(link.toId)?.name ?? '' }))
  }
  useEffect(() => {
    if (!selectedLink) return
    // capture: runs before the arrow's own click, so clicking another arrow moves the selection
    const away = () => setSelectedLink(null)
    const onKey = (e: KeyboardEvent) => {
      // typing in a field or working in a dialog is never a delete of the arrow
      if ((e.target as Element).closest?.('input, textarea, select, [contenteditable], [role=dialog]')) return
      if (e.key === 'Escape') return setSelectedLink(null)
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      e.preventDefault()
      removeLink(selectedLink)
    }
    window.addEventListener('pointerdown', away, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', away, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [selectedLink])

  // Dragging rows in the tree: adopt the new order and nesting.
  const onResourceReorder = ({ resources: tree }: { resources: GanttResource[] }) => {
    // the tree on screen is only part of the project while a filter is on: adopting it would delete the rest
    if (shown) return
    const byId = new Map(tasks.map((t) => [t.id, t]))
    const flat = (nodes: GanttResource[], parentId?: string): Task[] =>
      nodes.flatMap((n) => {
        const t = byId.get(n.id)
        return t ? [{ ...t, parentId }, ...flat(n.children ?? [], n.id)] : []
      })
    change((p) => ({ ...p, tasks: flat(tree) }))
  }

  // Only groups hold other rows; dropping a row into a plain task would hide that task's bar.
  const canReorderResource = ({ parentId }: { parentId: string | null }) =>
    !shown && (parentId === null || !!tasks.find((t) => t.id === parentId)?.group)

  const run = async (action: () => Promise<void>) => {
    try {
      await action()
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Algo deu errado.'))
    }
  }

  const open = () =>
    run(async () => {
      const file = await openFile()
      if (!file) return
      // a report (HTML) carries its project inside; it opens as a copy, to be saved as a .json
      const opened = fresh(parseBook(/^\s*</.test(file.text) ? fromReport(file.text) : file.text))
      fileHandle.current = file.handle
      dirty.current = false
      setBook(opened)
      selectTab(0, opened)
      saveAutosave(opened)
      setStatus(tr('“{name}” aberto.', { name: opened.projects.map((p) => p.name).join(', ') }))
    })

  const save = () =>
    run(async () => {
      const handle = await saveFile(serialize(book), book.projects[0].name, fileHandle.current)
      if (handle === null) return
      fileHandle.current = handle
      dirty.current = false
      saveAutosave(book)
      setStatus(handle ? tr('Salvo no arquivo às {time}.', { time: clock() }) : tr('Arquivo baixado às {time}.', { time: clock() }))
    })

  // Replaces the tasks; the holidays stay, they are about the calendar and not the sheet.
  const importTasks = (name: string, imported: Task[]) => {
    fileHandle.current = undefined
    // the baseline was about the tasks that are leaving
    change((p) => ({ ...p, name, tasks: imported, baseline: undefined }))
    setCollapsed(groupIds(imported))
    setImportOpen(false)
    setError('')
    setStatus(tr('{n} tarefas importadas de “{name}”.', { n: imported.filter((t) => !t.group).length, name }))
  }

  // A whole file coming back from an AI chat; already validated by parseBook in the dialog.
  const importBook = (imported: Book) => {
    fileHandle.current = undefined
    changeBook(() => imported)
    selectTab(0, imported)
    setAiOpen(false)
    setError('')
    setStatus(tr('“{name}” importado.', { name: imported.projects.map((p) => p.name).join(', ') }))
  }

  // Export only: never becomes the file autosave writes to.
  const exportXml = () =>
    run(async () => {
      const result = await saveFile(toMspdi(project), project.name, undefined, 'xml')
      if (result !== null) setStatus(tr('Exportado para MS Project às {time}.', { time: clock() }))
    })

  const exportHtml = () =>
    run(async () => {
      const result = await saveFile(await reportHtml(fresh(book), toIso(new Date())), book.projects[0].name, undefined, 'html')
      if (result !== null) setStatus(tr('Relatório HTML exportado às {time}.', { time: clock() }))
    })

  const exportXlsx = () =>
    run(async () => {
      // loaded only here: the spreadsheet writer is bigger than the rest of the app
      const { toXlsx } = await import('@/lib/excel-export')
      const result = await saveFile(await toXlsx(project, toIso(new Date())), project.name, undefined, 'xlsx')
      if (result !== null) setStatus(tr('Exportado para Excel às {time}.', { time: clock() }))
    })

  const reset = () => {
    if (book.projects.some((p) => p.tasks.length) && !confirm(tr('Começar um arquivo novo? Todos os projetos abertos são fechados, e o que não foi salvo em arquivo será perdido.'))) return
    fileHandle.current = undefined
    changeBook(emptyBook)
    selectTab(0)
    setStatus('')
  }

  // what belongs to one project's screen does not follow to another
  const selectTab = (index: number, from: Book = book) => {
    setTab(index)
    setFilters({})
    setCollapsed(groupIds(from.projects[index]?.tasks))
    setSelectedLink(null)
    setEditing(null)
  }

  const addTab = () => {
    changeBook((b) => ({ ...b, projects: [...b.projects, { name: tr('Novo projeto'), tasks: [] }] }))
    selectTab(book.projects.length)
  }

  const removeTab = (index: number) => {
    const { name, tasks: inside } = book.projects[index]
    if (inside.length && !confirm(tr('Excluir o projeto “{name}” e as {n} tarefas e grupos dele?', { name, n: inside.length }))) return
    const left = { ...book, projects: book.projects.filter((_, i) => i !== index) }
    changeBook((b) => ({ ...b, projects: b.projects.filter((_, i) => i !== index) }))
    selectTab(active > index || active === book.projects.length - 1 ? Math.max(0, active - 1) : active, left)
  }

  // The plan as it stands now, kept to compare with what it becomes.
  const keepBaseline = () => {
    if (project.baseline && !confirm(tr('Substituir a linha de base de {date} pelo plano de hoje?', { date: shortDate(project.baseline.date) }))) return
    const kept = Object.fromEntries(tasks.flatMap((t) => { const s = sched.get(t.id); return s ? [[t.id, [s.start, s.end] as [string, string]]] : [] }))
    change((p) => ({ ...p, baseline: { date: toIso(new Date()), tasks: kept } }))
    setStatus(tr('Linha de base guardada: o plano de hoje aparece atrás das barras.'))
  }
  const dropBaseline = () => {
    if (!confirm(tr('Remover a linha de base deste projeto?'))) return
    change((p) => ({ ...p, baseline: undefined }))
    setStatus(tr('Linha de base removida.'))
  }

  const all = wholeFile && book.projects.length > 1

  const resetSettings = () => {
    setTheme('system')
    setAppearance(DEFAULT_APPEARANCE)
    setWidths(COLUMN_WIDTHS)
    // shortcut: the list goes back to its default width at the next load, not at once; remount the chart if that matters
    localStorage.removeItem('kp:panel')
    localStorage.setItem('kp:autosaveSeconds', String(DEFAULT_AUTOSAVE_SECONDS))
    setAutosaveSeconds(DEFAULT_AUTOSAVE_SECONDS)
  }

  // The chart hands its settings to every row and re-draws them all when one changes identity,
  // so each of these keeps its identity until what it shows really changes.
  const onLink = useEvent(linkTasks)
  const renderBarExtra = useCallback(
    ({ occurrence }: { occurrence: { event: { id: string } } }) => <LinkHandle milestone={taskById.get(occurrence.event.id)?.duration === 0} onLink={(toId) => onLink(occurrence.event.id, toId)} />,
    [taskById, onLink],
  )
  const rollsUp = useCallback((groupId: string, rowId: string) => !idle.has(rowId) || idle.has(groupId), [idle])
  const renderResourceLabel = useCallback(
    ({ resource }: { resource: GanttResource }) => (
      <span className={cn('truncate', idle.has(resource.id) && 'text-muted-foreground line-through')} title={idle.has(resource.id) ? tr('Inativa: não conta no plano') : undefined}>
        {resource.title}
      </span>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idle, lang],
  )
  const renderSummary = useCallback(
    ({ resource }: { resource: GanttResource }) => {
            // the same number as the % column, not the chart's own estimate
            const progress = groupPct.get(resource.id) ?? null
            const s = sched.get(resource.id)
            const late = s?.delay ? (dayMs(s.end) - dayMs(s.due)) / (dayMs(s.end) - dayMs(s.start) + 864e5) : 0
            // the chart's own summary bar, plus the late stretch in red
            return (
              <>
                <span aria-hidden className="bg-muted-foreground/50 absolute start-0 top-1/2 h-3 w-0.5 -translate-y-1/2 rounded-full" />
                <span aria-hidden className={cn('absolute end-0 top-1/2 h-3 w-0.5 -translate-y-1/2 rounded-full', late ? 'bg-red-500' : 'bg-muted-foreground/50')} />
                <div className="bg-muted-foreground/20 relative h-1.5 overflow-hidden rounded-full">
                  {progress !== null && <div className="bg-muted-foreground/50 absolute inset-y-0 start-0 rounded-full" style={{ width: `${progress * (1 - late)}%` }} />}
                  {late > 0 && <div data-slot="gantt-summary-late" className="absolute inset-y-0 end-0 bg-red-500/70" style={{ width: `${late * 100}%` }} />}
                </div>
                {progress !== null && <span className="text-muted-foreground absolute start-full top-1/2 ms-2 -translate-y-1/2 whitespace-nowrap">{progress}%</span>}
              </>
            )
          },
    [groupPct, sched],
  )
  const headerExtra = useMemo(
    () => (
            <>
              {/* same widths as the columns above, so each filter sits under its title (the slot itself is indented 8px) */}
              <div className="flex shrink-0 items-center gap-1 pe-2" style={{ width: widths.name - 8 }}>
                <Button size="icon-xs" variant="ghost" title={tr('Abrir todos os grupos')} aria-label={tr('Abrir todos os grupos')} onClick={() => setCollapsed([])}>
                  <ChevronsUpDownIcon />
                </Button>
                <Button size="icon-xs" variant="ghost" title={tr('Fechar todos os grupos')} aria-label={tr('Fechar todos os grupos')} onClick={() => setCollapsed(groupIds(tasks))}>
                  <ChevronsDownUpIcon />
                </Button>
                {filterField('name', tr('Tarefas'))}
                <select
                  value={nameScope}
                  title={tr('Onde procurar o nome')}
                  aria-label={tr('Onde procurar o nome')}
                  onChange={(e) => setNameScope(e.target.value as NameScope)}
                  onKeyDown={stop}
                  className={cn('bg-background focus-visible:ring-ring h-6 shrink-0 rounded border px-0.5 text-xs font-normal outline-none focus-visible:ring-2', nameScope !== 'all' && 'border-primary')}
                >
                  <option value="all">{tr('Tudo')}</option>
                  <option value="group">{tr('Grupos')}</option>
                  <option value="task">{tr('Tarefas')}</option>
                </select>
                {shown && (
                  <Button size="icon-xs" variant="ghost" title={tr('Limpar filtros')} aria-label={tr('Limpar filtros')} onClick={() => setFilters({})}>
                    <FilterXIcon />
                  </Button>
                )}
              </div>
              {FILTER_COLUMNS.filter((c) => !appearance.hiddenColumns.includes(c.id)).map((c) => (
                <div key={c.id} className="shrink-0 px-1" style={{ width: widths[c.id] }}>
                  {filterField(c.id, c.title === '%' ? '%' : tr(c.title), c.end)}
                </div>
              ))}
            </>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [widths, filters, nameScope, shown, appearance.hiddenColumns, lang, tasks],
  )
  const treePanel = useMemo(
    // the list's own width is remembered like the columns'; a report opens at the default
    () => ({ width: baseline.size ? 810 : 744, nameColumnWidth: widths.name, maxWidth: 1600, ...(!REPORT && { startWidth: panelWidth, onWidthChange: (w: number) => localStorage.setItem('kp:panel', String(Math.round(w))) }) }),
    [baseline.size, widths.name, panelWidth],
  )
  const onSelectLink = useEvent(selectLink)
  const onLinkMenu = useEvent((link: { fromId: string; toId: string }, e: React.MouseEvent) => setLinkMenu({ ...link, x: e.clientX, y: e.clientY }))
  const openRowMenu = useEvent((e: React.MouseEvent) => {
    const target = e.target as Element
    const el = target.closest('[data-slot=gantt-bar], [data-slot=gantt-row-group]')
    const id = el?.getAttribute('data-event-id') ?? el?.getAttribute('data-gantt-row-id')
    // a field being typed in keeps the browser's own menu (paste, spelling)
    if (!id || !taskById.has(id) || target.closest('input, textarea, select')) return
    e.preventDefault()
    setRowMenu({ id, x: e.clientX, y: e.clientY })
  })
  // a report only shows: no creating, moving, opening or reordering
  const handlers = {
    onCreateTask: useEvent(newTask),
    onEventUpdate: useEvent(onEventUpdate),
    onEventDoubleClick: useEvent((o: { eventId: string }) => openTask(o.eventId)),
    onResourceDoubleClick: useEvent(({ resource }: { resource: GanttResource }) => openTask(resource.id)),
    onResourceClick: useEvent(clickRow),
    onResourceReorder: useEvent(onResourceReorder),
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const canReorder = useCallback(canReorderResource, [shown, tasks])

  return (
    <TooltipProvider>
      <div className="flex h-dvh flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
          <span className="bg-primary text-primary-foreground rounded-md px-2 py-1 text-sm font-bold" title="Komuro Project">
            KP
          </span>
          <Input
            aria-label={tr('Nome do projeto')}
            className="w-56 font-medium"
            value={project.name}
            readOnly={!!REPORT}
            onChange={(e) => change((p) => ({ ...p, name: e.target.value }))}
          />
          {!REPORT && (
            <>
              <Button size="sm" onClick={newTask}>
                <PlusIcon /> {tr('Nova tarefa')}
              </Button>
              <Button size="sm" variant="outline" onClick={newGroup}>
                <FolderPlusIcon /> {tr('Novo grupo')}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" title={project.baseline ? tr('Linha de base de {date}', { date: shortDate(project.baseline.date) }) : tr('Guarde o plano de hoje para comparar depois')}>
                    <HistoryIcon /> {tr('Linha de base')} <ChevronDownIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onSelect={keepBaseline}>{project.baseline ? tr('Substituir pelo plano de hoje') : tr('Guardar o plano de hoje')}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={dropBaseline} disabled={!project.baseline}>
                    {project.baseline ? tr('Remover (guardada em {date})', { date: shortDate(project.baseline.date) }) : tr('Remover')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
          <div className="flex rounded-md border p-0.5" role="group" aria-label={tr('Visão')}>
            <Button size="xs" variant={view === 'gantt' ? 'secondary' : 'ghost'} aria-pressed={view === 'gantt'} onClick={() => setView('gantt')}>
              <ChartNoAxesGanttIcon /> {tr('Gantt')}
            </Button>
            <Button size="xs" variant={view === 'dashboard' ? 'secondary' : 'ghost'} aria-pressed={view === 'dashboard'} onClick={() => setView('dashboard')}>
              <LayoutDashboardIcon /> {tr('Dashboard')}
            </Button>
          </div>
          <div className="ms-auto flex flex-wrap items-center gap-1">
            {!REPORT && (
            <>
            <Button size="sm" variant="ghost" onClick={reset}>
              <FilePlusIcon /> {tr('Novo arquivo')}
            </Button>
            <Button size="sm" variant="ghost" onClick={open}>
              <FolderOpenIcon /> {tr('Abrir')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setImportOpen(true)}>
              <FileSpreadsheetIcon /> {tr('Importar Excel')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAiOpen(true)}>
              <SparklesIcon /> {tr('Usar com IA')}
            </Button>
            <Button size="sm" variant="outline" onClick={save}>
              <SaveIcon /> {tr('Salvar')}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost">
                  <FileDownIcon /> {tr('Exportar')} <ChevronDownIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={exportHtml}>HTML - Report</DropdownMenuItem>
                <DropdownMenuItem onSelect={exportXml}>MS Project</DropdownMenuItem>
                <DropdownMenuItem onSelect={exportXlsx}>Excel</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </>
            )}
            {!REPORT && (
              <Button size="icon-sm" variant="ghost" className="relative" onClick={openAbout} aria-label={unseen ? tr('Novidades e sobre o KP (há novidades)') : tr('Novidades e sobre o KP')} title={tr('Novidades e sobre o KP')}>
                <BellIcon className={cn(unseen && 'motion-safe:animate-[kp-ring_4s_ease-in-out_infinite]')} />
                {unseen && <span className="absolute end-1 top-1 size-2 rounded-full bg-red-600" aria-hidden />}
              </Button>
            )}
            <Button size="icon-sm" variant="ghost" onClick={() => setSettingsOpen(true)} aria-label={tr('Configurações')} title={tr('Configurações')}>
              <SettingsIcon />
            </Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? tr('Usar tema claro') : tr('Usar tema escuro')} title={dark ? tr('Usar tema claro') : tr('Usar tema escuro')}>
              {dark ? <SunIcon /> : <MoonIcon />}
            </Button>
          </div>
        </header>

        {REPORT && (
          <div role="note" className="flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-100 px-3 py-2 text-center text-sm font-medium text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            <SnowflakeIcon className="size-4 shrink-0" />
            <span>
              {REPORT.date
                ? tr('Relatório congelado em {date}. Datas, atrasos e progresso são os desse dia; o que mudou depois não aparece aqui.', { date: REPORT.date.split('-').reverse().join('/') })
                : tr('Relatório somente leitura.')}
            </span>
          </div>
        )}

        <nav aria-label={tr('Projetos')} className="flex items-center gap-1 overflow-x-auto border-b px-3 py-1 text-sm">
          {view === 'dashboard' && book.projects.length > 1 && (
            <button type="button" aria-current={all ? 'page' : undefined} onClick={() => setWholeFile(true)} className={cn('hover:bg-accent shrink-0 rounded-md border px-2 py-0.5', all ? 'bg-secondary font-medium' : 'border-transparent')}>
              {tr('Todos os projetos')}
            </button>
          )}
          {book.projects.map((p, i) => {
            const current = i === active && !(view === 'dashboard' && all)
            return (
              <span key={i} className={cn('flex shrink-0 items-center rounded-md border', current ? 'bg-secondary font-medium' : 'border-transparent')}>
                <button type="button" aria-current={current ? 'page' : undefined} onClick={() => (selectTab(i), view === 'dashboard' && setWholeFile(false))} className="hover:bg-accent max-w-56 truncate rounded-md px-2 py-0.5">
                  {p.name || tr('(sem nome)')}
                </button>
                {!REPORT && book.projects.length > 1 && (
                  <button type="button" onClick={() => removeTab(i)} title={tr('Excluir o projeto {name}', { name: p.name })} aria-label={tr('Excluir o projeto {name}', { name: p.name })} className="text-muted-foreground hover:bg-accent hover:text-foreground me-0.5 rounded p-0.5">
                    <XIcon className="size-3" />
                  </button>
                )}
              </span>
            )
          })}
          {!REPORT && (
            <Button size="xs" variant="ghost" className="shrink-0" onClick={addTab}>
              <PlusIcon /> {tr('Novo projeto')}
            </Button>
          )}
        </nav>

        <main className="flex min-h-0 flex-1 flex-col">
        {view === 'dashboard' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Dashboard summary={summarize(all ? portfolio(book) : project, today())} byProject={all} />
          </div>
        )}
        <Gantt
          // each project is its own chart: nothing of one (rows open, scroll) carries into another
          key={active}
          // hidden, not unmounted, so the chart keeps its scroll position and zoom
          className={cn('min-h-0 w-full flex-1', view !== 'gantt' && 'hidden')}
          events={events}
          resources={resources}
          columns={columns}
          offDays={offDays}
          locale={DATE_LOCALES[lang]}
          i18n={i18n}
          defaultScale="month"
          scheduleMode="single"
          weekStartsOn={1}
          barLabel={appearance.barLabel}
          dependencyLines={appearance.dependencyLines}
          nowIndicator={appearance.nowIndicator}
          metrics={metrics}
          collapsedGroups={collapsed}
          onCollapsedGroupsChange={setCollapsed}
          renderBarExtra={REPORT ? undefined : renderBarExtra}
          selectedDependency={selectedLink ? `${selectedLink.fromId}>${selectedLink.toId}` : undefined}
          onDependencySelect={REPORT ? undefined : onSelectLink}
          rollsUp={rollsUp}
          renderResourceLabel={renderResourceLabel}
          onDependencyMenu={REPORT ? undefined : onLinkMenu}
          // one menu for the whole chart, opened where the pointer is: a menu per row and per bar made every render heavier
          onContextMenu={REPORT ? undefined : openRowMenu}
          selectedRows={picked}
          onSelectedRowsChange={setSelected}
          // above the row backgrounds, which otherwise swallow the click on an arrow
          classNames={CHART_CLASSES}
          treeHeaderExtra={headerExtra}
          rowCheckboxes={!REPORT}
          renderSummary={renderSummary}
          displayCreateTaskHint={!REPORT}
          // the list's own width is remembered like the columns'; a report opens at the default
          treePanel={treePanel}
          // a report only shows: no creating, moving, opening or reordering
          {...(!REPORT && handlers)}
          canReorderResource={REPORT ? never : canReorder}
        >
          <GanttNav />
          <GanttView />
        </Gantt>
        </main>

        {view === 'gantt' && picked.length > 0 && (
          <div role="toolbar" aria-label={tr('Seleção')} className="bg-muted/60 flex flex-wrap items-center gap-2 border-t px-3 py-1.5 text-sm">
            <ListChecksIcon className="size-4" aria-hidden />
            <span className="font-medium">{picked.length === 1 ? tr('1 linha selecionada') : tr('{n} linhas selecionadas', { n: picked.length })}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  {tr('Ações')}
                  <ChevronDownIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-52">
                <MenuEntries entries={menuFor(picked[0])} kind="dropdown" />
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
              <XIcon />
              {tr('Limpar seleção')}
            </Button>
            <span className="text-muted-foreground text-xs">{tr('Ctrl+clique soma linhas; Shift+clique pega o intervalo; botão direito abre as ações; I desativa ou ativa.')}</span>
          </div>
        )}

        <footer className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-1.5 text-xs">
          <span role="status" className={error ? 'text-destructive' : undefined}>
            {error || status || (REPORT
              ? tr('Relatório somente leitura.')
              : tr('Dê dois cliques em uma tarefa para editar. Arraste as barras para mudar as datas.'))}
          </span>
          <span className="ms-auto">
            {tr('Nada é enviado para servidores: seu projeto fica só no seu computador.')}{' '}
            <a className="underline" href={REPO_URL} target="_blank" rel="noreferrer">
              {tr('Código aberto')}
            </a>
          </span>
        </footer>
      </div>

      {editing && (
        <TaskDialog key={editing.id} task={editing} tasks={tasks} onSave={saveTask} onAddMany={addTasks} onDelete={deleteTask} onDuplicate={duplicateTask}
          onToggleInactive={(id) => {
            setInactive([id], !taskById.get(id)?.inactive)()
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {rowMenu && (
        // not modal: a modal menu touches the whole page to block it, which is slow with hundreds of rows
        <DropdownMenu open modal={false} onOpenChange={(open) => !open && setRowMenu(null)}>
          {/* nothing to see: it only tells the menu where the pointer was */}
          <DropdownMenuTrigger asChild>
            <span aria-hidden className="fixed size-0" style={{ left: rowMenu.x, top: rowMenu.y }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            <MenuEntries entries={menuFor(rowMenu.id)} kind="dropdown" />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {linkMenu && (
        <DropdownMenu open onOpenChange={(open) => !open && setLinkMenu(null)}>
          {/* nothing to see: it only tells the menu where the pointer was */}
          <DropdownMenuTrigger asChild>
            <span aria-hidden className="fixed size-0" style={{ left: linkMenu.x, top: linkMenu.y }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem variant="destructive" onSelect={() => removeLink(linkMenu)}>
              <UnlinkIcon aria-hidden />
              {tr('Remover ligação')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {colorFor && (
        <ColorDialog
          count={tasksIn(tasks, colorFor).size}
          initial={taskById.get([...tasksIn(tasks, colorFor)][0])?.color ?? DEFAULT_COLOR}
          onApply={(color) => {
            patchMany(colorFor, () => ({ color }))()
            setColorFor(null)
          }}
          onClose={() => setColorFor(null)}
        />
      )}
      {shiftFor && (
        <ShiftDialog
          count={tasksIn(tasks, shiftFor).size}
          onApply={(days) => {
            change((p) => ({ ...p, tasks: shiftDates(p.tasks, shiftFor, days, holidays, personal) }))
            setShiftFor(null)
          }}
          onClose={() => setShiftFor(null)}
        />
      )}
      {aiOpen && <AiDialog replaces={book.projects.reduce((n, p) => n + p.tasks.length, 0)} onImport={importBook} onClose={() => setAiOpen(false)} />}
      {importOpen && <ImportDialog replaces={tasks.length} onImport={importTasks} onClose={() => setImportOpen(false)} />}
      {aboutOpen && <AboutDialog repoUrl={REPO_URL} onClose={() => setAboutOpen(false)} />}
      {settingsOpen && (
        <SettingsDialog
          language={lang}
          onLanguage={changeLanguage}
          theme={theme}
          onTheme={setTheme}
          appearance={appearance}
          onAppearance={(patch) => setAppearance((prev) => ({ ...prev, ...patch }))}
          columns={LIST_COLUMNS}
          onReset={resetSettings}
          autosaveSeconds={autosaveSeconds}
          onAutosaveSeconds={(s) => {
            localStorage.setItem('kp:autosaveSeconds', String(s))
            setAutosaveSeconds(s)
          }}
          readOnly={!!REPORT}
          holidays={project.holidays}
          people={people}
          onHolidays={(h) => change((p) => ({ ...p, holidays: h }))}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </TooltipProvider>
  )
}
