import type { Viewer } from '../../shared/types.js'
import type { JiraConfig } from '../questlog/config.js'
import type { JiraCredentials, JiraDeps } from '../questlog/jira.js'
import { fetchMe, type Me } from './jira.js'

export const PEOPLE_SECONDS = 600
export const NO_PERSONAL_JIRA = 'Kein persönlicher Jira-Token — bitte in den Einstellungen hinterlegen'

export interface Asker {
  viewer: Viewer | null
  jira: JiraCredentials
}

export interface People {
  who(asker: Asker): Promise<Me>
}

export function createPeople(jira: JiraConfig, deps: JiraDeps & { now: () => Date }): People {
  const known = new Map<string, { value: Promise<Me>; at: number }>()
  return {
    who({ viewer, jira: credentials }) {
      if (!viewer || !credentials.token) return Promise.reject(new Error(NO_PERSONAL_JIRA))
      const key = viewer.email.trim().toLowerCase()
      const now = deps.now().getTime()
      const hit = known.get(key)
      if (hit && now - hit.at < PEOPLE_SECONDS * 1000) return hit.value
      const value = fetchMe(jira, credentials, deps)
      known.set(key, { value, at: now })
      value.catch(() => {
        if (known.get(key)?.value === value) known.delete(key)
      })
      return value
    },
  }
}
