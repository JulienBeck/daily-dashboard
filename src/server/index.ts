import Fastify from 'fastify'
import { dayKey, resolveAbsence } from './absence.js'
import { fetchCommits } from './activity.js'
import { fetchBurndown } from './burndown.js'
import { StaleCache } from './cache.js'
import { fetchCalendar } from './calendar.js'
import { forBoard, loadConfig } from './config.js'
import { fetchMergeRequests, fetchPipelines } from './gitlab.js'
import type { FastifyRequest } from 'fastify'
import type { QuestDraftInput } from '../shared/questlog/types.js'
import { viewerOf } from './identity.js'
import { fetchMembers, fetchTeams, fetchTeamsOf, isTeamKey } from './insight.js'
import {
  fetchAvatar,
  fetchEpics,
  fetchSprint,
  fetchTeamAvatars,
  isIssueKey,
  isLane,
  isWeek,
  moveIssue,
  setIssueWeek,
} from './jira.js'
import { type PageConfig, pageById, pagesFor, visibleTo } from './questlog/config.js'
import {
  abandonQuest,
  acceptQuest,
  completeQuest,
  createQuest,
  describePage,
  fetchPage,
  fetchPriorities,
  fetchSeries,
  type NewQuest,
} from './questlog/jira.js'
import { draftQuest, scribeConfig } from './questlog/scribe.js'
import { type BoardContext, boardScope, createSettings, userScope } from './settings/service.js'
import { createSealer } from './settings/sealer.js'
import { postgres, retry } from './db.js'
import { currentThemeName, parseThemeName, storeThemeName } from './theme.js'
import { FILE_BOARD } from '../shared/settings.js'
import { migrate } from './rewards/schema.js'
import { createPeople } from './rewards/people.js'
import { createRewards, parseBody, parseEquip, parseIds, parseShares, questOn, type Rewards } from './rewards/service.js'

const config = loadConfig()
const REWARD_SYNC_MS = 5 * 60_000
const DB_ATTEMPTS = 40
const DB_RETRY_MS = 3000
const cache = new StaleCache()
const deps = {
  fetch: globalThis.fetch,
  now: () => new Date(),
  log: (message: string) => app.log.info(message),
}

const gitlabToken = process.env.GITLAB_TOKEN ?? ''
const jiraCredentials = {
  token: process.env.JIRA_TOKEN ?? '',
  email: process.env.JIRA_EMAIL ?? null,
}

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' } })

const guard = (condition: boolean, message: string) => {
  if (!condition) throw new Error(message)
}

// Pictures are a nicety: a sulking Jira must not cost us the whole board.
async function avatarsByName(ctx: BoardContext): Promise<Record<string, string | null>> {
  if (!ctx.jira.token || !ctx.config.jira.baseUrl) return {}
  const payload = await cache
    .get(`${ctx.scope}team-avatars`, config.cacheSeconds.jira * 10, () =>
      fetchTeamAvatars(ctx.config.jira, ctx.jira, deps, ctx.config.team),
    )
    .catch(() => null)
  return payload?.data ?? {}
}

async function teamForBoard(ctx: BoardContext) {
  const avatars = await avatarsByName(ctx)
  const today = dayKey(deps.now())
  return ctx.config.team.map((member) =>
    forBoard(
      member,
      avatars[member.name] ?? null,
      resolveAbsence(config.absences, member.name, today, config.theme.absenceLookaheadDays),
    ),
  )
}

const themeName = (board: number) =>
  currentThemeName(db, board, board === FILE_BOARD ? config.theme.name : null, (error) => app.log.warn(error))

app.post<{ Body: { name?: unknown } }>('/api/theme', async (request) => {
  guard(db != null, 'DATABASE_URL ist nicht gesetzt')
  const name = parseThemeName(request.body?.name)
  const { board } = await contextOf(request)
  await storeThemeName(db!, board.id, name)
  return { themeName: await themeName(board.id) }
})

const viewerFor = (request: FastifyRequest) => viewerOf(request.headers, config.team)

