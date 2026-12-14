import { type ReactNode, useEffect, useState } from 'react'
import {
  type BoardSettings,
  type BoardSummary,
  FILE_BOARD,
  type JiraTeam,
  type SettingsMember,
  type SettingsView,
  type TokenChange,
} from '../../shared/settings.js'
import { savePref, storedPref, timerAsks } from '../prefs.js'
import { deleteBoard, getBoardSettings, getJiraTeamMembers, getJiraTeams, getSettings, openTeamBoard, saveSettings } from '../api.js'
import { useText } from '../i18n.js'
import { Window } from './Window.js'

const TEXT = {
  de: {
    title: 'Einstellungen',
    intro:
      'Das Board zeigt bisher die Vorgaben. Leg das Board deines Teams an oder nimm eins, das schon jemand angelegt hat — ab zwei Boards wechselst du oben über Reiter.',
    readOnly: 'Speichern geht nur angemeldet und mit Datenbank — du siehst die wirksamen Werte.',
    loading: 'Lade …',
    personal: 'Persönlich',
    personalHint:
      'Gilt nur für dich, auf jedem Gerät. Sprache und Ton stellst du oben neben dem Zahnrad ein, die Jahreszeit im Profil.',
    display: 'Anzeige',
    boardGroup: 'Board',
    boardHint: 'Gilt für alle, die dieses Board als Reiter haben.',
    tabs: 'Deine Reiter',
    tabsHint:
      'Ab zwei Reitern erscheint oben die Leiste zum Wechseln. Der erste ist der, mit dem das Board startet. Boards deines Jira-Teams kommen von selbst dazu; entfernen blendet sie nur für dich aus.',
    automatic: 'aus deinem Jira-Team',
    noTabs: 'Noch kein Reiter — es gilt die Vorgabe.',
    up: (name: string) => `${name} nach vorn`,
    down: (name: string) => `${name} nach hinten`,
    unlink: (name: string) => `${name} als Reiter entfernen`,
    edit: (name: string) => `${name} bearbeiten`,
    pick: 'Team hinzufügen',
    link: 'Als Reiter hinzufügen',
    create: 'Neues Board anlegen',
    users: (count: number) => (count === 1 ? '1 Person' : `${count} Personen`),
    board: (name: string) => `Board „${name}“`,
    newBoard: 'Neues Board',
    boardName: 'Name des Boards — so heißt der Reiter',
    fileBoard: 'Die Vorgabe kommt aus der Konfiguration und ist hier nur lesbar.',
    copy: 'Als neues Board übernehmen',
    sharedHint: (count: number) =>
      `Boards sind gemeinsam: Änderungen sehen alle, die es als Reiter haben (${count === 1 ? '1 Person' : `${count} Personen`}).`,
    remove: 'Board löschen',
    gitlab: 'GitLab — Build-Ampel und Merge Requests',
    groups: 'Gruppen, je Zeile eine, voller Pfad (ceyoniq/fe/ki)',
    exclude: 'Ausschluss, je Zeile ein Glob (ceyoniq/fe/ki/alt*)',
    jira: 'Jira — Sprint und Epics',
    boardId: 'Sprint- oder Kanban-Board (Nummer aus rapidView=…)',
    jql: 'Oder freie Abfrage, wenn kein Board gesetzt ist',
    epicsBoardId: 'Epic-Board (Nummer)',
    epicsJql: 'Oder Epic-Abfrage — schlägt das Epic-Board',
    weeks: 'Wochen-Komponenten, je Zeile eine — leer lassen, wenn das Team ohne Wochen plant',
    team: 'Team — linke Spalte mit Commits',
    jiraTeam: 'Team aus Jira (Insight-Schlüssel wie ITSM-26486) — wer drinsteht, gehört zum Board und hat den Reiter',
    jiraTeamHint: 'Die Mitglieder kommen aus Jira. Hier nur GitLab-Benutzer ergänzen oder Gäste eintragen.',
    takeMembers: 'Mitglieder aus Jira übernehmen',
    name: 'Name',
    gitlabUser: 'GitLab-Benutzer',
    email: 'Adresse oder Jira-Benutzer',
    removeMember: (name: string) => `${name || 'Zeile'} entfernen`,
    add: 'Person hinzufügen',
    tokens: 'Persönliche Tokens — nötig, gelten für alle deine Reiter',
    tokensHint:
      'Das Board liest nur mit deinen eigenen Tokens und zeigt dir genau das, was du in GitLab und Jira selbst sehen darfst. Ohne Token bleiben die Kacheln leer. Tokens verlassen den Server nie wieder.',
    tokensOff: 'SETTINGS_KEY fehlt auf dem Server — persönliche Tokens lassen sich nicht speichern.',
    timerAsk: 'Beim Laden fragen, ob der Timer starten soll (auf allen Geräten)',
    hideCommits: 'Meine Commits nicht zeigen (auf allen Boards)',
    gitlabToken: 'GitLab-Token (read_api)',
    jiraToken: 'Jira-Token',
    stored: 'hinterlegt — leer lassen behält ihn',
    drop: 'entfernen',
    save: 'Speichern',
    saving: 'Speichere …',
    later: 'Später',
    notNumber: (what: string) => `${what}: bitte nur die Nummer eintragen`,
  },
  en: {
    title: 'Settings',
    intro:
      "The board shows the defaults so far. Set up your team's board or take one someone already created — with two boards or more you switch between them with tabs at the top.",
    readOnly: 'Saving needs a sign-in and a database — these are the values in effect.',
    loading: 'Loading …',
    personal: 'Personal',
    personalHint: 'Only for you, on every device. Language and sound sit next to the gear at the top, the season in the profile.',
    display: 'Display',
    boardGroup: 'Board',
    boardHint: 'For everyone who has this board as a tab.',
    tabs: 'Your tabs',
    tabsHint:
      'From two tabs on, a bar to switch appears at the top. The first one is where the board starts. Boards of your Jira team are added on their own; removing one hides it for you only.',
    automatic: 'from your Jira team',
    noTabs: 'No tab yet — the defaults apply.',
    up: (name: string) => `Move ${name} forward`,
    down: (name: string) => `Move ${name} back`,
    unlink: (name: string) => `Remove ${name} from the tabs`,
    edit: (name: string) => `Edit ${name}`,
    pick: 'Add a team',
    link: 'Add as tab',
    create: 'Create a new board',
    users: (count: number) => (count === 1 ? '1 person' : `${count} people`),
    board: (name: string) => `Board “${name}”`,
    newBoard: 'New board',
    boardName: 'Board name — the tab is called this',
    fileBoard: 'The defaults come from the configuration and are read-only here.',
    copy: 'Take over as a new board',
    sharedHint: (count: number) =>
      `Boards are shared: everyone who has it as a tab sees your changes (${count === 1 ? '1 person' : `${count} people`}).`,
    remove: 'Delete board',
    gitlab: 'GitLab — build lights and merge requests',
    groups: 'Groups, one per line, full path (ceyoniq/fe/ki)',
    exclude: 'Exclusions, one glob per line (ceyoniq/fe/ki/old*)',
    jira: 'Jira — sprint and epics',
    boardId: 'Sprint or Kanban board (number from rapidView=…)',
    jql: 'Or a free query when no board is set',
    epicsBoardId: 'Epic board (number)',
    epicsJql: 'Or an epic query — beats the epic board',
    weeks: 'Week components, one per line — leave empty when the team plans without weeks',
    team: 'Team — left column with commits',
    jiraTeam: 'Team from Jira (Insight key such as ITSM-26486) — whoever is in it belongs to the board and gets the tab',
    jiraTeamHint: 'The members come from Jira. Only add GitLab users or guests here.',
    takeMembers: 'Take over the members from Jira',
    name: 'Name',
    gitlabUser: 'GitLab user',
    email: 'Address or Jira user',
    removeMember: (name: string) => `Remove ${name || 'row'}`,
    add: 'Add person',
    tokens: 'Personal tokens — required, used on all your tabs',
    tokensHint:
      'The board reads only with your own tokens and shows exactly what you may see in GitLab and Jira yourself. Without a token the tiles stay empty. Tokens never leave the server again.',
    tokensOff: 'SETTINGS_KEY is missing on the server — personal tokens cannot be stored.',
    timerAsk: 'Ask on load whether to start the timer (all devices)',
    hideCommits: 'Do not show my commits (on all boards)',
    gitlabToken: 'GitLab token (read_api)',
    jiraToken: 'Jira token',
    stored: 'stored — leave empty to keep it',
    drop: 'remove',
    save: 'Save',
    saving: 'Saving …',
    later: 'Later',
    notNumber: (what: string) => `${what}: please enter the number only`,
  },
}

