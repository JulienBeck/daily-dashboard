import { useEffect, useRef, useState } from 'react'
import { coinsFor, experienceOf, formatNumber, levelOf } from '../../../shared/questlog/quest'
import type { Coins, QuestDraft, QuestDraftInput, QuestKind } from '../../../shared/questlog/types'
import type { NewQuestInput } from '../api'
import { type Strings, useStrings } from '../strings'

const PREFERRED_PRIORITIES = ['mittel', 'medium', 'normal']

export function defaultPriority(priorities: readonly string[]): string {
  return priorities.find((name) => PREFERRED_PRIORITIES.includes(name.toLowerCase())) ?? ''
}

export const rowsFor = (text: string) => Math.min(18, Math.max(5, text.split('\n').length + 1))

export function formatCoins(coins: Coins, t: Strings): string {
  const parts = (['gold', 'silver', 'copper'] as const)
    .filter((kind) => coins[kind] > 0)
    .map((kind) => `${formatNumber(coins[kind], t.locale)} ${t.coins[kind]}`)
  return parts.length > 0 ? parts.join(' ') : `0 ${t.coins.copper}`
}

interface Props {
  open: boolean
  pageTitle: string
  busy: boolean
  error: string | null
  priorities: readonly string[]
  onSubmit: (quest: NewQuestInput) => void
  onClose: () => void
  onDraft?: (input: QuestDraftInput) => Promise<QuestDraft>
}

export function NewQuestForm({ open, pageTitle, busy, error, priorities, onSubmit, onClose, onDraft }: Props) {
  const t = useStrings()
  const dialog = useRef<HTMLDialogElement>(null)
  const [kind, setKind] = useState<QuestKind>('story')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [points, setPoints] = useState('')
  const [chosenPriority, setChosenPriority] = useState<string | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [before, setBefore] = useState<{ title: string; description: string } | null>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  useEffect(() => {
    if (open) {
      setKind('story')
      setTitle('')
      setDescription('')
      setPoints('')
      setChosenPriority(null)
      setDraftError(null)
      setBefore(null)
    }
  }, [open])

  const priority = chosenPriority ?? defaultPriority(priorities)
  const estimate = kind === 'epic' || points.trim() === '' ? null : Number(points)

  const draft = async () => {
    if (!onDraft) return
    setDrafting(true)
    setDraftError(null)
    try {
      const written = await onDraft({ kind, title, brief: description, points: estimate })
      setBefore({ title, description })
      setTitle(written.title)
      setDescription(written.description)
    } catch (reason: unknown) {
      setDraftError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setDrafting(false)
    }
  }

  const undo = () => {
    if (!before) return
    setTitle(before.title)
    setDescription(before.description)
    setBefore(null)
  }

  const reward =
    kind === 'epic'
      ? t.rewardChain
      : t.rewardPreview(
          formatNumber(experienceOf(levelOf(estimate)), t.locale),
          formatCoins(coinsFor(estimate, priority || null), t),
        )

  return (
    <dialog className="quest-form" ref={dialog} onCancel={onClose} aria-label={t.formTitle(pageTitle)}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit({ kind, title, description, points: estimate, priority: priority || null })
        }}
      >
        <h2>{t.formTitle(pageTitle)}</h2>

        <div className="kind" role="radiogroup" aria-label={t.fieldKind}>
          {(['story', 'epic'] as const).map((entry) => (
            <label key={entry}>
              <input
                type="radio"
                name="kind"
                value={entry}
                checked={kind === entry}
                onChange={() => setKind(entry)}
              />
              {t.kinds[entry]}
            </label>
          ))}
        </div>

        <label>
          {t.fieldTitle}
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={255}
            required
            autoFocus
          />
        </label>

        <label>
          {t.fieldBrief}
          <textarea
            value={description}
            rows={rowsFor(description)}
            placeholder={onDraft ? t.briefPlaceholder : undefined}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        {onDraft ? (
          <div className="draft">
            <button
              type="button"
              className="btn"
              onClick={() => void draft()}
              disabled={drafting || busy || (title.trim() === '' && description.trim() === '')}
              title={t.draftHint}
            >
              {drafting ? t.drafting : t.draft}
            </button>
            {before ? (
              <>
                <span className="form-note" role="status">
                  {t.draftNote}
                </span>
                <button type="button" className="btn" onClick={undo} disabled={drafting}>
                  {t.draftUndo}
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {draftError && <p className="form-error">{draftError}</p>}

        <div className="row">
          {kind === 'story' ? (
            <label>
              {t.fieldPoints}
              <input
                type="number"
                min="0"
                step="0.5"
                value={points}
                onChange={(event) => setPoints(event.target.value)}
              />
            </label>
          ) : null}
          <label>
            {t.fieldPriority}
            <select value={priority} onChange={(event) => setChosenPriority(event.target.value)}>
              <option value="">{t.priorityDefault}</option>
              {priorities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>

        <p className="form-note">{reward}</p>

        {error && <p className="form-error">{error}</p>}

        <div className="actions">
          <button type="submit" className="btn btn-primary" disabled={busy || drafting}>
            {busy ? t.submitting : t.submit}
          </button>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
