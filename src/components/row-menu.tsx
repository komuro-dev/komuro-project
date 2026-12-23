import { PlusIcon, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { ColorPicker, ColorPickerContent, ColorPickerSwatch, ColorPickerSwatches, ColorPickerTrigger } from '@/components/reui/color-picker'
import { Button } from '@/components/ui/button'
import { ContextMenuItem, ContextMenuSeparator, ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger } from '@/components/ui/context-menu'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tr } from '@/lib/i18n'
import { DEFAULT_COLOR } from '@/lib/schedule'

// a function, so the names follow the language in use when it is drawn
export const taskColors = () => [
  { value: DEFAULT_COLOR, label: tr('Azul') },
  { value: '#22c55e', label: tr('Verde') },
  { value: '#f59e0b', label: tr('Laranja') },
  { value: '#ef4444', label: tr('Vermelho') },
  { value: '#8b5cf6', label: tr('Roxo') },
]

/** The five usual colors, and a button that opens the full picker for any other. */
export function ColorChoice({ value, onChange, labelledBy }: { value: string; onChange: (color: string) => void; labelledBy?: string }) {
  const colors = taskColors()
  const custom = !colors.some((c) => c.value === value.toLowerCase())
  return (
    <ColorPicker
      value={value}
      format="hex"
      // the file keeps colors as #rrggbb; anything else the picker could hand over is ignored
      onValueChange={(v) => v && /^#[0-9a-f]{6}$/i.test(v) && onChange(v.toLowerCase())}
      i18n={{
        labels: {
          panelLabel: tr('Escolher cor'), area: tr('Cor'), hue: tr('Matiz'), format: tr('Formato da cor'),
          eyeDropper: tr('Pegar uma cor da tela'), copy: tr('Copiar cor'), copied: tr('Copiado'), swatches: tr('Cores'),
        },
      }}
    >
      <div className="flex items-center gap-2">
        <ColorPickerSwatches colors={colors} shape="circle" aria-labelledby={labelledBy} className="flex gap-1.5" />
        <ColorPickerTrigger size="icon-sm" aria-label={tr('Outra cor…')} title={tr('Outra cor…')}>
          {custom ? <ColorPickerSwatch shape="circle" /> : <PlusIcon aria-hidden />}
        </ColorPickerTrigger>
        <ColorPickerContent align="end" />
      </div>
    </ColorPicker>
  )
}

/** One line of a menu; the same list is drawn as a right-click menu and as the selection's dropdown. */
export type Entry =
  | 'separator'
  | { label: string; icon?: LucideIcon; swatch?: string; danger?: boolean; disabled?: boolean; shortcut?: string; onSelect?: () => void; items?: Entry[] }

const KITS = {
  context: { Shortcut: ContextMenuShortcut, Item: ContextMenuItem, Separator: ContextMenuSeparator, Sub: ContextMenuSub, SubTrigger: ContextMenuSubTrigger, SubContent: ContextMenuSubContent },
  dropdown: { Shortcut: DropdownMenuShortcut, Item: DropdownMenuItem, Separator: DropdownMenuSeparator, Sub: DropdownMenuSub, SubTrigger: DropdownMenuSubTrigger, SubContent: DropdownMenuSubContent },
}

export function MenuEntries({ entries, kind }: { entries: Entry[]; kind: keyof typeof KITS }): ReactNode {
  const { Item, Separator, Sub, SubTrigger, SubContent, Shortcut } = KITS[kind]
  return entries.map((e, i) => {
    if (e === 'separator') return <Separator key={i} />
    const face = (
      <>
        {e.icon && <e.icon aria-hidden />}
        {e.swatch && <span aria-hidden className="size-3.5 shrink-0 rounded-full border" style={{ backgroundColor: e.swatch }} />}
        <span className="truncate">{e.label}</span>
      </>
    )
    if (e.items)
      return (
        <Sub key={i}>
          <SubTrigger>{face}</SubTrigger>
          <SubContent className="max-h-80 max-w-72 overflow-y-auto">
            <MenuEntries entries={e.items} kind={kind} />
          </SubContent>
        </Sub>
      )
    return (
      <Item key={i} variant={e.danger ? 'destructive' : 'default'} disabled={e.disabled} onSelect={e.onSelect}>
        {face}
        {e.shortcut && <Shortcut>{e.shortcut}</Shortcut>}
      </Item>
    )
  })
}

/** Any color, for the rows chosen in a menu. */
export function ColorDialog({ count, initial, onApply, onClose }: { count: number; initial: string; onApply: (color: string) => void; onClose: () => void }) {
  const [color, setColor] = useState(initial)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle id="color-dialog-title">{tr('Cor')}</DialogTitle>
          <DialogDescription>{count === 1 ? tr('A cor da barra desta tarefa.') : tr('A cor das barras das {n} tarefas selecionadas.', { n: count })}</DialogDescription>
        </DialogHeader>
        <ColorChoice value={color} onChange={setColor} labelledBy="color-dialog-title" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tr('Cancelar')}</Button>
          <Button onClick={() => onApply(color)}>{tr('Aplicar')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** How many working days to move the start of the rows chosen in a menu. */
export function ShiftDialog({ count, onApply, onClose }: { count: number; onApply: (days: number) => void; onClose: () => void }) {
  const [days, setDays] = useState('1')
  const n = Math.round(Number(days))
  const valid = Number.isFinite(n) && n !== 0 && Math.abs(n) <= 1000
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) onApply(n)
          }}
        >
          <DialogHeader>
            <DialogTitle>{tr('Deslocar datas')}</DialogTitle>
            <DialogDescription>
              {count === 1
                ? tr('Move o início desta tarefa em dias úteis. Use um número negativo para antecipar.')
                : tr('Move o início das {n} tarefas selecionadas em dias úteis. Use um número negativo para antecipar.', { n: count })}{' '}
              {tr('Uma tarefa que começa depois de outra continua presa a ela.')}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="shift-days">{tr('Dias úteis')}</Label>
            <Input id="shift-days" type="number" min={-1000} max={1000} step={1} required autoFocus value={days} onChange={(e) => setDays(e.target.value)} className="w-28" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{tr('Cancelar')}</Button>
            <Button type="submit" disabled={!valid}>{tr('Aplicar')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
