import { useState } from 'react'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Holiday } from '@/lib/schedule'

const INTERVALS = [
  [10, '10 segundos'],
  [30, '30 segundos'],
  [60, '1 minuto'],
  [300, '5 minutos'],
] as const

interface Props {
  autosaveSeconds: number
  onAutosaveSeconds: (seconds: number) => void
  holidays: Holiday[]
  onHolidays: (holidays: Holiday[]) => void
  onClose: () => void
}

const formatDate = (iso: string) => iso.split('-').reverse().join('/')

export function SettingsDialog({ autosaveSeconds, onAutosaveSeconds, holidays, onHolidays, onClose }: Props) {
  const [date, setDate] = useState('')
  const [name, setName] = useState('')

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Configurações</DialogTitle>
          <DialogDescription>Sábados e domingos nunca contam como dia útil.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="autosave">Salvar automaticamente a cada</Label>
          <Select value={String(autosaveSeconds)} onValueChange={(v) => onAutosaveSeconds(Number(v))}>
            <SelectTrigger id="autosave" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INTERVALS.map(([seconds, text]) => (
                <SelectItem key={seconds} value={String(seconds)}>
                  {text}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <h3 className="text-sm font-medium">Feriados</h3>
          <p className="text-muted-foreground text-sm">
            Dias sem trabalho neste projeto. Ficam gravados no arquivo do projeto.
          </p>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const rest = holidays.filter((h) => h.date !== date)
              onHolidays([...rest, { date, name: name.trim() }].sort((a, b) => a.date.localeCompare(b.date)))
              setDate('')
              setName('')
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor="holiday-date">Data</Label>
              <Input id="holiday-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="grid flex-1 gap-2">
              <Label htmlFor="holiday-name">Nome</Label>
              <Input id="holiday-name" placeholder="Ex.: Natal" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <Button type="submit">Adicionar</Button>
          </form>
          {holidays.length > 0 && (
            <ul className="max-h-48 divide-y overflow-y-auto rounded-md border">
              {holidays.map((h) => (
                <li key={h.date} className="flex items-center gap-3 py-1 ps-3 pe-1 text-sm">
                  <span className="tabular-nums">{formatDate(h.date)}</span>
                  <span className="text-muted-foreground flex-1 truncate">{h.name}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remover feriado ${formatDate(h.date)}`}
                    onClick={() => onHolidays(holidays.filter((o) => o.date !== h.date))}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
