import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRef, useState } from 'react'
import { worn } from '../../../shared/avatar.js'
import * as api from '../../api.js'
import { CharacterSheet } from './CharacterSheet.js'
import { createStage } from './scene.js'
import { Stage, type StageState } from './Stage.js'
import { useEquipment } from './useEquipment.js'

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

function Sheet() {
  const equipment = useEquipment()
  const focus = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<StageState>('loading')
  return (
    <>
      <Stage body={equipment.body} worn={worn(equipment.items ?? [])} title="Spielfigur von Anna Berg" focus={focus} onState={setStage} />
      <CharacterSheet equipment={equipment} focus={focus} stage={stage} />
    </>
  )
}

const sheet = async () => {
  render(<Sheet />)
  await screen.findByRole('button', { name: 'Kopf: Wollkapuze' })
}

describe('CharacterSheet', () => {
  it('shows the figure with every slot around it, filled or empty', async () => {
    await sheet()

    expect(screen.getByRole('img', { name: 'Spielfigur von Anna Berg' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Waffe rechts: Kurzschwert' })).toBeInTheDocument()
    for (const label of ['Schultern', 'Brust', 'Hände', 'Beine', 'Füße', 'Waffe links']) {
      expect(screen.getByRole('button', { name: `${label}: leer` })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }).querySelector('[data-item="wool-hood"]')).not.toBeNull()
  })

  it('shows the body the player has without offering to change it', async () => {
    vi.mocked(api.getEquipment).mockResolvedValue({ body: 'female', items })
    await sheet()

    await waitFor(() => expect(createStage).toHaveBeenLastCalledWith(expect.anything(), '/avatar/female.glb', false, expect.anything()))
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('opens the choice for a slot and closes it on a second click', async () => {
    await sheet()
    const head = screen.getByRole('button', { name: 'Kopf: Wollkapuze' })

    fireEvent.click(head)
    const choice = screen.getByRole('region', { name: 'Kopf' })
    expect(head).toHaveAttribute('aria-pressed', 'true')
    expect(head.parentElement!.parentElement).toContainElement(choice)
    expect(within(choice).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Wollkapuze ablegen',
      'Eisenhelm anlegen',
    ])
    expect(within(choice).getByRole('button', { name: 'Wollkapuze ablegen' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(head)
    expect(screen.queryByRole('region', { name: 'Kopf' })).not.toBeInTheDocument()
  })

  it('opens one slot at a time', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))
    fireEvent.click(screen.getByRole('button', { name: 'Füße: leer' }))

    expect(screen.queryByRole('region', { name: 'Kopf' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Füße' })).toBeInTheDocument()
  })

  it('closes the choice on a click elsewhere, but not on a click inside it', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Eisenhelm anlegen' }))
    expect(screen.getByRole('region', { name: 'Kopf' })).toBeInTheDocument()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('region', { name: 'Kopf' })).not.toBeInTheDocument()
  })

  it('closes the choice on Escape without letting the window see the key', async () => {
    const windowKey = vi.fn()
    window.addEventListener('keydown', windowKey)
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

    expect(screen.queryByRole('region', { name: 'Kopf' })).not.toBeInTheDocument()
    expect(windowKey).not.toHaveBeenCalled()
    window.removeEventListener('keydown', windowKey)
  })

  it('describes an item in a tooltip while it is hovered', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))
    const helm = screen.getByRole('button', { name: 'Eisenhelm anlegen' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.mouseEnter(helm)

    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('EisenhelmUngewöhnlichKlicken zum Anlegen')
    expect(helm).toHaveAttribute('aria-describedby', tip.id)

    fireEvent.mouseLeave(helm)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('marks the worn item in its tooltip', async () => {
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))

    fireEvent.focus(screen.getByRole('button', { name: 'Wollkapuze ablegen' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('WollkapuzeGewöhnlichAngelegt · Klicken zum Ablegen')
  })

  it('names slot and item in a tooltip on the slot, and hides it while the choice is open', async () => {
    await sheet()
    const head = screen.getByRole('button', { name: 'Kopf: Wollkapuze' })
    expect(head).not.toHaveAttribute('title')

    fireEvent.mouseEnter(head)
    expect(screen.getByRole('tooltip')).toHaveTextContent('KopfWollkapuzeGewöhnlich')

    fireEvent.click(head)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('puts the caption under the weapons, where the tooltip above them cannot cover it', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Waffe rechts: Kurzschwert' }))
    expect(within(screen.getByRole('region', { name: 'Waffe rechts' })).getByText('Waffe rechts').className).toContain('order-last')

    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))
    expect(within(screen.getByRole('region', { name: 'Kopf' })).getByText('Kopf').className).not.toContain('order-last')
  })

  it('says in the tooltip when a slot is empty', async () => {
    await sheet()

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Füße: leer' }))

    expect(screen.getByRole('tooltip')).toHaveTextContent('Füßeleer')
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
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))

    fireEvent.click(within(screen.getByRole('region', { name: 'Kopf' })).getByRole('button', { name: 'Eisenhelm anlegen' }))

    expect(await screen.findByRole('button', { name: 'Kopf: Eisenhelm' })).toBeInTheDocument()
    expect(api.setEquipped).toHaveBeenCalledWith('iron-helm', true)
  })

  it('takes an item off', async () => {
    vi.mocked(api.setEquipped).mockResolvedValue({ body: 'male', items: items.map((item) => ({ ...item, equipped: false })) })
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Waffe rechts: Kurzschwert' }))

    fireEvent.click(screen.getByRole('button', { name: 'Kurzschwert ablegen' }))

    expect(await screen.findByRole('button', { name: 'Waffe rechts: leer' })).toBeInTheDocument()
    expect(api.setEquipped).toHaveBeenCalledWith('short-sword', false)
  })

  it('says when there is nothing for a slot', async () => {
    await sheet()

    fireEvent.click(screen.getByRole('button', { name: 'Füße: leer' }))

    expect(screen.getByText('Nichts für diesen Platz im Gepäck.')).toBeInTheDocument()
  })

  it('shows why a swap failed', async () => {
    vi.mocked(api.setEquipped).mockRejectedValue(new Error('iron-helm gehört nicht zur Ausrüstung'))
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Kopf: Wollkapuze' }))

    fireEvent.click(screen.getByRole('button', { name: 'Eisenhelm anlegen' }))

    expect(await screen.findByText('Ausrüstung: iron-helm gehört nicht zur Ausrüstung')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Kopf: Wollkapuze' })).toBeInTheDocument()
  })

  it('says it is loading and why the equipment is missing', async () => {
    vi.mocked(api.getEquipment).mockRejectedValue(new Error('DATABASE_URL ist nicht gesetzt'))
    render(<Sheet />)

    expect(screen.getByText('Ausrüstung wird geladen …')).toBeInTheDocument()
    expect(await screen.findByText('Ausrüstung: DATABASE_URL ist nicht gesetzt')).toBeInTheDocument()
  })
})

describe('CharacterSheet in front of the full-window stage', () => {
  it('hands the stage the empty middle column, so the figure stands there and the rest is backdrop', async () => {
    await sheet()

    await waitFor(() => expect(createStage).toHaveBeenCalled())
    const focus = vi.mocked(createStage).mock.calls.at(-1)![3] as HTMLElement
    expect(focus).toHaveAttribute('data-stage-focus')
    expect(focus.className).toContain('pointer-events-none')
  })

  it('says in the middle column that the figure is still loading', async () => {
    await sheet()

    const focus = document.querySelector('[data-stage-focus]')!
    expect(within(focus as HTMLElement).getByText('Figur wird geladen …')).toBeInTheDocument()
    expect(screen.getAllByText('Figur wird geladen …')).toHaveLength(1)
  })

  it('says so when the 3D view is not available', async () => {
    vi.mocked(createStage).mockRejectedValue(new Error('no WebGL'))
    await sheet()

    const focus = document.querySelector('[data-stage-focus]') as HTMLElement
    expect(await within(focus).findByText('3D-Ansicht nicht verfügbar')).toBeInTheDocument()
  })
})
