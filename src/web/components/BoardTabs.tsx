import type { BoardTab } from '../../shared/settings.js'
import { useText } from '../i18n.js'

const TEXT = {
  de: { label: 'Team wechseln' },
  en: { label: 'Switch team' },
}

export function BoardTabs({
  tabs,
  active,
  onPick,
}: {
  tabs: readonly BoardTab[]
  active: number | null
  onPick: (id: number) => void
}) {
  const t = useText(TEXT)
  if (tabs.length < 2) return null
  return (
    <nav role="tablist" aria-label={t.label} className="-mb-3 flex shrink-0 items-end gap-1 px-3">
      {tabs.map((tab) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => {
              if (!selected) onPick(tab.id)
            }}
            className={`rounded-t-lg border border-b-0 px-4 text-[12px] tracking-[0.06em] uppercase transition-colors ${
              selected
                ? 'border-rule border-t-2 border-t-accent bg-surface py-1.5 font-semibold text-ink'
                : 'border-transparent bg-black/30 py-1 text-muted hover:bg-black/40 hover:text-ink-2'
            }`}
          >
            {tab.name}
          </button>
        )
      })}
    </nav>
  )
}
