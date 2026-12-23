import { ChevronRightIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import type { Status, Summary } from '@/lib/dashboard'
import { tr } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const COLORS: Record<Status, string> = { done: '#16a34a', running: '#2563eb', late: '#dc2626', todo: '#94a3b8' }
// a function, so the labels follow the language in use when the screen is drawn
const statusList = (): { key: Status; label: string; color: string }[] => [
  { key: 'done', label: tr('Concluídas'), color: COLORS.done },
  { key: 'running', label: tr('Em andamento'), color: COLORS.running },
  { key: 'late', label: tr('Atrasadas'), color: COLORS.late },
  { key: 'todo', label: tr('Não iniciadas'), color: COLORS.todo },
]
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
      {rows.length > max && <p className="text-muted-foreground mt-2 text-xs">{tr('e mais {n}.', { n: rows.length - max })}</p>}
    </div>
  )
}

const named = (name: string, detail?: string) => (
  <span title={detail ? `${name} — ${detail}` : name}>
    {name || tr('(sem nome)')}
    {detail && <span className="text-muted-foreground"> · {detail}</span>}
  </span>
)

export function Dashboard({ summary: s, byProject }: { summary: Summary; /** The top groups are the file's projects. */ byProject?: boolean }) {
  if (!s.total) return <p className="text-muted-foreground p-6 text-sm">{tr('Adicione tarefas para ver o resumo do projeto.')}</p>

  const gap = s.progress - s.planned
  const pace =
    gap <= -1 ? { text: gap === -1 ? tr('1 ponto atrás do planejado') : tr('{n} pontos atrás do planejado', { n: -gap }), color: COLORS.late }
    : gap >= 1 ? { text: gap === 1 ? tr('1 ponto à frente do planejado') : tr('{n} pontos à frente do planejado', { n: gap }), color: COLORS.done }
    : { text: tr('No ritmo planejado'), color: COLORS.done }
  const nextMilestone = s.milestones.find((m) => m.status !== 'done')
  const statuses = statusList()
  // the groups opened to see what is inside; a row shows when every group above it is open
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) => setOpen((o) => new Set(o.has(id) ? [...o].filter((x) => x !== id) : [...o, id]))
  const shown = new Set<string>()
  const tree = s.tree.filter((r) => (r.parent === undefined || (shown.has(r.parent) && open.has(r.parent))) && shown.add(r.id))

  return (
    <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
      <Card title={tr('Progresso')}>
        <p className="text-3xl font-semibold tabular-nums">{s.progress}%</p>
        <p className="mb-3 text-sm font-medium" style={{ color: pace.color }}>{pace.text}</p>
        <div className="grid gap-2">
          <Meter label={tr('Realizado')} value={s.progress} color={COLORS.running} />
          <Meter label={tr('Planejado até hoje')} value={s.planned} color={COLORS.todo} />
        </div>
      </Card>

      <Card title={tr('Prazo')}>
        <p className="text-xl font-semibold tabular-nums">{formatDate(s.start)} → {formatDate(s.end)}</p>
        <p className="mb-3 text-sm">
          {s.today > s.end ? tr('Prazo encerrado') : s.today < s.start ? tr('Ainda não começou') : tr('{n} dias úteis restantes', { n: s.remainingDays })}
        </p>
        <Meter label={tr('{done} de {total} dias úteis decorridos', { done: s.elapsedDays, total: s.totalDays })} value={s.totalDays ? Math.round((s.elapsedDays / s.totalDays) * 100) : 0} color={COLORS.todo} />
        {s.baseline && (
          <p className="mt-3 text-sm">
            {tr('Linha de base de {date}: fim em {end}', { date: formatDate(s.baseline.date), end: formatDate(s.baseline.end) })}{' '}
            <span className={cn('font-medium', s.baseline.variance > 0 ? 'text-red-600 dark:text-red-400' : s.baseline.variance < 0 && 'text-green-600 dark:text-green-400')}>
              ({s.baseline.variance > 0 ? tr('{n} dias úteis depois', { n: s.baseline.variance }) : s.baseline.variance < 0 ? tr('{n} dias úteis antes', { n: -s.baseline.variance }) : tr('sem desvio')})
            </span>
          </p>
        )}
      </Card>

      <Card title={tr('Tarefas')}>
        <p className="mb-3 text-3xl font-semibold tabular-nums">{s.total}</p>
        {s.inactive > 0 && <p className="text-muted-foreground mb-3 text-xs">{tr('Mais {n} inativas, fora destes números.', { n: s.inactive })}</p>}
        <div className="bg-muted mb-3 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={tr('Tarefas por situação')}>
          {statuses.filter((o) => s.counts[o.key]).map((o) => (
            <div key={o.key} style={{ width: `${(s.counts[o.key] / s.total) * 100}%`, backgroundColor: o.color }} />
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          {statuses.map((o) => (
            <li key={o.key} className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: o.color }} />
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              <span className="tabular-nums">{s.counts[o.key]}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={tr('Atenção')}>
        <p className="text-3xl font-semibold tabular-nums" style={s.counts.late ? { color: COLORS.late } : undefined}>{s.counts.late}</p>
        <p className="mb-3 text-sm">{s.counts.late === 1 ? tr('tarefa atrasada') : tr('tarefas atrasadas')}</p>
        <ul className="grid gap-1 text-sm">
          <li>{s.upcoming.length === 1 ? tr('1 tarefa começa nos próximos 14 dias') : tr('{n} tarefas começam nos próximos 14 dias', { n: s.upcoming.length })}</li>
          <li className="truncate">
            {nextMilestone ? tr('Próximo marco: {name} ({date})', { name: nextMilestone.name, date: formatDate(nextMilestone.end) }) : s.milestones.length ? tr('Todos os marcos concluídos') : tr('Nenhum marco cadastrado')}
          </li>
        </ul>
      </Card>

      <Card title={tr('Tarefas atrasadas')} className="md:col-span-2">
        <Table
          head={[tr('Tarefa'), tr('Responsável'), tr('Fim previsto'), tr('Dias úteis de atraso'), '%']}
          rows={s.late}
          empty={tr('Nenhuma tarefa atrasada.')}
          row={(l) => [named(l.name, l.group), l.assignee ?? '—', formatDate(l.end), l.daysLate, `${l.progress}%`]}
        />
      </Card>

      <Card title={tr('Começam nos próximos 14 dias')} className="md:col-span-2">
        <Table
          head={[tr('Tarefa'), tr('Responsável'), tr('Início'), tr('Fim')]}
          rows={s.upcoming}
          empty={tr('Nenhuma tarefa começa nos próximos 14 dias.')}
          row={(l) => [named(l.name, l.group), l.assignee ?? '—', formatDate(l.start), formatDate(l.end)]}
        />
      </Card>

      <Card title={byProject ? tr('Projetos') : tr('Grupos')} className="md:col-span-2">
        <Table
          head={[byProject ? tr('Projeto') : tr('Grupo'), tr('Início'), tr('Fim'), tr('Concluídas'), tr('Atrasadas'), tr('Progresso')]}
          rows={tree}
          max={Infinity}
          empty={tr('Nenhum grupo com tarefas.')}
          row={(g) => [
            <span className="flex items-center gap-1" style={{ paddingInlineStart: `${g.depth * 1.25}rem` }}>
              {g.kind === 'group' ? (
                <button type="button" className="hover:bg-muted flex min-w-0 items-center gap-1 rounded text-start" aria-expanded={open.has(g.id)} onClick={() => toggle(g.id)}>
                  <ChevronRightIcon className={cn('size-4 shrink-0 transition-transform', open.has(g.id) && 'rotate-90')} />
                  <span className="truncate font-medium">{named(g.name)}</span>
                </button>
              ) : (
                <span className="truncate ps-5">{named(g.name)}</span>
              )}
            </span>,
            formatDate(g.start), formatDate(g.end),
            g.kind === 'group' ? `${g.done}/${g.total}` : <span style={{ color: COLORS[g.status] }}>{statuses.find((x) => x.key === g.status)!.label}</span>,
            g.kind === 'group' ? g.late : '',
            `${g.progress}%`,
          ]}
        />
      </Card>

      <Card title={tr('Pessoas')} className="xl:col-span-1">
        <Table
          head={[tr('Responsável'), tr('Tarefas'), tr('Atrasadas'), tr('Dias a fazer')]}
          rows={s.people}
          max={Infinity}
          empty={tr('Nenhuma tarefa.')}
          row={(p) => [named(p.name || tr('Sem responsável')), `${p.done}/${p.total}`, p.late, p.remainingDays]}
        />
      </Card>

      <Card title={tr('Marcos')} className="xl:col-span-1">
        <Table
          head={[tr('Marco'), tr('Data'), tr('Situação')]}
          rows={s.milestones}
          max={Infinity}
          empty={tr('Nenhum marco cadastrado.')}
          row={(m) => [named(m.name, m.group), formatDate(m.end), m.status === 'done' ? tr('Concluído') : m.status === 'late' ? tr('Atrasado') : tr('Previsto')]}
        />
      </Card>
    </div>
  )
}
