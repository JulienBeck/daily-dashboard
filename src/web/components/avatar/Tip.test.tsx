import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Tip } from './Tip.js'

describe('Tip', () => {
  it('hugs its child by default', () => {
    render(<Tip side="above" content="Text">{() => <button type="button">Ziel</button>}</Tip>)

    expect(screen.getByRole('button').parentElement!.className).toContain('inline-grid')
  })

  it('takes the full width when asked to, so a bar can stretch across it', () => {
    render(
      <Tip side="above" content="Text" wide>
        {() => <button type="button">Ziel</button>}
      </Tip>,
    )

    const frame = screen.getByRole('button').parentElement!
    expect(frame.className).toContain('w-full')
    expect(frame.className).not.toContain('inline-grid')
  })
})