const requestedBoard = (request: FastifyRequest): number | null => {
  const raw = request.headers['x-dashboard-board']
  const value = Number(Array.isArray(raw) ? raw[0] : raw)
  return raw != null && raw !== '' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

const contextOf = (request: FastifyRequest) =>
  settings.contextFor(viewerFor(request)?.email ?? null, requestedBoard(request))

const signedIn = (request: FastifyRequest) => {
  const viewer = viewerFor(request)
  guard(viewer != null, 'Nicht angemeldet — Einstellungen gibt es nur hinter der Anmeldung')
  return viewer!.email
}

const boardIdOf = (raw: string) => {
  const id = Number(raw)
  guard(Number.isSafeInteger(id) && id >= 0, `Unbekanntes Board: ${raw}`)
  return id
}

app.get('/api/settings', async (request) => settings.view(viewerFor(request)?.email ?? null))

const INSIGHT_SECONDS = 3600

const insightReady = () => {
  guard(Boolean(jiraCredentials.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(Boolean(config.jira.baseUrl), 'Keine Jira-Adresse konfiguriert')
}

const INSIGHT_RETRY_MS = 60_000
const insightFailed = new Map<string, number>()

const teamMembers = async (team: string) => {
  if (!jiraCredentials.token || !config.jira.baseUrl || !isTeamKey(team)) return null
  if (Date.now() - (insightFailed.get(team) ?? 0) < INSIGHT_RETRY_MS) return null
  try {
    const payload = await cache.get(`insight:members:${team}`, INSIGHT_SECONDS, () =>
      fetchMembers(config.jira, jiraCredentials, deps, team),
    )
    return payload.data
  } catch (error) {
    insightFailed.set(team, Date.now())
    app.log.warn(`Jira-Team ${team} nicht lesbar, es gilt die eingetragene Team-Liste: ${String(error)}`)
    return null
  }
}

const teamsOfViewer = async (email: string) => {
  if (!jiraCredentials.token || !config.jira.baseUrl) return null
  const address = email.trim().toLowerCase()
  const failure = `of:${address}`
  if (Date.now() - (insightFailed.get(failure) ?? 0) < INSIGHT_RETRY_MS) return null
  try {
    const payload = await cache.get(`insight:teams-of:${address}`, INSIGHT_SECONDS, () =>
      fetchTeamsOf(config.jira, jiraCredentials, deps, address),
    )
    return payload.data
  } catch (error) {
    insightFailed.set(failure, Date.now())
    app.log.warn(`Jira-Teams von ${address} nicht lesbar, es gelten die eingetragenen Teams: ${String(error)}`)
    return null
  }
}

const jiraTeams = async () =>
  (await cache.get('insight:teams', INSIGHT_SECONDS, () => fetchTeams(config.jira, jiraCredentials, deps))).data

app.get('/api/settings/teams', async () => {
  insightReady()
  return jiraTeams()
})

app.post<{ Params: { key: string } }>('/api/settings/teams/:key/board', async (request) => {
  const email = signedIn(request)
  insightReady()
  guard(isTeamKey(request.params.key), `Kein gültiges Jira-Team: ${request.params.key}`)
  return settings.boardOfTeam(email, request.params.key)
})

app.get<{ Params: { key: string } }>('/api/settings/teams/:key/members', async (request) => {
  insightReady()
  guard(isTeamKey(request.params.key), `Kein gültiges Jira-Team: ${request.params.key}`)
  const signed = viewerFor(request) != null
  const found = (await teamMembers(request.params.key)) ?? []
  return found.map((member) => ({ name: member.name, email: signed ? member.email : null }))
})

app.get<{ Params: { id: string } }>('/api/settings/boards/:id', async (request) =>
  settings.board(viewerFor(request)?.email ?? null, boardIdOf(request.params.id)),
)

app.post<{ Body: { board?: { id?: unknown } } }>('/api/settings', async (request) => {
  const email = signedIn(request)
  const view = await settings.save(email, request.body)
  const edited = request.body?.board?.id
  if (typeof edited === 'number') cache.invalidatePrefix(boardScope(edited))
  cache.invalidateContaining(userScope(email))
  return view
})

app.post<{ Params: { id: string } }>('/api/settings/boards/:id/delete', async (request) => {
  const email = signedIn(request)
  const id = boardIdOf(request.params.id)
  const view = await settings.remove(email, id)
  await storeThemeName(db!, id, null)
  cache.invalidatePrefix(boardScope(id))
  return view
})

app.get('/api/me', async (request) => ({ viewer: viewerFor(request) }))

app.get('/api/settings/prefs', async (request) => settings.prefsOf(viewerFor(request)?.email ?? null))

app.post<{ Body: { hideCommits?: unknown } }>('/api/settings/prefs', async (request) => {
  const view = await settings.savePrefs(signedIn(request), request.body)
  if (request.body?.hideCommits !== undefined) cache.invalidateContaining('commits')
  return view
})

app.get('/api/map', async () => config.map)

app.get('/api/board', async (request) => {
  const ctx = await contextOf(request)
  return {
    board: ctx.board,
    tabs: await settings.tabs(viewerFor(request)?.email ?? null),
    team: await teamForBoard(ctx),
    refreshSeconds: config.refreshSeconds,
    reminderLeadMonths: config.theme.reminderLeadMonths,
    themeName: await themeName(ctx.board.id),
    weekComponents: ctx.config.jira.weekComponents,
  }
})

app.get<{ Querystring: { fresh?: string } }>('/api/pipelines', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.gitlabToken), 'GITLAB_TOKEN ist nicht gesetzt')
  guard(ctx.config.gitlab.groups.length > 0, 'Keine GitLab-Gruppe konfiguriert')
  const ttl = request.query.fresh === '1' ? 0 : config.cacheSeconds.gitlab
  return cache.get(`${ctx.scope}pipelines`, ttl, () => fetchPipelines(ctx.config.gitlab, ctx.gitlabToken, deps))
})

