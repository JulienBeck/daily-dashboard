import { type ItemDef, itemById, slotLabel } from '../../../shared/avatar.js'
import type { Coins } from '../../../shared/questlog/types.js'
import { Purse } from '../Purse.js'
import { useText } from '../../i18n.js'
import { COLUMNS, GRID, ITEM_TEXT, ItemLines, qualityRing } from './CharacterSheet.js'
import { ItemIcon } from './ItemIcon.js'
import { Tip } from './Tip.js'
import type { Equipment } from './useEquipment.js'

/** An empty bag still shows three rows, so it reads as a bag. */
export const BAG = COLUMNS * 3

export function stowed(equipment: Pick<Equipment, 'items'>): ItemDef[] {
  return (equipment.items ?? [])
    .filter((owned) => !owned.equipped)
    .map((owned) => itemById(owned.id))
    .filter((item): item is ItemDef => item != null)
}

export const slotsFor = (count: number) => Math.max(BAG, Math.ceil(count / COLUMNS) * COLUMNS)

const TEXT = {
  de: { inventory: 'Inventar', used: 'Belegte Plätze', failed: (error: string) => `Inventar: ${error}`, loading: 'Inventar wird geladen …', purse: 'Geldbeutel' },
  en: { inventory: 'Inventory', used: 'Slots in use', failed: (error: string) => `Inventory: ${error}`, loading: 'Loading inventory …', purse: 'Purse' },
}

const WELL = 'aspect-square rounded-[3px] border border-black/70 bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.85)]'

export function Inventory({ equipment, coins }: { equipment: Equipment; coins: Coins | null }) {
  const t = useText(TEXT)
  const itemText = useText(ITEM_TEXT)
  const bag = stowed(equipment)
  const slots = slotsFor(bag.length)

  return (
    <section aria-label={t.inventory} className="grid gap-2">
      <div className="flex items-baseline justify-between border-b border-white/10 pb-1">
        <span className="text-[11px] tracking-[0.12em] text-muted uppercase">{t.inventory}</span>
        <span className="num text-[11px] text-muted" title={t.used}>
          {bag.length} / {slots}
        </span>
      </div>

      {!equipment.items ? (
        <p className="m-0 text-[12px] text-muted">{equipment.error ? t.failed(equipment.error) : t.loading}</p>
      ) : (
        <ul className="m-0 grid list-none gap-1 p-0" style={GRID}>
          {bag.map((item) => (
            <li key={item.id} className="aspect-square">
              <Tip side="above" content={<ItemLines item={item} note={`${slotLabel(item.slot)} · ${itemText.clickToEquip}`} />}>
                {(describedBy) => (
                  <button
                    type="button"
                    disabled={equipment.busy}
                    onClick={() => void equipment.change(item.id, true)}
                    aria-label={itemText.equip(item.name)}
                    aria-describedby={describedBy}
                    className="metal-button aspect-square w-full p-0.5 disabled:opacity-50"
                    style={qualityRing(item)}
                  >
                    <ItemIcon item={item} />
                  </button>
                )}
              </Tip>
            </li>
          ))}
          {Array.from({ length: slots - bag.length }, (_, index) => (
            <li key={`empty-${index}`} data-empty-slot aria-hidden="true" className={WELL} />
          ))}
        </ul>
      )}

      {coins ? (
        <div className="flex justify-end">
          <span
            aria-label={t.purse}
            className="rounded-[3px] border border-black/70 bg-black/45 px-2 py-0.5 text-[12px] text-ink shadow-[inset_0_1px_3px_rgba(0,0,0,0.8)]"
          >
            <Purse coins={coins} small />
          </span>
        </div>
      ) : null}
    </section>
  )
}
