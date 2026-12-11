import { createContext, useCallback, useContext, useEffect } from 'react'
import { choosePref, STORED, usePref } from './prefs.js'

export type Lang = 'de' | 'en'

export const LANGS: readonly Lang[] = ['de', 'en']

export const LOCALE: Record<Lang, string> = { de: 'de-DE', en: 'en-GB' }

export const STORED_LANG = STORED.lang

export function isLang(value: unknown): value is Lang {
  return value === 'de' || value === 'en'
}

export function pickLang(search: string, browser: string | undefined, stored?: string | null): Lang {
  const asked = new URLSearchParams(search).get('lang')
  if (isLang(asked)) return asked
  if (isLang(stored)) return stored
  return (browser ?? '').toLowerCase().startsWith('de') ? 'de' : 'en'
}

export function useLangChoice(): [Lang, (lang: Lang) => void] {
  const lang = pickLang(window.location.search, navigator.language, usePref('lang'))

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const choose = useCallback((next: Lang) => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next)
      window.history.replaceState(window.history.state, '', url)
    }
    choosePref('lang', next)
  }, [])

  return [lang, choose]
}

export const LangContext = createContext<Lang>('de')

export const ChooseLangContext = createContext<(lang: Lang) => void>(() => undefined)

export const useChooseLang = () => useContext(ChooseLangContext)

export const useLang = () => useContext(LangContext)

export const useLocale = () => LOCALE[useLang()]

export function useText<T>(text: Record<Lang, T>): T {
  return text[useLang()]
}

const formatters = new Map<string, Intl.DateTimeFormat>()

export function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options)
    formatters.set(key, formatter)
  }
  return formatter
}
