import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { MapPayload } from '../../shared/map.js'
import { MapView } from './MapView.js'
import { mapStrings } from './strings.js'

const map: MapPayload = {
  title: 'Seekarte der Komponenten',
  islands: [
    { id: 'al', label: 'Application Layer', x: 0.5, y: 0.5, size: 1.5, ports: ['REST', 'GraphQL', 'Advanced Connector'] },
    { id: 'clm', label: 'NBS CLM', x: 0.1, y: 0.2, size: 1, ports: [] },
    { id: 'ki', label: 'KI-Backend', x: 0.9, y: 0.3, size: 1, ports: ['REST'] },
  ],
  routes: [
    { from: 'clm', to: 'al', via: 'Advanced Connector', label: 'Akten' },
    { from: 'al', to: 'ki', via: 'REST', label: null },
  ],
  problems: ['Route a → x: unbekannte Insel x'],
}

const draw = (over: Partial<MapPayload> = {}, reducedMotion = false) =>
  render(<MapView map={{ ...map, ...over }} strings={mapStrings('de')} reducedMotion={reducedMotion} />)

describe('MapView', () => {
  it('names the chart and every island', () => {
    draw()
    expect(screen.getByRole('img', { name: 'Seekarte der Komponenten' })).toBeInTheDocument()
    for (const label of ['Application Layer', 'NBS CLM', 'KI-Backend']) expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('labels a harbour for each interface', () => {
    const { container } = draw()
    const harbours = [...container.querySelectorAll('[data-harbour]')].map((node) => node.getAttribute('data-harbour'))
    expect(harbours.sort()).toEqual(['al:Advanced Connector', 'al:GraphQL', 'al:REST', 'clm:Advanced Connector', 'ki:REST'])
    expect(screen.getByText('GraphQL-Hafen von Application Layer')).toBeInTheDocument()
  })

  it('sends the ship of its interface along each route', () => {
    const { container } = draw()
    const ship = (from: string, to: string) =>
      container.querySelector(`[data-route="${from}>${to}"] [data-ship]`)?.getAttribute('data-ship')
    expect(ship('clm', 'al')).toBe('steamer')
    expect(ship('al', 'ki')).toBe('sloop')
    expect(screen.getByText('NBS CLM → Application Layer über Advanced Connector')).toBeInTheDocument()
    expect(screen.getByText('Akten')).toBeInTheDocument()
  })

  it('lets the ships sail, or anchors them midway when motion is unwanted', () => {
    const moving = draw()
    expect(moving.container.getElementsByTagName('animateMotion')).toHaveLength(2)
    moving.unmount()

    const still = draw({}, true)
    expect(still.container.getElementsByTagName('animateMotion')).toHaveLength(0)
    expect(still.container.querySelector('[data-route="al>ki"] g[transform^="translate"]')).not.toBeNull()
  })

  it('explains each ship in the legend, GraphQL included even without a route', () => {
    const { container } = draw()
    const kinds = [...container.querySelectorAll('[data-legend]')].map((node) => node.getAttribute('data-legend'))
    expect(kinds).toEqual(['sloop', 'galleon', 'steamer'])
    expect(screen.getByText(/Galeone/)).toBeInTheDocument()
  })

  it('keeps the still parchment apart from the layer the ships sail on', () => {
    const { container } = draw()
    const [paper, sea] = [...container.querySelectorAll('svg')]

    expect(paper).toHaveAttribute('aria-hidden', 'true')
    expect(paper!.querySelectorAll('[data-island]')).toHaveLength(3)
    expect(paper!.querySelector('[data-rose="wind"]')).not.toBeNull()
    expect(paper!.getElementsByTagName('animateMotion')).toHaveLength(0)
    expect(sea!.getElementsByTagName('animateMotion')).toHaveLength(2)
    expect(sea!.querySelector('[data-banner]')).toHaveTextContent('Seekarte der Komponenten')
  })

  it('stretches the chart to the shape of its box, so it fills it from edge to edge', () => {
    vi.stubGlobal(
      'ResizeObserver',
      vi.fn(function ResizeObserver() {
        return { observe: vi.fn(), disconnect: vi.fn() }
      }),
    )
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1900)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(950)
    try {
      const { container } = draw()
      for (const layer of container.querySelectorAll('svg')) expect(layer).toHaveAttribute('viewBox', '0 0 2000 1000')
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })

  it('draws the land with mountains and trees', () => {
    const { container } = draw()
    const kinds = new Set([...container.querySelectorAll('[data-feature]')].map((node) => node.getAttribute('data-feature')))
    expect(kinds.size).toBeGreaterThan(2)
  })

  it('says what it left out', () => {
    draw()
    expect(screen.getByText('Route a → x: unbekannte Insel x')).toBeInTheDocument()
  })

  it('tells how to fill an empty sea', () => {
    draw({ islands: [], routes: [], problems: [] })
    expect(screen.getByText(/map\.islands/)).toBeInTheDocument()
  })
})