interface Draft {
  id: number | null
  editable: boolean
  users: number
  name: string
  groups: string
  exclude: string
  boardId: string
  jql: string
  epicsBoardId: string
  epicsJql: string
  weeks: string
  jiraTeam: string
  team: SettingsMember[]
}

type TextField = Exclude<keyof Draft, 'team' | 'id' | 'editable' | 'users'>

interface TokenDraft {
  value: string
  drop: boolean
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const draftOf = (board: BoardSummary | null, name: string, settings: BoardSettings): Draft => ({
  id: board?.id ?? null,
  editable: board?.editable ?? true,
  users: board?.users ?? 0,
  name,
  groups: settings.gitlab.groups.join('\n'),
  exclude: settings.gitlab.exclude.join('\n'),
  boardId: settings.jira.boardId == null ? '' : String(settings.jira.boardId),
  jql: settings.jira.jql ?? '',
  epicsBoardId: settings.jira.epicsBoardId == null ? '' : String(settings.jira.epicsBoardId),
  epicsJql: settings.jira.epicsJql ?? '',
  weeks: settings.jira.weekComponents.join('\n'),
  jiraTeam: settings.jira.team ?? '',
  team: settings.team.map((member) => ({ ...member })),
})

const EMPTY: BoardSettings = {
  gitlab: { groups: [], exclude: [] },
  jira: { boardId: null, jql: null, epicsBoardId: null, epicsJql: null, weekComponents: [], team: null },
  team: [],
}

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
    team: blank(draft.jiraTeam),
  },
  team: draft.team
    .map((member) => ({
      name: member.name.trim(),
      gitlabUser: blank(member.gitlabUser ?? ''),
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
const small = 'red-button h-8 px-3 text-[12px] tracking-[0.02em]'
const icon = 'rounded px-1.5 text-[14px] text-muted hover:bg-white/10 hover:text-ink disabled:opacity-40'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-2 border-t border-rule pt-3">
      <legend className="pr-2 text-[11px] font-semibold tracking-[0.08em] text-ink-2 uppercase">{title}</legend>
      {children}
    </fieldset>
  )
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-3 rounded-md border border-rule p-3">
      <header className="grid gap-0.5">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        <p className="text-[11px] text-muted">{hint}</p>
      </header>
      {children}
    </section>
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

export const offersIntro = (view: SettingsView) => view.canSave && !view.quiet && view.linked.length === 0

const move = (list: readonly number[], from: number, to: number) => {
  const next = [...list]
  const [entry] = next.splice(from, 1)
  next.splice(to, 0, entry!)
  return next
}

export function SettingsWindow({
  intro = false,
  active = null,
  onClose,
  onSaved,
}: {
  intro?: boolean
  active?: number | null
  onClose: () => void
  onSaved: () => void
}) {
  const t = useText(TEXT)
  const [view, setView] = useState<SettingsView | null>(null)
  const [links, setLinks] = useState<number[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [touched, setTouched] = useState(false)
  const [candidate, setCandidate] = useState('')
  const [timerAsk, setTimerAsk] = useState(() => timerAsks(storedPref('timerAsk')))
  const [hideCommits, setHideCommits] = useState(() => storedPref('hideCommits') === 'on')
  const [jiraTeams, setJiraTeams] = useState<JiraTeam[]>([])
  const [gitlabToken, setGitlabToken] = useState(NO_TOKEN)
  const [jiraToken, setJiraToken] = useState(NO_TOKEN)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fail = (failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure))

  const edit = async (board: BoardSummary) => {
    setError(null)
    try {
      const loaded = await getBoardSettings(board.id)
      setDraft(draftOf(loaded, loaded.name, loaded.settings))
      setTouched(false)
    } catch (failure) {
      fail(failure)
    }
  }

  useEffect(() => {
    let live = true
    getJiraTeams()
      .then((teams) => live && setJiraTeams(teams))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  const takeMembers = async (from: Draft) => {
    setError(null)
    try {
      const members = await getJiraTeamMembers(from.jiraTeam.trim())
      const same = (row: SettingsMember, member: { name: string; email: string | null }) =>
        row.name.toLowerCase() === member.name.toLowerCase() ||
        (member.email != null && row.email != null && row.email.toLowerCase() === member.email.toLowerCase())
      const added = members
        .filter((member) => !from.team.some((row) => same(row, member)))
        .map((member) => ({ name: member.name, gitlabUser: null, email: member.email }))
      change({ team: [...from.team, ...added] })
    } catch (failure) {
      fail(failure)
    }
  }

  useEffect(() => {
    let live = true
    getSettings()
      .then(async (loaded) => {
        if (!live) return
        setView(loaded)
        setLinks(loaded.linked)
        const shown = active ?? loaded.linked[0] ?? FILE_BOARD
        const board = loaded.boards.find((entry) => entry.id === shown) ?? loaded.boards[0]!
        const settings = await getBoardSettings(board.id)
        if (live) setDraft(draftOf(settings, settings.name, settings.settings))
      })
      .catch((failure: unknown) => live && fail(failure))
    return () => {
      live = false
    }
  }, [active])

  const locked = busy || !view?.canSave
  const boardLocked = locked || !draft?.editable
  const change = (next: Partial<Draft>) => {
    setTouched(true)
    setDraft((current) => (current ? { ...current, ...next } : current))
  }
  const field = (key: TextField) => ({
    value: draft?.[key] ?? '',
    disabled: boardLocked,
    onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }),
  })
  const setMember = (index: number, update: Partial<SettingsMember>) =>
    change({ team: draft!.team.map((member, at) => (at === index ? { ...member, ...update } : member)) })

  const named = (id: number) => view?.boards.find((board) => board.id === id)
  const withBoard = new Set(view?.boards.map((board) => board.team) ?? [])
  const offered = [
    ...(view?.boards ?? [])
      .filter((board) => board.team != null && !links.includes(board.id))
      .map((board) => ({ value: `board:${board.id}`, label: `${board.name} · ${t.users(board.users)}` })),
    ...jiraTeams.filter((team) => !withBoard.has(team.key)).map((team) => ({ value: `team:${team.key}`, label: team.name })),
  ].sort((a, b) => a.label.localeCompare(b.label, 'de'))

  const addCandidate = async () => {
    const [kind, value] = candidate.split(/:(.*)/) as [string, string]
    setCandidate('')
    let id = Number(value)
    let boards = view!.boards
    if (kind === 'team') {
      setBusy(true)
      setError(null)
      try {
        ;({ id, boards } = await openTeamBoard(value))
        setView((current) => (current ? { ...current, boards } : current))
      } catch (failure) {
        fail(failure)
        return
      } finally {
        setBusy(false)
      }
    }
    setLinks((current) => [...current, id])
    const board = boards.find((entry) => entry.id === id)
    if (board && !touched) void edit(board)
  }

  async function run(work: () => Promise<SettingsView>) {
    setBusy(true)
    setError(null)
    try {
      await work()
      onSaved()
    } catch (failure) {
      fail(failure)
      setBusy(false)
    }
  }

  const submit = () => {
    if (!draft) return
    let board
    try {
      board =
        draft.editable && (touched || draft.id == null)
          ? { id: draft.id, name: draft.name, settings: settingsOfDraft(draft, t) }
          : undefined
    } catch (failure) {
      fail(failure)
      return
    }
    void run(async () => {
      if (timerAsk !== timerAsks(storedPref('timerAsk'))) await savePref('timerAsk', timerAsk)
      if (hideCommits !== (storedPref('hideCommits') === 'on')) await savePref('hideCommits', hideCommits)
      return saveSettings({ links, board, tokens: { gitlab: tokenChange(gitlabToken), jira: tokenChange(jiraToken) } })
    })
  }

  const copyAsNew = (from: Draft) => {
    setDraft({ ...from, id: null, editable: true, users: 0, name: '' })
    setTouched(true)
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

        {view?.canSave ? (
          <Group title={t.personal} hint={t.personalHint}>
            <Section title={t.display}>
              <label className="flex items-center gap-2 text-[12px] text-ink-2">
                <input
                  type="checkbox"
                  className={check}
                  checked={timerAsk}
                  disabled={busy}
                  onChange={(event) => setTimerAsk(event.target.checked)}
                />
                {t.timerAsk}
              </label>
              <label className="flex items-center gap-2 text-[12px] text-ink-2">
                <input
                  type="checkbox"
                  className={check}
                  checked={hideCommits}
                  disabled={busy}
                  onChange={(event) => setHideCommits(event.target.checked)}
                />
                {t.hideCommits}
              </label>
            </Section>
            <Section title={t.tabs}>
              <p className="text-[11px] text-muted">{links.length ? t.tabsHint : t.noTabs}</p>
              <ol className="grid gap-1">
                {links.map((id, index) => {
                  const board = named(id)
                  if (!board) return null
                  return (
                    <li key={id} className="flex items-center gap-2 text-[12px]">
                      <span className="num w-5 text-muted">{index + 1}.</span>
                      <button
                        type="button"
                        aria-label={t.edit(board.name)}
                        disabled={busy}
                        onClick={() => void edit(board)}
                        className={`text-left hover:text-ink ${draft?.id === id ? 'font-semibold text-ink' : 'text-ink-2'}`}
                      >
                        {board.name}
                      </button>
                      <span className="text-[11px] text-muted">{t.users(board.users)}</span>
                      {view.automatic.includes(id) ? (
                        <span className="rounded bg-accent/15 px-1.5 text-[10px] text-ink-2">{t.automatic}</span>
                      ) : null}
                      <span className="flex-1" />
                      <button
                        type="button"
                        aria-label={t.up(board.name)}
                        disabled={busy || index === 0}
                        onClick={() => setLinks(move(links, index, index - 1))}
                        className={icon}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={t.down(board.name)}
                        disabled={busy || index === links.length - 1}
                        onClick={() => setLinks(move(links, index, index + 1))}
                        className={icon}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        aria-label={t.unlink(board.name)}
                        disabled={busy}
                        onClick={() => setLinks(links.filter((entry) => entry !== id))}
                        className={icon}
                      >
                        ×
                      </button>
                    </li>
                  )
                })}
              </ol>
              <div className="flex items-end gap-2">
                {offered.length ? (
                  <>
                    <label className={`${label} min-w-56`}>
                      {t.pick}
                      <select
                        className={input}
                        value={candidate}
                        disabled={busy}
                        onChange={(event) => setCandidate(event.target.value)}
                      >
                        <option value="" />
                        {offered.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={busy || !candidate}
                      onClick={() => void addCandidate()}
                      className={small}
                    >
                      {t.link}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDraft(draftOf(null, '', EMPTY))
                    setTouched(true)
                  }}
                  className={`${small} ml-auto`}
                >
                  {t.create}
                </button>
              </div>
            </Section>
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
          </Group>
        ) : null}

        {draft ? (
          <Group title={t.boardGroup} hint={t.boardHint}>
            <Section title={draft.id == null ? t.newBoard : t.board(draft.name)}>
              {draft.editable ? (
                draft.id != null ? (
                  <p className="text-[11px] text-muted">{t.sharedHint(draft.users)}</p>
                ) : null
              ) : (
                <p className="flex items-center gap-3 text-[11px] text-muted">
                  {t.fileBoard}
                  {view?.canSave ? (
                    <button type="button" disabled={busy} onClick={() => copyAsNew(draft)} className={small}>
                      {t.copy}
                    </button>
                  ) : null}
                </p>
              )}
              <label className={label}>
                {t.boardName}
                <input className={input} {...field('name')} />
              </label>
            </Section>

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
              <label className={label}>
                {t.jiraTeam}
                <span className="flex items-center gap-2">
                  <input list="jira-teams" className={input} {...field('jiraTeam')} />
                  <span className="shrink-0 text-[12px] text-ink-2">
                    {jiraTeams.find((team) => team.key === draft.jiraTeam.trim())?.name ?? ''}
                  </span>
                </span>
                <datalist id="jira-teams">
                  {jiraTeams.map((team) => (
                    <option key={team.key} value={team.key} label={team.name} />
                  ))}
                </datalist>
              </label>
              {draft.jiraTeam.trim() ? (
                <p className="flex items-center gap-3 text-[11px] text-muted">
                  {t.jiraTeamHint}
                  <button
                    type="button"
                    disabled={boardLocked}
                    onClick={() => void takeMembers(draft)}
                    className={small}
                  >
                    {t.takeMembers}
                  </button>
                </p>
              ) : null}
              <div className="grid grid-cols-[1fr_1fr_1.4fr_auto] items-center gap-x-2 gap-y-1.5 text-[11px] text-muted">
                <span>{t.name}</span>
                <span>{t.gitlabUser}</span>
                <span>{t.email}</span>
                <span />
                {draft.team.map((member, index) => (
                  <div key={index} className="contents">
                    <input
                      aria-label={`${t.name} ${index + 1}`}
                      className={input}
                      value={member.name}
                      disabled={boardLocked}
                      onChange={(event) => setMember(index, { name: event.target.value })}
                    />
                    <input
                      aria-label={`${t.gitlabUser} ${index + 1}`}
                      className={input}
                      value={member.gitlabUser ?? ''}
                      disabled={boardLocked}
                      onChange={(event) => setMember(index, { gitlabUser: event.target.value })}
                    />
                    <input
                      aria-label={`${t.email} ${index + 1}`}
                      className={input}
                      value={member.email ?? ''}
                      disabled={boardLocked}
                      onChange={(event) => setMember(index, { email: event.target.value })}
                    />
                    <button
                      type="button"
                      aria-label={t.removeMember(member.name)}
                      disabled={boardLocked}
                      onClick={() => change({ team: draft.team.filter((_, at) => at !== index) })}
                      className={icon}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={boardLocked}
                onClick={() => change({ team: [...draft.team, { name: '', gitlabUser: null, email: null }] })}
                className={`${small} justify-self-start`}
              >
                {t.add}
              </button>
            </Section>

          </Group>
        ) : null}

        {error ? (
          <p role="alert" className="text-[12px] text-serious">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-rule pt-3">
          {view?.canSave && draft?.editable && draft.id != null ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => deleteBoard(draft.id!))}
              className={`${action} mr-auto`}
            >
              {t.remove}
            </button>
          ) : null}
          {intro ? (
            <button type="button" onClick={onClose} className={action}>
              {t.later}
            </button>
          ) : null}
          <button type="submit" disabled={locked || !draft} className={`${action} font-semibold`}>
            {busy ? t.saving : t.save}
          </button>
        </div>
      </form>
    </Window>
  )
}
