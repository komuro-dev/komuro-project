import type { Workbook } from 'exceljs'

import { outline } from './dashboard'
import { tr } from './i18n'
import { calendars, daysOf, schedule, workingDaysBetween, type Task } from './schedule'
import type { Project } from './storage'

// Layout of the sheet, in the shape of the classic "simple Gantt chart" spreadsheet:
// A type | B task | C assigned to | D progress | E start | F end | G (gap) | H working days | I… one column per day
const FIRST_ROW = 7
const FIRST_DAY = 9 // column I
const HEAD = 6
const DATES = 5

const col = (n: number): string => (n > 26 ? col(Math.floor((n - 1) / 26)) : '') + String.fromCharCode(65 + ((n - 1) % 26))
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`)
const dateFormula = (iso: string) => `DATE(${Number(iso.slice(0, 4))},${Number(iso.slice(5, 7))},${Number(iso.slice(8, 10))})`
const solid = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb }, fgColor: { argb } })

/**
 * The project as a workbook that keeps working inside Excel: dates and durations are
 * formulas (WORKDAY over the holiday sheet, following predecessors), so changing a start,
 * a duration or a holiday there moves everything after it, like it does on the site.
 */
export async function buildWorkbook(project: Project, today: string): Promise<Workbook> {
  const { Workbook } = (await import('exceljs')).default
  const { general, personal } = calendars(project.holidays)
  const holidays = [...general].sort()
  const sched = schedule(project.tasks, general, undefined, personal)
  const rows = outline(project.tasks)
  const rowOf = new Map(rows.map((r, i) => [r.task.id, FIRST_ROW + i]))
  const byId = new Map(project.tasks.map((t) => [t.id, t]))
  const last = FIRST_ROW + Math.max(rows.length, 1) - 1

  // labels end up inside formulas, between quotes
  const label = (text: string) => text.replace(/"/g, '')
  const GROUP = label(tr('GRUPO'))
  const TASK = label(tr('TAREFA'))
  const MILESTONE = label(tr('MARCO'))

  const wb = new Workbook()
  wb.views = [{ x: 0, y: 0, width: 28000, height: 16000, firstSheet: 0, activeTab: 0, visibility: 'visible' }]
  const ws = wb.addWorksheet(tr('Cronograma').replace(/[\\/?*[\]:']/g, ''), { views: [{ state: 'frozen', xSplit: FIRST_DAY - 1, ySplit: HEAD, showGridLines: false }] })
  ws.properties.outlineProperties = { summaryBelow: false, summaryRight: false }
  // without this every indented row is written as "collapsed", and Excel may open the sheet with them folded away
  ws.properties.outlineLevelRow = Math.min(7, Math.max(0, ...rows.map((r) => r.depth))) + 1
  // prints as one page wide, however many day columns there are
  // no fitToPage: ExcelJS writes it before outlinePr, an order Excel rejects (it discards the whole sheet)
  ws.pageSetup = { orientation: 'landscape' }
  const hs = wb.addWorksheet(tr('Feriados').replace(/[\\/?*[\]:']/g, ''))
  // always at least one row, so the formulas below have a range to point at even with no holiday
  // by name: conditional formatting may not point straight at another sheet in every Excel version
  const GENERAL = 'KP_Feriados'
  wb.definedNames.add(`'${hs.name}'!$A$2:$A$${Math.max(holidays.length, 1) + 1}`, GENERAL)

  hs.columns = [{ width: 14 }, { width: 40 }]
  hs.addRow([tr('Data'), tr('Feriado')]).font = { name: 'Calibri', bold: true }
  for (const h of project.holidays.filter((x) => !x.person).flatMap((x) => daysOf(x).map((date) => ({ ...x, date }))).filter((x, i, all) => all.findIndex((y) => y.date === x.date) === i).sort((a, b) => a.date.localeCompare(b.date)))
    hs.addRow([toDate(h.date), h.name]).getCell(1).numFmt = 'dd/mm/yyyy'

  // someone with days off of their own: a column with every day they do not work, and a name for their formulas
  const own = new Map<string, string>()
  ;[...personal].forEach(([person, dates], i) => {
    const col = hs.getColumn(4 + i)
    col.width = 14
    hs.getCell(1, 4 + i).value = person
    hs.getCell(1, 4 + i).font = { name: 'Calibri', bold: true }
    ;[...dates].sort().forEach((d, n) => Object.assign(hs.getCell(n + 2, 4 + i), { value: toDate(d), numFmt: 'dd/mm/yyyy' }))
    own.set(person, `KP_Folgas_${i + 1}`)
    wb.definedNames.add(`'${hs.name}'!$${col.letter}$2:$${col.letter}$${dates.size + 1}`, own.get(person)!)
  })

  // --- head
  const starts = rows.flatMap((r) => sched.get(r.task.id)?.start ?? [])
  const ends = rows.flatMap((r) => sched.get(r.task.id)?.end ?? [])
  const projectStart = starts.sort()[0] ?? new Date().toISOString().slice(0, 10)
  const span = ends.length ? (toDate(ends.sort().at(-1)!).getTime() - toDate(projectStart).getTime()) / 86_400_000 : 0
  const weeks = Math.min(53, Math.max(17, Math.ceil(span / 7) + 2))
  const lastDay = FIRST_DAY + weeks * 7 - 1
  const monday = new Date(toDate(projectStart).getTime() - ((toDate(projectStart).getUTCDay() + 6) % 7) * 86_400_000)
  // opens on the current week while the project is running, so the bars are on screen and not weeks to the right
  const running = ends.length > 0 && today >= projectStart && today <= ends.at(-1)!
  const week = running ? Math.floor((toDate(today).getTime() - monday.getTime()) / (7 * 86_400_000)) + 1 : 1

  ws.getCell('B1').value = project.name
  ws.getCell('B1').font = { name: 'Calibri', bold: true, size: 16 }
  ws.getCell('C3').value = tr('Início do projeto:')
  ws.getCell('E3').value = toDate(projectStart)
  ws.getCell('E3').numFmt = 'dd/mm/yyyy'
  ws.getCell('C4').value = tr('Semana de exibição:')
  ws.getCell('E4').value = week
  ws.getCell('C3').alignment = ws.getCell('C4').alignment = { horizontal: 'right' }
  ws.getCell('E3').font = ws.getCell('E4').font = { name: 'Calibri', bold: true }
  ws.getCell('B3').value = tr('Gerado pelo Komuro Project (project.komuro.com.br)')
  ws.getCell('B3').font = { name: 'Calibri', color: { argb: 'FF808080' }, size: 9 }

  const titles = [tr('TIPO'), tr('TAREFA'), tr('ATRIBUÍDO PARA'), tr('PROGRESSO'), tr('INÍCIO'), tr('TÉRMINO'), tr('ATRASO'), tr('DIAS')]
  titles.forEach((t, i) => {
    const c = ws.getCell(HEAD, i + 1)
    c.value = t
    c.font = { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF404040' } }
    c.alignment = { horizontal: i === 1 || i === 2 ? 'left' : 'center', vertical: 'middle', wrapText: true }
  })
  ws.getRow(HEAD).height = 30
  ;[10, 52, 26, 12, 12, 12, 8, 7].forEach((w, i) => (ws.getColumn(i + 1).width = w))

  // first day shown: the Monday of the project's first week, moved by the "week shown" cell
  const letters = tr('DSTQQSS').split('').map((l) => `"${label(l)}"`).join(',')
  const weekStart = new Date(monday.getTime() + (week - 1) * 7 * 86_400_000)
  for (let c = FIRST_DAY; c <= lastDay; c++) {
    const day = new Date(weekStart.getTime() + (c - FIRST_DAY) * 86_400_000)
    ws.getColumn(c).width = 3.2
    const date = ws.getCell(DATES, c)
    date.value = { formula: c === FIRST_DAY ? '$E$3-WEEKDAY($E$3,1)+2+7*($E$4-1)-IF(WEEKDAY($E$3,1)=1,7,0)' : `${col(c - 1)}${DATES}+1`, result: day }
    date.numFmt = 'd'
    const head = ws.getCell(HEAD, c)
    head.value = { formula: `INDEX({${letters}},WEEKDAY(${col(c)}${DATES},1))`, result: tr('DSTQQSS')[day.getUTCDay()] }
    date.alignment = head.alignment = { horizontal: 'center' }
    date.font = head.font = { name: 'Calibri', size: 8 }
    head.font = { name: 'Calibri', size: 8, bold: true, color: { argb: 'FFFFFFFF' } }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF595959' } }
    if ((c - FIRST_DAY) % 7 === 0) {
      ws.mergeCells(DATES - 1, c, DATES - 1, c + 6)
      const week = ws.getCell(DATES - 1, c)
      week.value = { formula: `${col(c)}${DATES}`, result: day }
      week.numFmt = 'd mmm yyyy'
      week.font = { name: 'Calibri', size: 9, bold: true }
    }
  }

  // --- rows
  // a predecessor that leads back to the task is skipped, as the site does, so Excel gets no circular formula
  const reaches = (from: Task, target: string, seen = new Set<string>()): boolean =>
    from.id === target || (!seen.has(from.id) && !!seen.add(from.id) && from.deps.some((d) => byId.has(d) && reaches(byId.get(d)!, target, seen)))

  rows.forEach(({ task: t, depth }, i) => {
    const r = FIRST_ROW + i
    const row = ws.getRow(r)
    const s = sched.get(t.id)
    row.outlineLevel = Math.min(depth, 7)
    row.getCell(1).value = t.group ? GROUP : t.duration === 0 ? MILESTONE : TASK
    row.getCell(1).font = { name: 'Calibri', size: 8, color: { argb: 'FF808080' } }
    row.getCell(2).value = t.name
    row.getCell(2).alignment = { indent: depth }
    row.getCell(3).value = t.assignee ?? ''
    for (const c of [4, 5, 6, 7, 8]) row.getCell(c).alignment = { horizontal: 'center' }
    row.getCell(4).numFmt = '0%'
    row.getCell(5).numFmt = row.getCell(6).numFmt = 'dd/mm/yy'

    if (t.group) {
      row.font = { name: 'Calibri', bold: true }
      row.getCell(1).font = { name: 'Calibri', size: 8, bold: true, color: { argb: 'FF808080' } }
      for (let c = 1; c <= 8; c++) row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } }
      // everything inside a group sits in the rows right below it
      let end = i
      while (end + 1 < rows.length && rows[end + 1].depth > depth) end++
      const inside = rows.slice(i + 1, end + 1).filter((x) => !x.task.group)
      if (!s || !inside.length) return // an empty group has nothing to calculate
      const range = (c: string) => `${c}${r + 1}:${c}${FIRST_ROW + end}`
      const leaf = `(${range('$A')}<>"${GROUP}")`
      const days = inside.reduce((n, x) => n + x.task.duration, 0)
      const done = inside.reduce((n, x) => n + x.task.progress * (days ? x.task.duration : 1), 0) / (days || inside.length) / 100
      row.getCell(4).value = {
        // longer tasks weigh more; when everything inside is a milestone they weigh the same
        formula: `IF(SUMPRODUCT(${leaf}*${range('H')})=0,SUMPRODUCT(${leaf}*${range('D')})/SUMPRODUCT(${leaf}*1),SUMPRODUCT(${leaf}*${range('D')}*${range('H')})/SUMPRODUCT(${leaf}*${range('H')}))`,
        result: done,
      }
      row.getCell(5).value = { formula: `MIN(${range('E')})`, result: toDate(s.start) }
      row.getCell(6).value = { formula: `MAX(${range('F')})`, result: toDate(s.end) }
      row.getCell(8).value = { formula: `NETWORKDAYS(E${r},F${r},${GENERAL})`, result: workingDaysBetween(s.start, s.end, general) }
      return
    }

    if (!s) return
    const milestone = t.duration === 0
    const after = [...new Set(t.deps)]
      .map((d) => byId.get(d))
      .filter((d): d is Task => !!d && !d.group && rowOf.has(d.id) && !reaches(d, t.id))
      .map((d) => `F${rowOf.get(d.id)}${milestone ? '' : '+1'}`)
    row.getCell(4).value = t.progress / 100
    const HOL = own.get(t.assignee ?? '') ?? GENERAL
    // first working day on or after the task's own date and after every predecessor
    row.getCell(5).value = { formula: `WORKDAY(MAX(${[dateFormula(t.start), ...after].join(',')})-1,1,${HOL})`, result: toDate(s.start) }
    // the delay (column G) stretches the end; a late milestone ends that many working days after its date
    row.getCell(6).value = { formula: `IF(H${r}<=0,IF(N(G${r})>0,WORKDAY(E${r},G${r},${HOL}),E${r}),WORKDAY(E${r},H${r}+N(G${r})-1,${HOL}))`, result: toDate(s.end) }
    if (s.delay) row.getCell(7).value = s.delay
    row.getCell(8).value = t.duration
  })

  // --- the bars: conditional formatting over the day columns, first rule that matches wins
  const top = `${col(FIRST_DAY)}${FIRST_ROW}`
  const day = `${col(FIRST_DAY)}$${DATES}`
  const on = `ISNUMBER($E${FIRST_ROW}),${day}>=$E${FIRST_ROW}`
  const donePart = `${day}<$E${FIRST_ROW}+($F${FIRST_ROW}-$E${FIRST_ROW}+1)*$D${FIRST_ROW}`
  const bar = (formula: string, argb: string, priority: number) => ({ type: 'expression' as const, formulae: [formula], style: { fill: solid(argb) }, priority })
  ws.addConditionalFormatting({
    ref: `${top}:${col(lastDay)}${last}`,
    rules: [
      // the late stretch: the working days after the planned end
      bar(`AND($A${FIRST_ROW}="${TASK}",N($G${FIRST_ROW})>0,${day}<=$F${FIRST_ROW},${day}>WORKDAY($F${FIRST_ROW},-$G${FIRST_ROW},${GENERAL}))`, 'FFEF4444', 1),
      bar(`AND($A${FIRST_ROW}="${MILESTONE}",${day}=$F${FIRST_ROW})`, 'FFF59E0B', 2),
      bar(`AND($A${FIRST_ROW}="${GROUP}",${on},${donePart})`, 'FF404040', 3),
      bar(`AND($A${FIRST_ROW}="${GROUP}",${on},${day}<=$F${FIRST_ROW})`, 'FFA6A6A6', 4),
      bar(`AND($A${FIRST_ROW}="${TASK}",${on},${donePart})`, 'FF2563EB', 5),
      bar(`AND($A${FIRST_ROW}="${TASK}",${on},${day}<=$F${FIRST_ROW})`, 'FFBFDBFE', 6),
      bar(`${day}=TODAY()`, 'FFFECACA', 7),
      bar(`OR(WEEKDAY(${day},2)>5,COUNTIF(${GENERAL},${day})>0)`, 'FFF2F2F2', 8),
    ],
  })
  ws.addConditionalFormatting({
    ref: `${col(FIRST_DAY)}${DATES}:${col(lastDay)}${DATES}`,
    rules: [{ type: 'expression', formulae: [`${col(FIRST_DAY)}${DATES}=TODAY()`], style: { fill: solid('FFEF4444'), font: { name: 'Calibri', bold: true, color: { argb: 'FFFFFFFF' } } }, priority: 9 }],
  })
  ws.addConditionalFormatting({
    ref: `D${FIRST_ROW}:D${last}`,
    rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF93C5FD' }, gradient: false, priority: 10 } as never],
  })
  return wb
}

export const toXlsx = async (project: Project, today: string): Promise<ArrayBuffer> => (await buildWorkbook(project, today)).xlsx.writeBuffer() as Promise<ArrayBuffer>
