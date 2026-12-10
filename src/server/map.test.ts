import { describe, expect, it } from 'vitest'
import { DEFAULT_TITLE, parseMap } from './map.js'

describe('parseMap', () => {
  it('reads islands with their harbours and the routes between them', () => {
    const map = parseMap({
      title: 'Seekarte',
      islands: [
        { id: 'al', label: 'Application Layer', x: 0.5, y: 0.4, size: 1.4, ports: ['REST', 'GraphQL', 'REST'] },
        { id: 'clm', label: 'NBS CLM' },
      ],
      routes: [{ from: 'clm', to: 'al', via: 'Advanced Connector', label: 'Akten' }],
    })

    expect(map).toEqual({
      title: 'Seekarte',
      islands: [
        { id: 'al', label: 'Application Layer', x: 0.5, y: 0.4, size: 1.4, ports: ['REST', 'GraphQL'] },
        { id: 'clm', label: 'NBS CLM', x: null, y: null, size: 1, ports: [] },
      ],
      routes: [{ from: 'clm', to: 'al', via: 'Advanced Connector', label: 'Akten' }],
      problems: [],
    })
  })

  it('keeps a name in each language where the config gives one', () => {
    const map = parseMap({
      title: { de: 'Seekarte', en: 'Sea chart' },
      islands: [{ id: 'llm', label: { de: 'LLM-Anbieter', en: 'LLM providers' } }, { id: 'es', label: { en: 'Search' } }, { id: 'al', label: {} }],
    })
    expect(map).toMatchObject({ title: 'Seekarte', titles: { de: 'Seekarte', en: 'Sea chart' } })
    expect(map.islands).toEqual([
      { id: 'llm', label: 'LLM-Anbieter', labels: { de: 'LLM-Anbieter', en: 'LLM providers' }, x: null, y: null, size: 1, ports: [] },
      { id: 'es', label: 'Search', labels: { en: 'Search' }, x: null, y: null, size: 1, ports: [] },
      { id: 'al', label: 'al', x: null, y: null, size: 1, ports: [] },
    ])
  })

  it('marks land that lies beyond the chart only when asked to', () => {
    const map = parseMap({ islands: [{ id: 'llm', beyond: true }, { id: 'es', beyond: 'yes' }, { id: 'al' }] })
    expect(map.islands.map((island) => island.beyond)).toEqual([true, undefined, undefined])
  })

  it('draws an empty sea without config', () => {
    expect(parseMap(undefined)).toEqual({ title: DEFAULT_TITLE, islands: [], routes: [], problems: [] })
  })

  it('keeps positions and sizes on the chart', () => {
    const [island] = parseMap({ islands: [{ id: 'a', x: 1.7, y: -2, size: 9 }] }).islands
    expect(island).toMatchObject({ x: 1, y: 0, size: 3 })
    expect(parseMap({ islands: [{ id: 'a', x: 'links', size: -1 }] }).islands[0]).toMatchObject({ x: null, size: 1 })
  })

  it('drops what cannot be drawn and says why instead of failing the board', () => {
    const map = parseMap({
      islands: [{ id: 'a' }, { id: 'b' }, { label: 'namenlos' }, { id: 'a' }],
      routes: [
        { from: 'a', to: 'x', via: 'REST' },
        { from: 'a', to: 'b' },
        { from: 'a', to: 'a', via: 'REST' },
        { from: 'a', to: 'b', via: 'REST' },
      ],
    })

    expect(map.islands.map((island) => island.id)).toEqual(['a', 'b'])
    expect(map.routes).toEqual([{ from: 'a', to: 'b', via: 'REST', label: null }])
    expect(map.problems).toEqual([
      'Eine Insel ohne id wurde ausgelassen',
      'Die Insel a steht doppelt, die zweite wurde ausgelassen',
      'Route a → x: unbekannte Insel x',
      'Route a → b: ohne Schnittstelle (via)',
      'Route a → a: führt auf dieselbe Insel',
    ])
  })
})
