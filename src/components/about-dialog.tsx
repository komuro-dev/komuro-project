import { SparklesIcon, WrenchIcon } from 'lucide-react'

import { formatDate } from '@/components/dashboard'
import { Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator } from '@/components/reui/timeline'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { tr } from '@/lib/i18n'
import { RELEASES } from '@/lib/releases'

// a function, so the titles follow the language in use when the window is drawn
const kinds = () =>
  [
    { key: 'features', title: tr('Novas funções'), Icon: SparklesIcon, color: 'text-blue-600 dark:text-blue-400' },
    { key: 'fixes', title: tr('Correções'), Icon: WrenchIcon, color: 'text-amber-600 dark:text-amber-400' },
  ] as const

/** What changed in each publication, and a few lines about the app. */
export function AboutDialog({ repoUrl, onClose }: { repoUrl: string; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr('Novidades')}</DialogTitle>
          <DialogDescription>{tr('O que mudou em cada publicação. Funções novas saem uma vez por semana; correções, assim que ficam prontas.')}</DialogDescription>
        </DialogHeader>

        {/* every publication is in the past, so the whole line is drawn as completed */}
        <Timeline value={RELEASES.length} className="ps-2">
          {RELEASES.map((r, i) => (
            <TimelineItem key={r.date} step={i + 1}>
              <TimelineHeader>
                <TimelineSeparator />
                <TimelineDate className="text-foreground text-sm font-semibold">{formatDate(r.date)}</TimelineDate>
                <TimelineIndicator />
              </TimelineHeader>
              <TimelineContent className="grid gap-3">
                {kinds().map(({ key, title, Icon, color }) =>
                  r[key].length ? (
                    <section key={key}>
                      <h3 className={`mb-1 flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase ${color}`}>
                        <Icon className="size-3.5" aria-hidden />
                        {title}
                      </h3>
                      <ul className="text-foreground grid list-disc gap-1 ps-5 text-sm">
                        {r[key].map((text) => (
                          <li key={text}>{tr(text)}</li>
                        ))}
                      </ul>
                    </section>
                  ) : null,
                )}
              </TimelineContent>
            </TimelineItem>
          ))}
        </Timeline>

        <section className="border-t pt-4 text-sm">
          <h3 className="mb-1 font-semibold">{tr('Sobre')}</h3>
          <p>{tr('O KP é gratuito e de código aberto (licença MIT). Não tem cadastro nem servidor: seu projeto fica só no seu computador.')}</p>
          <p className="text-muted-foreground mt-1">
            {tr('Versão de {date}', { date: formatDate(RELEASES[0].date) })} ·{' '}
            <a className="underline" href={repoUrl} target="_blank" rel="noreferrer">
              {tr('Código no GitHub')}
            </a>
          </p>
        </section>
      </DialogContent>
    </Dialog>
  )
}
