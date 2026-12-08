import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type Lang = 'de' | 'en'

export const LANGS: readonly Lang[] = ['de', 'en']

export const LOCALE: Record<Lang, string> = { de: 'de-DE', en: 'en-GB' }

export const STORED_LANG = 'dashboard-lang'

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
  const [lang, setLang] = useState<Lang>(() =>
    pickLang(window.location.search, navigator.language, localStorage.getItem(STORED_LANG)),
  )

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const choose = useCallback((next: Lang) => {
    localStorage.setItem(STORED_LANG, next)
    const url = new URL(window.location.href)
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next)
      window.history.replaceState(window.history.state, '', url)
    }
    setLang(next)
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
