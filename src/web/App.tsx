import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import type { BoardTab } from '../shared/settings.js'
import type { IssueRow } from '../shared/types.js'
import {
  nextSeason,
  nextSeasonStart,
  reminderActive,
  seasonByKey,
  seasonFor,
  workdaysBetween,
} from '../shared/season.js'
import {
  chooseBoard,
  getBoard,
  savePrefs,
  saveThemeName,
  getBurndown,
  getCalendar,
  getCommits,
  getEpics,
  getMergeRequests,
  getPipelines,
  getInbox,
  getMe,
  getProfile,
  getSettings,
  markRead,
  getSprint,
  moveIssue,
  moveIssueToWeek,
} from './api.js'
import { syncPrefs, timerAsks, usePref } from './prefs.js'
import { usePolled } from './usePolled.js'
import { Ampel } from './components/Ampel.js'
import { BoardTabs } from './components/BoardTabs.js'
import { MergeRequests } from './components/MergeRequests.js'
import { People } from './components/People.js'
import { InboxWindow, openCount } from './components/Inbox.js'
import { ProfileWindow } from './components/Profile.js'
import { warmStage } from './components/avatar/warm.js'
import { RewardDialog } from './components/RewardDialog.js'
import { SeasonDecor } from './components/SeasonDecor.js'
import { SeasonHeader } from './components/SeasonHeader.js'
import { offersIntro, SettingsWindow } from './components/SettingsWindow.js'
import { SprintTile } from './components/SprintTile.js'
import { Stories } from './components/Stories.js'
import { Timer } from './components/Timer.js'
import { IconStale } from './icons.js'

const QuestlogOverlay = lazy(() => import('./questlog/QuestlogOverlay.js'))

const dismissKey = (iso: string, board: number | null) => `theme-reminder-dismissed-${board ?? 'first'}-${iso}`

const BOARD_CHOSEN = 'dashboard-board'

function storedBoard(): number | null {
  const raw = localStorage.getItem(BOARD_CHOSEN)
  const id = raw == null ? Number.NaN : Number(raw)
  const board = Number.isSafeInteger(id) && id >= 0 ? id : null
  chooseBoard(board)
  return board
}

function Problem({ what, message }: { what: string; message: string }) {
  return (
    <section className="panel flex shrink-0 items-center gap-2.5 text-xs text-serious">
      <IconStale className="text-base shrink-0" />
      <span>
        {what}: {message}
      </span>
    </section>
  )
}

