// Turns the rows of a spreadsheet (first row = column titles) into tasks.
import { DICTIONARIES, tr } from './i18n'
import { validDate, type Task } from './schedule'

/** The columns the import understands; also the table shown to the user. */
export const IMPORT_COLUMNS = [
  { key: 'id', title: 'id', required: false, fallback: 'numeração automática', about: 'Identificador da tarefa.' },
  { key: 'grupo', title: 'Grupo', required: false, fallback: 'vazio (sem grupo)', about: 'Nome do grupo. Repita o mesmo nome em cada tarefa do grupo.' },
  { key: 'tarefa', title: 'Tarefa', required: true, fallback: '', about: 'Nome da tarefa.' },
  { key: 'atribuidopara', title: 'Atribuído para', required: false, fallback: 'vazio', about: 'Nome da pessoa responsável.' },
  { key: 'progresso', title: 'Progresso', required: false, fallback: '0', about: 'Percentual concluído, de 0 a 100.' },
  { key: 'inicio', title: 'Início', required: false, fallback: 'a data de hoje', about: 'Data de início (data do Excel ou dd/mm/aaaa).' },
  { key: 'dias', title: 'Dias', required: false, fallback: '1', about: 'Duração em dias úteis. Use 0 para um marco.' },
  { key: 'idlink', title: 'idLink', required: false, fallback: 'vazio (sem ligação)', about: 'id da tarefa que precisa terminar antes desta. Para mais de uma, separe com ponto e vírgula.' },
] as const
type Key = (typeof IMPORT_COLUMNS)[number]['key']

export class ImportError extends Error {
  problems: string[]
  constructor(problems: string[]) {
    super(problems[0])
    this.problems = problems
  }
}

const text = (v: unknown) => (v == null ? '' : String(v).trim())
/** Lower case, no accents, no spaces: "Atribuído para" and "atribuido  para" are the same column or person. */
const norm = (v: unknown) => text(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toLowerCase()
const number = (v: unknown) => (typeof v === 'number' ? v : Number(text(v).replace('%', '').replace(',', '.')))

function toIsoDate(v: unknown): string | undefined {
  if (v instanceof Date) return Number.isNaN(v.getTime()) || !validDate(v.toISOString().slice(0, 10)) ? undefined : v.toISOString().slice(0, 10)
  // a date cell without date formatting arrives as Excel's day count
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30 + Math.floor(v))).toISOString().slice(0, 10) : undefined
  const br = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const iso = br ? `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}` : text(v)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined
  const d = new Date(`${iso}T00:00:00Z`)
  // "31/02/2026" must not quietly become March
  return validDate(iso) && d.toISOString().slice(0, 10) === iso ? iso : undefined
}

/**
 * Throws ImportError listing every problem found; nothing is imported unless the whole sheet is valid.
 * `today` (YYYY-MM-DD) is the start given to rows without one.
 */
export function rowsToTasks(rows: unknown[][], today: string): Task[] {
  const header = (rows[0] ?? []).map(norm)
  // a title counts in any of the app's languages, so a sheet still imports after it is passed to someone else
  const titles = (c: (typeof IMPORT_COLUMNS)[number]) => [c.title, ...Object.values(DICTIONARIES).map((d) => d[c.title])].map(norm)
  const col = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, header.findIndex((h) => h && titles(c).includes(h))])) as Record<Key, number>
  const missing = IMPORT_COLUMNS.filter((c) => c.required && col[c.key] < 0).map((c) => tr('A planilha não tem a coluna “{name}”.', { name: tr(c.title) }))
  if (missing.length) throw new ImportError(missing)

  const problems: string[] = []
  const lines = rows
    .slice(1)
    .map((row, i) => ({ line: i + 2, cell: (key: Key) => (col[key] < 0 ? undefined : row[col[key]]) }))
    .filter(({ cell }) => IMPORT_COLUMNS.some((c) => text(cell(c.key))))
  if (!lines.length) throw new ImportError([tr('A planilha não tem nenhuma tarefa.')])

  // ids given in the sheet are reserved first, so automatic numbers never collide with them
  const used = new Set<string>()
  for (const { line, cell } of lines) {
    const id = text(cell('id'))
    if (id && used.has(id)) problems.push(tr('Linha {line}: o id “{id}” está repetido.', { line, id }))
    used.add(id)
  }
  // tasks are numbered 1, 2, 3...; groups count on their own so they leave no gaps
  const last: Record<string, number> = {}
  const nextId = (prefix = '') => {
    let n = last[prefix] ?? 0
    do n++
    while (used.has(prefix + n))
    last[prefix] = n
    used.add(prefix + n)
    return prefix + n
  }

  const groups = new Map<string, string>()
  const people = new Map<string, string>() // one spelling per person: the first one seen
  const tasks: Task[] = []
  const imported: { task: Task; line: number }[] = []

  for (const { line, cell } of lines) {
    const name = text(cell('tarefa'))
    if (!name) problems.push(tr('Linha {line}: falta o campo “Tarefa”.', { line }))
    const start = text(cell('inicio')) ? toIsoDate(cell('inicio')) : today
    if (!start) problems.push(tr('Linha {line}: a data de início “{value}” não é válida.', { line, value: text(cell('inicio')) }))

    const duration = text(cell('dias')) ? number(cell('dias')) : 1
    if (!Number.isFinite(duration) || duration < 0) problems.push(tr('Linha {line}: “Dias” deve ser um número a partir de 0.', { line }))
    let progress = text(cell('progresso')) ? number(cell('progresso')) : 0
    // a cell formatted as percentage arrives as a fraction (0.5 = 50%)
    if (progress > 0 && progress < 1) progress *= 100
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) problems.push(tr('Linha {line}: “Progresso” deve ser um número de 0 a 100.', { line }))

    const groupName = text(cell('grupo'))
    let parentId: string | undefined
    if (groupName) {
      parentId = groups.get(norm(groupName))
      if (!parentId) {
        parentId = nextId('grupo-')
        groups.set(norm(groupName), parentId)
        tasks.push({ id: parentId, name: groupName, start: start ?? today, duration: 0, progress: 0, deps: [], group: true })
      }
    }
    const person = text(cell('atribuidopara'))
    if (person && !people.has(norm(person))) people.set(norm(person), person)

    const task: Task = {
      id: text(cell('id')) || nextId(),
      name,
      start: start ?? '',
      duration: Math.round(duration),
      progress: Math.round(progress),
      deps: [...new Set(text(cell('idlink')).split(/[;,]/).map((s) => s.trim()).filter(Boolean))],
      parentId,
      assignee: people.get(norm(person)),
    }
    tasks.push(task)
    imported.push({ task, line })
  }

  const ids = new Set(imported.map(({ task }) => task.id))
  for (const { task, line } of imported) {
    for (const dep of task.deps) {
      if (dep === task.id) problems.push(tr('Linha {line}: a tarefa não pode ter idLink para ela mesma.', { line }))
      else if (!ids.has(dep)) problems.push(tr('Linha {line}: o idLink “{id}” não é o id de nenhuma tarefa.', { line, id: dep }))
    }
  }

  if (problems.length) throw new ImportError(problems)
  return tasks
}
