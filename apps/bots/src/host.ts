/**
 * Headless host for playtests without a browser: creates a session, prints the code, presses
 * "Begin" after `--wait` seconds and logs every phase change with the scores.
 * `pnpm bots:host --pack <slug> [--modes pop-quiz,boss-battle] [--wait 5] [--url …]`
 */
import { parseArgs } from 'node:util'
import { Client } from '@colyseus/sdk'

const { values } = parseArgs({
  options: {
    pack: { type: 'string', default: 'bike-gears' },
    modes: { type: 'string' },
    wait: { type: 'string', default: '5' },
    url: { type: 'string', default: process.env.AFTERPARTY_URL ?? 'http://localhost:2567' },
    'time-scale': { type: 'string', default: '1' },
  },
})

const setup = values.modes
  ? { kind: 'manual', manualRounds: values.modes.split(',').map((modeId) => ({ modeId })) }
  : { kind: 'auto' }
const res = await fetch(`${values.url}/api/sessions`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    packSlug: values.pack,
    setup: { ...setup, settings: { timeScale: Number(values['time-scale']) } },
  }),
})
const session = (await res.json()) as { code: string; hostSecret: string; joinUrl: string }
if (!res.ok) {
  console.error('could not create session', session)
  process.exit(1)
}
console.log(`CODE ${session.code}  join: ${session.joinUrl}`)
console.log(`host screen: ${values.url}/host/${session.code}#secret=${session.hostSecret}`)

const client = new Client(values.url)
const room = await client.joinById(session.code, { role: 'host', hostSecret: session.hostSecret })
room.onMessage('host', () => {})
room.onMessage('pong', () => {})
room.onMessage('toast', (m) => console.log('toast', m))
let last = ''
interface S {
  phase: string
  modeId: string
  modePhase: string
  players: Map<string, { name: string; score: number }>
}
room.onStateChange((raw) => {
  const s = raw as unknown as S
  const key = `${s.phase}/${s.modeId}/${s.modePhase}`
  if (key === last) return
  last = key
  const scores = [...s.players.values()].map((p) => `${p.name}:${p.score}`).join(' ')
  console.log(new Date().toISOString().slice(11, 19), key.padEnd(40), scores)
  if (s.phase === 'final') setTimeout(() => process.exit(0), 500)
})
setTimeout(() => room.send('host:begin', {}), Number(values.wait) * 1000)
