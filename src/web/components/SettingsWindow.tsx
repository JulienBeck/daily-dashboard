import { type ReactNode, useEffect, useState } from 'react'
import type { BoardSettings, SettingsMember, SettingsView, TokenChange } from '../../shared/settings.js'
import { getSettings, resetSettings, saveSettings } from '../api.js'
import { useText } from '../i18n.js'
import { Window } from './Window.js'

const TEXT = {
  de: {
    title: 'Einstellungen',
    intro:
      'Das Board zeigt bisher die Vorgaben. Trag hier dein Team, deine Boards und deine Gruppen ein — gespeichert wird nur für dich.',
    readOnly: 'Speichern geht nur angemeldet und mit Datenbank — du siehst die wirksamen Werte.',
    loading: 'Lade …',
    gitlab: 'GitLab — Build-Ampel und Merge Requests',
    groups: 'Gruppen, je Zeile eine, voller Pfad (ceyoniq/fe/ki)',
    exclude: 'Ausschluss, je Zeile ein Glob (ceyoniq/fe/ki/alt*)',
    jira: 'Jira — Sprint und Epics',
    boardId: 'Sprint- oder Kanban-Board (Nummer aus rapidView=…)',
    jql: 'Oder freie Abfrage, wenn kein Board gesetzt ist',
    epicsBoardId: 'Epic-Board (Nummer)',
    epicsJql: 'Oder Epic-Abfrage — schlägt das Epic-Board',
    weeks: 'Wochen-Komponenten, je Zeile eine',
    team: 'Team — linke Spalte mit Commits',
    name: 'Name',
    gitlabUser: 'GitLab-Benutzer',
    email: 'Adresse oder Jira-Benutzer',
    self: 'ich',
    selfHint: 'Commits über den eigenen Token lesen — braucht einen persönlichen GitLab-Token',
    remove: (name: string) => `${name || 'Zeile'} entfernen`,
    add: 'Person hinzufügen',
    tokens: 'Persönliche Tokens — optional',
    tokensHint: 'Ohne eigenen Token liest das Board mit dem gemeinsamen. Tokens verlassen den Server nie wieder.',
    tokensOff: 'SETTINGS_KEY fehlt auf dem Server — persönliche Tokens lassen sich nicht speichern.',
    gitlabToken: 'GitLab-Token (read_api)',
    jiraToken: 'Jira-Token',
    stored: 'hinterlegt — leer lassen behält ihn',
    drop: 'entfernen',
    save: 'Speichern',
    saving: 'Speichere …',
    reset: 'Auf Vorgabe zurücksetzen',
    later: 'Später',
    notNumber: (what: string) => `${what}: bitte nur die Nummer eintragen`,
  },
  en: {
    title: 'Settings',
    intro:
      'The board shows the defaults so far. Enter your team, boards and groups here — they are saved for you only.',
    readOnly: 'Saving needs a sign-in and a database — these are the values in effect.',
    loading: 'Loading …',
    gitlab: 'GitLab — build lights and merge requests',
    groups: 'Groups, one per line, full path (ceyoniq/fe/ki)',
    exclude: 'Exclusions, one glob per line (ceyoniq/fe/ki/old*)',
    jira: 'Jira — sprint and epics',
    boardId: 'Sprint or Kanban board (number from rapidView=…)',
    jql: 'Or a free query when no board is set',
    epicsBoardId: 'Epic board (number)',
    epicsJql: 'Or an epic query — beats the epic board',
    weeks: 'Week components, one per line',
    team: 'Team — left column with commits',
    name: 'Name',
    gitlabUser: 'GitLab user',
    email: 'Address or Jira user',
    self: 'me',
    selfHint: 'Read commits through your own token — needs a personal GitLab token',
    remove: (name: string) => `Remove ${name || 'row'}`,
    add: 'Add person',
    tokens: 'Personal tokens — optional',
    tokensHint: 'Without your own token the board reads with the shared one. Tokens never leave the server again.',
    tokensOff: 'SETTINGS_KEY is missing on the server — personal tokens cannot be stored.',
    gitlabToken: 'GitLab token (read_api)',
    jiraToken: 'Jira token',
    stored: 'stored — leave empty to keep it',
    drop: 'remove',
    save: 'Save',
    saving: 'Saving …',
    reset: 'Reset to defaults',
    later: 'Later',
    notNumber: (what: string) => `${what}: please enter the number only`,
  },
}

interface Draft {
  groups: string
  exclude: string
  boardId: string
  jql: string
  epicsBoardId: string
  epicsJql: string
  weeks: string
  team: SettingsMember[]
}

