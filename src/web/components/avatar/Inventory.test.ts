import { describe, expect, it } from 'vitest'
import { slotsFor, stowed } from './Inventory.js'

describe('slotsFor', () => {
  it('keeps the bag at three rows of eight while it is not full', () => {
    expect(slotsFor(0)).toBe(24)
    expect(slotsFor(24)).toBe(24)
  })

  it('opens a whole new row of eight when it runs over', () => {
    expect(slotsFor(25)).toBe(32)
    expect(slotsFor(33)).toBe(40)
  })
})

describe('stowed', () => {
  it('takes what is owned but not worn, and skips ids the catalogue no longer knows', () => {
    const bag = stowed({
      items: [
        { id: 'iron-helm', equipped: false },
        { id: 'wool-hood', equipped: true },
        { id: 'retired-item', equipped: false },
      ],
    })
    expect(bag.map((item) => item.id)).toEqual(['iron-helm'])
  })

  it('is empty before the equipment has loaded', () => {
    expect(stowed({ items: null })).toEqual([])
  })
})
