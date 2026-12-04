import { useEffect, useRef, useState } from 'react'
import { coinsFor, experienceOf, formatNumber, levelOf } from '../../../shared/questlog/quest'
import type { Priorities, PriorityChoice, QuestDraft, QuestDraftInput, QuestKind } from '../../../shared/questlog/types'
import type { NewQuestInput } from '../api'
import { CoinRow } from '../icons'
import { useStrings } from '../strings'

const PREFERRED_PRIORITIES = ['mittel', 'medium', 'normal']

export function defaultPriority(choice: PriorityChoice | null): string {
  if (!choice) return ''
  if (choice.defaultId) return choice.defaultId
  return choice.options.find((option) => PREFERRED_PRIORITIES.includes(option.name.toLowerCase()))?.id ?? ''
}

export const rowsFor = (text: string) => Math.min(18, Math.max(5, text.split('\n').length + 1))

interface Props {
  open: boolean
  pageTitle: string
  sprint: boolean
  busy: boolean
  error: string | null
  priorities: Priorities | null
  onSubmit: (quest: NewQuestInput) => void
  onClose: () => void
  onDraft?: (input: QuestDraftInput) => Promise<QuestDraft>
}

export function NewQuestForm({ open, pageTitle, sprint, busy, error, priorities, onSubmit, onClose, onDraft }: Props) {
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

  const choice = priorities?.[kind] ?? null
  const options = choice?.options ?? []
  const priority =
    chosenPriority != null && (chosenPriority === '' || options.some((option) => option.id === chosenPriority))
      ? chosenPriority
      : defaultPriority(choice)
  const priorityName = options.find((option) => option.id === priority)?.name ?? null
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

  return (
    <dialog className="quest-form" ref={dialog} onCancel={onClose} aria-label={t.formTitle(pageTitle, sprint)}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit({ kind, title, description, points: estimate, priority: priority || null })
        }}
      >
        <h2>{t.formTitle(pageTitle, sprint)}</h2>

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
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {kind === 'epic' ? (
          <p className="form-note">{t.rewardChain}</p>
        ) : (
          <p className="form-note reward-preview">
            {t.rewardLabel}
            <strong>{formatNumber(experienceOf(levelOf(estimate)), t.locale)} XP</strong>
            <CoinRow {...coinsFor(estimate, priorityName)} />
          </p>
        )}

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
