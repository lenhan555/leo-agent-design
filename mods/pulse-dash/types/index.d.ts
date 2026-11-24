export type Snap = {
  cost: number
  lastUsd: number
  tokens: number
  pct: number
  limits: { kind: string; pct: number }[]
  turns: number
  agentMs: number
}

declare module 'claude-code' {
  interface PluginState {
    'pulse-dash': { snap: Snap | null }
  }
}