app.get('/api/mrs', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.gitlabToken), 'GITLAB_TOKEN ist nicht gesetzt')
  guard(ctx.config.gitlab.groups.length > 0, 'Keine GitLab-Gruppe konfiguriert')
  return cache.get(`${ctx.scope}mrs`, config.cacheSeconds.gitlab, () =>
    fetchMergeRequests(ctx.config.gitlab, ctx.gitlabToken, deps),
  )
})

app.get('/api/epics', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(
    ctx.config.jira.epicsBoardId != null || Boolean(ctx.config.jira.epicsJql),
    'Keine Epic-Quelle konfiguriert (Epic-Board oder Epic-Abfrage)',
  )
  return cache.get(`${ctx.scope}epics`, config.cacheSeconds.jira, () =>
    fetchEpics(ctx.config.jira, ctx.jira, deps),
  )
})

app.get('/api/calendar', async () => {
  const urls = Object.fromEntries(
    config.calendar.sources.map((source) => [source.env, process.env[source.env] ?? '']),
  )
  guard(
    config.calendar.sources.some((source) => urls[source.env]),
    'Kein Kalender konfiguriert — ICS-Adresse fehlt',
  )
  return cache.get('calendar', config.cacheSeconds.calendar, () =>
    fetchCalendar(config.calendar, urls, deps),
  )
})

app.get('/api/commits', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.gitlabToken), 'GITLAB_TOKEN ist nicht gesetzt')
  return cache.get(`${ctx.scope}commits`, config.cacheSeconds.gitlab, () =>
    fetchCommits(
      ctx.config.gitlab,
      ctx.gitlabToken,
      deps,
      ctx.config.team,
      config.activity.hours,
      config.activity.perMember,
      config.activity.sinceLastWorkday,
    ),
  )
})

app.get<{ Querystring: { url?: string } }>('/api/avatar', async (request, reply) => {
  const url = request.query.url
  guard(Boolean(url), 'Avatar: keine Adresse angegeben')
  const ctx = await contextOf(request)
  guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
  const image = await fetchAvatar(url!, ctx.config.jira, ctx.jira, deps)
  // Avatars never change within a session; a day of caching keeps the board quiet.
  reply.header('content-type', image.contentType).header('cache-control', 'private, max-age=86400')
  return Buffer.from(image.body)
})

