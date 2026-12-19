import { en } from './locales/en'
import { es } from './locales/es'
import { ja } from './locales/ja'
import { zh } from './locales/zh'

/** Each language under its own name, so its speakers find it whatever the interface is showing. */
export const LANGUAGES = { 'pt-BR': 'Português (Brasil)', en: 'English', es: 'Español', ja: '日本語', zh: '中文' }
export type Language = keyof typeof LANGUAGES

// The Portuguese text is the key; a language without an entry falls back to it.
export const DICTIONARIES: Record<Language, Record<string, string>> = { 'pt-BR': {}, en, es, ja, zh }

const KEY = 'kp:lang'
const isLanguage = (v: unknown): v is Language => typeof v === 'string' && v in LANGUAGES

function initial(): Language {
  if (typeof localStorage === 'undefined') return 'pt-BR' // tests
  const stored = localStorage.getItem(KEY)
  if (isLanguage(stored)) return stored
  // a report file opens in the language it was exported in
  const report = document.getElementById('kp-report')?.dataset.lang
  if (isLanguage(report)) return report
  const code = navigator.language.slice(0, 2)
  return code === 'pt' ? 'pt-BR' : isLanguage(code) ? code : 'en'
}

let current = initial()

export const getLanguage = () => current
export function setLanguage(language: Language) {
  current = language
  localStorage.setItem(KEY, language)
  applyToPage()
}

/** Translates a Portuguese text; `{name}` placeholders are filled from `values`. */
export function tr(text: string, values?: Record<string, string | number>): string {
  let out = DICTIONARIES[current][text] ?? text
  for (const [k, v] of Object.entries(values ?? {})) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

function applyToPage() {
  document.documentElement.lang = current
  // a report file keeps its own title, the project's name
  if (!document.getElementById('kp-report')) document.title = tr('Komuro Project — Gantt gratuito no navegador')
}
if (typeof document !== 'undefined') applyToPage()
