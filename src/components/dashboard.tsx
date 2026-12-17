import type { ReactNode } from 'react'

import type { Status, Summary } from '@/lib/dashboard'
import { cn } from '@/lib/utils'

// No hooks or handlers here: the HTML report renders this same component to static markup.

const STATUS: Record<Status, { label: string; color: string }> = {
  done: { label: 'Concluídas', color: '#16a34a' },
  running: { label: 'Em andamento', color: '#2563eb' },
  late: { label: 'Atrasadas', color: '#dc2626' },
  todo: { label: 'Não iniciadas', color: '#94a3b8' },
}
const MAX_ROWS = 10

export const formatDate = (iso: string) => iso.split('-').reverse().join('/')

const Card = ({ title, className, children }: { title: string; className?: string; children: ReactNode }) => (
  <section className={cn('bg-card min-w-0 rounded-lg border p-4', className)}>
    <h2 className="text-muted-foreground mb-3 text-xs font-medium tracking-wide uppercase">{title}</h2>
    {children}
  </section>
)

const Meter = ({ label, value, color }: { label: string; value: number; color: string }) => (
  <div className="grid gap-1">
    <div className="flex justify-between text-sm">
      <span>{label}</span>
      <span className="tabular-nums">{value}%</span>
    </div>
    <div className="bg-muted h-2 overflow-hidden rounded-full" role="img" aria-label={`${label}: ${value}%`}>
      <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: color }} />
    </div>
  </div>
)

