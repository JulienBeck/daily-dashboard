import { useEffect, useState } from 'react'
import { type ItemDef, itemById, ITEMS, type OwnedItem, QUALITY, type Slot, SLOTS, slotLabel, worn } from '../../../shared/avatar.js'
import { STATS } from '../../../shared/stats.js'
import { useText } from '../../i18n.js'
import { ItemIcon } from './ItemIcon.js'
import { Tip } from './Tip.js'
import type { Equipment } from './useEquipment.js'

/** Slots and bag share one grid, one column per slot, so the slots stand right above the bag's columns. */
export const COLUMNS = 8
export const GRID = { gridTemplateColumns: `repeat(${COLUMNS}, minmax(0, 1fr))` }

export const ITEM_TEXT = {
  de: {
    equipment: 'Ausrüstung',
    nothing: 'Nichts für diesen Platz im Gepäck.',
    equipped: 'Angelegt · Klicken zum Ablegen',
    clickToEquip: 'Klicken zum Anlegen',
    equip: (item: string) => `${item} anlegen`,
    unequip: (item: string) => `${item} ablegen`,
    empty: 'leer',
    failed: (error: string) => `Ausrüstung: ${error}`,
    loading: 'Ausrüstung wird geladen …',
  },
  en: {
    equipment: 'Equipment',
    nothing: 'Nothing for this slot in your bags.',
    equipped: 'Equipped · Click to unequip',
    clickToEquip: 'Click to equip',
    equip: (item: string) => `Equip ${item}`,
    unequip: (item: string) => `Unequip ${item}`,
    empty: 'empty',
    failed: (error: string) => `Equipment: ${error}`,
    loading: 'Loading equipment …',
  },
}

const ghost = (slot: Slot) => ITEMS.find((item) => item.slot === slot)

export const qualityRing = (item: ItemDef) => ({
  boxShadow: `inset 0 0 0 2px ${QUALITY[item.quality].colour}, 0 2px 4px rgba(0,0,0,0.8)`,
})

const bonusesOf = (item: ItemDef) =>
  STATS.flatMap(({ stat, label }) => {
    const amount = item.bonus?.[stat]
    return amount ? [{ stat, label, amount }] : []
  })

export function ItemLines({ item, note }: { item: ItemDef; note?: string }) {
  return (
    <>
      <span className="text-[13px] font-semibold" style={{ color: QUALITY[item.quality].colour }}>
        {item.name}
      </span>
      <span className="text-[11px] text-ink-2">{QUALITY[item.quality].label}</span>
      {bonusesOf(item).map(({ stat, label, amount }) => (
        <span key={stat} className="text-[11px]" style={{ color: QUALITY.uncommon.colour }}>
          +{amount} {label}
        </span>
      ))}
      {note ? <span className="text-[10px] text-muted">{note}</span> : null}
    </>
  )
}

const SlotCaption = ({ slot, last = false }: { slot: Slot; last?: boolean }) => (
  <span className={`text-[10px] tracking-[0.09em] text-muted uppercase ${last ? 'order-last' : ''}`}>
    {slotLabel(slot)}
  </span>
)

/**
 * What the bag holds for a slot, opening upwards above it, so it covers neither
 * the bag below nor the figure. The caption sits under the items, where their
 * tooltips cannot cover it. Slots in the right half open towards the left, so
 * the choice stays inside the card.
 */