interface TokenDraft {
  value: string
  drop: boolean
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const draftOf = (settings: BoardSettings): Draft => ({
  groups: settings.gitlab.groups.join('\n'),
  exclude: settings.gitlab.exclude.join('\n'),
  boardId: settings.jira.boardId == null ? '' : String(settings.jira.boardId),
  jql: settings.jira.jql ?? '',
  epicsBoardId: settings.jira.epicsBoardId == null ? '' : String(settings.jira.epicsBoardId),
  epicsJql: settings.jira.epicsJql ?? '',
  weeks: settings.jira.weekComponents.join('\n'),
  team: settings.team.map((member) => ({ ...member })),
})

const blank = (text: string) => (text.trim() ? text.trim() : null)

function number(text: string, what: string): number | null {
  const value = text.trim()
  if (!value) return null
  if (!/^\d+$/.test(value)) throw new Error(what)
  return Number(value)
}

const settingsOfDraft = (draft: Draft, t: (typeof TEXT)['de']): BoardSettings => ({
  gitlab: { groups: lines(draft.groups), exclude: lines(draft.exclude) },
  jira: {
    boardId: number(draft.boardId, t.notNumber(t.boardId)),
    jql: blank(draft.jql),
    epicsBoardId: number(draft.epicsBoardId, t.notNumber(t.epicsBoardId)),
    epicsJql: blank(draft.epicsJql),
    weekComponents: lines(draft.weeks),
  },
  team: draft.team
    .map((member) => ({
      name: member.name.trim(),
      gitlabUser: blank(member.gitlabUser ?? ''),
      self: member.self,
      email: blank(member.email ?? ''),
    }))
    .filter((member) => member.name),
})

const tokenChange = (token: TokenDraft): TokenChange => {
  if (token.drop) return null
  return token.value.trim() ? token.value.trim() : undefined
}

const input = 'w-full rounded-md border border-rule bg-black/30 px-2.5 py-1.5 text-[12px] text-ink placeholder:text-muted disabled:opacity-60'
const label = 'grid gap-1 text-[11px] text-muted'
const area = `${input} scroller resize-y`
const check = 'accent-[var(--accent)] disabled:opacity-60'
const action = 'red-button h-9 px-4 text-[13px] tracking-[0.02em]'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-2 border-t border-rule pt-3">
      <legend className="pr-2 text-[11px] font-semibold tracking-[0.08em] text-ink-2 uppercase">{title}</legend>
      {children}
    </fieldset>
  )
}

function TokenField({
  title,
  stored,
  token,
  disabled,
  onChange,
  dropLabel,
  storedHint,
}: {
  title: string
  stored: boolean
  token: TokenDraft
  disabled: boolean
  onChange: (token: TokenDraft) => void
  dropLabel: string
  storedHint: string
}) {
  return (
    <label className={label}>
      {title}
      <span className="flex items-center gap-2">
        <input
          type="password"
          autoComplete="off"
          className={input}
          value={token.value}
          disabled={disabled || token.drop}
          placeholder={stored ? storedHint : ''}
          onChange={(event) => onChange({ ...token, value: event.target.value })}
        />
        {stored ? (
          <span className="flex shrink-0 items-center gap-1">
            <input
              type="checkbox"
              className={check}
              checked={token.drop}
              disabled={disabled}
              aria-label={`${title}: ${dropLabel}`}
              onChange={(event) => onChange({ value: '', drop: event.target.checked })}
            />
            {dropLabel}
          </span>
        ) : null}
      </span>
    </label>
  )
}

const NO_TOKEN: TokenDraft = { value: '', drop: false }

