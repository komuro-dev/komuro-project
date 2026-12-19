import { writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'

import { buildWorkbook, toXlsx } from './excel-export'
import type { Task } from './schedule'

const task = (t: Partial<Task> & { id: string }): Task => ({ name: t.id, start: '2026-12-01', duration: 1, progress: 0, deps: [], ...t })

// Mon 2026-12-21; Christmas (Fri 25) is a holiday.
const project = {
  name: 'Site novo',
  holidays: [{ date: '2026-12-25', name: 'Natal' }],
  tasks: [
    task({ id: 'g', name: 'Fase 1', group: true }),
    task({ id: 'a', name: '=HYPERLINK("http://x","clique")', start: '2026-12-21', duration: 4, progress: 100, parentId: 'g', assignee: 'Ana' }),
    task({ id: 'b', name: 'Desenvolvimento', duration: 3, progress: 40, deps: ['a', 'a', 'g', 'gone'], parentId: 'g' }),
    task({ id: 'm', name: 'Entrega', duration: 0, deps: ['b'] }),
    task({ id: 'e', name: 'Vazio', group: true }),
  ],
}
const iso = (v: unknown) => ((v as { result: Date }).result as Date).toISOString().slice(0, 10)
const formula = (v: unknown) => (v as { formula: string }).formula

test('a delay stretches the end in the formula and leaves its number in column G', async () => {
  const late = { ...project, tasks: project.tasks.map((t) => (t.id === 'a' ? { ...t, delay: 2 } : t.id === 'm' ? { ...t, delay: 1 } : t)) }
  const wb = await buildWorkbook(late, '2026-06-01')
  const ws = wb.worksheets[0]
  expect(ws.getCell('G6').value).toBe('ATRASO')
  // a: Mon 21 to Thu 24; two more working days, skipping Christmas and the weekend, end Tue 29
  expect([ws.getCell('G8').value, iso(ws.getCell('F8').value)]).toEqual([2, '2026-12-29'])
  expect(ws.getCell('G9').value).toBeNull()
  // b runs Wed 30 to Fri 1 Jan; the milestone sits on that day and is one working day late
  expect([ws.getCell('G10').value, iso(ws.getCell('F10').value)]).toEqual([1, '2027-01-04'])
  if (process.env.KP_XLSX_LATE) writeFileSync(process.env.KP_XLSX_LATE, Buffer.from(await toXlsx(late, '2026-06-01')))
})

test('the workbook carries the schedule as formulas, with the values already filled in', async () => {
  const wb = await buildWorkbook(project, '2026-06-01')
  const ws = wb.worksheets[0]
  expect(ws.getCell('B1').value).toBe('Site novo')
  expect(wb.worksheets[1].getCell('A2').value).toEqual(new Date('2026-12-25T00:00:00Z'))
  expect(['A6', 'B6', 'D6', 'E6', 'F6', 'H6'].map((c) => ws.getCell(c).value)).toEqual(['TIPO', 'TAREFA', 'PROGRESSO', 'INÍCIO', 'TÉRMINO', 'DIAS'])
  expect(iso(ws.getCell('I5').value)).toBe('2026-12-21') // the Monday of the first week

  // row 7 group, 8 a, 9 b, 10 milestone, 11 empty group
  expect(['A7', 'A8', 'A10'].map((c) => ws.getCell(c).value)).toEqual(['GRUPO', 'TAREFA', 'MARCO'])
  // a name is text even when it looks like a formula
  expect(ws.getCell('B8').value).toBe('=HYPERLINK("http://x","clique")')
  expect(formula(ws.getCell('E8').value)).toBe("WORKDAY(MAX(DATE(2026,12,21))-1,1,KP_Feriados)")
  expect(formula(ws.getCell('F8').value)).toBe('IF(H8<=0,IF(N(G8)>0,WORKDAY(E8,G8,KP_Feriados),E8),WORKDAY(E8,H8+N(G8)-1,KP_Feriados))')
  expect([iso(ws.getCell('E8').value), iso(ws.getCell('F8').value), ws.getCell('H8').value]).toEqual(['2026-12-21', '2026-12-24', 4])
  // b follows a (once), not the group and not the task that does not exist; Christmas and the weekend are skipped
  expect(formula(ws.getCell('E9').value)).toBe('WORKDAY(MAX(DATE(2026,12,1),F8+1)-1,1,KP_Feriados)')
  expect([iso(ws.getCell('E9').value), iso(ws.getCell('F9').value)]).toEqual(['2026-12-28', '2026-12-30'])
  // the milestone sits on its predecessor's last day
  expect(formula(ws.getCell('E10').value)).toContain('F9)-1')
  expect(iso(ws.getCell('F10').value)).toBe('2026-12-30')
  // the group is calculated from the two rows inside it
  expect(formula(ws.getCell('E7').value)).toBe('MIN(E8:E9)')
  expect(formula(ws.getCell('F7').value)).toBe('MAX(F8:F9)')
  expect((ws.getCell('D7').value as { result: number }).result).toBeCloseTo((4 * 100 + 3 * 40) / 7 / 100)
  expect((ws.getCell('H7').value as { result: number }).result).toBe(7)
  expect(ws.getCell('E11').value).toBeNull()

  // nothing is written as folded away, and the holidays are reached by name
  expect(ws.getRow(8).collapsed).toBe(false)
  // Excel discards the sheet when pageSetUpPr comes before outlinePr, which is how ExcelJS writes fitToPage
  expect(ws.pageSetup.fitToPage).toBeFalsy()
  expect(wb.definedNames.getRanges('KP_Feriados').ranges).toEqual(['Feriados!$A$2'])
  expect(ws.getCell('E4').value).toBe(1) // not running on that day: first week

  // while the project is running the sheet opens on the current week
  const now = (await buildWorkbook(project, '2026-12-29')).worksheets[0]
  expect(now.getCell('E4').value).toBe(2)
  expect(iso(now.getCell('I5').value)).toBe('2026-12-28')

  const bytes = await toXlsx(project, '2026-12-29')
  expect(new TextDecoder().decode(new Uint8Array(bytes).slice(0, 2))).toBe('PK')
  if (process.env.KP_XLSX_OUT) writeFileSync(process.env.KP_XLSX_OUT, new Uint8Array(bytes))
})

test('a loop between tasks does not become a circular formula', async () => {
  const ws = (await buildWorkbook({ name: 'x', holidays: [], tasks: [task({ id: 'a', deps: ['b'] }), task({ id: 'b', deps: ['a'] })] }, '2026-12-01')).worksheets[0]
  expect(formula(ws.getCell('E7').value) + formula(ws.getCell('E8').value)).not.toMatch(/F[78]/)
})

test("a person's days off get their own range, used only in that person's rows", async () => {
  // Ana is off on Tue 22: her task (a, 4 days from Mon 21) ends Mon 28 instead of Thu 24
  const off = { ...project, holidays: [...project.holidays, { date: '2026-12-22', name: 'Folga', person: 'Ana' }] }
  const wb = await buildWorkbook(off, '2026-06-01')
  const ws = wb.worksheets[0]
  expect(iso(ws.getCell('F8').value)).toBe('2026-12-28')
  expect(formula(ws.getCell('F8').value)).toContain('KP_Folgas_1')
  expect(formula(ws.getCell('F9').value)).not.toContain('KP_Folgas')
  const hs = wb.worksheets[1]
  expect(hs.getCell('D1').value).toBe('Ana')
  expect([2, 3].map((r) => (hs.getCell(r, 4).value as Date).toISOString().slice(0, 10))).toEqual(['2026-12-22', '2026-12-25'])
  // the general list does not carry her day
  expect(hs.getCell('A3').value).toBeNull()
  if (process.env.KP_XLSX_OFF) writeFileSync(process.env.KP_XLSX_OFF, Buffer.from(await toXlsx(off, '2026-06-01')))
})
