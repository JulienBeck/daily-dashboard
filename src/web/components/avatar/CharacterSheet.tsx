import { useEffect, useRef, useState } from 'react'
import {
  type Body,
  type ItemDef,
  itemById,
  ITEMS,
  type OwnedItem,
  QUALITY,
  type Slot,
  SLOTS,
  slotLabel,
  worn,
} from '../../../shared/avatar.js'
import { getEquipment, setEquipped } from '../../api.js'
import { ItemIcon } from './ItemIcon.js'
import { Stage } from './Stage.js'
import { type Side, Tip } from './Tip.js'

type Column = (typeof SLOTS)[number]['column']

const FLYOUT: Record<Column, string> = {
  left: 'left-full top-0 ml-2',
  right: 'right-full top-0 mr-2',
  bottom: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
}

const SLOT_TIP: Record<Column, Side> = { left: 'right', right: 'left', bottom: 'above' }
const CHOICE_TIP: Record<Column, Side> = { left: 'below', right: 'below', bottom: 'above' }

const ghost = (slot: Slot) => ITEMS.find((item) => item.slot === slot)

const qualityRing = (item: ItemDef) => ({
  boxShadow: `inset 0 0 0 2px ${QUALITY[item.quality].colour}, 0 2px 4px rgba(0,0,0,0.8)`,
})

function ItemLines({ item, note }: { item: ItemDef; note?: string }) {
  return (
    <>
      <span className="text-[13px] font-semibold" style={{ color: QUALITY[item.quality].colour }}>
        {item.name}
      </span>
      <span className="text-[11px] text-ink-2">{QUALITY[item.quality].label}</span>
      {note ? <span className="text-[10px] text-muted">{note}</span> : null}
    </>
  )
}

const SlotCaption = ({ slot, last = false }: { slot: Slot; last?: boolean }) => (
  <span className={`text-[10px] tracking-[0.09em] text-muted uppercase ${last ? 'order-last' : ''}`}>
    {slotLabel(slot)}
  </span>
)

function Choices({
  slot,
  column,
  choices,
  busy,
  onChange,
}: {
  slot: Slot
  column: Column
  choices: { owned: OwnedItem; item: ItemDef }[]
  busy: boolean
  onChange: (id: string, equipped: boolean) => void
}) {
  return (
    <div
      role="region"
      aria-label={slotLabel(slot)}
      className={`panel absolute z-20 grid w-max gap-1.5 px-2 py-1.5 ${FLYOUT[column]}`}
    >
      <SlotCaption slot={slot} last={CHOICE_TIP[column] === 'above'} />
      {choices.length === 0 ? (
        <p className="m-0 text-[12px] text-muted">Nichts für diesen Platz im Gepäck.</p>
      ) : (
        <ul className="m-0 flex list-none gap-1.5 p-0">
          {choices.map(({ owned, item }) => (
            <li key={item.id}>
              <Tip
                side={CHOICE_TIP[column]}
                content={
                  <ItemLines
                    item={item}
                    note={owned.equipped ? 'Angelegt · Klicken zum Ablegen' : 'Klicken zum Anlegen'}
                  />
                }
              >
                {(describedBy) => (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onChange(item.id, !owned.equipped)}
                    aria-pressed={owned.equipped}
                    aria-label={`${item.name} ${owned.equipped ? 'ablegen' : 'anlegen'}`}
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
  column,
  item,
  selected,
  onSelect,
}: {
  slot: Slot
  column: Column
  item?: ItemDef
  selected: boolean
  onSelect: () => void
}) {
  return (
    <Tip
      side={SLOT_TIP[column]}
      hidden={selected}
      content={
        <>
          <SlotCaption slot={slot} />
          {item ? <ItemLines item={item} /> : <span className="text-[12px] text-muted">leer</span>}
        </>
      }
    >
      {(describedBy) => (
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          aria-label={`${slotLabel(slot)}: ${item?.name ?? 'leer'}`}
          aria-describedby={describedBy}
          className="metal-button size-[54px] p-0.5 aria-pressed:outline-2 aria-pressed:outline-offset-1 aria-pressed:outline-accent"
          style={item ? qualityRing(item) : undefined}
        >
          <ItemIcon item={item ?? ghost(slot)} faded={!item} />
        </button>
      )}
    </Tip>
  )
}

export function CharacterSheet({ name }: { name: string }) {
  const [items, setItems] = useState<OwnedItem[] | null>(null)
  const [body, setBodyState] = useState<Body>('male')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Slot | null>(null)
  const [busy, setBusy] = useState(false)
  const open = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let live = true
    getEquipment()
      .then((payload) => {
        if (!live) return
        setItems(payload.items)
        setBodyState(payload.body)
      })
      .catch((reason: unknown) => live && setError(reason instanceof Error ? reason.message : String(reason)))
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!selected) return
    const outside = (event: PointerEvent) => {
      if (!open.current?.contains(event.target as Node)) setSelected(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setSelected(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [selected])

  const wearing = worn(items ?? [])
  const choicesFor = (slot: Slot) =>
    (items ?? [])
      .map((owned) => ({ owned, item: itemById(owned.id) }))
      .filter((entry): entry is { owned: OwnedItem; item: ItemDef } => entry.item?.slot === slot)

  const change = async (id: string, equipped: boolean) => {
    setBusy(true)
    setError(null)
    try {
      const payload = await setEquipped(id, equipped)
      setItems(payload.items)
      setBodyState(payload.body)
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }

  const column = (side: Column) =>
    SLOTS.filter((entry) => entry.column === side).map(({ slot }) => (
      <div key={slot} ref={selected === slot ? open : undefined} className="relative">
        <SlotButton
          slot={slot}
          column={side}
          item={wearing[slot]}
          selected={selected === slot}
          onSelect={() => setSelected((current) => (current === slot ? null : slot))}
        />
        {selected === slot && items ? (
          <Choices
            slot={slot}
            column={side}
            choices={choicesFor(slot)}
            busy={busy}
            onChange={(id, equipped) => void change(id, equipped)}
          />
        ) : null}
      </div>
    ))

  return (
    <section aria-label="Ausrüstung" className="grid min-h-0 content-start gap-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <div className="z-10 grid gap-2.5">{column('left')}</div>
        <div className="relative h-[max(340px,calc(90vh-7.5rem))] min-w-0">
          <Stage body={body} worn={wearing} title={`Spielfigur von ${name}`} />
          {error ? (
            <p className="absolute inset-x-0 bottom-0 m-0 text-center text-[12px] text-serious">Ausrüstung: {error}</p>
          ) : null}
          {!items && !error ? (
            <p className="absolute inset-x-0 bottom-0 m-0 text-center text-[12px] text-muted">Ausrüstung wird geladen …</p>
          ) : null}
        </div>
        <div className="z-10 grid gap-2.5">{column('right')}</div>
      </div>
      <div className="z-10 flex justify-center gap-2.5">{column('bottom')}</div>
    </section>
  )
}
