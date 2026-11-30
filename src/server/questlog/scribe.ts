import { isQuestKind } from '../../shared/questlog/quest.js'
import type { QuestDraft, QuestDraftInput, QuestKind } from '../../shared/questlog/types.js'

export interface ScribeConfig {
  apiKey: string
  baseUrl: string
  model: string
}

export interface ScribeDeps {
  fetch: typeof fetch
}

export type Language = 'de' | 'en'

export const BRIEF_LIMIT = 4000
export const TITLE_LIMIT = 255
const TIMEOUT_MS = 60_000

export function scribeConfig(env: Record<string, string | undefined>): ScribeConfig | null {
  const apiKey = (env.LLM_API_KEY ?? '').trim()
  if (!apiKey) return null
  return {
    apiKey,
    baseUrl: (env.LLM_BASE_URL?.trim() || 'https://api.mistral.ai/v1').replace(/\/+$/, ''),
    model: env.LLM_MODEL?.trim() || 'mistral-medium-latest',
  }
}

export function validateDraftInput(input: Partial<QuestDraftInput>): QuestDraftInput {
  const kind = input.kind ?? 'story'
  if (!isQuestKind(kind)) throw new Error(`A quest is a story or an epic, not "${String(kind)}"`)
  const title = String(input.title ?? '').trim()
  const brief = String(input.brief ?? '').trim()
  if (!title && !brief) throw new Error('The scribe needs a title or a few words on what the quest is about')
  if (brief.length > BRIEF_LIMIT) throw new Error(`The note is longer than ${BRIEF_LIMIT} characters`)
  if (title.length > TITLE_LIMIT) throw new Error(`The title is longer than Jira allows (${TITLE_LIMIT} characters)`)
  const points = input.points == null || kind === 'epic' ? null : Number(input.points)
  return { kind, title, brief, points: points != null && Number.isFinite(points) && points > 0 ? points : null }
}

const SECTIONS: Record<Language, Record<QuestKind, string>> = {
  de: {
    story: `«Questtext: 2–4 Sätze. Wer bittet um Hilfe, was ist im Argen, warum zählt es.»

h4. Ziel
«Ein nüchterner Satz: das technische Ergebnis.»

h4. Aufgaben
- «konkreter Schritt»

h4. Erfüllt, wenn
- «prüfbares Abnahmekriterium»

h4. Offene Fragen
- «nur wenn der Notiz etwas Wesentliches fehlt; sonst den ganzen Abschnitt weglassen»`,
    epic: `«Prolog: 3–5 Sätze. Der Bogen der ganzen Questreihe.»

h4. Ziel der Questreihe
«Ein bis zwei nüchterne Sätze: was am Ende technisch erreicht ist.»

h4. Etappen
- «eine Zeile je absehbarer Quest der Reihe»

h4. Erfüllt, wenn
- «prüfbares Abnahmekriterium für die ganze Reihe»

h4. Offene Fragen
- «nur wenn der Notiz etwas Wesentliches fehlt; sonst den ganzen Abschnitt weglassen»`,
  },
  en: {
    story: `«Quest text: 2–4 sentences. Who asks for help, what is wrong, why it matters.»

h4. Goal
«One plain sentence: the technical outcome.»

h4. Tasks
- «concrete step»

h4. Done when
- «checkable acceptance criterion»

h4. Open questions
- «only if the note lacks something essential; otherwise leave the whole section out»`,
    epic: `«Prologue: 3–5 sentences. The arc of the whole quest chain.»

h4. Goal of the chain
«One or two plain sentences: what is technically achieved at the end.»

h4. Stages
- «one line per quest the chain will need»

h4. Done when
- «checkable acceptance criterion for the whole chain»

h4. Open questions
- «only if the note lacks something essential; otherwise leave the whole section out»`,
  },
}

const EXAMPLE_TITLE: Record<Language, string> = {
  de: 'Der Fluch der verlorenen Umlaute: Suche findet keine Treffer',
  en: 'The Curse of the Lost Umlauts: search finds no hits',
}

export function promptFor(input: QuestDraftInput, language: Language): { system: string; user: string } {
  const what = input.kind === 'epic' ? 'an epic — a quest chain of several stories' : 'a story — a single quest'
  const system = `You are the quest scribe of a software team. The team tracks its work in Jira and plays it as a fantasy role-playing game: every story is a quest, every epic a quest chain. You turn a developer's rough note into ${what}. It must read like a quest from a role-playing game and stay technically exact.

Rules:
- Technical accuracy comes first. Keep every technical term, component, class, service, endpoint, error message, version, ticket key and number from the note verbatim. Never translate them, never dress them up.
- Invent nothing. No requirements, components, numbers or acceptance criteria the note does not give or clearly imply. If something essential is missing, list it under the open questions instead of guessing.
- The role-play lives in tone and framing: the problem becomes a threat, a curse or a request from a quest giver; the system becomes a realm, a guild or a fortress. One or two images are enough. A developer must see within ten seconds what to do.
- No emoji, no pathos about chosen heroes, no exclamation marks in a row.
- Size the work to the estimate if one is given: a 1-point quest has one or two tasks, an 8-point quest may have more.
- Write in ${language === 'de' ? 'German and address the reader as "du"' : 'English'}.

Title: at most 80 characters, role-play flavoured but recognisable — the technical subject must be in it. Example: "${EXAMPLE_TITLE[language]}".

Description: Jira wiki markup in exactly this structure; text in «guillemets» is an instruction, not output:

${SECTIONS[language][input.kind]}

Answer with a single JSON object and nothing else: {"title": "...", "description": "..."}`

  const user = [
    `Kind: ${input.kind}`,
    `Working title: ${input.title || '(none)'}`,
    `Estimate: ${input.points == null ? '(none)' : `${input.points} story points`}`,
    'Note:',
    '<<<',
    input.brief || '(none — work from the title alone)',
    '>>>',
  ].join('\n')

  return { system, user }
}

export function parseDraft(content: string): QuestDraft {
  const json = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('The scribe answered with something that is not a quest')
  }
  const { title, description } = (parsed ?? {}) as Record<string, unknown>
  if (typeof title !== 'string' || !title.trim() || typeof description !== 'string' || !description.trim()) {
    throw new Error('The scribe left the title or the description empty')
  }
  return { title: title.trim().slice(0, TITLE_LIMIT), description: description.trim() }
}

export async function draftQuest(
  config: ScribeConfig,
  input: Partial<QuestDraftInput>,
  language: Language,
  deps: ScribeDeps,
): Promise<QuestDraft> {
  const { system, user } = promptFor(validateDraftInput(input), language)
  const response = await deps.fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.6,
      max_tokens: 1500,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200)
    throw new Error(`The scribe is unavailable (${response.status}${detail ? `: ${detail}` : ''})`)
  }
  const answer = (await response.json()) as { choices?: { message?: { content?: unknown } }[] }
  const content = answer.choices?.[0]?.message?.content
  if (typeof content !== 'string') throw new Error('The scribe answered without any text')
  return parseDraft(content)
}
