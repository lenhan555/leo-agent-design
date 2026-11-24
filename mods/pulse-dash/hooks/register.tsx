import { atom, read, update } from 'claude-code'
import type { Register, SessionUsage } from 'claude-code'

import type { Snap } from '../types'

const snap = atom({ plugin: 'pulse-dash', key: 'snap' } as const, null)

const usd = (n: number) => `$${n.toFixed(2)}`

const tok = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`

const dur = (ms: number) => {
  const s = Math.round(ms / 1000)

  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`
}

const fold = (prev: Snap | null, u: SessionUsage, ms?: number): Snap => {
  const cost = u.cost?.usd ?? 0
  const isTurn = ms !== undefined

  return {
    cost,
    lastUsd: isTurn ? cost - (prev?.cost ?? 0) : (prev?.lastUsd ?? 0),
    tokens: u.context.tokens ?? 0,
    pct: u.context.percent ?? 0,
    limits: u.rateLimits.map(r => ({ kind: r.kind, pct: r.percentUsed })),
    turns: (prev?.turns ?? 0) + (isTurn ? 1 : 0),
    agentMs: (prev?.agentMs ?? 0) + (ms ?? 0),
  }
}

const limit = (s: Snap, kind: string) => s.limits.find(l => l.kind === kind)?.pct ?? 0

const ring = (cx: number, id: string, pct: number, label: string) => {
  const c = 2 * Math.PI * 26
  const p = Math.min(100, Math.max(0, pct))

  return `<circle cx="${cx}" cy="82" r="26" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="7"/>
<circle cx="${cx}" cy="82" r="26" fill="none" stroke="url(#${p >= 85 ? 'hot' : id})" stroke-width="7" stroke-linecap="round" stroke-dasharray="${((c * p) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${cx} 82)"/>
<text x="${cx}" y="87" text-anchor="middle" font-size="14" font-weight="700" fill="#f5f7ff">${Math.round(p)}%</text>
<text x="${cx}" y="128" text-anchor="middle" font-size="10" letter-spacing="1" fill="#8b93b8">${label}</text>`
}

const tile = (x: number, g: string, label: string, value: string, sub: string) =>
  `<rect x="${x}" y="40" width="210" height="88" rx="14" fill="url(#${g})" fill-opacity=".13"/>
<rect x="${x}" y="40" width="210" height="88" rx="14" fill="none" stroke="url(#${g})" stroke-opacity=".35"/>
<rect x="${x + 14}" y="56" width="4" height="56" rx="2" fill="url(#${g})"/>
<text x="${x + 30}" y="62" font-size="10" letter-spacing="1.4" fill="#8b93b8">${label}</text>
<text x="${x + 30}" y="96" font-size="30" font-weight="800" fill="url(#${g})">${value}</text>
<text x="${x + 30}" y="116" font-size="11" fill="#a6aed0">${sub}</text>`

const grad = (id: string, a: string, b: string) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`

const dash = (s: Snap, isWorking: boolean) => {
  const avg = s.turns > 0 ? dur(s.agentMs / s.turns) : '0s'

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 150" font-family="system-ui, -apple-system, Segoe UI, sans-serif">
<style>@keyframes p{0%,100%{opacity:1}50%{opacity:.3}}.live{animation:p 1.4s ease-in-out infinite}</style>
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14172a"/><stop offset="1" stop-color="#211538"/></linearGradient>
${grad('cost', '#fbbf24', '#f472b6')}${grad('tok', '#22d3ee', '#818cf8')}${grad('time', '#34d399', '#22d3ee')}
${grad('ctx', '#a78bfa', '#22d3ee')}${grad('h5', '#f472b6', '#fb923c')}${grad('d7', '#34d399', '#38bdf8')}${grad('hot', '#fb7185', '#ef4444')}
</defs>
<rect width="960" height="150" rx="20" fill="url(#bg)"/>
<rect x=".5" y=".5" width="959" height="149" rx="19.5" fill="none" stroke="#fff" stroke-opacity=".08"/>
<circle class="${isWorking ? 'live' : ''}" cx="32" cy="22" r="5" fill="${isWorking ? '#34d399' : '#64748b'}"/>
<text x="46" y="26" font-size="11" font-weight="700" letter-spacing="2.2" fill="#c7cdee">SESSION PULSE</text>
<text x="936" y="26" text-anchor="end" font-size="11" fill="#8b93b8">${s.turns} turns · ${avg} / turn</text>
${tile(24, 'cost', 'COST', usd(s.cost), `last turn ${usd(s.lastUsd)}`)}
${tile(248, 'tok', 'CONTEXT', tok(s.tokens), `${Math.round(s.pct)}% of window`)}
${tile(472, 'time', 'AGENT TIME', dur(s.agentMs), `${avg} per turn`)}
${ring(736, 'ctx', s.pct, 'CONTEXT')}${ring(816, 'h5', limit(s, 'five_hour'), '5 HOUR')}${ring(896, 'd7', limit(s, 'seven_day'), '7 DAY')}
</svg>`
}

export const register: Register = on => {
  let startedAt = 0

  on('session.start', async ($, e, next) => {
    const u = await $.session.usage()
    await update($, snap, prev => fold(prev, u))

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    startedAt = await $.clock.now().catch(() => 0)

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const ms = startedAt > 0 ? (await $.clock.now()) - startedAt : 0
    const u = await $.session.usage()
    await update($, snap, prev => fold(prev, u, ms))

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const s = await read($, snap)

    if (e.props.hasSurvey || s === null) {
      return next(e)
    }

    const { Box, Svg, Text } = $.ui.resolve(e)

    if (e.surface === 'terminal') {
      return (
        <Box paddingX={1} gap={2}>
          <Text color="yellow" bold>{usd(s.cost)}</Text>
          <Text color="cyan">{tok(s.tokens)} tok</Text>
          <Text color="magenta">ctx {Math.round(s.pct)}%</Text>
          <Text color="green">5h {Math.round(limit(s, 'five_hour'))}%</Text>
          <Text color="blue">7d {Math.round(limit(s, 'seven_day'))}%</Text>
          <Text dimColor>{s.turns} turns</Text>
        </Box>
      )
    }

    return <Svg source={dash(s, e.props.isWorking)} alt={`Session pulse: ${usd(s.cost)}, context ${Math.round(s.pct)}%`} />
  })
}