export function SettingsWindow({
  intro = false,
  onClose,
  onSaved,
}: {
  intro?: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const t = useText(TEXT)
  const [view, setView] = useState<SettingsView | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [gitlabToken, setGitlabToken] = useState(NO_TOKEN)
  const [jiraToken, setJiraToken] = useState(NO_TOKEN)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    getSettings()
      .then((loaded) => {
        if (!live) return
        setView(loaded)
        setDraft(draftOf(loaded.settings))
      })
      .catch((failure: unknown) => live && setError(String(failure instanceof Error ? failure.message : failure)))
    return () => {
      live = false
    }
  }, [])

  const locked = busy || !view?.canSave
  const field = (key: Exclude<keyof Draft, 'team'>) => ({
    value: draft?.[key] ?? '',
    disabled: locked,
    onChange: (event: { target: { value: string } }) =>
      setDraft((current) => (current ? { ...current, [key]: event.target.value } : current)),
  })
  const setMember = (index: number, change: Partial<SettingsMember>) =>
    setDraft((current) =>
      current
        ? {
            ...current,
            team: current.team.map((member, at) =>
              at === index ? { ...member, ...change } : change.self ? { ...member, self: false } : member,
            ),
          }
        : current,
    )

  async function run(work: () => Promise<SettingsView>) {
    setBusy(true)
    setError(null)
    try {
      await work()
      onSaved()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      setBusy(false)
    }
  }

  const submit = () => {
    if (!draft) return
    void run(() =>
      saveSettings({
        settings: settingsOfDraft(draft, t),
        tokens: { gitlab: tokenChange(gitlabToken), jira: tokenChange(jiraToken) },
      }),
    )
  }

  return (
    <Window label={t.title} onClose={onClose} wide>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="scroller grid max-h-[80vh] gap-3 pr-2">
        <h2 className="text-[15px] font-semibold">{t.title}</h2>
        {intro ? <p className="text-[12px] text-ink-2">{t.intro}</p> : null}
        {view && !view.canSave ? <p className="text-[12px] text-warning">{t.readOnly}</p> : null}
        {!draft && !error ? <p className="text-[12px] text-muted">{t.loading}</p> : null}

        {draft ? (
          <>
            <Section title={t.gitlab}>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>
                  {t.groups}
                  <textarea rows={4} className={area} {...field('groups')} />
                </label>
                <label className={label}>
                  {t.exclude}
                  <textarea rows={4} className={area} {...field('exclude')} />
                </label>
              </div>
            </Section>

            <Section title={t.jira}>
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>
                  {t.boardId}
                  <input inputMode="numeric" className={input} {...field('boardId')} />
                </label>
                <label className={label}>
                  {t.epicsBoardId}
                  <input inputMode="numeric" className={input} {...field('epicsBoardId')} />
                </label>
                <label className={label}>
                  {t.jql}
                  <textarea rows={2} className={area} {...field('jql')} />
                </label>
                <label className={label}>
                  {t.epicsJql}
                  <textarea rows={2} className={area} {...field('epicsJql')} />
                </label>
                <label className={label}>
                  {t.weeks}
                  <textarea rows={2} className={area} {...field('weeks')} />
                </label>
              </div>
            </Section>

            <Section title={t.team}>
              <div className="grid grid-cols-[1fr_1fr_1.4fr_auto_auto] items-center gap-x-2 gap-y-1.5 text-[11px] text-muted">
                <span>{t.name}</span>
                <span>{t.gitlabUser}</span>
                <span>{t.email}</span>
                <span title={t.selfHint}>{t.self}</span>
                <span />
                {draft.team.map((member, index) => (
                  <div key={index} className="contents">
                    <input
                      aria-label={`${t.name} ${index + 1}`}
                      className={input}
                      value={member.name}
                      disabled={locked}
                      onChange={(event) => setMember(index, { name: event.target.value })}
                    />
                    <input
                      aria-label={`${t.gitlabUser} ${index + 1}`}
                      className={input}
                      value={member.gitlabUser ?? ''}
                      disabled={locked}
                      onChange={(event) => setMember(index, { gitlabUser: event.target.value })}
                    />
                    <input
                      aria-label={`${t.email} ${index + 1}`}
                      className={input}
                      value={member.email ?? ''}
                      disabled={locked}
                      onChange={(event) => setMember(index, { email: event.target.value })}
                    />
                    <input
                      type="checkbox"
                      className={check}
                      aria-label={`${t.self} ${index + 1}`}
                      title={t.selfHint}
                      checked={member.self}
                      disabled={locked}
                      onChange={(event) => setMember(index, { self: event.target.checked })}
                    />
                    <button
                      type="button"
                      aria-label={t.remove(member.name)}
                      disabled={locked}
                      onClick={() =>
                        setDraft((current) =>
                          current ? { ...current, team: current.team.filter((_, at) => at !== index) } : current,
                        )
                      }
                      className="rounded px-1.5 text-[14px] text-muted hover:bg-white/10 hover:text-ink disabled:opacity-50"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={locked}
                onClick={() =>
                  setDraft((current) =>
                    current
                      ? { ...current, team: [...current.team, { name: '', gitlabUser: null, self: false, email: null }] }
                      : current,
                  )
                }
                className="red-button h-8 justify-self-start px-3 text-[12px] tracking-[0.02em]"
              >
                {t.add}
              </button>
            </Section>

            {view?.canSave ? (
              <Section title={t.tokens}>
                <p className="text-[11px] text-muted">{view.canStoreTokens ? t.tokensHint : t.tokensOff}</p>
                <div className="grid grid-cols-2 gap-3">
                  <TokenField
                    title={t.gitlabToken}
                    stored={view.tokens.gitlab}
                    token={gitlabToken}
                    disabled={busy || !view.canStoreTokens}
                    onChange={setGitlabToken}
                    dropLabel={t.drop}
                    storedHint={t.stored}
                  />
                  <TokenField
                    title={t.jiraToken}
                    stored={view.tokens.jira}
                    token={jiraToken}
                    disabled={busy || !view.canStoreTokens}
                    onChange={setJiraToken}
                    dropLabel={t.drop}
                    storedHint={t.stored}
                  />
                </div>
              </Section>
            ) : null}
          </>
        ) : null}

        {error ? (
          <p role="alert" className="text-[12px] text-serious">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-rule pt-3">
          {view?.saved && view.canSave ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(resetSettings)}
              className={`${action} mr-auto`}
            >
              {t.reset}
            </button>
          ) : null}
          {intro ? (
            <button type="button" onClick={onClose} className={action}>
              {t.later}
            </button>
          ) : null}
          <button
            type="submit"
            disabled={locked || !draft}
            className={`${action} font-semibold`}
          >
            {busy ? t.saving : t.save}
          </button>
        </div>
      </form>
    </Window>
  )
}
