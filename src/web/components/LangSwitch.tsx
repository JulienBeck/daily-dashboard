import { LANGS, useChooseLang, useLang, useText } from '../i18n.js'

const TEXT = {
  de: { group: 'Sprache', name: { de: 'Deutsch', en: 'Englisch' } },
  en: { group: 'Language', name: { de: 'German', en: 'English' } },
}

export function LangSwitch() {
  const t = useText(TEXT)
  const current = useLang()
  const choose = useChooseLang()
  return (
    <div role="group" aria-label={t.group} className="flex justify-center gap-0.5 text-[10px] tracking-[0.08em] uppercase">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          aria-pressed={current === lang}
          title={t.name[lang]}
          onClick={() => choose(lang)}
          className="rounded px-1.5 py-0.5 text-muted hover:bg-white/10 aria-pressed:bg-white/10 aria-pressed:text-ink"
        >
          {lang}
        </button>
      ))}
    </div>
  )
}
