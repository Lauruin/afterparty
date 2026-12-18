import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  type AnswerLogEntry,
  analyzeSession,
  answerCall,
  type BetTable,
  betsView,
  calibration,
  coinsForPoints,
  createPhaseRunner,
  createRng,
  DEFAULT_SETTINGS,
  type DirectedRound,
  type DirectorMode,
  isFinalRound,
  isStepPhase,
  lockStep,
  type MapView,
  type ModeServer,
  type OpenChoice,
  openTable,
  type Pace,
  type PhaseRunner,
  type PowerUpId,
  placeBet,
  plan,
  type RecapView,
  type RoundContext,
  type RoundPlayer,
  removeSeat,
  rescaleRemaining,
  restrictToSlides,
  type SessionSettings,
  type ShopView,
  smallestTeam,
  splitTeams,
  startCall,
  stepDone,
  summarizeSession,
  toPace,
  toReportItem,
  withLiveTimeScale,
} from '@afterparty/engine'
import type { Item } from '@afterparty/pack-schema'
import type { Logger } from '../log.ts'
import { adaptAfterRound, recapExtraMs } from './adapt-phase.ts'
import {
  BETS_PUBLISH_GAP_MS,
  type BetLogEntry,
  betsStepMs,
  lockedStakes,
  type PotResults,
  publishDelay,
  settleBets,
  shouldOpenBets,
} from './bets-phase.ts'
import { MAP_BASE_MS, mapDurationMs, mapWalkMs } from './map-phase.ts'
import type { ModeRuntime, RoomHandle } from './mode-runtime.ts'
import {
  allReady,
  choose,
  createShop,
  purchases,
  readiness,
  refunds,
  type Shop,
  type ShopPlayer,
  shopDurationMs,
  shopPrivate,
  shouldOpenShop,
} from './shop-phase.ts'

export interface RoundRunnerOptions {
  // biome-ignore lint/suspicious/noExplicitAny: heterogeneous mode states
  modes: ReadonlyMap<string, ModeServer<any>>
  directorModes: readonly DirectorMode[]
  implementedModes: ReadonlySet<string>
  log: Logger
  /** Where to write session results (`content/sessions`); null = don't write. */
  sessionsDir: string | null
  /** Tick interval for timers and `canEndEarly` (ms). */
  tickMs?: number
  /** Round intro card (game-modes / PLAN T1.9: 5 s). */
  introMs?: number
  /** Round results screen. */
  resultsMs?: number
  /** Session map between rounds at pace 1 (T6.1). */
  mapMs?: number
  /** Power-up shop between rounds at pace 1 (T6.2). */
  shopMs?: number
  /** High Stakes open and call steps at pace 1 (T6.7). */
  betsMs?: { open: number; call: number }
}

/** Public view during the round intro. */
export interface IntroView {
  roundIndex: number
  modeId: string
  itemCount: number
  reason: DirectedRound['reason']
  teams: boolean
}

/** Public view during round results. */
export interface ResultsView {
  roundIndex: number
  modeId: string
  /** Points gained per player in this round. */
  deltas: Record<string, number>
  isLast: boolean
  /** High Stakes (T6.7): stake and payout per player who had points in the pot. */
  pot?: PotResults
  /** Live adaptation (T6.4): a weak important concept to recap on this screen. */
  recap?: RecapView
}

interface ActiveRound {
  // biome-ignore lint/suspicious/noExplicitAny: heterogeneous mode states
  mode: ModeServer<any>
  ctx: RoundContext
  state: unknown
  runner: PhaseRunner<unknown, RoundContext>
  lastView: string
  lastPrivate: Map<string, string>
}

/**
 * Runs a session after `host:begin` (architecture §3, §6): plans it with the Session Director,
 * then loops round-intro → round (mode phases) → round-results → map → … → final.
 */
