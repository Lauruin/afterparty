/**
 * `pnpm playtest` (T1.12): a full session in real browsers. Starts the server (own temp content
 * dir with a copy of the example pack, so your packs and sessions stay untouched), a built web
 * app, bot players, a host at 1920x1080 and 3 phones (390x844, 360x640, 390x844). A read-only
 * `remote` client watches the room state, takes screenshots on every new phase and fails on page
 * errors, console errors, a stuck phase or a missing session report.
 *
 * `pnpm playtest [--pack bike-gears] [--bots 10] [--modes a,b] [--duration 3] [--port 0]
 *   [--out dir] [--web-dist dir] [--max-shots 60] [--max-minutes 15]`
 * Browser: `PLAYTEST_CHROMIUM=/path/to/chromium`, else Playwright's own (`pnpm exec playwright
 * install chromium`). Screenshots: `playtest-output/<timestamp>/`.
 */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { Client, type Room } from '@colyseus/sdk'
import { type Browser, chromium, type Page } from 'playwright-core'
import {
  isIgnoredConsoleError,
  type PhaseSnapshot,
  PhaseWatch,
  type PlaytestOptions,
  parsePlaytestOptions,
  phaseKey,
  shotKey,
  shotName,
} from './playtest-lib.ts'

const ROOT = resolve(import.meta.dirname, '../../..')
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const { values } = parseArgs({
  options: {
    pack: { type: 'string' },
    bots: { type: 'string' },
    modes: { type: 'string' },
    duration: { type: 'string' },
    port: { type: 'string' },
    out: { type: 'string' },
    'web-dist': { type: 'string' },
    'max-shots': { type: 'string' },
    'max-minutes': { type: 'string' },
  },
})
let opts: PlaytestOptions
try {
  opts = parsePlaytestOptions(values)
} catch (e) {
  console.error(`playtest: ${(e as Error).message}`)
  process.exit(2)
}

const children: ChildProcess[] = []
const failures: string[] = []
/** Temp content dir + web build of this run; removed however the run ends. */
let work: string | null = null
const fail = (msg: string) => {
  failures.push(msg)
  log('!!', msg)
}

function stopChildren() {
  for (const c of children) {
    if (c.pid && c.exitCode === null) {
      try {
        process.kill(-c.pid, 'SIGTERM')
      } catch {
        // already gone
      }
    }
  }
}

function cleanup() {
  stopChildren()
  if (work) rmSync(work, { recursive: true, force: true })
  work = null
}

// The children run in their own process groups (detached), so Ctrl-C or a CI timeout does not
// reach them: stop them here, else the server and the bots keep running on the random port.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.once(signal, () => {
    log(`${signal}: stopping the server and the bots`)
    cleanup()
    process.exit(130)
  })
}

function spawnTool(cmd: string, args: string[], env: NodeJS.ProcessEnv = {}): ChildProcess {
  const c = spawn(cmd, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  c.stderr?.on('data', (d) => process.stderr.write(`[${args.at(-1)?.split('/').pop()}] ${d}`))
  children.push(c)
  return c
}

function freePort(): Promise<number> {
  return new Promise((ok, err) => {
    const s = createServer()
    s.once('error', err)
    s.listen(0, () => {
      const p = (s.address() as { port: number }).port
      s.close(() => ok(p))
    })
  })
}

function buildWeb(outDir: string) {
  log('building web app ->', outDir)
  const r = spawnSync(
    'pnpm',
    ['--filter', '@afterparty/web', 'exec', 'vite', 'build', '--outDir', outDir, '--emptyOutDir'],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] },
  )
  if (r.status !== 0) throw new Error('web build failed')
}

