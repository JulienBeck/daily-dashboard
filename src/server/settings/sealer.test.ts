import { describe, expect, it } from 'vitest'
import { createSealer } from './sealer.js'

const KEY = 'a'.repeat(48)

describe('createSealer', () => {
  it('opens what it sealed and never stores the token in clear', () => {
    const sealer = createSealer(KEY)
    const sealed = sealer.seal('glpat-secret', 'Carla@acme.test')
    expect(sealed).not.toContain('glpat-secret')
    expect(sealer.open(sealed, 'carla@acme.test')).toBe('glpat-secret')
  })

  it('seals the same token differently every time', () => {
    const sealer = createSealer(KEY)
    expect(sealer.seal('t', 'x@acme.test')).not.toBe(sealer.seal('t', 'x@acme.test'))
  })

  it('refuses a token copied into another person’s row', () => {
    const sealer = createSealer(KEY)
    const sealed = sealer.seal('glpat-secret', 'carla@acme.test')
    expect(() => sealer.open(sealed, 'mallory@acme.test')).toThrow()
  })

  it('refuses to open with another key or after tampering', () => {
    const sealed = createSealer(KEY).seal('glpat-secret', 'carla@acme.test')
    expect(() => createSealer('b'.repeat(48)).open(sealed, 'carla@acme.test')).toThrow()
    const [version, iv, tag, body] = sealed.split(':')
    const flipped = Buffer.from(body!, 'base64')
    flipped[0] = flipped[0]! ^ 1
    expect(() => createSealer(KEY).open([version, iv, tag, flipped.toString('base64')].join(':'), 'carla@acme.test')).toThrow()
  })

  it('refuses a key too short to be one', () => {
    expect(() => createSealer('geheim')).toThrow('32')
  })
})
