import { renderToStaticMarkup } from 'react-dom/server'

import { Dashboard, formatDate } from '@/components/dashboard'
import { outline, summarize } from '@/lib/dashboard'
import { getLanguage, tr } from '@/lib/i18n'
import { escapeXml } from '@/lib/mspdi'
import { addDays, DEFAULT_COLOR, calendars, schedule } from '@/lib/schedule'
import type { Project } from '@/lib/storage'

const DAY = 16 // px per calendar day
const LEFT = 580 // px of the fixed columns
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000
const shortDate = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`
const monthName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(getLanguage(), { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** A read-only chart made of plain HTML, so it opens anywhere without the app. */
function StaticGantt({ project, today }: { project: Project; today: string }) {
  const { general, personal } = calendars(project.holidays)
  const sched = schedule(project.tasks, general, undefined, personal)
  const rows = outline(project.tasks).flatMap((r) => {
    const s = sched.get(r.task.id)
    return s || r.task.group ? [{ ...r, s }] : []
  })
  const dated = rows.flatMap((r) => r.s ?? [])
  if (!dated.length) return <p className="text-muted-foreground p-6 text-sm">{tr('Nenhuma tarefa.')}</p>

  const first = dated.reduce((d, s) => (s.start < d ? s.start : d), dated[0].start)
  const last = dated.reduce((d, s) => (s.end > d ? s.end : d), dated[0].end)
  // whole weeks from a Monday, so one repeating background paints every weekend
  const origin = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7))
  const days = Math.ceil((dayNumber(last) - dayNumber(origin) + 1) / 7) * 7
  const x = (iso: string) => (dayNumber(iso) - dayNumber(origin)) * DAY
  const weeks = Array.from({ length: days / 7 }, (_, i) => addDays(origin, i * 7))
  const months = weeks.filter((w, i) => i === 0 || w.slice(0, 7) !== weeks[i - 1].slice(0, 7))
  const inRange = (iso: string) => iso >= origin && iso <= addDays(origin, days - 1)

  return (
    <div className="m-4 max-h-[85vh] overflow-auto rounded-lg border text-xs">
      <div style={{ width: LEFT + days * DAY }}>
        <div className="bg-background sticky top-0 z-20 flex border-b font-medium">
          <div className="bg-background sticky left-0 z-10 flex shrink-0 items-end border-e px-2 py-1" style={{ width: LEFT }}>
            <span className="flex-1">{tr('Tarefa')}</span>
            <span className="w-28">{tr('Responsável')}</span>
            <span className="w-16 text-end">{tr('Início')}</span>
            <span className="w-16 text-end">{tr('Fim')}</span>
            <span className="w-10 text-end">%</span>
          </div>
          <div className="relative h-10">
            {months.map((m) => (
              <span key={m} className="absolute top-1 ps-1 whitespace-nowrap" style={{ left: x(m) }}>
                {monthName(m)}
              </span>
            ))}
            {weeks.map((w) => (
              <span key={w} className="text-muted-foreground absolute bottom-1 border-s ps-1 font-normal" style={{ left: x(w) }}>
                {w.slice(8)}/{w.slice(5, 7)}
              </span>
            ))}
          </div>
        </div>

        <div className="relative">
          <div
            className="pointer-events-none absolute inset-y-0"
            style={{
              left: LEFT,
              width: days * DAY,
              background: `repeating-linear-gradient(to right, transparent 0 ${5 * DAY}px, var(--muted) ${5 * DAY}px ${7 * DAY}px)`,
            }}
          >
            {project.holidays.filter((h) => !h.person && inRange(h.date)).map((h) => (
              <div key={h.date} title={h.name} className="bg-muted absolute inset-y-0" style={{ left: x(h.date), width: DAY }} />
            ))}
            {inRange(today) && <div title={tr('Hoje')} className="absolute inset-y-0 w-0.5 bg-red-500" style={{ left: x(today) + DAY / 2 }} />}
          </div>

          {rows.map(({ task: t, depth, s }) => (
            <div key={t.id} className="flex h-7 border-b last:border-0">
              <div className="bg-background sticky left-0 z-10 flex shrink-0 items-center border-e px-2" style={{ width: LEFT }}>
                <span className={`min-w-0 flex-1 truncate ${t.group ? 'font-semibold' : ''}`} style={{ paddingInlineStart: depth * 14 }} title={t.name}>
                  {t.name || tr('(sem nome)')}
                </span>
                <span className="w-28 truncate" title={t.assignee}>{t.assignee}</span>
                <span className="w-16 text-end tabular-nums">{s && shortDate(s.start)}</span>
                <span className="w-16 text-end tabular-nums">{s && shortDate(s.end)}</span>
                <span className="w-10 text-end tabular-nums">{!t.group && `${t.progress}%`}</span>
              </div>
              {s && (
                <div className="relative" title={`${t.name}: ${formatDate(s.start)} – ${formatDate(s.end)}`}>
                  {t.group ? (
                    <div className="bg-foreground/70 absolute top-2.5 h-2 rounded-sm" style={{ left: x(s.start), width: x(s.end) - x(s.start) + DAY }} />
                  ) : t.duration === 0 ? (
                    // a milestone is one instant, at the end of its day
                    <div className="absolute top-2 size-3 rotate-45" style={{ left: x(s.end) + DAY - 6, backgroundColor: t.color ?? DEFAULT_COLOR }} />
                  ) : (
                    <div className="absolute top-1.5 h-4 overflow-hidden rounded" style={{ left: x(s.start), width: x(s.end) - x(s.start) + DAY, backgroundColor: `${t.color ?? DEFAULT_COLOR}55` }}>
                      <div className="h-full" style={{ width: `${t.progress}%`, backgroundColor: t.color ?? DEFAULT_COLOR }} />
                    </div>
                  )}
                  {/* the stretch past the planned end */}
                  {s.delay > 0 && (t.group || t.duration > 0) && (
                    <div className={`absolute rounded-e bg-red-500 ${t.group ? 'top-2.5 h-2' : 'top-1.5 h-4 opacity-80'}`} style={{ left: x(s.due) + DAY, width: x(s.end) - x(s.due) }} />
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const TAB = 'aria-pressed:bg-primary aria-pressed:text-primary-foreground hover:bg-accent rounded-md border px-3 py-1.5 text-sm font-medium'

function Report({ project, today }: { project: Project; today: string }) {
  return (
    <>
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <div className="me-auto">
          <h1 className="text-lg font-semibold">{project.name}</h1>
          <p className="text-muted-foreground text-xs">{tr('Relatório gerado em {date} pelo Komuro Project', { date: formatDate(today) })}</p>
        </div>
        <button type="button" data-tab="dashboard" aria-pressed="true" className={TAB}>{tr('Dashboard')}</button>
        <button type="button" data-tab="gantt" aria-pressed="false" className={TAB}>{tr('Gantt')}</button>
      </header>
      <main data-view="dashboard">
        <Dashboard summary={summarize(project, today)} />
      </main>
      <main data-view="gantt" hidden>
        <StaticGantt project={project} today={today} />
      </main>
    </>
  )
}

const TABS_SCRIPT = `document.querySelectorAll('[data-tab]').forEach(function (b) {
  b.onclick = function () {
    document.querySelectorAll('[data-view]').forEach(function (v) { v.hidden = v.dataset.view !== b.dataset.tab })
    document.querySelectorAll('[data-tab]').forEach(function (o) { o.setAttribute('aria-pressed', o === b) })
  }
})`

/** One self-contained .html file: the dashboard first, the chart one click away. */
export function reportHtml(project: Project, today: string, dark: boolean): string {
  // the app's own compiled styles, so the report looks like the app; fonts are left out because a file cannot fetch them
  const css = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule) => !(rule instanceof CSSFontFaceRule))
    .map((rule) => rule.cssText)
    .join('\n')
  return `<!doctype html>
<html lang="${getLanguage()}"${dark ? ' class="dark"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeXml(project.name)}</title>
<style>${css.replaceAll('</style', '<\\/style')}</style>
</head>
<body>
${renderToStaticMarkup(<Report project={project} today={today} />)}
<script>${TABS_SCRIPT}</script>
</body>
</html>
`
}
