import type { ReactNode } from 'react'
import { type Lang, LangContext } from './i18n.js'
import { StringsContext, stringsFor } from './questlog/strings.js'

export const inLang = (lang: Lang, ui: ReactNode) => (
  <LangContext value={lang}>
    <StringsContext value={stringsFor(lang)}>{ui}</StringsContext>
  </LangContext>
)
