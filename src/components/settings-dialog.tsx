import { useState, type ReactNode } from 'react'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { Appearance, Theme } from '@/lib/appearance'
import { LANGUAGES, tr, type Language } from '@/lib/i18n'
import type { Holiday } from '@/lib/schedule'

interface Props {
  language: Language
  onLanguage: (language: Language) => void
  theme: Theme
  onTheme: (theme: Theme) => void
  appearance: Appearance
  onAppearance: (patch: Partial<Appearance>) => void
  /** The list columns that can be shown or hidden. */
  columns: { id: string; title: string }[]
  autosaveSeconds: number
  onAutosaveSeconds: (seconds: number) => void
  /** A report file: only what changes how it looks. */
  readOnly?: boolean
  holidays: Holiday[]
  /** Everyone a task is assigned to: who a day off can be for. */
  people: string[]
  onHolidays: (holidays: Holiday[]) => void
  onReset: () => void
  onClose: () => void
}

const formatDate = (iso: string) => iso.split('-').reverse().join('/')

function Choice<T extends string>({ id, label, value, options, onChange }: {
  id: string
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries<string>(options).map(([key, text]) => (
            <SelectItem key={key} value={key}>
              {text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-3 border-t pt-4">
    <h3 className="font-medium">{title}</h3>
    {children}
  </section>
)

export function SettingsDialog({
  language, onLanguage, theme, onTheme, appearance, onAppearance, columns, autosaveSeconds, onAutosaveSeconds, readOnly, holidays, people, onHolidays, onReset, onClose,
}: Props) {
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const [until, setUntil] = useState('')
  // 'all', or 'p:' + the person's name
  const [who, setWho] = useState('all')
  const INTERVALS = { 10: tr('10 segundos'), 30: tr('30 segundos'), 60: tr('1 minuto'), 300: tr('5 minutos') }
  const THEMES = { system: tr('Igual ao do sistema'), light: tr('Claro'), dark: tr('Escuro') }
  const DAY_WIDTHS = { compact: tr('Estreita'), normal: tr('Normal'), wide: tr('Larga') }
  const BAR_LABELS = { auto: tr('Dentro, ou ao lado se não couber'), inside: tr('Sempre dentro da barra'), outside: tr('Sempre ao lado da barra') }
  const toggle = (key: 'compactRows' | 'dependencyLines' | 'nowIndicator', text: string) => (
    <Label className="font-normal">
      <Switch checked={appearance[key]} onCheckedChange={(on) => onAppearance({ [key]: on })} />
      {text}
    </Label>
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Configurações')}</DialogTitle>
          <DialogDescription>
            {!readOnly && tr('A aparência e o salvamento automático ficam guardados neste navegador. Os feriados ficam no arquivo do projeto.')}
          </DialogDescription>
        </DialogHeader>

        {/* first and never translated, so anyone can find it */}
        <Choice id="language" label="Idioma / Language / 言語 / 语言" value={language} options={LANGUAGES} onChange={onLanguage} />

        <Section title={tr('Aparência')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice id="theme" label={tr('Tema')} value={theme} options={THEMES} onChange={onTheme} />
            <Choice id="day-width" label={tr('Largura dos dias')} value={appearance.dayWidth} options={DAY_WIDTHS} onChange={(dayWidth) => onAppearance({ dayWidth })} />
          </div>
          <Choice id="bar-label" label={tr('Nome da tarefa na barra')} value={appearance.barLabel} options={BAR_LABELS} onChange={(barLabel) => onAppearance({ barLabel })} />
          {toggle('compactRows', tr('Linhas compactas (mais tarefas na tela)'))}
          {toggle('dependencyLines', tr('Mostrar as setas de ligação entre tarefas'))}
          {toggle('nowIndicator', tr('Mostrar a linha do dia de hoje'))}
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{tr('Colunas da lista')}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {columns.map((c) => (
                <Label key={c.id} className="font-normal">
                  <Checkbox
                    checked={!appearance.hiddenColumns.includes(c.id)}
                    onCheckedChange={(on) =>
                      onAppearance({ hiddenColumns: on ? appearance.hiddenColumns.filter((id) => id !== c.id) : [...appearance.hiddenColumns, c.id] })
                    }
                  />
                  {tr(c.title)}
                </Label>
              ))}
            </div>
          </fieldset>
        </Section>

        {!readOnly && (
        <>
        <Section title={tr('Salvamento automático')}>
          <Choice
            id="autosave"
            label={tr('Salvar automaticamente a cada')}
            value={String(autosaveSeconds) as `${keyof typeof INTERVALS}`}
            options={INTERVALS}
            onChange={(v) => onAutosaveSeconds(Number(v))}
          />
        </Section>

        <Section title={tr('Feriados')}>
          <p className="text-muted-foreground text-sm">
            {tr('Dias sem trabalho neste projeto. Sábados e domingos nunca contam como dia útil.')}{' '}
            {tr('A folga de uma pessoa só é pulada nas tarefas atribuídas a ela.')}{' '}
            {tr('Para vários dias seguidos (férias, licença), preencha também “Até”.')}
          </p>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const person = who === 'all' ? undefined : who.slice(2)
              const rest = holidays.filter((h) => h.date !== date || h.person !== person)
              onHolidays([...rest, { date, name: name.trim(), person, until: until > date ? until : undefined }].sort((a, b) => a.date.localeCompare(b.date)))
              setDate('')
              setUntil('')
              setName('')
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="holiday-date">{tr('Data')}</Label>
              <Input id="holiday-date" type="date" max="2200-12-31" min="1900-01-01" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="holiday-until">{tr('Até (opcional)')}</Label>
              <Input id="holiday-until" type="date" max="2200-12-31" min={date || undefined} value={until} onChange={(e) => setUntil(e.target.value)} />
            </div>
            <div className="grid min-w-0 flex-1 gap-2">
              <Label htmlFor="holiday-name">{tr('Nome')}</Label>
              <Input id="holiday-name" placeholder={tr('Ex.: Natal')} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {people.length > 0 && (
              <Choice
                id="holiday-person"
                label={tr('Para quem')}
                value={who}
                options={{ all: tr('Todos'), ...Object.fromEntries(people.map((p) => [`p:${p}`, p])) }}
                onChange={setWho}
              />
            )}
            <Button type="submit">{tr('Adicionar')}</Button>
          </form>
          {holidays.length > 0 && (
            <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
              {holidays.map((h, i) => (
                <li key={`${h.date} ${h.person ?? ''}`} className="flex items-center gap-3 py-1 ps-3 pe-1 text-sm">
                  <span className="tabular-nums">{formatDate(h.date)}{h.until && ` – ${formatDate(h.until)}`}</span>
                  <span className="text-muted-foreground min-w-0 flex-1 truncate">{h.name}</span>
                  {h.person && <span className="bg-muted max-w-32 truncate rounded px-1.5 py-0.5 text-xs">{h.person}</span>}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={tr('Remover feriado {date}', { date: formatDate(h.date) })}
                    onClick={() => onHolidays(holidays.filter((_, n) => n !== i))}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Section>
        </>
        )}

        <div className="border-t pt-4">
          <Button variant="outline" onClick={onReset}>
            {tr('Restaurar aparência e salvamento padrão')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
