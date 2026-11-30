import { type ReactNode, useId, useState } from 'react'

export type Side = 'left' | 'right' | 'above' | 'below'

const PLACE: Record<Side, string> = {
  right: 'left-full top-1/2 ml-2 -translate-y-1/2',
  left: 'right-full top-1/2 mr-2 -translate-y-1/2',
  above: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  below: 'top-full left-1/2 mt-2 -translate-x-1/2',
}

export function Tip({
  content,
  side,
  hidden = false,
  wide = false,
  children,
}: {
  content: ReactNode
  side: Side
  hidden?: boolean
  wide?: boolean
  children: (describedBy: string | undefined) => ReactNode
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const shown = open && !hidden

  return (
    <span
      className={`relative ${wide ? 'grid w-full' : 'inline-grid'}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children(shown ? id : undefined)}
      {shown ? (
        <span
          id={id}
          role="tooltip"
          className={`panel pointer-events-none absolute z-30 grid w-max max-w-[220px] gap-0.5 px-2.5 py-1.5 text-left ${PLACE[side]}`}
        >
          {content}
        </span>
      ) : null}
    </span>
  )
}
