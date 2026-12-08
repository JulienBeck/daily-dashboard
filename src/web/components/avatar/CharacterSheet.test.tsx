import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Slot, worn } from '../../../shared/avatar.js'
import * as api from '../../api.js'
import { inLang } from '../../inLang.js'
import { CharacterSheet } from './CharacterSheet.js'
import { createStage } from './scene.js'
import { Stage } from './Stage.js'
import { useEquipment } from './useEquipment.js'

// jsdom has no PointerEvent; without one the pointer's position gets lost
if (!('PointerEvent' in window)) {
  class PointerEventStub extends MouseEvent {}
  Object.assign(window, { PointerEvent: PointerEventStub })
}

vi.mock('../../api.js')
vi.mock('./scene.js', () => ({ createStage: vi.fn(() => new Promise(() => undefined)) }))

const items = [
  { id: 'wool-hood', equipped: true },
  { id: 'iron-helm', equipped: false },
  { id: 'short-sword', equipped: true },
]

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.getEquipment).mockResolvedValue({ body: 'male', items })
})

function Sheet({ onSelect }: { onSelect?: (slot: Slot | null) => void }) {
  const equipment = useEquipment()
  return (
    <>
      <Stage body={equipment.body} worn={worn(equipment.items ?? [])} title="Spielfigur von Anna Berg" />
      <CharacterSheet equipment={equipment} onSelect={onSelect} />
    </>
  )
}

const sheet = async (onSelect?: (slot: Slot | null) => void) => {
  render(<Sheet onSelect={onSelect} />)
  await screen.findByRole('button', { name: 'Head: Wool Hood' })
}

const figure = () => screen.getByRole('img', { name: 'Spielfigur von Anna Berg' }).querySelector('[data-stage]')!

