export const MAP_WINDOW = 'questlog-map'

type Frame = Pick<Window, 'screenX' | 'screenY' | 'outerWidth' | 'outerHeight'>

export function mapUrl(base: string, lang: string): string {
  return `${base.replace(/\/$/, '')}/?view=map&lang=${encodeURIComponent(lang)}`
}

export function frameFeatures(frame: Frame): string {
  return [
    'popup=yes',
    `left=${Math.round(frame.screenX)}`,
    `top=${Math.round(frame.screenY)}`,
    `width=${Math.round(frame.outerWidth)}`,
    `height=${Math.round(frame.outerHeight)}`,
  ].join(',')
}

export function openMapWindow(opener: Window, base: string, lang: string): Window | null {
  const opened = opener.open(mapUrl(base, lang), MAP_WINDOW, frameFeatures(opener))
  opened?.focus()
  return opened
}

export function coverOpener(self: Pick<Window, 'moveTo' | 'resizeTo'>, opener: Frame | null): boolean {
  if (!opener) return false
  try {
    self.moveTo(opener.screenX, opener.screenY)
    self.resizeTo(opener.outerWidth, opener.outerHeight)
    return true
  } catch {
    return false
  }
}