export function createRoundRunner(room: RoomHandle, opts: RoundRunnerOptions): ModeRuntime {
  const tickMs = opts.tickMs ?? 100
  const introMs = opts.introMs ?? 5000
  const resultsMs = opts.resultsMs ?? 8000
  const mapMs = opts.mapMs ?? MAP_BASE_MS
  const shopMs = opts.shopMs
  const settings: SessionSettings = { ...DEFAULT_SETTINGS, ...(room.setup.settings ?? {}) }
  const state = room.state
  /**
   * Live pace (T7.16, D92), the one source of truth for every scaled time limit: mode phases
   * (via the live `ctx.settings.timeScale`), bets, recap, shop and map. Starts at the Studio
   * setting, mirrored to `state.pace` for the screens, changed by `host:pace`.
   */
  let pace: Pace = toPace(settings.timeScale)
  state.pace = pace
  let paceLog: { at: number; from: Pace; to: Pace; phase: string }[] = []
  /** The pace when the session began (the Studio setting, or a change made in the lobby). */
  let startPace: Pace = pace
  const itemById = new Map<string, Item>(room.pack.items.map((i) => [i.id, i]))

  let rounds: DirectedRound[] = []
  let roundIndex = 0
  let active: ActiveRound | null = null
  let deltas: Record<string, number> = {}
  /** Unclamped points per player this round (D78): decides the High Stakes pot. */
  let roundPoints: Record<string, number> = {}
  let answerLog: AnswerLogEntry[] = []
  let startedAt = 0
  let paused = false

  // Coins and power-ups (T6.2): the open shop, what was bought per round, coin bookkeeping.
  let shop: Shop | null = null
  /** The map walk shown under the shop. */
  let shopWalk: MapView | null = null
  let held = new Map<number, Record<string, PowerUpId>>()
  let coinsEarned = new Map<string, number>()
  let coinsSpent = new Map<string, number>()
  let purchaseLog: { roundIndex: number; playerId: string; powerUp: PowerUpId; price: number }[] =
    []

  // High Stakes (T6.7): the table from the bets phase until its round ends, and the session log.
  let bets: { roundIndex: number; table: BetTable } | null = null
  let betLog: BetLogEntry[] = []
  /** Bets publishing is throttled (D78): when the table was last published, a pending update. */
  let betsPublishedAt = Number.NEGATIVE_INFINITY
  let cancelBetsPublish: (() => void) | null = null

  // Live adaptation (T6.4): concepts already recapped in this session (one recap each).
  let recapped = new Set<string>()

  /**
   * A timed step outside the mode (intro, results, bets, shop, map); pause-aware. `length` gives
   * its full length at a pace, so a pace change can rescale it (absent = not scaled).
   */
  let step: {
    endsAt: number
    fn: () => void
    cancel: (() => void) | null
    length?: (pace: number) => number
  } | null = null
  let remainingStepMs: number | null = null
  let cancelTick: (() => void) | null = null

  // Report material (D51): an event log, skipped rounds and player feedback from the final screen.
  const MAX_EVENTS = 200
  let events: { at: number; text: string }[] = []
  let skippedRounds: number[] = []
  let feedback = new Map<
    string,
    { name: string; text: string; rating: number | null; at: number }
  >()
  let rewriteTimer: (() => void) | null = null
  function event(text: string) {
    events.push({ at: room.now(), text })
    if (events.length > MAX_EVENTS) events.shift()
  }

  function report() {
    const playerList = [...state.players.values()]
    return {
      code: room.code,
      packSlug: room.pack.slug,
      packTitle: room.pack.pack.meta.title,
      settings,
      pace: {
        start: startPace,
        current: pace,
        changes: paceLog.map((c) => ({ ...c, at: new Date(c.at).toISOString() })),
      },
      startedAt: new Date(startedAt).toISOString(),
      plan: rounds.map((r) => ({ modeId: r.modeId, itemIds: r.itemIds })),
      summary: summarizeSession({
        rounds,
        log: answerLog,
        playerCount: playerList.length,
        skippedRounds,
      }),
      analysis: analyzeSession({
        rounds,
        log: answerLog,
        items: [...new Set(rounds.flatMap((r) => r.itemIds))].flatMap((id) => {
          const it = itemById.get(id)
          return it ? [toReportItem(it)] : []
        }),
        concepts: room.pack.pack.concepts,
        slideTitles: Object.fromEntries(
          room.pack.pack.slides.flatMap((sl) => (sl.title ? [[sl.index, sl.title]] : [])),
        ),
      }),
      calibration: calibration(answerLog),
      itemLabels: Object.fromEntries(
        rounds.flatMap((r) => r.itemIds).map((id) => [id, itemLabel(id)]),
      ),
      feedback: [...feedback.values()],
      events: events.map((e) => ({ at: new Date(e.at).toISOString(), text: e.text })),
    }
  }

  /** Short human label of an item for the report (prompt, statement, word or slide). */
  function itemLabel(id: string): string {
    const it = itemById.get(id) as (Item & Record<string, unknown>) | undefined
    if (!it) return id
    for (const k of ['prompt', 'statement', 'word', 'altered'] as const) {
      const v = it[k]
      if (typeof v === 'string') return v.slice(0, 120)
    }
    const slide = it.slideRefs[0]
    return slide ? `slide ${slide}` : id
  }

  function sendReport() {
    if (state.phase !== 'final' && state.phase !== 'ended') return
    room.sendHost('report', report())
  }

  function players(): RoundPlayer[] {
    return [...state.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      connected: p.connected,
    }))
  }

  function clearStep() {
    step?.cancel?.()
    step = null
    remainingStepMs = null
  }

  function timedStep(ms: number, fn: () => void, length?: (pace: number) => number) {
    clearStep()
    const endsAt = room.now() + ms
    step = { endsAt, fn, cancel: null, ...(length ? { length } : {}) }
    state.phaseEndsAt = paused ? 0 : endsAt
    if (paused) {
      remainingStepMs = ms
      return
    }
    const s = step
    s.cancel = room.setTimeout(() => {
      if (step === s) {
        step = null
        fn()
      }
    }, ms)
  }

  /** A step whose length follows the pace (bets, results with a recap, shop, map). */
  function pacedStep(length: (pace: number) => number, fn: () => void) {
    timedStep(length(pace), fn, length)
  }

  /**
   * `host:pace` (T7.16, D92): later phases read the new pace; the running timer (a mode phase
   * or a paced step, also while paused) keeps its share of time: `rescaleRemaining` compares the
   * phase length at the old and the new pace, so fixed-length phases keep their time.
   */
  function changePace(next: Pace) {
    if (next === pace || state.phase === 'final' || state.phase === 'ended') return
    const from = pace
    const now = room.now()
    const a = active
    const phase = a?.runner.current()
    if (a && phase) {
      const before = phase.durationMs(a.ctx, a.state)
      pace = next
      const after = phase.durationMs(a.ctx, a.state)
      const left = a.runner.remainingMs(now)
      const moved = rescaleRemaining(left, before, after)
      if (left !== null && moved !== null && moved !== left) {
        a.runner.setRemaining(now, moved)
        try {
          a.mode.onTimerChange?.(a.ctx, a.state, phase.id, { fromMs: left, toMs: moved })
        } catch (err) {
          opts.log.warn('mode onTimerChange failed', { code: room.code, err: String(err) })
        }
      }
    } else if (step?.length) {
      const left = paused ? remainingStepMs : Math.max(0, step.endsAt - now)
      const moved = rescaleRemaining(left, step.length(from), step.length(next))
      if (left !== null && moved !== null && moved !== left) timedStep(moved, step.fn, step.length)
    }
    pace = next
    state.pace = next
    const where = `${state.phase}${state.modePhase ? `/${state.modePhase}` : ''}`
    paceLog.push({ at: now, from, to: next, phase: where })
    event(`host: pace x${from} -> x${next} (${where})`)
    if (a) settle()
  }

  function fireStep() {
    const s = step
    if (!s) return
    clearStep()
    s.fn()
  }

  function startTick() {
    stopTick()
    const loop = () => {
      cancelTick = room.setTimeout(() => {
        if (active && !paused) settle()
        if (active) loop()
      }, tickMs)
    }
    loop()
  }

  function stopTick() {
    cancelTick?.()
    cancelTick = null
  }

  // ---------------------------------------------------------------------------------------------

  function begin() {
    const playerCount = Math.max(1, players().filter((p) => p.connected).length)
    const result = plan({
      pack: room.pack,
      modes: opts.directorModes,
      playerCount,
      setup: room.setup,
      seed: room.seed,
      implementedModes: opts.implementedModes,
    })
    for (const w of result.warnings) opts.log.debug('director warning', { code: room.code, w })
    rounds = result.rounds.filter((r) => opts.modes.has(r.modeId) && r.itemIds.length > 0)
    if (rounds.length === 0) {
      room.toast('runtime.noRounds')
      room.setPhase('lobby')
      return
    }
    answerLog = []
    resetCoins()
    bets = null
    betLog = []
    recapped = new Set()
    events = []
    skippedRounds = []
    feedback = new Map()
    paceLog = []
    startPace = pace
    event(`session planned: ${rounds.length} rounds for ${playerCount} players`)
    startedAt = room.now()
    state.roundCount = rounds.length
    state.planView = JSON.stringify(
      rounds.map((r) => ({ modeId: r.modeId, itemCount: r.itemIds.length, slot: r.slot })),
    )
    roundIndex = 0
    opts.log.info('session planned', {
      code: room.code,
      rounds: rounds.map((r) => `${r.modeId}×${r.itemIds.length}`).join(' '),
    })
    startIntro()
  }

  function startIntro() {
    const r = rounds[roundIndex]
    if (!r) return finish()
    room.setPhase('round-intro')
    state.roundIndex = roundIndex
    state.modeId = r.modeId
    state.modePhase = ''
    // Teams are split at the intro so players see their team before the round starts.
    assignTeams(r.teams)
    const view: IntroView = {
      roundIndex,
      modeId: r.modeId,
      itemCount: r.itemIds.length,
      reason: r.reason,
      teams: r.teams,
    }
    state.modeView = JSON.stringify(view)
    timedStep(introMs, afterIntro)
  }

  /** Teams (T4.6): split for rounds the director marked `teams`, cleared otherwise. */
  function assignTeams(on: boolean) {
    const all = [...state.players.values()]
    if (!on) {
      for (const p of all) p.team = ''
      return
    }
    const split = splitTeams(
      all.map((p) => p.id),
      createRng(room.seed).fork(`teams:${roundIndex}`),
    )
    for (const p of all) p.team = split[p.id] ?? ''
    event(`teams: ${new Set(Object.values(split)).size} teams for round ${roundIndex + 1}`)
  }

  /** After the intro: the bets for a player-vs-player round (T6.7), else the round. */
  function afterIntro() {
    const r = rounds[roundIndex]
    const table = [...state.players.values()].map((p) => ({
      id: p.id,
      connected: p.connected,
      score: p.score,
    }))
    if (!r || !shouldOpenBets(settings.bets, r.modeId, r.teams, table)) return startRound()
    bets = {
      roundIndex,
      table: openTable(
        table.filter((p) => p.connected).map((p) => ({ id: p.id, points: p.score })),
      ),
    }
    room.setPhase('bets')
    publishBets(true)
    pacedStep((p) => betsStepMs('open', p, opts.betsMs), endOpenBets)
  }

  /**
   * Publishes the table; bets in quick succession are coalesced into one update per
   * BETS_PUBLISH_GAP_MS (the whole table is resent each time). `now` = step changes.
   */
  function publishBets(now = false) {
    if (!bets || state.phase !== 'bets') return
    const wait = now ? 0 : publishDelay(betsPublishedAt, room.now(), BETS_PUBLISH_GAP_MS)
    if (wait > 0) {
      cancelBetsPublish ??= room.setTimeout(() => {
        cancelBetsPublish = null
        publishBets(true)
      }, wait)
      return
    }
    stopBetsPublish()
    betsPublishedAt = room.now()
    state.modePhase = bets.table.step
    state.modeView = JSON.stringify(
      betsView(bets.table, bets.roundIndex, rounds[bets.roundIndex]?.modeId ?? ''),
    )
  }

  function stopBetsPublish() {
    cancelBetsPublish?.()
    cancelBetsPublish = null
  }

  /** Open step over: unanswered seats fold; the call step runs if someone is below the top. */
  function endOpenBets() {
    if (!bets) return startRound()
    if (!startCall(bets.table)) return lockBets()
    publishBets(true)
    pacedStep((p) => betsStepMs('call', p, opts.betsMs), lockBets)
  }

  /** The bets lock: unanswered calls fold, stakes leave the scores, the round starts. */
  function lockBets() {
    const b = bets
    stopBetsPublish()
    if (b) {
      lockStep(b.table)
      const stakes = lockedStakes(b.table)
      for (const [id, stake] of Object.entries(stakes)) {
        const p = state.players.get(id)
        if (p) p.score = Math.max(0, p.score - stake)
      }
      event(`bets: ${Object.keys(stakes).length} stake(s) for round ${b.roundIndex + 1}`)
    }
    startRound()
  }

  /** Ends a bets step early once every connected player at the table decided. */
  function checkBetsDone() {
    const b = bets
    if (!b || paused || state.phase !== 'bets') return
    if (stepDone(b.table, (id) => state.players.get(id)?.connected === true)) fireStep()
  }

  function onBet(playerId: string, choice: OpenChoice | 'call') {
    const b = bets
    if (!b || paused || state.phase !== 'bets') return
    const ok =
      b.table.step === 'open'
        ? choice !== 'call' && placeBet(b.table, playerId, choice)
        : (choice === 'call' || choice === 'fold') && answerCall(b.table, playerId, choice)
    if (!ok) return
    publishBets()
    checkBetsDone()
  }

  /** A kicked player's seat leaves the table before the lock (D78); the step may end early. */
  function leaveBets(playerId: string) {
    const b = bets
    if (!b || state.phase !== 'bets' || !removeSeat(b.table, playerId)) return
    publishBets(true)
  }

  /** Splits the pot of the round that just ended (unclamped round points, D78) and logs it. */
  function settleRoundBets(): PotResults | undefined {
    const b = bets
    bets = null
    if (!b || b.roundIndex !== roundIndex) return undefined
    const { payouts, results, log } = settleBets(
      b.table,
      b.roundIndex,
      rounds[b.roundIndex]?.modeId ?? '',
      roundPoints,
      (id) => state.players.has(id),
    )
    for (const [id, n] of Object.entries(payouts)) {
      const p = state.players.get(id)
      if (p) p.score += n
    }
    betLog.push(log)
    return results
  }

  function startRound() {
    const r = rounds[roundIndex]
    const mode = r ? opts.modes.get(r.modeId) : undefined
    if (!r || !mode) return nextRound()
    deltas = {}
    roundPoints = {}
    const items = r.itemIds.map((id) => itemById.get(id)).filter((i): i is Item => i !== undefined)
    const ctx: RoundContext = {
      roundIndex,
      items,
      players,
      pack: room.pack,
      rng: createRng(room.seed).fork(`round:${roundIndex}`),
      // Each mode's base time factor on top of the live pace (D49, D92).
      settings: withLiveTimeScale(settings, () => pace * (mode.meta.timeFactor ?? 1)),
      finalRound: isFinalRound(roundIndex, rounds.length),
      powerUps: held.get(roundIndex) ?? {},
      now: room.now,
      sendPrivate: (playerId, data) => room.sendPrivate(playerId, data),
      sendHost: (type, data) => room.sendHost(type, data),
      toast: (key, params, playerId) => room.toast(key, params, playerId),
      award: (e) => {
        const p = state.players.get(e.playerId)
        if (!p || !Number.isFinite(e.points)) return
        const before = p.score
        p.score = Math.max(0, Math.round(before + e.points))
        deltas[e.playerId] = (deltas[e.playerId] ?? 0) + (p.score - before)
        roundPoints[e.playerId] = (roundPoints[e.playerId] ?? 0) + e.points
      },
      log: (e) => answerLog.push({ ...e, roundIndex, modeId: r.modeId }),
    }
    const modeState = mode.createState(ctx)
    const runner = createPhaseRunner(mode.phases(ctx, modeState), { ctx, state: modeState })
    active = { mode, ctx, state: modeState, runner, lastView: '', lastPrivate: new Map() }
    clearStep()
    room.setPhase('round')
    runner.start(room.now())
    if (paused) runner.pause(room.now())
    settle()
    if (active) startTick()
  }

  /** Advance through elapsed / skippable phases, then publish (or end the round). */
  function settle() {
    const a = active
    if (!a) return
    const now = room.now()
    for (let i = 0; i < 200 && a.runner.tick(now); i++) {
      // advance while phases end (duration 0 = skipped phase)
    }
    if (a.runner.isDone()) return endRound()
    publish(a)
  }

  function publish(a: ActiveRound) {
    const phase = a.runner.current()
    if (!phase) return
    state.modePhase = phase.id
    state.phaseEndsAt = paused ? 0 : a.runner.phaseEndsAt
    const view = JSON.stringify(a.mode.publicView(a.ctx, a.state, phase.id) ?? null)
    if (view !== a.lastView) {
      a.lastView = view
      state.modeView = view
    }
    publishModeration(a, phase.id)
    if (!a.mode.privateView) return
    for (const p of state.players.values()) {
      if (!p.connected) continue
      const data = a.mode.privateView(a.ctx, a.state, phase.id, p.id)
      const json = JSON.stringify(data ?? null)
      if (a.lastPrivate.get(p.id) === json) continue
      a.lastPrivate.set(p.id, json)
      room.sendPrivate(p.id, data)
    }
  }

  /** Moderation queue for the presenter remote (T4.1), sent when it changes. */
  let lastModeration = ''
  function publishModeration(a: ActiveRound | null, phaseId: string) {
    const entries = a?.mode.moderationQueue?.(a.ctx, a.state, phaseId) ?? []
    const json = JSON.stringify(entries)
    if (json === lastModeration) return
    lastModeration = json
    room.sendHost('moderation', { modeId: a?.mode.meta.id ?? '', entries })
  }

  function hostAction(action: { type: 'hide'; entryId: string } | { type: 'buzz' }) {
    const a = active
    const phase = a?.runner.current()
    if (!a || !phase || !a.mode.onHostAction) return
    try {
      a.mode.onHostAction(a.ctx, a.state, action, phase.id)
      event(`host: ${action.type}${action.type === 'hide' ? ` ${action.entryId}` : ''}`)
    } catch (err) {
      opts.log.warn('mode onHostAction failed', { code: room.code, err: String(err) })
      return
    }
    settle()
  }

  function endRound() {
    publishModeration(null, '')
    stopTick()
    active = null
    room.setPhase('round-results')
    state.modePhase = ''
    const r = rounds[roundIndex]
    const pot = settleRoundBets()
    const recap = adaptRound()
    const view: ResultsView = {
      roundIndex,
      modeId: r?.modeId ?? '',
      deltas,
      isLast: roundIndex >= rounds.length - 1,
      ...(pot ? { pot } : {}),
      ...(recap ? { recap } : {}),
    }
    state.modeView = JSON.stringify(view)
    earnCoins()
    pacedStep((p) => resultsMs + (recap ? recapExtraMs(p) : 0), nextRound)
  }

  /** Live adaptation (§8.7): the recap for a weak concept; swaps an item into a later round. */
  function adaptRound(): RecapView | undefined {
    if (!settings.adapt) return undefined
    const out = adaptAfterRound({
      rounds,
      roundIndex,
      log: answerLog,
      concepts: room.pack.pack.concepts,
      items: restrictToSlides({
        pack: room.pack,
        modes: [],
        playerCount: 0,
        setup: room.setup,
        seed: 0,
      }).pack.items,
      modes: opts.directorModes,
      recapped,
    })
    if (!out.recap) return undefined
    recapped.add(out.recap.conceptId)
    rounds = out.rounds
    event(`recap: ${out.recap.name} (${out.recap.conceptId})`)
    if (out.swapEvent) {
      event(out.swapEvent)
      opts.log.info('session adapted', { code: room.code, swap: out.swapEvent })
    }
    return out.recap
  }

  /** Coins for the round just played: floor(round points / 100) per player (T6.2). */
  function earnCoins() {
    for (const [id, delta] of Object.entries(deltas)) {
      const p = state.players.get(id)
      const coins = coinsForPoints(delta)
      if (!p || coins === 0) continue
      p.coins += coins
      coinsEarned.set(id, (coinsEarned.get(id) ?? 0) + coins)
    }
  }

  function resetCoins() {
    shop = null
    shopWalk = null
    held = new Map()
    coinsEarned = new Map()
    coinsSpent = new Map()
    purchaseLog = []
    for (const p of state.players.values()) p.coins = 0
  }

  /** After results: the shop or the map (if on), then the next intro; never after the last round. */
  function nextRound() {
    const from = roundIndex
    roundIndex++
    if (roundIndex >= rounds.length) return finish()
    const eligible = eligiblePowerUps(roundIndex)
    if (shouldOpenShop(settings.powerUps, eligible, shopPlayers())) startShop(from, eligible)
    else if (settings.showMap) startMap(from)
    else startIntro()
  }

  /** Map walk from the finished round's node to the next one (map and shop phases). */
  function mapView(from: number, totalMs: number): MapView {
    return {
      fromIndex: from,
      toIndex: roundIndex,
      modeId: rounds[roundIndex]?.modeId ?? '',
      walkMs: mapWalkMs(totalMs),
    }
  }

  /** Map phase (T6.1): the figures walk from the finished round's node to the next one. */
  function startMap(from: number) {
    if (!rounds[roundIndex]) return finish()
    room.setPhase('map')
    state.modePhase = ''
    const length = (p: number) => mapDurationMs(p, mapMs)
    state.modeView = JSON.stringify(mapView(from, length(pace)))
    pacedStep(length, startIntro)
  }

  /** Power-ups the given round's mode supports with its items (T6.2). */
  function eligiblePowerUps(index: number): PowerUpId[] {
    const r = rounds[index]
    const mode = r ? opts.modes.get(r.modeId) : undefined
    if (!r || !mode?.powerUps) return []
    return mode.powerUps(r.itemIds.flatMap((id) => itemById.get(id) ?? []))
  }

  function shopPlayers(): ShopPlayer[] {
    return [...state.players.values()].map((p) => ({
      id: p.id,
      connected: p.connected,
      coins: p.coins,
    }))
  }

  /** Shop phase (T6.2): phones buy one power-up for the next round; the host shows the map. */
  function startShop(from: number, eligible: PowerUpId[]) {
    room.setPhase('shop')
    state.modePhase = ''
    shop = createShop(roundIndex, eligible)
    const length = (p: number) => shopDurationMs(p, shopMs)
    shopWalk = mapView(from, Math.min(length(pace), mapDurationMs(pace, mapMs)))
    publishShop()
    for (const p of state.players.values()) if (p.connected) sendShop(p.id)
    pacedStep(length, endShop)
  }

  function publishShop() {
    if (!shop || !shopWalk) return
    const view: ShopView = { ...shopWalk, ...readiness(shop, shopPlayers()) }
    state.modeView = JSON.stringify(view)
  }

  function sendShop(playerId: string) {
    const p = state.players.get(playerId)
    if (!shop || !p) return
    const modeId = rounds[shop.roundIndex]?.modeId ?? ''
    room.sendPrivate(
      playerId,
      shopPrivate(shop, modeId, { id: p.id, connected: true, coins: p.coins }),
    )
  }

  /** Ends the shop early once every connected player bought, skipped or cannot afford anything. */
  function checkShopDone() {
    if (shop && !paused && allReady(shop, shopPlayers())) fireStep()
  }

  function endShop() {
    const s = shop
    shop = null
    shopWalk = null
    if (s) {
      const bought = purchases(s)
      held.set(s.roundIndex, bought)
      event(`shop: ${Object.keys(bought).length} power-up(s) for round ${s.roundIndex + 1}`)
    }
    startIntro()
  }

  function onShop(playerId: string, powerUp: PowerUpId | null) {
    const p = state.players.get(playerId)
    if (!shop || !p || paused || state.phase !== 'shop') return
    const price = choose(shop, playerId, p.coins, powerUp)
    if (price === null) return
    if (powerUp) {
      p.coins -= price
      coinsSpent.set(playerId, (coinsSpent.get(playerId) ?? 0) + price)
      purchaseLog.push({ roundIndex: shop.roundIndex, playerId, powerUp, price })
    }
    sendShop(playerId)
    publishShop()
    checkShopDone()
  }

  /** A round skipped at its intro gives the coins for its power-ups back. */
  function refundRound(index: number) {
    const bought = held.get(index)
    if (!bought) return
    held.delete(index)
    for (const [id, coins] of Object.entries(refunds(bought))) {
      const p = state.players.get(id)
      if (p) p.coins += coins
      coinsSpent.set(id, (coinsSpent.get(id) ?? 0) - coins)
    }
    purchaseLog = purchaseLog.filter((x) => x.roundIndex !== index)
  }

  function finish() {
    assignTeams(false)
    clearStep()
    stopTick()
    active = null
    room.setPhase('final')
    state.modeId = ''
    state.modePhase = ''
    state.phaseEndsAt = 0
    state.modeView = JSON.stringify({ roundCount: rounds.length })
    event('session finished')
    sendReport()
    void writeResult()
  }

  function onFeedback(playerId: string, text: string, rating: number | null) {
    const p = state.players.get(playerId)
    if (!p || (state.phase !== 'final' && state.phase !== 'ended')) return
    feedback.set(playerId, { name: p.name, text, rating, at: room.now() })
    sendReport()
    // Rewrite the result file once feedback settles.
    rewriteTimer?.()
    rewriteTimer = room.setTimeout(() => {
      rewriteTimer = null
      void writeResult()
    }, 2000)
  }

  async function writeResult() {
    if (!opts.sessionsDir) return
    const endedAt = room.now()
    const date = new Date(endedAt).toISOString().slice(0, 10)
    const file = join(opts.sessionsDir, `${date}-${room.code}.json`)
    const result = {
      code: room.code,
      packSlug: room.pack.slug,
      seed: room.seed,
      setup: room.setup,
      plan: rounds,
      players: [...state.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        finalScore: p.score,
        coinsEarned: coinsEarned.get(p.id) ?? 0,
        coinsSpent: coinsSpent.get(p.id) ?? 0,
      })),
      log: answerLog,
      purchases: purchaseLog,
      bets: betLog,
      report: report(),
      startedAt: new Date(startedAt).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
    }
    try {
      await mkdir(opts.sessionsDir, { recursive: true })
      await writeFile(file, `${JSON.stringify(result, null, 2)}\n`)
      opts.log.info('session result written', { code: room.code, file })
    } catch (err) {
      opts.log.warn('could not write session result', { code: room.code, err: String(err) })
    }
  }

  function playAgain() {
    clearStep()
    stopBetsPublish()
    stopTick()
    active = null
    rounds = []
    resetCoins()
    bets = null
    betLog = []
    for (const p of state.players.values()) p.score = 0
    state.roundIndex = 0
    state.roundCount = 0
    state.modeId = ''
    state.modePhase = ''
    state.modeView = ''
    state.planView = ''
    state.phaseEndsAt = 0
    room.setPhase('lobby')
  }

  return {
    onBegin: begin,
    onNext() {
      const phase = state.phase
      event(`host: next (${phase}${state.modePhase ? `/${state.modePhase}` : ''})`)
      if (!isStepPhase(phase)) return
      if (phase !== 'round') return fireStep()
      if (active) {
        active.runner.next(room.now())
        if (paused) active.runner.pause(room.now())
        settle()
      }
    },
    onSkipRound() {
      const phase = state.phase
      if (!isStepPhase(phase)) return
      if (phase === 'round' || phase === 'round-intro' || phase === 'bets') {
        skippedRounds.push(roundIndex)
        event(`host: skipped round ${roundIndex + 1} (${rounds[roundIndex]?.modeId ?? '?'})`)
      }
      if (phase === 'round' && active) return endRound()
      if (phase === 'round-intro' || phase === 'bets') {
        // Skipped before it started: no stakes were taken yet, bought power-ups come back.
        clearStep()
        stopBetsPublish()
        bets = null
        refundRound(roundIndex)
        return nextRound()
      }
      return fireStep() // round-results, map, shop
    },
    onPause() {
      event('host: pause')
      paused = true
      const now = room.now()
      active?.runner.pause(now)
      if (step) {
        remainingStepMs = Math.max(0, step.endsAt - now)
        step.cancel?.()
        step.cancel = null
      }
      state.phaseEndsAt = 0
    },
    onResume() {
      event('host: resume')
      paused = false
      const now = room.now()
      if (active) {
        active.runner.resume(now)
        settle()
        return
      }
      if (step && remainingStepMs !== null) {
        const { fn, length } = step
        timedStep(remainingStepMs, fn, length)
      } else state.phaseEndsAt = 0
      // Players may have left during the pause: the shop or bets step may be over now.
      checkShopDone()
      checkBetsDone()
    },
    onModeMessage(playerId, type, data) {
      const a = active
      if (!a || paused || state.phase !== 'round') return
      const phase = a.runner.current()
      if (!phase) return
      try {
        a.mode.onMessage(a.ctx, a.state, playerId, type, data, phase.id)
      } catch (err) {
        opts.log.warn('mode onMessage failed', { code: room.code, err: String(err) })
        event(`error in ${a.mode.meta.id}.onMessage(${type}): ${String(err).slice(0, 200)}`)
        return
      }
      settle()
    },
    onPace: changePace,
    onShop,
    onBet,
    onHostMessage(msg) {
      if (msg.type === 'playAgain') playAgain()
      if (msg.type === 'report') sendReport()
      if (msg.type === 'hide') hostAction({ type: 'hide', entryId: msg.entryId })
      if (msg.type === 'buzz') hostAction({ type: 'buzz' })
      if (msg.type === 'moderation') {
        lastModeration = ''
        const a = active
        const phaseId = a?.runner.current()?.id ?? ''
        publishModeration(a, phaseId)
        if (a) a.mode.hostSync?.(a.ctx, a.state, phaseId)
      }
    },
    onFeedback,
    onPlayerJoin(playerId, rejoin) {
      if (state.phase !== 'lobby')
        event(
          `player ${state.players.get(playerId)?.name ?? playerId} ${rejoin ? 'rejoined' : 'joined'}`,
        )
      if (shop) {
        sendShop(playerId)
        publishShop()
      }
      const a = active
      if (!a) return
      const joiner = state.players.get(playerId)
      if (joiner && !joiner.team && rounds[roundIndex]?.teams) {
        const current: Record<string, string> = {}
        for (const p of state.players.values()) if (p.team) current[p.id] = p.team
        joiner.team = smallestTeam(current)
      }
      a.mode.onPlayerJoin?.(a.ctx, a.state, playerId)
      a.lastPrivate.delete(playerId)
      settle()
    },
    onPlayerLeave(playerId, kicked) {
      if (state.phase !== 'lobby')
        event(
          `player ${state.players.get(playerId)?.name ?? playerId} ${kicked ? 'kicked' : 'disconnected'}`,
        )
      if (active && !paused) settle()
      if (shop) {
        publishShop()
        checkShopDone()
      }
      if (kicked) leaveBets(playerId)
      checkBetsDone()
    },
    dispose() {
      rewriteTimer?.()
      stopBetsPublish()
      bets = null
      clearStep()
      stopTick()
      active = null
    },
  }
}
