import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EpicRow } from '../../shared/types.js'
import { inLang } from '../inLang.js'
import { Epics, Headline } from './Epics.js'

const epic = (over: Partial<EpicRow> = {}): EpicRow => ({
  key: 'KI-100',
  summary: 'Mandantenfähigkeit',
  status: 'In Progress',
  lane: 'doing',
  colour: null,
  webUrl: 'https://jira.example.com/browse/KI-100',
  ...over,
})

describe('Headline', () => {
  const editable = (text: string | null, onSave = vi.fn(() => Promise.resolve())) => {
    render(<Headline text={text} onSave={onSave} />)
    return onSave
  }
  const rename = (value: string, key = 'Enter') => {
    fireEvent.click(screen.getByRole('button'))
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value } })
    fireEvent.keyDown(input, { key })
  }

  it('shows the theme name it is given', () => {
    render(<Headline text="Winter: Mandantenfähigkeit" />)
    expect(screen.getByRole('heading')).toHaveTextContent('Winter: Mandantenfähigkeit')
  })

  it('falls back to a placeholder while no theme is named', () => {
    render(<Headline text={null} />)
    expect(screen.getByRole('heading')).toHaveTextContent('Theme dieses Quartals')
  })

  it('ignores whatever an earlier version left in local storage', () => {
    localStorage.setItem('epic-headline', 'Alter Browserstand')
    render(<Headline text="Aus dem Board" />)
    expect(screen.getByRole('heading')).toHaveTextContent('Aus dem Board')
    localStorage.clear()
  })

  it('stays read-only when nobody can save', () => {
    render(<Headline text="Winterthema" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('saves the trimmed new name and shows it right away', () => {
    const onSave = editable('Herbst', vi.fn(() => new Promise<void>(() => undefined)))
    rename('  Winter: Mandanten  ')
    expect(onSave).toHaveBeenCalledWith('Winter: Mandanten')
    expect(screen.getByRole('button')).toHaveTextContent('Winter: Mandanten')
  })

  it('follows names set in another browser once its own save went through', async () => {
    const onSave = vi.fn(() => Promise.resolve())
    const { rerender } = render(<Headline text="Herbst" onSave={onSave} />)
    rename('Winter')
    await act(() => Promise.resolve())

    rerender(<Headline text="Frühling" onSave={onSave} />)
    expect(screen.getByRole('button')).toHaveTextContent('Frühling')
  })

  it('saves on blur as well', () => {
    const onSave = editable('Herbst')
    fireEvent.click(screen.getByRole('button'))
    fireEvent.blur(screen.getByRole('textbox'), { target: { value: 'Winter' } })
    expect(onSave).toHaveBeenCalledWith('Winter')
  })

  it('resets to the config when emptied', () => {
    const onSave = editable('Herbst')
    rename('   ')
    expect(onSave).toHaveBeenCalledWith(null)
  })

  it('saves nothing on escape or when the name did not change', () => {
    const onSave = editable('Herbst')
    rename('Verworfen', 'Escape')
    rename('Herbst')
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('button')).toHaveTextContent('Herbst')
  })

  it('goes back to the saved name and says why when saving failed', async () => {
    editable('Herbst', vi.fn(() => Promise.reject(new Error('DATABASE_URL ist nicht gesetzt'))))
    rename('Winter')
    expect(await screen.findByRole('alert')).toHaveTextContent('Nicht gespeichert: DATABASE_URL ist nicht gesetzt')
    expect(screen.getByRole('button')).toHaveTextContent('Herbst')
  })
})