function Table<T>({ head, rows, row, empty, max = MAX_ROWS }: { head: string[]; rows: T[]; row: (item: T) => ReactNode[]; empty: string; max?: number }) {
  if (!rows.length) return <p className="text-muted-foreground text-sm">{empty}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted-foreground border-b text-start text-xs">
            {head.map((h, i) => (
              <th key={h} className={cn('py-1.5 pe-3 font-medium whitespace-nowrap', i ? 'text-end' : 'text-start')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, max).map((item, n) => (
            <tr key={n} className="border-b last:border-0">
              {row(item).map((c, i) => (
                <td key={i} className={cn('py-1.5 pe-3', i ? 'text-end whitespace-nowrap tabular-nums' : 'max-w-0 w-full truncate')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > max && <p className="text-muted-foreground mt-2 text-xs">e mais {rows.length - max}.</p>}
    </div>
  )
}

const named = (name: string, detail?: string) => (
  <span title={detail ? `${name} — ${detail}` : name}>
    {name || '(sem nome)'}
    {detail && <span className="text-muted-foreground"> · {detail}</span>}
  </span>
)

export function Dashboard({ summary: s }: { summary: Summary }) {
  if (!s.total) return <p className="text-muted-foreground p-6 text-sm">Adicione tarefas para ver o resumo do projeto.</p>

  const gap = s.progress - s.planned
  const pace =
    gap <= -1 ? { text: `${-gap} ${gap === -1 ? 'ponto' : 'pontos'} atrás do planejado`, color: STATUS.late.color }
    : gap >= 1 ? { text: `${gap} ${gap === 1 ? 'ponto' : 'pontos'} à frente do planejado`, color: STATUS.done.color }
    : { text: 'No ritmo planejado', color: STATUS.done.color }
  const nextMilestone = s.milestones.find((m) => m.status !== 'done')
  const statuses = (Object.keys(STATUS) as Status[]).filter((k) => s.counts[k])

  return (
    <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
      <Card title="Progresso">
        <p className="text-3xl font-semibold tabular-nums">{s.progress}%</p>
        <p className="mb-3 text-sm font-medium" style={{ color: pace.color }}>{pace.text}</p>
        <div className="grid gap-2">
          <Meter label="Realizado" value={s.progress} color={STATUS.running.color} />
          <Meter label="Planejado até hoje" value={s.planned} color={STATUS.todo.color} />
        </div>
      </Card>

      <Card title="Prazo">
        <p className="text-xl font-semibold tabular-nums">{formatDate(s.start)} → {formatDate(s.end)}</p>
        <p className="mb-3 text-sm">
          {s.today > s.end ? 'Prazo encerrado' : s.today < s.start ? 'Ainda não começou' : `${s.remainingDays} dias úteis restantes`}
        </p>
        <Meter label={`${s.elapsedDays} de ${s.totalDays} dias úteis decorridos`} value={s.totalDays ? Math.round((s.elapsedDays / s.totalDays) * 100) : 0} color={STATUS.todo.color} />
      </Card>

      <Card title="Tarefas">
        <p className="mb-3 text-3xl font-semibold tabular-nums">{s.total}</p>
        <div className="bg-muted mb-3 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Tarefas por situação">
          {statuses.map((k) => (
            <div key={k} style={{ width: `${(s.counts[k] / s.total) * 100}%`, backgroundColor: STATUS[k].color }} />
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          {(Object.keys(STATUS) as Status[]).map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: STATUS[k].color }} />
              <span className="min-w-0 flex-1 truncate">{STATUS[k].label}</span>
              <span className="tabular-nums">{s.counts[k]}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Atenção">
        <p className="text-3xl font-semibold tabular-nums" style={s.counts.late ? { color: STATUS.late.color } : undefined}>{s.counts.late}</p>
        <p className="mb-3 text-sm">{s.counts.late === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}</p>
        <ul className="grid gap-1 text-sm">
          <li>{s.upcoming.length} {s.upcoming.length === 1 ? 'tarefa começa' : 'tarefas começam'} nos próximos 14 dias</li>
          <li className="truncate">
            {nextMilestone ? <>Próximo marco: {nextMilestone.name} ({formatDate(nextMilestone.end)})</> : s.milestones.length ? 'Todos os marcos concluídos' : 'Nenhum marco cadastrado'}
          </li>
        </ul>
      </Card>

      <Card title="Tarefas atrasadas" className="md:col-span-2">
        <Table
          head={['Tarefa', 'Responsável', 'Fim previsto', 'Dias úteis de atraso', '%']}
          rows={s.late}
          empty="Nenhuma tarefa atrasada."
          row={(l) => [named(l.name, l.group), l.assignee ?? '—', formatDate(l.end), l.daysLate, `${l.progress}%`]}
        />
      </Card>

      <Card title="Começam nos próximos 14 dias" className="md:col-span-2">
        <Table
          head={['Tarefa', 'Responsável', 'Início', 'Fim']}
          rows={s.upcoming}
          empty="Nenhuma tarefa começa nos próximos 14 dias."
          row={(l) => [named(l.name, l.group), l.assignee ?? '—', formatDate(l.start), formatDate(l.end)]}
        />
      </Card>

      <Card title="Grupos" className="md:col-span-2">
        <Table
          head={['Grupo', 'Início', 'Fim', 'Concluídas', 'Atrasadas', 'Progresso']}
          rows={s.groups}
          max={Infinity}
          empty="Nenhum grupo com tarefas."
          row={(g) => [named(g.name), formatDate(g.start), formatDate(g.end), `${g.done}/${g.total}`, g.late, `${g.progress}%`]}
        />
      </Card>

      <Card title="Pessoas" className="xl:col-span-1">
        <Table
          head={['Responsável', 'Tarefas', 'Atrasadas', 'Dias a fazer']}
          rows={s.people}
          max={Infinity}
          empty="Nenhuma tarefa."
          row={(p) => [named(p.name || 'Sem responsável'), `${p.done}/${p.total}`, p.late, p.remainingDays]}
        />
      </Card>

      <Card title="Marcos" className="xl:col-span-1">
        <Table
          head={['Marco', 'Data', 'Situação']}
          rows={s.milestones}
          max={Infinity}
          empty="Nenhum marco cadastrado."
          row={(m) => [named(m.name, m.group), formatDate(m.end), m.status === 'done' ? 'Concluído' : m.status === 'late' ? 'Atrasado' : 'Previsto']}
        />
      </Card>
    </div>
  )
}