app.get('/api/sprint', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(Boolean(ctx.config.jira.baseUrl), 'Keine Jira-Adresse konfiguriert')
  return cache.get(`${ctx.scope}sprint`, config.cacheSeconds.jira, () =>
    fetchSprint(ctx.config.jira, ctx.jira, deps),
  )
})

app.get('/api/burndown', async (request) => {
  const ctx = await contextOf(request)
  guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(ctx.config.jira.boardId != null, 'Burndown braucht ein Board — freies JQL hat keine Historie')
  return cache.get(`${ctx.scope}burndown`, config.cacheSeconds.jira, () =>
    fetchBurndown(ctx.config.jira, ctx.jira, deps),
  )
})

app.post<{ Params: { key: string }; Body: { lane?: string } }>(
  '/api/issues/:key/lane',
  async (request) => {
    const ctx = await contextOf(request)
    guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
    guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
    const lane = request.body?.lane
    guard(isLane(lane), 'Unbekannte Spalte')
    const moved = await moveIssue(
      ctx.config.jira,
      ctx.jira,
      deps,
      request.params.key,
      lane as 'todo' | 'doing' | 'done',
    )
    forgetSprints()
    forgetQuestlogPages()
    return moved
  },
)

app.post<{ Params: { key: string }; Body: { week?: unknown } }>(
  '/api/issues/:key/week',
  async (request) => {
    const ctx = await contextOf(request)
    guard(Boolean(ctx.jira.token), 'JIRA_TOKEN ist nicht gesetzt')
    guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
    const week = request.body?.week
    guard(isWeek(week, ctx.config.jira.weekComponents), 'Unbekannte Woche')
    const moved = await setIssueWeek(
      ctx.config.jira,
      ctx.jira,
      deps,
      request.params.key,
      week as string | null,
    )
    forgetSprints()
    return moved
  },
)