describe('CharacterSheet', () => {
  it('shows every slot, filled or empty', async () => {
    await sheet()

    expect(screen.getByRole('button', { name: 'Main Hand: Short Sword' })).toBeInTheDocument()
    for (const label of ['Shoulders', 'Chest', 'Hands', 'Legs', 'Feet', 'Off Hand']) {
      expect(screen.getByRole('button', { name: `${label}: leer` })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Head: Wool Hood' }).querySelector('[data-item="wool-hood"]')).not.toBeNull()
  })

  it('shows the body the player has without offering to change it', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'female', items })
    await sheet()

    await waitFor(() => expect(createStage).toHaveBeenLastCalledWith(expect.anything(), '/avatar/female.glb', false, null, 'winter'))
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('opens the choice for a slot and closes it on a second click', async () => {
    await sheet()
    const head = screen.getByRole('button', { name: 'Head: Wool Hood' })

    fireEvent.click(head)
    const choice = screen.getByRole('region', { name: 'Head' })
    expect(head).toHaveAttribute('aria-pressed', 'true')
    expect(head.parentElement!.parentElement).toContainElement(choice)
    expect(within(choice).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Wool Hood ablegen',
      'Iron Helm anlegen',
    ])
    expect(within(choice).getByRole('button', { name: 'Wool Hood ablegen' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(head)
    expect(screen.queryByRole('region', { name: 'Head' })).not.toBeInTheDocument()
  })

  it('opens one slot at a time', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))
    fireEvent.click(screen.getByRole('button', { name: 'Feet: leer' }))

    expect(screen.queryByRole('region', { name: 'Head' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Feet' })).toBeInTheDocument()
  })

  it('closes the choice on a click elsewhere, but not on a click inside it', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Iron Helm anlegen' }))
    expect(screen.getByRole('region', { name: 'Head' })).toBeInTheDocument()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('region', { name: 'Head' })).not.toBeInTheDocument()
  })

  it('tells the stage which slot is open, so the camera can move up to it', async () => {
    const onSelect = vi.fn()
    await sheet(onSelect)

    fireEvent.click(screen.getByRole('button', { name: 'Hands: leer' }))
    expect(onSelect).toHaveBeenLastCalledWith('gloves')

    fireEvent.click(screen.getByRole('button', { name: 'Feet: leer' }))
    expect(onSelect).toHaveBeenLastCalledWith('boots')

    fireEvent.click(screen.getByRole('button', { name: 'Feet: leer' }))
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })

  it('goes straight from one slot to the next, never closing in between, so the camera takes no detour', async () => {
    const onSelect = vi.fn()
    await sheet(onSelect)
    const press = (name: string) => {
      const button = screen.getByRole('button', { name })
      fireEvent.pointerDown(button)
      fireEvent.click(button)
    }

    press('Head: Wool Hood')
    const before = onSelect.mock.calls.length
    press('Feet: leer')
    press('Hands: leer')

    expect(onSelect.mock.calls.slice(before)).toEqual([['boots'], ['gloves']])
    expect(screen.getByRole('region', { name: 'Hands' })).toBeInTheDocument()

    press('Hands: leer')
    expect(onSelect).toHaveBeenLastCalledWith(null)
    expect(screen.queryByRole('region', { name: 'Hands' })).not.toBeInTheDocument()
  })

  it('keeps the choice open while the figure is turned, and closes it on a plain click on the figure', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Hands: leer' }))

    fireEvent.pointerDown(figure(), { clientX: 100, clientY: 100 })
    fireEvent.pointerUp(figure(), { clientX: 160, clientY: 100 })
    expect(screen.getByRole('region', { name: 'Hands' })).toBeInTheDocument()

    fireEvent.pointerDown(figure(), { clientX: 100, clientY: 100 })
    fireEvent.pointerUp(figure(), { clientX: 101, clientY: 100 })
    expect(screen.queryByRole('region', { name: 'Hands' })).not.toBeInTheDocument()
  })

  it('closes the choice on Escape without letting the window see the key', async () => {
    const windowKey = vi.fn()
    window.addEventListener('keydown', windowKey)
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

    expect(screen.queryByRole('region', { name: 'Head' })).not.toBeInTheDocument()
    expect(windowKey).not.toHaveBeenCalled()
    window.removeEventListener('keydown', windowKey)
  })

  it('describes an item in a tooltip while it is hovered', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))
    const helm = screen.getByRole('button', { name: 'Iron Helm anlegen' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.mouseEnter(helm)

    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('Iron HelmUncommon+1 IntellectKlicken zum Anlegen')
    expect(helm).toHaveAttribute('aria-describedby', tip.id)

    fireEvent.mouseLeave(helm)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('marks the worn item in its tooltip', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))

    fireEvent.focus(screen.getByRole('button', { name: 'Wool Hood ablegen' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Wool HoodCommonAngelegt · Klicken zum Ablegen')
  })

  it('names slot and item in a tooltip on the slot, and hides it while the choice is open', async () => {
    await sheet()
    const head = screen.getByRole('button', { name: 'Head: Wool Hood' })
    expect(head).not.toHaveAttribute('title')

    fireEvent.mouseEnter(head)
    expect(screen.getByRole('tooltip')).toHaveTextContent('HeadWool HoodCommon')

    fireEvent.click(head)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('lines the slots up from head to foot in the bag’s columns, with the weapons at the end', async () => {
    await sheet()

    const cells = [...screen.getByRole('region', { name: 'Ausrüstung' }).querySelectorAll('ul > li')] as HTMLElement[]
    expect(cells.map((cell) => cell.querySelector('button')!.getAttribute('aria-label')!.split(':')[0])).toEqual([
      'Head',
      'Shoulders',
      'Chest',
      'Hands',
      'Legs',
      'Feet',
      'Main Hand',
      'Off Hand',
    ])
  })

  it('opens the choice above the slot, with the caption under it where the tooltips above cannot cover it', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))
    const head = screen.getByRole('region', { name: 'Head' })
    expect(head.className).toContain('bottom-full')
    expect(head.className).toContain('left-0')
    expect(within(head).getByText('Head').className).toContain('order-last')

    // slots in the right half open towards the left, so the choice stays inside the card
    fireEvent.click(screen.getByRole('button', { name: 'Main Hand: Short Sword' }))
    expect(screen.getByRole('region', { name: 'Main Hand' }).className).toContain('right-0')
  })

  it('says in the tooltip when a slot is empty', async () => {
    await sheet()

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Feet: leer' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Feetleer')
  })

  it('swaps the item and redraws the figure', async () => {
    vi.mocked(api.setEquipped).mockResolvedValue({
      body: 'male',
      items: [
        { id: 'wool-hood', equipped: false },
        { id: 'iron-helm', equipped: true },
        { id: 'short-sword', equipped: true },
      ],
    })
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))

    fireEvent.click(within(screen.getByRole('region', { name: 'Head' })).getByRole('button', { name: 'Iron Helm anlegen' }))

    expect(await screen.findByRole('button', { name: 'Head: Iron Helm' })).toBeInTheDocument()
    expect(api.setEquipped).toHaveBeenCalledWith('iron-helm', true)
  })

  it('takes an item off', async () => {
    vi.mocked(api.setEquipped).mockResolvedValue({ body: 'male', items: items.map((item) => ({ ...item, equipped: false })) })
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Main Hand: Short Sword' }))

    fireEvent.click(screen.getByRole('button', { name: 'Short Sword ablegen' }))

    expect(await screen.findByRole('button', { name: 'Main Hand: leer' })).toBeInTheDocument()
    expect(api.setEquipped).toHaveBeenCalledWith('short-sword', false)
  })

  it('says when there is nothing for a slot', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Feet: leer' }))

    expect(screen.getByText('Nichts für diesen Platz im Gepäck.')).toBeInTheDocument()
  })

  it('shows why a swap failed', async () => {
    vi.mocked(api.setEquipped).mockRejectedValue(new Error('iron-helm gehört nicht zur Ausrüstung'))
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Head: Wool Hood' }))

    fireEvent.click(screen.getByRole('button', { name: 'Iron Helm anlegen' }))

    expect(await screen.findByText('Ausrüstung: iron-helm gehört nicht zur Ausrüstung')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Head: Wool Hood' })).toBeInTheDocument()
  })

  it('says it is loading and why the equipment is missing', async () => {
    vi.mocked(api.getEquipment).mockRejectedValue(new Error('DATABASE_URL ist nicht gesetzt'))
    render(<Sheet />)

    expect(screen.getByText('Ausrüstung wird geladen …')).toBeInTheDocument()
    expect(await screen.findByText('Ausrüstung: DATABASE_URL ist nicht gesetzt')).toBeInTheDocument()
  })
})

