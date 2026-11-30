import { type ItemDef, itemById, slotLabel } from '../../../shared/avatar.js'
import { ItemLines, qualityRing } from './CharacterSheet.js'
import { ItemIcon } from './ItemIcon.js'
import { Tip } from './Tip.js'
import type { Equipment } from './useEquipment.js'

export function stowed(equipment: Pick<Equipment, 'items'>): ItemDef[] {
  return (equipment.items ?? [])
    .filter((owned) => !owned.equipped)
    .map((owned) => itemById(owned.id))
    .filter((item): item is ItemDef => item != null)
}

export function Inventory({ equipment }: { equipment: Equipment }) {
  const bag = stowed(equipment)

  return (
    <section aria-label="Inventar" className="grid min-h-0 content-start gap-2">
      <div className="panel-head">Inventar</div>
      {!equipment.items ? (
        <p className="m-0 text-[12px] text-muted">{equipment.error ? `Inventar: ${equipment.error}` : 'Inventar wird geladen …'}</p>
      ) : bag.length === 0 ? (
        <p className="m-0 text-[12px] text-muted">Alles, was du besitzt, trägst du gerade.</p>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
          {bag.map((item) => (
            <li key={item.id}>
              <Tip
                side="above"
                content={<ItemLines item={item} note={`${slotLabel(item.slot)} · Klicken zum Anlegen`} />}
              >
                {(describedBy) => (
                  <button
                    type="button"
                    disabled={equipment.busy}
                    onClick={() => void equipment.change(item.id, true)}
                    aria-label={`${item.name} anlegen`}
                    aria-describedby={describedBy}
                    className="metal-button size-[54px] p-0.5 disabled:opacity-50"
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
    </section>
  )
}
