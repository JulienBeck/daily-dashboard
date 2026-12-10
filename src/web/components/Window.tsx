import { type MouseEvent, type ReactNode, useEffect } from 'react'
import { useText } from '../i18n.js'

const TEXT = {
  de: { close: (label: string) => `${label} schließen` },
  en: { close: (label: string) => `Close ${label}` },
}

export function Window({
  label,
  onClose,
  className = '',
  wide = false,
  book = false,
  children,
}: {
  label: string
  onClose: () => void
  className?: string
  wide?: boolean
  book?: boolean
  children: ReactNode
}) {
  const t = useText(TEXT)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const closeOutside = (event: MouseEvent) => {
    if (event.target === event.currentTarget) onClose()
  }

  return (
    <div className={`fixed inset-0 z-40 grid place-items-center bg-black/65 ${book ? 'book-overlay' : 'p-6'}`} onClick={closeOutside}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`panel relative ${book ? 'book-window' : `max-h-[90vh] ${wide ? 'w-[min(1120px,96vw)]' : 'w-[min(760px,94vw)]'}`} px-6 py-5 ${className}`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close(label)}
          className="red-button absolute -top-2.5 -right-2.5 z-10 size-8 font-[Arial,sans-serif] text-[18px] leading-none font-bold"
        >
          ×
        </button>
        {children}
      </section>
    </div>
  )
}