const questlogPage = (id: string, request: FastifyRequest) => {
  guard(Boolean(jiraCredentials.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(Boolean(config.questlog.jira.baseUrl), 'Keine Jira-Adresse konfiguriert')
  const page = pageById(config.questlog, id)
  guard(page != null && visibleTo(page, viewerFor(request)), `Unbekannte Questlog-Seite: ${id}`)
  return page!
}

const pageInfo = async (page: PageConfig) => {
  const fallback = { id: page.id, title: page.title, canCreate: page.create != null, sprint: false }
  if (page.boardId == null || !jiraCredentials.token || !config.questlog.jira.baseUrl) return fallback
  const payload = await cache
    .get(`questlog:board:${page.id}`, config.questlog.cacheSeconds.jira * 60, () =>
      describePage(config.questlog.jira, page, jiraCredentials, deps),
    )
    .catch(() => null)
  return payload?.data ?? fallback
}

const pagePayload = (page: PageConfig) =>
  cache.get(`questlog:${page.id}`, config.questlog.cacheSeconds.jira, () =>
    fetchPage(config.questlog.jira, page, jiraCredentials, deps),
  )

function forgetSprints() {
  cache.invalidateSuffix('sprint')
  cache.invalidateSuffix('burndown')
}

function forgetQuestlogPages() {
  for (const page of config.questlog.pages) cache.invalidate(`questlog:${page.id}`)
  cache.invalidatePrefix('questlog:series:')
  cache.invalidatePrefix('profile:')
}

function afterQuestWrite() {
  forgetQuestlogPages()
  void rewards?.sync(true).catch((error: unknown) => app.log.warn(error))
  forgetSprints()
}

const scribe = scribeConfig(process.env)

app.get('/api/questlog', async (request) => ({
  pages: await Promise.all(pagesFor(config.questlog, viewerFor(request)).map(pageInfo)),
  refreshSeconds: config.questlog.refreshSeconds,
  canDraft: scribe != null,
}))

app.get<{ Params: { id: string } }>('/api/questlog/pages/:id/priorities', async (request) => {
  const page = questlogPage(request.params.id, request)
  guard(page.create != null, `Auf der Seite „${page.title}“ werden keine Quests erstellt`)
  const payload = await cache.get(`questlog:priorities:${page.id}`, config.questlog.cacheSeconds.jira * 60, () =>
    fetchPriorities(config.questlog.jira, page, jiraCredentials, deps),
  )
  return payload.data
})

app.get<{ Params: { key: string } }>('/api/questlog/series/:key', async (request) => {
  guard(Boolean(jiraCredentials.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
  const key = request.params.key
  const payload = await cache.get(`questlog:series:${key}`, config.questlog.cacheSeconds.jira, () =>
    fetchSeries(config.questlog.jira, jiraCredentials, deps, key),
  )
  return payload.data
})

app.post<{ Params: { id: string }; Body: Partial<QuestDraftInput> & { language?: string } }>(
  '/api/questlog/pages/:id/draft',
  async (request) => {
    const page = questlogPage(request.params.id, request)
    guard(page.create != null, `Auf der Seite „${page.title}“ werden keine Quests erstellt`)
    guard(scribe != null, 'LLM_API_KEY ist nicht gesetzt')
    const body = request.body ?? {}
    return draftQuest(scribe!, body, body.language === 'en' ? 'en' : 'de', deps)
  },
)

const people = createPeople(config.questlog.jira, jiraCredentials, deps)

async function actorFor(request: FastifyRequest) {
  const viewer = viewerFor(request)
  if (!viewer) return undefined
  const person = await people.who(viewer)
  return { ...person.ref, displayName: person.name }
}

const databaseUrl = process.env.DATABASE_URL ?? ''
const db = databaseUrl ? postgres(databaseUrl) : null

const settingsKey = process.env.SETTINGS_KEY ?? ''
const settings = createSettings({
  db,
  sealer: settingsKey ? createSealer(settingsKey) : null,
  base: config,
  gitlabToken,
  jira: jiraCredentials,
  warn: (message) => app.log.warn(message),
  members: teamMembers,
  teamsOf: teamsOfViewer,
  allTeams: jiraTeams,
})

const rewards: Rewards | null = db
  ? createRewards({
      db,
      jira: config.questlog.jira,
      credentials: jiraCredentials,
      deps,
      sprint: async () => {
        if (config.jira.boardId == null) return null
        const payload = await cache.get('sprint', config.cacheSeconds.jira, () =>
          fetchSprint(config.jira, jiraCredentials, deps),
        )
        return { start: payload.data.sprint.startDate, end: payload.data.sprint.endDate }
      },
      people,
    })
  : null

const rewardsReady = () => {
  guard(Boolean(jiraCredentials.token), 'JIRA_TOKEN ist nicht gesetzt')
  guard(Boolean(config.questlog.jira.baseUrl), 'Keine Jira-Adresse konfiguriert')
  guard(rewards != null, 'DATABASE_URL ist nicht gesetzt')
  return rewards!
}

app.get('/api/profile', async (request) => {
  const service = rewardsReady()
  const viewer = viewerFor(request)
  return cache.get(`profile:${viewer?.email.toLowerCase() ?? ''}`, config.questlog.cacheSeconds.jira, () =>
    service.profile(viewer),
  )
})

app.get('/api/inbox', async (request) => rewardsReady().inbox(viewerFor(request)))

app.post<{ Body: { ids?: unknown } }>('/api/inbox/read', async (request) => {
  await rewardsReady().markRead(parseIds(request.body?.ids), viewerFor(request))
  return { ok: true }
})

app.get<{ Params: { key: string } }>('/api/rewards/:key', async (request) => {
  guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
  return rewardsReady().draft(request.params.key, viewerFor(request))
})

app.post<{ Params: { key: string }; Body: { shares?: unknown } }>('/api/rewards/:key', async (request) => {
  guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
  const service = rewardsReady()
  const result = await service.distribute(request.params.key, parseShares(request.body?.shares), viewerFor(request))
  cache.invalidatePrefix('profile:')
  return result
})

app.get('/api/equipment', async (request) => rewardsReady().equipment(viewerFor(request)))

app.post<{ Body: unknown }>('/api/equipment', async (request) => {
  const { item, equipped } = parseEquip(request.body)
  return rewardsReady().equip(item, equipped, viewerFor(request))
})

app.post<{ Body: unknown }>('/api/body', async (request) =>
  rewardsReady().chooseBody(parseBody(request.body), viewerFor(request)),
)

app.get<{ Querystring: { q?: string } }>('/api/users', async (request) =>
  rewardsReady().users(request.query.q ?? ''),
)

app.get<{ Params: { id: string } }>('/api/questlog/pages/:id', async (request) => {
  const payload = await pagePayload(questlogPage(request.params.id, request))
  if (!rewards) return payload
  const stamped = await rewards.stamp(payload.data).catch((error: unknown) => {
    app.log.warn(error)
    return payload.data
  })
  return { ...payload, data: stamped }
})

app.post<{ Params: { id: string }; Body: Partial<NewQuest> }>(
  '/api/questlog/pages/:id/quests',
  async (request, reply) => {
    const page = questlogPage(request.params.id, request)
    const created = await createQuest(
      config.questlog.jira,
      page,
      jiraCredentials,
      deps,
      request.body ?? {},
      await actorFor(request),
    )
    afterQuestWrite()
    reply.status(201)
    return created
  },
)

app.post<{ Params: { id: string; key: string } }>(
  '/api/questlog/pages/:id/quests/:key/accept',
  async (request) => {
    questlogPage(request.params.id, request)
    guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
    const taken = await acceptQuest(
      config.questlog.jira,
      jiraCredentials,
      deps,
      request.params.key,
      await actorFor(request),
    )
    afterQuestWrite()
    return taken
  },
)

app.post<{ Params: { id: string; key: string } }>(
  '/api/questlog/pages/:id/quests/:key/complete',
  async (request) => {
    const page = questlogPage(request.params.id, request)
    const key = request.params.key
    guard(isIssueKey(key), 'Kein gültiger Jira-Schlüssel')
    const quest = rewards ? questOn((await pagePayload(page)).data, key) : null
    guard(rewards == null || quest != null, `${key} steht nicht auf dieser Seite`)
    await rewards?.assertHandable(key)
    const handed = await completeQuest(config.questlog.jira, jiraCredentials, deps, key)
    if (quest) await rewards?.handIn(quest)
    afterQuestWrite()
    return handed
  },
)

app.post<{ Params: { id: string; key: string } }>(
  '/api/questlog/pages/:id/quests/:key/abandon',
  async (request) => {
    questlogPage(request.params.id, request)
    guard(isIssueKey(request.params.key), 'Kein gültiger Jira-Schlüssel')
    await rewards?.assertAbandonable(request.params.key)
    const dropped = await abandonQuest(
      config.questlog.jira,
      jiraCredentials,
      deps,
      request.params.key,
      await actorFor(request),
    )
    await rewards?.withdraw(request.params.key)
    afterQuestWrite()
    return dropped
  },
)

app.setErrorHandler((error: unknown, _request, reply) => {
  app.log.error(error)
  reply.status(502).send({ error: error instanceof Error ? error.message : String(error) })
})

const port = Number(process.env.PORT ?? 3399)

async function start() {
  if (db) {
    await retry(() => migrate(db), DB_ATTEMPTS, DB_RETRY_MS, (error, attempt) =>
      app.log.warn(`Datenbank noch nicht bereit (Versuch ${attempt}/${DB_ATTEMPTS}): ${String(error)}`),
    )
    setInterval(() => {
      void rewards?.sync().catch((error: unknown) => app.log.warn(error))
    }, REWARD_SYNC_MS)
  }
  await app.listen({ port, host: '0.0.0.0' })
}

start().catch((error: unknown) => {
  app.log.error(error)
  process.exit(1)
})