describe('CharacterSheet in English', () => {
  it('frames the English item names in English too', async () => {
    render(inLang('en', <Sheet />))
    const head = await screen.findByRole('button', { name: 'Head: Wool Hood' })

    expect(screen.getByRole('region', { name: 'Equipment' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Feet: empty' })).toBeInTheDocument()

    fireEvent.click(head)
    const choice = screen.getByRole('region', { name: 'Head' })
    expect(within(choice).getByRole('button', { name: 'Unequip Wool Hood' })).toBeInTheDocument()
    fireEvent.mouseEnter(within(choice).getByRole('button', { name: 'Equip Iron Helm' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Iron HelmUncommon+1 IntellectClick to equip')

    fireEvent.click(screen.getByRole('button', { name: 'Feet: empty' }))
    expect(screen.getByText('Nothing for this slot in your bags.')).toBeInTheDocument()
  })

  it('names a failed swap in English, the server reason as it came', async () => {
    vi.mocked(api.setEquipped).mockRejectedValue(new Error('iron-helm gehört nicht zur Ausrüstung'))
    render(inLang('en', <Sheet />))
    fireEvent.click(await screen.findByRole('button', { name: 'Head: Wool Hood' }))
    fireEvent.click(screen.getByRole('button', { name: 'Equip Iron Helm' }))

    expect(await screen.findByText('Equipment: iron-helm gehört nicht zur Ausrüstung')).toBeInTheDocument()
  })
})
