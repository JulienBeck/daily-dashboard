import { describe, expect, it } from 'vitest'
import { slotsFor, stowed } from './Inventory.js'

describe('slotsFor', () => {
  it('keeps the bag at thirty slots while it is not full', () => {
    expect(slotsFor(0)).toBe(30)
    expect(slotsFor(30)).toBe(30)
  })

  it('opens a whole new row of ten when it runs over', () => {
    expect(slotsFor(31)).toBe(40)
    expect(slotsFor(41)).toBe(50)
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
