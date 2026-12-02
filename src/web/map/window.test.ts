import { describe, expect, it, vi } from 'vitest'
import { coverOpener, frameFeatures, MAP_WINDOW, mapUrl, openMapWindow } from './window.js'

const frame = { screenX: 120.4, screenY: 40, outerWidth: 1600, outerHeight: 900.6 }

describe('map window', () => {
  it('points at the map view under the base path and keeps the language', () => {
    expect(mapUrl('/', 'de')).toBe('/?view=map&lang=de')
    expect(mapUrl('/dashboard/', 'en')).toBe('/dashboard/?view=map&lang=en')
  })

  it('asks for a popup with the position and outer size of the opener', () => {
    expect(frameFeatures(frame)).toBe('popup=yes,left=120,top=40,width=1600,height=901')
  })

  it('opens one named window and brings it to the front', () => {
    const focus = vi.fn()
    const open = vi.fn(() => ({ focus }) as unknown as Window)
    const opener = { ...frame, open } as unknown as Window

    openMapWindow(opener, '/', 'de')

    expect(open).toHaveBeenCalledWith('/?view=map&lang=de', MAP_WINDOW, frameFeatures(frame))
    expect(focus).toHaveBeenCalled()
  })

  it('stays quiet when the browser blocks the popup', () => {
    const opener = { ...frame, open: vi.fn(() => null) } as unknown as Window
    expect(openMapWindow(opener, '/', 'de')).toBeNull()
  })

  it('moves and sizes itself onto the opener, since popup chrome differs from a browser window', () => {
    const self = { moveTo: vi.fn(), resizeTo: vi.fn() }

    expect(coverOpener(self, frame)).toBe(true)
    expect(self.moveTo).toHaveBeenCalledWith(120.4, 40)
    expect(self.resizeTo).toHaveBeenCalledWith(1600, 900.6)
  })

  it('does nothing without an opener and survives a browser that refuses', () => {
    const self = { moveTo: vi.fn(), resizeTo: vi.fn() }
    expect(coverOpener(self, null)).toBe(false)
    expect(self.moveTo).not.toHaveBeenCalled()

    const refusing = {
      moveTo: vi.fn(() => {
        throw new Error('nein')
      }),
      resizeTo: vi.fn(),
    }
    expect(coverOpener(refusing, frame)).toBe(false)
  })
})
