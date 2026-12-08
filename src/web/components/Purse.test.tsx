import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { inLang } from '../inLang.js'
import { Purse } from './Purse.js'

describe('Purse in English', () => {
  it('names the coins in English and groups the digits the English way', () => {
    render(inLang('en', <Purse coins={{ gold: 2, silver: 1234, copper: 5 }} />))

    expect(screen.getByRole('img', { name: 'Gold' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Silver' }).parentElement).toHaveTextContent('1,234')
    expect(screen.getByRole('img', { name: 'Copper' }).parentElement).toHaveAttribute('title', 'Copper')
  })
})
