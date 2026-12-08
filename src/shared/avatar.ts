import type { Stat } from './stats.js'

export type Slot = 'head' | 'shoulders' | 'chest' | 'gloves' | 'legs' | 'boots' | 'mainHand' | 'offHand'

export type Quality = 'common' | 'uncommon' | 'rare' | 'epic'

export type ItemKind =
  | 'hood'
  | 'helm'
  | 'pads'
  | 'pauldrons'
  | 'tunic'
  | 'mail'
  | 'leather'
  | 'gauntlets'
  | 'trousers'
  | 'greaves'
  | 'boots'
  | 'sabatons'
  | 'sword'
  | 'mace'
  | 'shield'
  | 'dagger'

export interface ItemDef {
  id: string
  name: string
  slot: Slot
  quality: Quality
  kind: ItemKind
  primary: string
  secondary: string
  bonus?: Partial<Record<Stat, number>>
}

export interface OwnedItem {
  id: string
  equipped: boolean
}

export type Body = 'male' | 'female'

export const BODIES: readonly { body: Body; label: string }[] = [
  { body: 'male', label: 'Mann' },
  { body: 'female', label: 'Frau' },
]

export const isBody = (value: unknown): value is Body => BODIES.some((entry) => entry.body === value)

export interface EquipmentPayload {
  body: Body
  items: OwnedItem[]
}

/** Every slot from head to foot, then both weapons. */
export const SLOTS: readonly { slot: Slot; label: string }[] = [
  { slot: 'head', label: 'Head' },
  { slot: 'shoulders', label: 'Shoulders' },
  { slot: 'chest', label: 'Chest' },
  { slot: 'gloves', label: 'Hands' },
  { slot: 'legs', label: 'Legs' },
  { slot: 'boots', label: 'Feet' },
  { slot: 'mainHand', label: 'Main Hand' },
  { slot: 'offHand', label: 'Off Hand' },
]

export const QUALITY: Record<Quality, { label: string; colour: string }> = {
  common: { label: 'Common', colour: '#b8b0a0' },
  uncommon: { label: 'Uncommon', colour: '#4fbf4f' },
  rare: { label: 'Rare', colour: '#3d8fe0' },
  epic: { label: 'Epic', colour: '#a857e0' },
}

export const ITEMS: readonly ItemDef[] = [
  { id: 'wool-hood', name: 'Wool Hood', slot: 'head', quality: 'common', kind: 'hood', primary: '#6b4f2e', secondary: '#4a3620' },
  { id: 'iron-helm', name: 'Iron Helm', slot: 'head', quality: 'uncommon', kind: 'helm', primary: '#9aa3ab', secondary: '#c9a24a', bonus: { intellect: 1 } },
  { id: 'leather-pads', name: 'Leather Shoulderpads', slot: 'shoulders', quality: 'common', kind: 'pads', primary: '#7a5230', secondary: '#c9a46a' },
  { id: 'steel-pauldrons', name: 'Steel Pauldrons', slot: 'shoulders', quality: 'uncommon', kind: 'pauldrons', primary: '#a7b0b8', secondary: '#8a2a1e', bonus: { strength: 1 } },
  { id: 'linen-tunic', name: 'Linen Tunic', slot: 'chest', quality: 'common', kind: 'tunic', primary: '#8c7a55', secondary: '#5a3e24' },
  { id: 'chain-mail', name: 'Chain Mail', slot: 'chest', quality: 'uncommon', kind: 'mail', primary: '#8f979e', secondary: '#5a3e24', bonus: { stamina: 1 } },
  { id: 'leather-gloves', name: 'Leather Gloves', slot: 'gloves', quality: 'common', kind: 'leather', primary: '#6e4a2a', secondary: '#c9a46a' },
  { id: 'steel-gauntlets', name: 'Steel Gauntlets', slot: 'gloves', quality: 'uncommon', kind: 'gauntlets', primary: '#a7b0b8', secondary: '#5f676e', bonus: { strength: 1 } },
  { id: 'wool-trousers', name: 'Wool Trousers', slot: 'legs', quality: 'common', kind: 'trousers', primary: '#4f4a3c', secondary: '#6b4f2e' },
  { id: 'iron-greaves', name: 'Iron Greaves', slot: 'legs', quality: 'uncommon', kind: 'greaves', primary: '#a0a9b1', secondary: '#3e3a30', bonus: { stamina: 1 } },
  { id: 'leather-boots', name: 'Leather Boots', slot: 'boots', quality: 'common', kind: 'boots', primary: '#5a3c22', secondary: '#7a5230' },
  { id: 'iron-sabatons', name: 'Iron Sabatons', slot: 'boots', quality: 'uncommon', kind: 'sabatons', primary: '#9aa3ab', secondary: '#5a3c22', bonus: { agility: 1 } },
  { id: 'short-sword', name: 'Short Sword', slot: 'mainHand', quality: 'common', kind: 'sword', primary: '#c3cad0', secondary: '#8a6a34' },
  { id: 'flanged-mace', name: 'Flanged Mace', slot: 'mainHand', quality: 'uncommon', kind: 'mace', primary: '#9aa3ab', secondary: '#5a3c22', bonus: { spirit: 1 } },
  { id: 'wooden-shield', name: 'Wooden Shield', slot: 'offHand', quality: 'common', kind: 'shield', primary: '#7a5230', secondary: '#8f979e' },
  { id: 'parrying-dagger', name: 'Parrying Dagger', slot: 'offHand', quality: 'uncommon', kind: 'dagger', primary: '#c3cad0', secondary: '#c9a24a', bonus: { agility: 1 } },
]

export const STARTER: readonly OwnedItem[] = ITEMS.filter(
  (item) => item.quality === 'common' || item.quality === 'uncommon',
).map((item) => ({ id: item.id, equipped: item.quality === 'common' }))

export const itemById = (id: string): ItemDef | undefined => ITEMS.find((item) => item.id === id)

export const slotLabel = (slot: Slot): string => SLOTS.find((entry) => entry.slot === slot)!.label

export function worn(items: readonly OwnedItem[]): Partial<Record<Slot, ItemDef>> {
  const result: Partial<Record<Slot, ItemDef>> = {}
  for (const owned of items) {
    const item = owned.equipped ? itemById(owned.id) : undefined
    if (item) result[item.slot] = item
  }
  return result
}

export function sameSlot(id: string): string[] {
  const item = itemById(id)
  return item ? ITEMS.filter((entry) => entry.slot === item.slot).map((entry) => entry.id) : []
}
