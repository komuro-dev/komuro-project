import { useRef, useState } from 'react'
import { format } from 'date-fns'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { IMPORT_COLUMNS, ImportError, rowsToTasks } from '@/lib/import-excel'
import { tr } from '@/lib/i18n'
import type { Task } from '@/lib/schedule'

const MAX_PROBLEMS = 8

interface Props {
  /** How many tasks the import would replace. */
  replaces: number
  onImport: (name: string, tasks: Task[]) => void
  onClose: () => void
}

export function ImportDialog({ replaces, onImport, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [reading, setReading] = useState(false)

  const read = async (file: File) => {
    setReading(true)
    setProblems([])
    try {
      // loaded only here: most visits never import a spreadsheet
      const { readSheet } = await import('read-excel-file/browser')
      const tasks = rowsToTasks(await readSheet(file, { worker: false }), format(new Date(), 'yyyy-MM-dd'))
      if (replaces && !confirm(tr('Importar substitui as {n} tarefas e grupos do projeto atual. Continuar?', { n: replaces }))) return
      onImport(file.name.replace(/\.xlsx$/i, ''), tasks)
    } catch (e) {
      setProblems(e instanceof ImportError ? e.problems : [tr('Não foi possível ler o arquivo. Ele precisa ser uma planilha do Excel (.xlsx).')])
    } finally {
      setReading(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{tr('Importar do Excel')}</DialogTitle>
          <DialogDescription>
            {tr('Use a primeira aba de um arquivo .xlsx, com os nomes das colunas na primeira linha. Cada linha seguinte é uma tarefa.')}
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">{tr('Coluna')}</th>
                <th scope="col" className="px-3 py-2 font-medium">{tr('O que é')}</th>
                <th scope="col" className="px-3 py-2 font-medium">{tr('Se faltar')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {IMPORT_COLUMNS.map((c) => (
                <tr key={c.key}>
                  <th scope="row" className="px-3 py-2 font-medium whitespace-nowrap">{tr(c.title)}</th>
                  <td className="px-3 py-2">{tr(c.about)}</td>
                  <td className="px-3 py-2">{c.required ? <strong>{tr('Obrigatória')}</strong> : tr(c.fallback)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="text-muted-foreground list-disc space-y-1 ps-5 text-sm">
          <li><strong className="text-foreground">{tr('Grupo:')}</strong> {tr('as tarefas com o mesmo nome de grupo ficam juntas dentro dele. O grupo não é uma tarefa; o início e o fim dele são calculados.')}</li>
          <li><strong className="text-foreground">{tr('id e idLink:')}</strong> {tr('o id identifica a tarefa; o idLink diz a qual tarefa esta se liga, ou seja, ela só começa depois que a outra termina.')}</li>
          <li><strong className="text-foreground">{tr('Atribuído para:')}</strong> {tr('cada pessoa entra uma única vez na lista de nomes do projeto, mesmo que apareça em várias linhas.')}</li>
          <li><strong className="text-foreground">{tr('Início:')}</strong> {tr('a linha sem data de início recebe a data de hoje.')}</li>
          <li>{tr('Se alguma linha estiver sem Tarefa, ou com algum valor inválido, a importação é cancelada e nada muda no projeto.')}</li>
        </ul>

        {problems.length > 0 && (
          <div role="alert" className="border-destructive/50 text-destructive rounded-md border p-3 text-sm">
            <p className="font-medium">{tr('Importação cancelada. Corrija a planilha e tente de novo:')}</p>
            <ul className="mt-1 list-disc ps-5">
              {problems.slice(0, MAX_PROBLEMS).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {problems.length > MAX_PROBLEMS && <p className="mt-1">{tr('… e mais {n} problemas.', { n: problems.length - MAX_PROBLEMS })}</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancelar')}
          </Button>
          <Button disabled={reading} onClick={() => input.current?.click()}>
            {reading ? tr('Lendo…') : tr('Escolher arquivo .xlsx')}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".xlsx"
            hidden
            aria-label={tr('Arquivo Excel')}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = '' // so picking the same (corrected) file again fires onChange
              if (file) read(file)
            }}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
