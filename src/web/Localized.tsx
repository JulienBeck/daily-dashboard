import type { ReactNode } from 'react'
import { ChooseLangContext, LangContext, useLangChoice } from './i18n.js'
import { StringsContext, stringsFor } from './questlog/strings.js'

export function Localized({ children }: { children: ReactNode }) {
  const [lang, choose] = useLangChoice()
  return (
    <LangContext value={lang}>
      <ChooseLangContext value={choose}>
        <StringsContext value={stringsFor(lang)}>{children}</StringsContext>
      </ChooseLangContext>
    </LangContext>
  )
}
