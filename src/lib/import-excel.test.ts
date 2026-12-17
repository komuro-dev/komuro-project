import { expect, test } from 'vitest'
import { ImportError, rowsToTasks } from './import-excel'

const TODAY = '2026-12-17'

const problems = (rows: unknown[][]) => {
  try {
    rowsToTasks(rows, TODAY)
  } catch (e) {
    return (e as ImportError).problems
  }
  return []
}

test('full sheet: groups, people, links, dates', () => {
  const tasks = rowsToTasks(
    [
    ['id', 'Grupo', 'Tarefa', 'Atribuído para', 'Progresso', 'Início', 'Dias', 'idLink'],
    [10, 'Fase 1', 'Análise', 'Ana Souza', 0.5, new Date('2026-12-21T00:00:00Z'), 4, null],
    [20, 'Fase 1', 'Dev', 'ana  souza', '40%', '28/12/2026', 3, 10],
    [null, null, null, null, null, null, null, null],
    [30, 'fase 1 ', 'Teste', null, 100, 46385, 0, '10; 20'],
    [40, null, 'Entrega', 'Bia', null, '2027-01-04', null, null],
    ],
    TODAY,
  )
  expect(tasks.map((t) => [t.id, t.name, t.parentId, t.group])).toEqual([
    ['grupo-1', 'Fase 1', undefined, true],
    ['10', 'Análise', 'grupo-1', undefined],
    ['20', 'Dev', 'grupo-1', undefined],
    ['30', 'Teste', 'grupo-1', undefined],
    ['40', 'Entrega', undefined, undefined],
  ])
  const [, a, b, c, d] = tasks
  expect([a.start, a.duration, a.progress, a.deps]).toEqual(['2026-12-21', 4, 50, []])
  expect([b.start, b.duration, b.progress, b.deps]).toEqual(['2026-12-28', 3, 40, ['10']])
  expect([c.start, c.duration, c.progress, c.deps]).toEqual(['2026-12-29', 0, 100, ['10', '20']])
  expect([d.start, d.duration, d.progress, d.deps]).toEqual(['2027-01-04', 1, 0, []])
  // one spelling per person
  expect([a.assignee, b.assignee, c.assignee, d.assignee]).toEqual(['Ana Souza', 'Ana Souza', undefined, 'Bia'])
})

test('only the required columns: defaults and automatic ids', () => {
  const tasks = rowsToTasks([['Início', 'Tarefa'], ['01/02/2027', 'A'], ['02/02/2027', 'B']], TODAY)
  expect(tasks).toEqual([
    { id: '1', name: 'A', start: '2027-02-01', duration: 1, progress: 0, deps: [], parentId: undefined, assignee: undefined },
    { id: '2', name: 'B', start: '2027-02-02', duration: 1, progress: 0, deps: [], parentId: undefined, assignee: undefined },
  ])
  // automatic numbers skip ids the sheet already uses
  expect(rowsToTasks([['id', 'Tarefa', 'Início'], [null, 'A', '01/02/2027'], [1, 'B', '01/02/2027']], TODAY).map((t) => t.id)).toEqual(['2', '1'])
  // no start, or no start column at all: today
  expect(rowsToTasks([['Tarefa', 'Início', 'Grupo'], ['A', null, 'G']], TODAY).map((t) => t.start)).toEqual([TODAY, TODAY])
  expect(rowsToTasks([['Tarefa'], ['A']], TODAY)[0].start).toBe(TODAY)
  // groups do not use up task numbers
  expect(rowsToTasks([['Grupo', 'Tarefa'], ['G', 'A'], ['H', 'B']], TODAY).map((t) => t.id)).toEqual(['grupo-1', '1', 'grupo-2', '2'])
})

test('anything wrong cancels the import and says where', () => {
  expect(problems([['Início', 'Dias']])).toEqual(['A planilha não tem a coluna “Tarefa”.'])
  expect(problems([['Tarefa', 'Início']])).toEqual(['A planilha não tem nenhuma tarefa.'])
  expect(
    problems([
      ['id', 'Tarefa', 'Início', 'Dias', 'Progresso', 'idLink'],
      [1, 'A', '01/02/2027', 1, 0, null],
      [1, null, '01/02/2027', 'x', 150, '9;2'],
      [2, 'C', '31/02/2027', 1, 0, 2],
    ]),
  ).toEqual([
    'Linha 3: o id “1” está repetido.',
    'Linha 3: falta o campo “Tarefa”.',
    'Linha 3: “Dias” deve ser um número a partir de 0.',
    'Linha 3: “Progresso” deve ser um número de 0 a 100.',
    'Linha 4: a data de início “31/02/2027” não é válida.',
    'Linha 3: o idLink “9” não é o id de nenhuma tarefa.',
    'Linha 4: a tarefa não pode ter idLink para ela mesma.',
  ])
})

test('column titles are understood in any of the app languages', () => {
  const tasks = rowsToTasks([['Task', 'Group', '担当者', 'Inicio', '天数', 'idLink'], ['A', 'G', 'Ana', '2026-12-14', 3, '']], '2026-12-01')
  expect(tasks.map((t) => [t.name, t.assignee, t.start, t.duration, !!t.group])).toEqual([['G', undefined, '2026-12-14', 0, true], ['A', 'Ana', '2026-12-14', 3, false]])
})
