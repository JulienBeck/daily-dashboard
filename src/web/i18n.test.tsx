import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { LangSwitch } from './components/LangSwitch.js'
import { dateFormat, pickLang, STORED_LANG, useLang, useLangChoice } from './i18n.js'
import { Localized } from './Localized.js'
import { useStrings } from './questlog/strings.js'

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  document.documentElement.lang = ''
})

describe('pickLang', () => {
  it('lets the address win, then the stored choice, then the browser', () => {
    expect(pickLang('?lang=de', 'en-GB', 'en')).toBe('de')
    expect(pickLang('', 'en-GB', 'de')).toBe('de')
    expect(pickLang('', 'de-DE', 'en')).toBe('en')
    expect(pickLang('', 'de-DE', null)).toBe('de')
  })

  it('ignores a stored value it does not know', () => {
    expect(pickLang('', 'de-DE', 'fr')).toBe('de')
  })
})

describe('useLangChoice', () => {
  it('remembers the choice and marks the page with it', () => {
    const { result } = renderHook(() => useLangChoice())
    act(() => result.current[1]('en'))

    expect(result.current[0]).toBe('en')
    expect(localStorage.getItem(STORED_LANG)).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(window.location.search).toBe('')
  })

  it('rewrites a language in the address, so a reload keeps the choice', () => {
    window.history.replaceState(null, '', '/?season=winter&lang=de')
    const { result } = renderHook(() => useLangChoice())
    expect(result.current[0]).toBe('de')

    act(() => result.current[1]('en'))

    expect(window.location.search).toBe('?season=winter&lang=en')
  })

  it('starts from the stored choice', () => {
    localStorage.setItem(STORED_LANG, 'en')
    const { result } = renderHook(() => useLangChoice())

    expect(result.current[0]).toBe('en')
  })
})

describe('LangSwitch', () => {
  function Probe() {
    return (
      <>
        <LangSwitch />
        <span data-testid="lang">{useLang()}</span>
        <span data-testid="questlog">{useStrings().close}</span>
      </>
    )
  }

  it('switches the dashboard and the questlog together', () => {
    localStorage.setItem(STORED_LANG, 'de')
    render(
      <Localized>
        <Probe />
      </Localized>,
    )
    expect(screen.getByRole('group', { name: 'Sprache' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'de' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('questlog')).toHaveTextContent('Questlog schließen')

    fireEvent.click(screen.getByRole('button', { name: 'en' }))

    expect(screen.getByTestId('lang')).toHaveTextContent('en')
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'en' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'de' })).toHaveAttribute('title', 'German')
    expect(screen.getByTestId('questlog')).toHaveTextContent('Close questlog')
  })
})

describe('dateFormat', () => {
  it('formats in the given locale and reuses the formatter', () => {
    const options = { day: 'numeric', month: 'long' } as const
    expect(dateFormat('en-GB', options).format(new Date(2027, 2, 1))).toBe('1 March')
    expect(dateFormat('de-DE', options).format(new Date(2027, 2, 1))).toBe('1. März')
    expect(dateFormat('en-GB', { ...options })).toBe(dateFormat('en-GB', options))
  })
})
