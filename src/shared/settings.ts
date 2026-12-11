export const FILE_BOARD = 0

export interface SettingsMember {
  name: string
  gitlabUser: string | null
  email: string | null
}

export interface BoardSettings {
  gitlab: { groups: string[]; exclude: string[] }
  jira: {
    boardId: number | null
    jql: string | null
    epicsBoardId: number | null
    epicsJql: string | null
    weekComponents: string[]
  }
  team: SettingsMember[]
}

export interface BoardTab {
  id: number
  name: string
}

export interface BoardSummary extends BoardTab {
  editable: boolean
  users: number
}

export interface BoardView extends BoardSummary {
  settings: BoardSettings
}

export interface SettingsView {
  canSave: boolean
  canStoreTokens: boolean
  tokens: { gitlab: boolean; jira: boolean }
  quiet: boolean
  boards: BoardSummary[]
  linked: number[]
}

export type TokenChange = string | null | undefined

export interface BoardDraft {
  id: number | null
  name: string
  settings: BoardSettings
}

export interface SettingsUpdate {
  links: number[]
  board?: BoardDraft
  quiet?: boolean
  tokens?: { gitlab?: TokenChange; jira?: TokenChange }
}