async function waitForServer(base: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/api/sessions`)).ok) return
    } catch {
      // not up yet
    }
    await sleep(300)
  }
  throw new Error('server did not start')
}

/** Aria labels of the answer buttons (multiple choice: shapes; true/false: the words; UI is forced to en). */
const ANSWER_LABELS = ['circle', 'triangle', 'square', 'star', 'True', 'False']
const SHAPE_BUTTONS = ANSWER_LABELS.map((s) => `button[aria-label="${s}"]:not([disabled])`).join(
  ', ',
)

/**
 * Phones answer buttons (pop-quiz style) once per timed phase; other modes are played by the
 * bots only. A failed click is logged, not fatal: a phone that misses a window just times out.
 */
async function phoneAnswer(label: string, page: Page, done: Set<string>, phaseId: string) {
  const id = `${label}/${phaseId}`
  if (done.has(id)) return
  const buttons = page.locator(SHAPE_BUTTONS)
  const n = await buttons.count()
  if (n === 0) return
  done.add(id)
  await buttons
    .nth(Math.floor(Math.random() * n))
    .click({ timeout: 3000 })
    .then(() => log(`${label}: clicked (${n} buttons)`))
    .catch((e) => log(`${label}: answer click failed:`, String(e).split('\n')[0]))
}

function snapshotOf(room: Room): PhaseSnapshot {
  const s = room.state as unknown as PhaseSnapshot
  return {
    phase: s.phase,
    roundIndex: s.roundIndex,
    modeId: s.modeId,
    modePhase: s.modePhase,
    phaseEndsAt: s.phaseEndsAt,
    paused: s.paused,
  }
}

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const outDir = resolve(opts.out || join(ROOT, 'playtest-output', stamp))
  mkdirSync(outDir, { recursive: true })
  work = mkdtempSync(join(tmpdir(), 'afterparty-playtest-'))
  const examplePack = join(ROOT, 'content/examples', opts.pack, 'pack')
  const contentDir = join(work, 'content')
  const packSrc = existsSync(examplePack) ? examplePack : join(ROOT, 'content/packs', opts.pack)
  if (!existsSync(join(packSrc, 'pack.json'))) throw new Error(`pack "${opts.pack}" not found`)
  cpSync(packSrc, join(contentDir, 'packs', opts.pack), { recursive: true })

  const webDist = opts.webDist ? resolve(opts.webDist) : join(work, 'web')
  if (!opts.webDist) buildWeb(webDist)
  const port = opts.port || (await freePort())
  const base = `http://localhost:${port}`
  spawnTool('node_modules/.bin/tsx', ['apps/server/src/index.ts'], {
    PORT: String(port),
    CONTENT_DIR: contentDir,
    WEB_DIST_DIR: webDist,
    LOG_LEVEL: 'warn',
    STUDIO_PASSWORD: '',
  })
  await waitForServer(base)
  log('server up', base, 'screenshots ->', outDir)

  const setup =
    opts.modes.length > 0
      ? { kind: 'manual', manualRounds: opts.modes.map((modeId) => ({ modeId })) }
      : { kind: 'auto', durationMin: opts.durationMin }
  const res = await fetch(`${base}/api/sessions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      packSlug: opts.pack,
      setup: { ...setup, settings: { timeScale: 0.75 } },
    }),
  })
  const session = (await res.json()) as { code: string; hostSecret: string; error?: string }
  if (!res.ok) throw new Error(`could not create session: ${JSON.stringify(session)}`)
  log('session', session.code)

  const executablePath = process.env.PLAYTEST_CHROMIUM || undefined
  const browser: Browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', ...(executablePath ? ['--no-zygote'] : [])],
  })
  const pages: { label: string; page: Page }[] = []
  const open = async (label: string, w: number, h: number, name: string | null) => {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      hasTouch: name !== null,
      isMobile: name !== null,
    })
    await ctx.addInitScript((n) => {
      localStorage.setItem('afterparty.language', 'en')
      if (n) localStorage.setItem('afterparty.name', n)
    }, name)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => fail(`${label} page error: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !isIgnoredConsoleError(m.text())) {
        fail(`${label} console.error: ${m.text().slice(0, 200)}`)
      }
    })
    pages.push({ label, page })
    return page
  }
  const host = await open('host', 1920, 1080, null)
  await host.goto(`${base}/host/${session.code}#secret=${session.hostSecret}`)
  const phones = [
    await open('phone-390', 390, 844, 'Ann'),
    await open('phone-360', 360, 640, 'Ben'),
    await open('phone-390b', 390, 844, 'Cleo'),
  ]
  for (const p of phones) await p.goto(`${base}/play/${session.code}`)
  for (const p of phones) await p.getByText("You're in!").waitFor({ timeout: 20_000 })

  if (opts.bots > 0) {
    spawnTool('node_modules/.bin/tsx', [
      'apps/bots/src/cli.ts',
      '--code',
      session.code,
      '--count',
      String(opts.bots),
      '--accuracy',
      '0.6',
      '--url',
      base,
    ])
  }

  // Read-only observer: the `remote` role sees the full state, never sends anything.
  const room = await new Client(base).joinById(session.code, {
    role: 'remote',
    hostSecret: session.hostSecret,
  })
  for (const type of ['host', 'pong', 'toast']) room.onMessage(type, () => {})
  const playerCount = () => (room.state as { players?: Map<string, unknown> }).players?.size ?? 0
  const want = 3 + opts.bots
  for (let i = 0; i < 100 && playerCount() < want; i++) {
    await sleep(300)
  }
  const joined = playerCount()
  if (joined < want) fail(`only ${joined} of ${want} players joined`)

  let shots = 0
  const taken = new Set<string>()
  const shoot = async (s: PhaseSnapshot) => {
    if (shots >= opts.maxShots || taken.has(shotKey(s))) return
    taken.add(shotKey(s))
    await sleep(700) // let entry animations settle
    for (const { label, page } of pages) {
      if (label === 'phone-390b') continue
      const file = join(outDir, shotName(shots + 1, s, label))
      await page
        .screenshot({ path: file, animations: 'disabled', timeout: 30_000 })
        .catch((e) => log('screenshot failed', label, String(e).slice(0, 80)))
    }
    shots++
  }

  const watch = new PhaseWatch()
  const deadline = Date.now() + opts.maxMinutes * 60_000
  let began = false
  const answered = new Set<string>()
  let last = ''
  while (Date.now() < deadline) {
    const snap = snapshotOf(room)
    const seenAt = Date.now()
    const changed = watch.update(snap, seenAt)
    // Judge the snapshot at the moment it was read: a slow screenshot or click below must not
    // make a phase the server already left look stuck.
    const stuck = snap.phase === 'final' ? null : watch.stuckReason(seenAt)
    if (stuck) {
      fail(`stuck: ${stuck}`)
      break
    }
    if (changed) {
      const key = phaseKey(snap)
      if (key !== last) log('phase', key)
      last = key
      await shoot(snap)
    }
    if (snap.phase === 'lobby' && !began) {
      began = true
      await host.getByRole('button', { name: /Begin/ }).first().click({ timeout: 10_000 })
    }
    if (snap.phase === 'final') break
    if (snap.phase === 'round') {
      const id = `${phaseKey(snap)}/${snap.phaseEndsAt}`
      await Promise.all(phones.map((p, i) => phoneAnswer(`phone${i}`, p, answered, id)))
    }
    await sleep(400)
  }
  if (last.indexOf('/final/') < 0 && failures.length === 0)
    fail(`no final phase within ${opts.maxMinutes} min (last: ${last})`)
  if (failures.length === 0) await sleep(2500)
  await shoot({ ...snapshotOf(room), phase: 'final' })

  // The session report is written when the session ends.
  let reports = 0
  for (let i = 0; i < 20 && reports === 0; i++) {
    const sessionsDir = join(contentDir, 'sessions')
    reports = existsSync(sessionsDir)
      ? readdirSync(sessionsDir).filter((f) => f.endsWith('.json')).length
      : 0
    if (reports === 0) await sleep(500)
  }
  if (reports === 0 && failures.length === 0) fail('no session report was written')

  await room.leave().catch(() => {})
  await browser.close().catch(() => {})
  log(`${shots} phase screenshots in ${outDir}`)
}

try {
  await main()
} catch (e) {
  fail(`harness error: ${(e as Error).message}`)
} finally {
  cleanup()
}
if (failures.length > 0) {
  console.error(`\nplaytest FAILED (${failures.length}):\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('\nplaytest passed')
process.exit(0)
