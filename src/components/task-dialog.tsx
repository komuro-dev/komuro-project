import { ListPlusIcon } from 'lucide-react'
import { useState } from 'react'

import { ColorChoice } from '@/components/row-menu'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { tr } from '@/lib/i18n'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DEFAULT_COLOR, inactiveIds, parseTaskLines, wouldCycle, type Task } from '@/lib/schedule'


interface Props {
  task: Task
  tasks: Task[]
  onSave: (task: Task) => void
  /** One new task or group per line, in order; everything else as a blank new task (inside the group chosen here). */
  onAddMany: (lines: ReturnType<typeof parseTaskLines>, parentId?: string) => void
  onDelete: (id: string) => void
  onDuplicate: (id: string) => void
  /** Takes the saved task or group out of the plan, or brings it back. */
  onToggleInactive: (id: string) => void
  onClose: () => void
}

export function TaskDialog({ task, tasks, onSave, onAddMany, onDelete, onDuplicate, onToggleInactive, onClose }: Props) {
  const idle = inactiveIds(tasks).has(task.id)
  const [t, setT] = useState(task)
  const [filter, setFilter] = useState('')
  const [many, setMany] = useState<string | null>(null)
  const names = parseTaskLines(many ?? '')
  const set = (patch: Partial<Task>) => setT((prev) => ({ ...prev, ...patch }))
  const exists = tasks.some((o) => o.id === task.id)
  const isGroup = !!t.group
  const isMilestone = !isGroup && t.duration === 0
  const hasInside = tasks.some((o) => o.parentId === task.id)
  const label = (o: Task) => o.name || tr('(sem nome)')

  const byId = new Map(tasks.map((o) => [o.id, o]))
  const isInside = (o: Task) => {
    for (let p: string | undefined = o.id; p; p = byId.get(p)?.parentId) if (p === task.id) return true
    return false
  }
  const parents = tasks.filter((o) => o.group && !isInside(o))
  // ignores case and accents; also looks at the group's name, since many tasks share a name across groups
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const groupName = (o: Task) => (o.parentId ? label(byId.get(o.parentId) ?? o) : '')
  const people = [...new Set(tasks.flatMap((o) => o.assignee ?? []))].sort((a, b) => a.localeCompare(b))
  const [typingPerson, setTypingPerson] = useState(people.length === 0)
  const predecessors = tasks.filter(
    (o) => o.id !== task.id && !o.group && !wouldCycle(tasks, task.id, o.id),
  )
  // ticked ones stay visible whatever the filter says, so nothing is linked out of sight
  const shown = predecessors.filter((o) => t.deps.includes(o.id) || plain(`${o.name} ${groupName(o)}`).includes(plain(filter.trim())))

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <form
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            onSave(t)
          }}
        >
          <DialogHeader>
            <DialogTitle>{isGroup ? (exists ? tr('Editar grupo') : tr('Novo grupo')) : exists ? tr('Editar tarefa') : tr('Nova tarefa')}</DialogTitle>
            <DialogDescription>
              {isGroup
                ? tr('Um grupo só reúne tarefas. O início e o fim dele são calculados pelas tarefas que estão dentro.')
                : tr('A duração conta apenas dias úteis. Use 0 para um marco.')}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="task-name">{tr('Nome')}</Label>
            <div className="flex gap-2">
              <Input id="task-name" value={t.name} onChange={(e) => set({ name: e.target.value })} autoFocus required />
              {!exists && !isGroup && (
                <Button type="button" variant="outline" size="icon" title={tr('Adicionar várias tarefas')} aria-label={tr('Adicionar várias tarefas')} onClick={() => setMany(t.name)}>
                  <ListPlusIcon />
                </Button>
              )}
            </div>
          </div>

          <Label className="font-normal">
            {/* a group that still holds tasks cannot go back to being a task */}
            <Switch checked={isGroup} disabled={isGroup && hasInside} onCheckedChange={(on) => set({ group: on || undefined })} />
            {isGroup && hasInside ? tr('É um grupo (esvazie o grupo para voltar a ser tarefa)') : tr('É um grupo')}
          </Label>
          {idle && <p className="text-muted-foreground text-sm">{task.inactive ? tr('Inativa: não conta no plano') : tr('Inativa pelo grupo acima')}</p>}

          {!isGroup && (
            <Label className="font-normal">
              {/* a milestone is a task of 0 days; turning it off gives it one day again */}
              <Switch checked={isMilestone} onCheckedChange={(on) => set({ duration: on ? 0 : 1 })} />
              {tr('É um marco (um ponto no tempo, sem duração)')}
            </Label>
          )}

          {!isGroup && (
            <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-3">
              <div className="grid gap-2">
                <Label htmlFor="task-start">{tr('Início')}</Label>
                <Input id="task-start" type="date" max="2200-12-31" min="1900-01-01" required value={t.start} onChange={(e) => e.target.value && set({ start: e.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="task-duration">{tr('Dias úteis')}</Label>
                <Input id="task-duration" type="number" min={0} max={10000} required disabled={isMilestone} value={t.duration} onChange={(e) => set({ duration: Math.max(0, Math.round(e.target.valueAsNumber) || 0) })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="task-progress">{tr('Concluído (%)')}</Label>
                <Input id="task-progress" type="number" min={0} max={100} required value={t.progress} onChange={(e) => set({ progress: Math.min(100, Math.max(0, Math.round(e.target.valueAsNumber) || 0)) })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="task-delay">{tr('Atraso (dias)')}</Label>
                {/* while the task is open the app keeps this number; at 100% it is the record of how late it ended */}
                <Input
                  id="task-delay" type="number" min={0} max={10000} disabled={t.progress < 100} value={idle && t.progress < 100 ? 0 : (t.delay ?? 0)}
                  title={t.progress < 100 ? tr('Calculado sozinho enquanto a tarefa não está concluída.') : undefined}
                  onChange={(e) => set({ delay: Math.max(0, Math.round(e.target.valueAsNumber) || 0) || undefined })}
                />
              </div>
            </div>
          )}

          {!isGroup && (
            <div className="grid gap-2">
              <Label htmlFor="task-assignee">{tr('Atribuído para')}</Label>
              {typingPerson ? (
                <div className="flex gap-2">
                  <Input
                    id="task-assignee"
                    autoFocus={people.length > 0}
                    placeholder={tr('Digite o nome')}
                    value={t.assignee ?? ''}
                    onChange={(e) => set({ assignee: e.target.value || undefined })}
                  />
                  {people.length > 0 && (
                    <Button type="button" variant="outline" onClick={() => { set({ assignee: undefined }); setTypingPerson(false) }}>
                      {tr('Escolher da lista')}
                    </Button>
                  )}
                </div>
              ) : (
                // a list, not suggestions: suggestions only show the names that match what is already typed
                <Select
                  value={t.assignee ?? 'none'}
                  onValueChange={(v) => (v === 'new' ? (set({ assignee: undefined }), setTypingPerson(true)) : set({ assignee: v === 'none' ? undefined : v }))}
                >
                  <SelectTrigger id="task-assignee" className="w-full min-w-0 [&>span]:truncate">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{tr('Ninguém')}</SelectItem>
                    {people.map((name) => (
                      <SelectItem key={name} value={`${name}`}>
                        {name}
                      </SelectItem>
                    ))}
                    <SelectItem value="new">{tr('Outro nome…')}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="task-parent">{tr('Dentro do grupo')}</Label>
              <Select value={t.parentId ?? 'none'} onValueChange={(v) => set({ parentId: v === 'none' ? undefined : v })}>
                <SelectTrigger id="task-parent" className="w-full min-w-0 [&>span]:truncate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr('Nenhum')}</SelectItem>
                  {parents.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {label(o)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!isGroup && (
              <div className="grid gap-2">
                <Label id="task-color-label">{tr('Cor')}</Label>
                <ColorChoice value={t.color ?? DEFAULT_COLOR} onChange={(color) => set({ color })} labelledBy="task-color-label" />
              </div>
            )}
          </div>

          {!isGroup && predecessors.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{tr('Começa depois de')}</legend>
              {/* relative: each checkbox carries a hidden absolutely-positioned input, which otherwise escapes this
                  scroll box and makes the whole dialog scroll */}
              <Input
                type="search"
                aria-label={tr('Filtrar tarefas')}
                placeholder={tr('Filtrar por nome da tarefa ou do grupo')}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                // Enter here must not save the whole task
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              />
              <div className="relative grid max-h-36 gap-2 overflow-y-auto rounded-md border p-3">
                {shown.map((o) => (
                  <Label key={o.id} className="min-w-0 font-normal">
                    <Checkbox
                      checked={t.deps.includes(o.id)}
                      onCheckedChange={(on) => set({ deps: on ? [...t.deps, o.id] : t.deps.filter((d) => d !== o.id) })}
                    />
                    <span className="min-w-0">
                      {label(o)}
                      {o.parentId && <span className="text-muted-foreground"> · {groupName(o)}</span>}
                    </span>
                  </Label>
                ))}
                {shown.length === 0 && <p className="text-muted-foreground">{tr('Nenhuma tarefa com esse nome.')}</p>}
              </div>
            </fieldset>
          )}

          <DialogFooter>
            {exists && (
              <div className="flex gap-2 sm:me-auto">
                <Button type="button" variant="destructive" onClick={() => onDelete(task.id)}>
                  {tr('Excluir')}
                </Button>
                {/* copies what is saved, not what is being typed in this window */}
                <Button type="button" variant="outline" onClick={() => onDuplicate(task.id)}>
                  {tr('Duplicar')}
                </Button>
                {/* its own action, on what is saved: never part of creating or of the fields above */}
                <Button type="button" variant="outline" disabled={idle && !task.inactive} onClick={() => onToggleInactive(task.id)}>
                  {task.inactive ? tr('Ativar') : tr('Desativar')}
                </Button>
              </div>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              {tr('Cancelar')}
            </Button>
            <Button type="submit">{tr('Salvar')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {many !== null && (
        <Dialog open onOpenChange={(open) => !open && setMany(null)}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{tr('Adicionar várias tarefas')}</DialogTitle>
              <DialogDescription>{tr('Digite ou cole os nomes das tarefas, um por linha (Enter passa para a próxima linha). Cada linha vira uma tarefa, na mesma ordem. Linhas vazias são ignoradas.')}</DialogDescription>
            </DialogHeader>
            <p className="text-muted-foreground text-sm">{tr('Para criar grupos: comece a linha com >> para abrir um grupo e com >>> para cada tarefa dentro dele. Linhas sem marca são tarefas soltas.')}</p>
            <textarea
              autoFocus
              rows={12}
              placeholder={'>> ' + tr('Grupo') + ' 1\n>>> ' + tr('Tarefa') + ' 1\n>>> ' + tr('Tarefa') + ' 2\n' + tr('Tarefa') + ' 3'}
              value={many}
              aria-label={tr('Nomes das tarefas, um por linha')}
              onChange={(e) => setMany(e.target.value)}
              className="bg-background focus-visible:ring-ring w-full min-w-0 resize-y rounded-md border p-3 text-sm outline-none focus-visible:ring-2"
            />
            <p className="text-muted-foreground text-xs">{tr('As tarefas entram começando hoje, com 1 dia útil, 0% e sem responsável, dentro do grupo escolhido na janela anterior. Depois é só ajustar cada uma direto na lista.')}</p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMany(null)}>
                {tr('Cancelar')}
              </Button>
              <Button type="button" disabled={names.length === 0} onClick={() => onAddMany(names, t.parentId)}>
                {tr('Adicionar {n}', { n: names.length })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Dialog>
  )
}

