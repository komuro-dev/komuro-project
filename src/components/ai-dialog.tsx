import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { AI_PROMPTS } from '@/lib/ai-prompt'
import { getLanguage, tr } from '@/lib/i18n'
import { parseBook, type Book } from '@/lib/storage'

interface Props {
  /** How many tasks the import would replace. */
  replaces: number
  onImport: (book: Book) => void
  onClose: () => void
}

/** Nothing here talks to an AI: the person copies fixed text out and brings a file back in. */
export function AiDialog({ replaces, onImport, onClose }: Props) {
  const prompt = AI_PROMPTS[getLanguage()]
  const text = useRef<HTMLTextAreaElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [file, setFile] = useState<File>()
  const [error, setError] = useState('')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
    } catch {
      text.current?.select() // clipboard blocked: leave the text selected to copy by hand
    }
  }

  const load = async () => {
    if (!file) return
    let book: Book
    try {
      book = parseBook(await file.text())
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Algo deu errado.'))
      return
    }
    setError('')
    if (replaces && !confirm(tr('Importar substitui tudo o que está aberto ({n} tarefas e grupos, em todos os projetos) pelo arquivo escolhido. Continuar?', { n: replaces }))) return
    onImport(book)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr('Usar com IA')}</DialogTitle>
          <DialogDescription>
            {tr('Copie o prompt abaixo e cole no ChatGPT, no Claude ou no Gemini, junto com o arquivo .json do seu projeto. Depois traga aqui o .json que a IA devolver.')}
          </DialogDescription>
        </DialogHeader>

        <textarea
          ref={text}
          readOnly
          value={prompt}
          rows={10}
          aria-label={tr('Prompt para a IA')}
          className="bg-muted/40 w-full min-w-0 resize-y rounded-md border p-3 font-mono text-xs"
        />
        <div className="flex items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {tr('Copiar')}
          </Button>
          <span role="status" className="text-muted-foreground text-sm">
            {copied && tr('Copiado')}
          </span>
        </div>

        <div className="text-muted-foreground space-y-1 text-sm">
          <p>{tr('O projeto não vai junto com o prompt: anexe no chat o arquivo .json que você salvou com “Salvar”.')}</p>
          <p>{tr('Não envie para a IA arquivos de origem desconhecida.')}</p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="ai-file">{tr('Arquivo devolvido pela IA')}</Label>
          <div className="flex min-w-0 items-center gap-3">
            <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
              {tr('Escolher arquivo .json')}
            </Button>
            <span className="text-muted-foreground min-w-0 truncate text-sm">{file ? file.name : tr('Nenhum arquivo escolhido')}</span>
          </div>
          <input
            ref={input}
            id="ai-file"
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              setFile(e.target.files?.[0])
              setError('')
              e.target.value = '' // so picking the same (corrected) file again fires onChange
            }}
          />
        </div>

        {error && (
          <p role="alert" className="border-destructive/50 text-destructive rounded-md border p-3 text-sm">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancelar')}
          </Button>
          <Button disabled={!file} onClick={load}>
            {tr('Importar')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
