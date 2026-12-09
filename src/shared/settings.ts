export interface SettingsMember {
  name: string
  gitlabUser: string | null
  self: boolean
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

export interface SettingsView {
  saved: boolean
  canSave: boolean
  canStoreTokens: boolean
  tokens: { gitlab: boolean; jira: boolean }
  settings: BoardSettings
}

export type TokenChange = string | null | undefined

export interface SettingsUpdate {
  settings: BoardSettings
  tokens?: { gitlab?: TokenChange; jira?: TokenChange }
}