describe('Epics', () => {
  it('lists key and summary', () => {
    render(<Epics headline={null} rows={[epic()]} jql={null} error={null} />)
    expect(screen.getByText('KI-100')).toBeInTheDocument()
    expect(screen.getByText('Mandantenfähigkeit')).toBeInTheDocument()
  })

  it('links to the epic in jira', () => {
    render(<Epics headline={null} rows={[epic()]} jql={null} error={null} />)
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://jira.example.com/browse/KI-100',
    )
  })

  it('lays the epics out side by side, not stacked', () => {
    render(
      <Epics
        headline={null}
        rows={[epic(), epic({ key: 'KI-101' }), epic({ key: 'KI-102' })]}
        jql={null}
        error={null}
      />,
    )
    const list = screen.getByRole('list')
    expect(list.className).toContain('flex')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  it('keeps a lone epic as wide as one of four, centred under the headline', () => {
    render(<Epics headline={null} rows={[epic()]} jql={null} error={null} />)
    expect(screen.getByRole('listitem').className).toContain('max-w-[calc((100%-1.5rem)/4)]')
    expect(screen.getByRole('list').className).toContain('justify-center')
    expect(screen.getByRole('list').className).toContain('gap-2')
  })

  it('gives every epic its own box with a link', () => {
    render(<Epics headline={null} rows={[epic(), epic({ key: 'KI-101' })]} jql={null} error={null} />)
    for (const link of screen.getAllByRole('link')) {
      expect(link.className).toContain('rounded-md')
      expect(link).toHaveAttribute('href')
    }
  })

  it('opens jira in a new tab, so the board stays up', () => {
    render(<Epics headline={null} rows={[epic()]} jql={null} error={null} />)
    expect(screen.getByRole('link')).toHaveAttribute('target', '_blank')
  })

  it('shows the query behind a badge, so it can be checked', () => {
    render(<Epics headline={null} rows={[epic()]} jql="project = PRO AND issuetype = Epic" error={null} />)
    expect(screen.getByTitle('project = PRO AND issuetype = Epic')).toBeInTheDocument()
  })

  it('hides the badge when there is no query to show', () => {
    render(<Epics headline={null} rows={[epic()]} jql={null} error={null} />)
    expect(screen.queryByText('JQL')).not.toBeInTheDocument()
  })

  it('says so when the query found nothing', () => {
    render(<Epics headline={null} rows={[]} jql={null} error={null} />)
    expect(screen.getByText('Keine Epics gefunden.')).toBeInTheDocument()
  })

  it('shows the error instead of pretending to be empty', () => {
    render(<Epics headline={null} rows={[]} jql={null} error="Jira 400 Bad Request" />)
    expect(screen.getByText('Jira 400 Bad Request')).toBeInTheDocument()
    expect(screen.queryByText('Keine Epics gefunden.')).not.toBeInTheDocument()
  })

  it('keeps the headline even when the query failed', () => {
    render(<Epics headline="Winterthema" rows={[]} jql={null} error="kaputt" />)
    expect(screen.getByRole('heading', { name: 'Winterthema' })).toBeInTheDocument()
  })
})

describe('Epics opening the questlog', () => {
  const header = (onOpen?: (key: string) => void) =>
    render(<Epics headline={null} rows={[epic(), epic({ key: 'KI-200', summary: 'Abrechnung' })]} jql={null} error={null} onOpen={onOpen} />)

  const card = (key: string) => screen.getByText(key).closest('a') as HTMLAnchorElement

  it('opens the questlog on the clicked epic instead of following the jira link', () => {
    const onOpen = vi.fn()
    header(onOpen)

    const followed = fireEvent.click(card('KI-200'))

    expect(onOpen).toHaveBeenCalledWith('KI-200')
    expect(followed).toBe(false)
  })

  it('still lets a modified click go to jira', () => {
    const onOpen = vi.fn()
    header(onOpen)

    expect(fireEvent.click(card('KI-100'), { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(card('KI-100'), { metaKey: true })).toBe(true)
    expect(fireEvent.click(card('KI-100'), { shiftKey: true })).toBe(true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('keeps the jira link as it was when nobody listens', () => {
    header()

    expect(card('KI-100')).toHaveAttribute('href', 'https://jira.example.com/browse/KI-100')
    expect(fireEvent.click(card('KI-100'))).toBe(true)
  })
})

describe('Epics in English', () => {
  it('names the fallback, the edit hint and an empty list in English', () => {
    render(inLang('en', <Epics headline={null} onSaveHeadline={() => Promise.resolve()} rows={[]} jql={null} error={null} />))

    const button = screen.getByRole('button', { name: "This quarter's theme" })
    expect(button).toHaveAttribute('title', 'Change the theme – applies to everyone, empty resets it to the configuration')
    expect(screen.getByText('No epics found.')).toBeInTheDocument()
    fireEvent.click(button)
    expect(screen.getByRole('textbox', { name: "This quarter's theme" })).toHaveAttribute('placeholder', "This quarter's theme")
  })

  it('says in English when saving failed', async () => {
    render(inLang('en', <Headline text="Alt" onSave={() => Promise.reject(new Error('offline'))} />))
    fireEvent.click(screen.getByRole('button'))
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'Neu' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: offline')
  })
})
