import { useRef, useState } from 'react'
import { format } from 'date-fns'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { IMPORT_COLUMNS, ImportError, rowsToTasks } from '@/lib/import-excel'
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
      if (replaces && !confirm(`Importar substitui as ${replaces} tarefas e grupos do projeto atual. Continuar?`)) return
      onImport(file.name.replace(/\.xlsx$/i, ''), tasks)
    } catch (e) {
      setProblems(e instanceof ImportError ? e.problems : ['Não foi possível ler o arquivo. Ele precisa ser uma planilha do Excel (.xlsx).'])
    } finally {
      setReading(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Importar do Excel</DialogTitle>
          <DialogDescription>
            Use a primeira aba de um arquivo .xlsx, com os nomes das colunas na primeira linha. Cada linha seguinte é uma tarefa.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Coluna</th>
                <th scope="col" className="px-3 py-2 font-medium">O que é</th>
                <th scope="col" className="px-3 py-2 font-medium">Se faltar</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {IMPORT_COLUMNS.map((c) => (
                <tr key={c.key}>
                  <th scope="row" className="px-3 py-2 font-medium whitespace-nowrap">{c.title}</th>
                  <td className="px-3 py-2">{c.about}</td>
                  <td className="px-3 py-2">{c.required ? <strong>Obrigatória</strong> : c.fallback}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="text-muted-foreground list-disc space-y-1 ps-5 text-sm">
          <li><strong className="text-foreground">Grupo:</strong> as tarefas com o mesmo nome de grupo ficam juntas dentro dele. O grupo não é uma tarefa; o início e o fim dele são calculados.</li>
          <li><strong className="text-foreground">id e idLink:</strong> o id identifica a tarefa; o idLink diz a qual tarefa esta se liga, ou seja, ela só começa depois que a outra termina.</li>
          <li><strong className="text-foreground">Atribuído para:</strong> cada pessoa entra uma única vez na lista de nomes do projeto, mesmo que apareça em várias linhas.</li>
          <li><strong className="text-foreground">Início:</strong> a linha sem data de início recebe a data de hoje.</li>
          <li>Se alguma linha estiver sem Tarefa, ou com algum valor inválido, a importação é cancelada e nada muda no projeto.</li>
        </ul>

        {problems.length > 0 && (
          <div role="alert" className="border-destructive/50 text-destructive rounded-md border p-3 text-sm">
            <p className="font-medium">Importação cancelada. Corrija a planilha e tente de novo:</p>
            <ul className="mt-1 list-disc ps-5">
              {problems.slice(0, MAX_PROBLEMS).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            {problems.length > MAX_PROBLEMS && <p className="mt-1">… e mais {problems.length - MAX_PROBLEMS} problemas.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={reading} onClick={() => input.current?.click()}>
            {reading ? 'Lendo…' : 'Escolher arquivo .xlsx'}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".xlsx"
            hidden
            aria-label="Arquivo Excel"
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
