/**
 * Headless bot players (T1.12): `pnpm bots --code ABCD --count 20 [--accuracy 0.7] [--seed 1]
 * [--url http://localhost:2567]`. Bot behaviour lives per mode in `modes/<id>/src/bot.ts`.
 */
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  type BotContext,
  betPrompt,
  botBetChoice,
  botDelay,
  botShopChoice,
  createRng,
  type ModeBot,
  parseBetsView,
  parseShopPrivate,
} from '@afterparty/engine'
import { loadPack, type PackRuntime } from '@afterparty/pack-schema'
import { botFactories } from '@afterparty/registry/bots'
import { Client, type Room } from '@colyseus/sdk'

const { values } = parseArgs({
  options: {
    code: { type: 'string' },
    count: { type: 'string', default: '5' },
    accuracy: { type: 'string', default: '0.7' },
    seed: { type: 'string', default: '1' },
    url: { type: 'string', default: process.env.AFTERPARTY_URL ?? 'http://localhost:2567' },
    content: { type: 'string', default: resolve(import.meta.dirname, '../../../content') },
    names: { type: 'string', default: 'Bot' },
  },
})

const code = (values.code ?? '').toUpperCase()
if (!/^[A-Z]{4}$/.test(code)) {
  console.error('usage: pnpm bots --code ABCD [--count 5] [--accuracy 0.7] [--seed 1] [--url …]')
  process.exit(1)
}
const count = Math.min(150, Math.max(1, Number(values.count) || 1))
const accuracy = Math.min(1, Math.max(0, Number(values.accuracy)))
const seed = Number(values.seed) || 1

const packCache = new Map<string, PackRuntime | null>()
function packFor(slug: string): PackRuntime | null {
  if (!slug) return null
  if (packCache.has(slug)) return packCache.get(slug) ?? null
  const candidates = [
    join(values.content, 'packs', slug),
    join(values.content, 'examples', slug, 'pack'),
  ]
  let pack: PackRuntime | null = null
  for (const dir of candidates) {
    if (!existsSync(join(dir, 'pack.json'))) continue
    try {
      pack = loadPack(dir)
      break
    } catch {
      // try the next one
    }
  }
  if (!pack) console.warn(`bots: pack "${slug}" not found locally, answering randomly`)
  packCache.set(slug, pack)
  return pack
}

interface StateLike {
  packSlug: string
  phase: string
  roundIndex: number
  modeId: string
  modePhase: string
  modeView: string
}

async function runBot(i: number): Promise<void> {
  const rng = createRng(seed).fork(`bot:${i}`)
  const client = new Client(values.url)
  const name = `${values.names} ${i + 1}`
  const token = `bot-${seed}-${i}-${code}`.padEnd(16, 'x')
  const room: Room = await client.joinById(code, { role: 'player', name, playerToken: token })
  let playerId = ''
  let bot: ModeBot | null = null
  let botKey = ''
  let priv: unknown = null
  let lastKey = ''
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const ctxFor = (pack: PackRuntime | null): BotContext => ({
    playerId,
    accuracy,
    rng,
    pack,
    send: (type, data) => room.send('mode', { type, data: data ?? {} }),
    later: (ms, fn) => {
      const t = setTimeout(() => {
        timers.delete(t)
        fn()
      }, ms)
      timers.add(t)
    },
  })

  /** Shop phase (T6.2): buy a random affordable power-up or skip, after 1 to 5 s. */
  let shopKey = ''
  const shop = (s: StateLike) => {
    const offer = parseShopPrivate(priv)
    const key = `${s.roundIndex}:${offer?.roundIndex}`
    if (!offer || offer.choice !== null || key === shopKey) return
    shopKey = key
    const choice = botShopChoice(rng, offer.offers)
    ctxFor(null).later(botDelay(rng, 1000, 5000), () => room.send('shop:buy', { powerUp: choice }))
  }

  /** High Stakes (T6.7): a random open bet, then call or fold at random, after 1 to 4 s. */
  let betKey = ''
  const bet = (s: StateLike) => {
    const view = parseBetsView(s.modeView ? (JSON.parse(s.modeView) as unknown) : null)
    if (!view || !playerId) return
    const key = `${view.roundIndex}:${view.step}`
    if (key === betKey) return
    const choice = botBetChoice(rng, betPrompt(view, playerId))
    if (choice === null) return
    betKey = key
    ctxFor(null).later(botDelay(rng, 1000, 4000), () => room.send('bets:act', { choice }))
  }

  const update = () => {
    const s = room.state as unknown as StateLike
    if (s.phase === 'shop') return shop(s)
    if (s.phase === 'bets') return bet(s)
    if (s.phase !== 'round') return
    const key = `${s.roundIndex}:${s.modeId}`
    if (key !== botKey) {
      for (const t of timers) clearTimeout(t)
      timers.clear()
      botKey = key
      const factory = botFactories[s.modeId]
      bot = factory ? factory(ctxFor(packFor(s.packSlug))) : null
      priv = null
    }
    const view = s.modeView ? (JSON.parse(s.modeView) as unknown) : null
    const changeKey = `${s.modePhase}|${s.modeView}|${JSON.stringify(priv)}`
    if (changeKey === lastKey) return
    lastKey = changeKey
    bot?.update({ phase: s.modePhase, view, priv })
  }

  room.onMessage('welcome', (m: { playerId: string }) => {
    playerId = m.playerId
  })
  room.onMessage('private', (m: { modeId: string; data: unknown }) => {
    priv = m.data
    update()
  })
  room.onMessage('pong', () => {})
  room.onMessage('toast', () => {})
  room.onMessage('kicked', () => console.log(`${name} was kicked`))
  room.onStateChange(() => update())
  room.onLeave(() => {
    for (const t of timers) clearTimeout(t)
  })
}

console.log(`bots: ${count} bot(s) joining ${code} at ${values.url} (accuracy ${accuracy})`)
const results = await Promise.allSettled(Array.from({ length: count }, (_, i) => runBot(i)))
const failed = results.filter((r) => r.status === 'rejected')
if (failed.length > 0) {
  console.error(
    `bots: ${failed.length} bot(s) failed to join: ${(failed[0] as PromiseRejectedResult).reason}`,
  )
  if (failed.length === count) process.exit(1)
}
console.log('bots: joined. Press Ctrl+C to stop.')