function Choices({
  slot,
  end,
  choices,
  busy,
  onChange,
}: {
  slot: Slot
  end: boolean
  choices: { owned: OwnedItem; item: ItemDef }[]
  busy: boolean
  onChange: (id: string, equipped: boolean) => void
}) {
  const t = useText(ITEM_TEXT)
  return (
    <div
      role="region"
      aria-label={slotLabel(slot)}
      className={`panel absolute bottom-full z-20 mb-2 grid w-max gap-1.5 px-2 py-1.5 ${end ? 'right-0' : 'left-0'}`}
    >
      <SlotCaption slot={slot} last />
      {choices.length === 0 ? (
        <p className="m-0 text-[12px] text-muted">{t.nothing}</p>
      ) : (
        <ul className="m-0 flex list-none gap-1.5 p-0">
          {choices.map(({ owned, item }) => (
            <li key={item.id}>
              <Tip
                side="above"
                content={
                  <ItemLines
                    item={item}
                    note={owned.equipped ? t.equipped : t.clickToEquip}
                  />
                }
              >
                {(describedBy) => (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onChange(item.id, !owned.equipped)}
                    aria-pressed={owned.equipped}
                    aria-label={owned.equipped ? t.unequip(item.name) : t.equip(item.name)}
                    aria-describedby={describedBy}
                    className="metal-button size-11 p-0.5 disabled:opacity-50 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
                    style={qualityRing(item)}
                  >
                    <ItemIcon item={item} />
                  </button>
                )}
              </Tip>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SlotButton({
  slot,
  item,
  selected,
  onSelect,
}: {
  slot: Slot
  item?: ItemDef
  selected: boolean
  onSelect: () => void
}) {
  const t = useText(ITEM_TEXT)
  return (
    <Tip
      side="above"
      wide
      hidden={selected}
      content={
        <>
          <SlotCaption slot={slot} />
          {item ? <ItemLines item={item} /> : <span className="text-[12px] text-muted">{t.empty}</span>}
        </>
      }
    >
      {(describedBy) => (
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`${slotLabel(slot)}: ${item?.name ?? t.empty}`}
          aria-describedby={describedBy}
          className="metal-button aspect-square w-full p-0.5 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
          style={item ? qualityRing(item) : undefined}
        >
          <ItemIcon item={item ?? ghost(slot)} faded={!item} />
        </button>
      )}
    </Tip>
  )
}

/** How far the pointer may travel on the figure and still count as a click rather than a turn. */
const CLICK = 4

/**
 * The eight slots in one row beside the figure rather than around it, so nothing
 * stands in front of it, not even up close: armour from head to foot, then both
 * weapons.
 */
export function CharacterSheet({
  equipment,
  onSelect,
}: {
  equipment: Equipment
  /** Hears which slot is open, so the figure can be shown up close; null once it closes. */
  onSelect?: (slot: Slot | null) => void
}) {
  const t = useText(ITEM_TEXT)
  const { items, error, busy, change } = equipment
  const [selected, setSelected] = useState<Slot | null>(null)

  useEffect(() => {
    onSelect?.(selected)
  }, [selected, onSelect])

  useEffect(() => {
    if (!selected) return
    // dragging the figure turns it under the close-up; a plain click on it closes like one elsewhere
    let pressed: { x: number; y: number } | null = null
    const down = (event: PointerEvent) => {
      const target = event.target as Element | null
      // on a slot (or inside its choice) the click decides: the same slot closes, another one
      // takes over at once, so the camera moves straight across instead of backing out first
      if (target?.closest?.('[data-slot]')) return
      if (target?.closest?.('[data-stage]')) pressed = { x: event.clientX, y: event.clientY }
      else setSelected(null)
    }
    const up = (event: PointerEvent) => {
      if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < CLICK) setSelected(null)
      pressed = null
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setSelected(null)
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('pointerup', up)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('keydown', escape, true)
    }
  }, [selected])

  const wearing = worn(items ?? [])
  const choicesFor = (slot: Slot) =>
    (items ?? [])
      .map((owned) => ({ owned, item: itemById(owned.id) }))
      .filter((entry): entry is { owned: OwnedItem; item: ItemDef } => entry.item?.slot === slot)

  return (
    <section aria-label={t.equipment} className="grid gap-2">
      <div className="border-b border-white/10 pb-1">
        <span className="text-[11px] tracking-[0.12em] text-muted uppercase">{t.equipment}</span>
      </div>
      <ul className="m-0 grid list-none gap-1 p-0" style={GRID}>
        {SLOTS.map(({ slot }, index) => (
          <li key={slot} data-slot={slot} className="relative">
            <SlotButton
              slot={slot}
              item={wearing[slot]}
              selected={selected === slot}
              onSelect={() => setSelected((current) => (current === slot ? null : slot))}
            />
            {selected === slot && items ? (
              <Choices
                slot={slot}
                end={index >= COLUMNS / 2}
                choices={choicesFor(slot)}
                busy={busy}
                onChange={(id, equipped) => void change(id, equipped)}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {error ? (
        <p className="m-0 text-[12px] text-serious">{t.failed(error)}</p>
      ) : !items ? (
        <p className="m-0 text-[12px] text-muted">{t.loading}</p>
      ) : null}
    </section>
  )
}