export function App() {
  const [clock, setClock] = useState(() => new Date())
  const [dismissed, setDismissed] = useState(false)
  const [questKey, setQuestKey] = useState<string | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [rewardKey, setRewardKey] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState<'intro' | 'edit' | null>(null)
  const [boardId, setBoardId] = useState(storedBoard)
  const timerAsk = timerAsks(usePref('timerAsk'))
  const [tabs, setTabs] = useState<BoardTab[]>([])
  const [mrsCollapsed, setMrsCollapsed] = useState(
    () => localStorage.getItem('mrs-collapsed') === 'true',
  )

  useEffect(() => {
    localStorage.setItem('mrs-collapsed', String(mrsCollapsed))
  }, [mrsCollapsed])

  useEffect(() => {
    let live = true
    syncPrefs()
      .then((signedIn) => (signedIn ? getSettings() : null))
      .then((view) => {
        if (live && view && offersIntro(view)) setSettingsOpen('intro')
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])

  const openSettings = useCallback(() => setSettingsOpen('edit'), [])
  const introDone = useCallback(async () => {
    if (settingsOpen === 'intro') await savePrefs({ quiet: true }).catch(() => undefined)
  }, [settingsOpen])
  const closeSettings = useCallback(() => {
    void introDone()
    setSettingsOpen(null)
  }, [introDone])
  const settingsSaved = useCallback(() => {
    void introDone().then(() => window.location.reload())
  }, [introDone])

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [])

  const forced = useMemo(() => {
    const requested = new URLSearchParams(window.location.search).get('season')
    return requested ? seasonByKey(requested) : undefined
  }, [])

  const board = usePolled(useCallback(() => getBoard(), []), 600, boardId)
  const refresh = board.value?.refreshSeconds ?? 60
  const reloadBoard = board.reload
  const shownBoard = board.value?.board.id ?? boardId
  const renameTheme = useCallback(
    async (name: string | null) => {
      await saveThemeName(name)
      await reloadBoard()
    },
    [reloadBoard],
  )

  const pipelines = usePolled(useCallback((fresh: boolean) => getPipelines(fresh), []), refresh, boardId)
  const mrs = usePolled(useCallback(() => getMergeRequests(), []), refresh, boardId)
  const sprint = usePolled(useCallback(() => getSprint(), []), refresh, boardId)
  const commits = usePolled(useCallback(() => getCommits(), []), refresh * 5, boardId)
  const calendar = usePolled(useCallback(() => getCalendar(), []), refresh * 5)
  const epics = usePolled(useCallback(() => getEpics(), []), refresh * 5, boardId)
  const burndown = usePolled(useCallback(() => getBurndown(), []), refresh * 5, boardId)
  const profile = usePolled(useCallback(() => getProfile(), []), refresh * 5)
  const me = usePolled(useCallback(() => getMe(), []), 600)
  const inbox = usePolled(useCallback(() => getInbox(), []), refresh)

  const shownTabs = board.value?.tabs
  useEffect(() => {
    if (shownTabs) setTabs(shownTabs)
  }, [shownTabs])

  const pickBoard = useCallback((id: number) => {
    localStorage.setItem(BOARD_CHOSEN, String(id))
    chooseBoard(id)
    setBoardId(id)
  }, [])

  const season = forced ?? seasonFor(clock)
  const start = nextSeasonStart(clock)
  const upcoming = nextSeason(clock)
  const daysLeft = workdaysBetween(clock, start)
  const lead = board.value?.reminderLeadMonths ?? 1

  useEffect(() => {
    document.documentElement.dataset.season = season.key
  }, [season.key])

  useEffect(() => {
    setDismissed(localStorage.getItem(dismissKey(start.toISOString(), shownBoard)) === todayStamp(clock))
  }, [start, clock, shownBoard])

  const showReminder = reminderActive(clock, lead) && !dismissed

  const reloadSprint = sprint.reload
  const reloadProfile = profile.reload
  // the profile's 3D stage is built in the background, so it opens at once
  useEffect(() => warmStage(season.key), [season.key])

  const openProfile = useCallback(() => {
    setProfileOpen(true)
    void reloadProfile()
  }, [reloadProfile])
  const closeProfile = useCallback(() => setProfileOpen(false), [])

  const reloadInbox = inbox.reload
  const openInbox = useCallback(() => {
    setInboxOpen(true)
    void reloadInbox()
  }, [reloadInbox])
  const closeInbox = useCallback(() => setInboxOpen(false), [])
  const seen = useCallback(
    (ids: number[]) => {
      void markRead(ids)
        .catch(() => undefined)
        .then(() => reloadInbox())
    },
    [reloadInbox],
  )
  const closeReward = useCallback(() => setRewardKey(null), [])
  const distributed = useCallback(() => {
    void reloadInbox()
    void reloadProfile()
  }, [reloadInbox, reloadProfile])

  const onMove = useCallback(
    async (key: string, lane: IssueRow['lane']) => {
      await moveIssue(key, lane)
      await reloadSprint()
    },
    [reloadSprint],
  )

  const onWeek = useCallback(
    async (key: string, week: string | null) => {
      await moveIssueToWeek(key, week)
      await reloadSprint()
    },
    [reloadSprint],
  )

  const closeQuestlog = useCallback(() => {
    setQuestKey(null)
    void reloadSprint()
    void reloadProfile()
  }, [reloadSprint, reloadProfile])

  const onDismiss = () => {
    localStorage.setItem(dismissKey(start.toISOString(), shownBoard), todayStamp(clock))
    setDismissed(true)
  }

  return (
    <div className="app-frame relative z-1 flex h-full flex-col gap-3 p-3">
      <BoardTabs tabs={tabs} active={shownBoard} onPick={pickBoard} />

      <SeasonHeader
        season={season}
        next={upcoming}
        nextStart={start}
        daysLeft={daysLeft}
        reminder={showReminder}
        onDismiss={onDismiss}
        preview={Boolean(forced)}
        clock={clock}
        themeName={board.value?.themeName ?? null}
        onSaveThemeName={renameTheme}
        epics={epics.value?.data.rows ?? []}
        epicsJql={epics.value?.data.jql ?? null}
        epicsError={epics.error}
        profile={profile.value?.data ?? null}
        profileError={profile.error}
        onOpenProfile={openProfile}
        inboxCount={openCount(inbox.value?.messages ?? [])}
        inboxError={inbox.error}
        onOpenInbox={openInbox}
        onOpenEpic={setQuestKey}
        onOpenSettings={openSettings}
      />

      <Timer ask={timerAsk} />

      <main
        className="grid min-h-0 flex-1 gap-3"
        style={{ gridTemplateColumns: mrsCollapsed ? '4fr 8fr auto' : '3fr 6fr 3fr' }}
      >
        <div className="grid min-h-0 grid-rows-[auto_1fr] gap-3">
          {sprint.value ? (
            <SprintTile
              sprint={sprint.value.data.sprint}
              burndown={sprint.value.data.sprint.kanban ? null : (burndown.value?.data ?? null)}
              burndownError={sprint.value.data.sprint.kanban ? null : burndown.error}
            />
          ) : null}
          <People
            team={board.value?.team ?? []}
            commits={commits.value?.data.byMember ?? {}}
            commitProblems={commits.value?.data.problems ?? {}}
            calendar={calendar.value?.data ?? {}}
            commitsError={commits.error}
            calendarError={calendar.error}
          />
        </div>

        <div className="grid min-h-0">
          {sprint.error ? (
            <Problem what="Sprint" message={sprint.error} />
          ) : (
            <Stories
              key={boardId ?? 'default'}
              issues={sprint.value?.data.issues ?? []}
              weeks={board.value?.weekComponents ?? []}
              workdaysLeft={sprint.value?.data.sprint.workdaysLeft ?? null}
              onMove={onMove}
              onWeek={onWeek}
              onOpen={setQuestKey}
            />
          )}
        </div>

        {mrs.error ? (
          <Problem what="Merge Requests" message={mrs.error} />
        ) : (
          <MergeRequests
            rows={mrs.value?.data ?? []}
            collapsed={mrsCollapsed}
            onToggle={() => setMrsCollapsed((value) => !value)}
          />
        )}
      </main>

      {pipelines.error ? (
        <Problem what="Pipelines" message={pipelines.error} />
      ) : (
        <Ampel
          rows={pipelines.value?.data ?? []}
          stale={pipelines.value?.stale ?? false}
          onRefresh={pipelines.reload}
        />
      )}

      <SeasonDecor season={season.key} />

      {profileOpen ? (
        <ProfileWindow
          profile={profile.value?.data ?? null}
          error={profile.error}
          viewer={me.value?.viewer ?? null}
          season={season.key}
          onClose={closeProfile}
        />
      ) : null}

      {inboxOpen ? (
        <InboxWindow
          inbox={inbox.value ?? null}
          error={inbox.error}
          onClose={closeInbox}
          onOpenReward={setRewardKey}
          onSeen={seen}
          completed={profile.value?.data.quests ?? null}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsWindow
          intro={settingsOpen === 'intro'}
          active={board.value?.board.id ?? boardId}
          onClose={closeSettings}
          onSaved={settingsSaved}
        />
      ) : null}

      {rewardKey ? (
        <RewardDialog questKey={rewardKey} onClose={closeReward} onDistributed={distributed} />
      ) : null}

      {questKey ? (
        <Suspense fallback={null}>
          <QuestlogOverlay issueKey={questKey} onClose={closeQuestlog} />
        </Suspense>
      ) : null}
    </div>
  )
}

function todayStamp(date: Date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}
