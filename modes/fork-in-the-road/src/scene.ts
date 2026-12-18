import {
  ANSWER_COLORS,
  answerShape,
  type Bus,
  canvasColor,
  canvasColorNumber,
  canvasFont,
  colors,
  type PlayerSnap,
  parseAvatar,
  seedOf,
  sketch,
  subscribeSpritePack,
} from '@afterparty/theme'
import { ensureFigureTexture, ensureSketchTexture } from '@afterparty/theme/phaser'
import Phaser from 'phaser'
import type { ForkView } from './logic.ts'

/** Data the React host pushes into the scene. */
export interface ForkSceneUpdate {
  phase: string
  view: ForkView
  players: PlayerSnap[]
  slideUrl: string | null
}

export type ForkBus = Bus<{ update: ForkSceneUpdate }>

export const TRACK = {
  startX: 90,
  forkX: 760,
  y: 700,
  endX: 1040,
}

/** Vertical centres of the option rows (shared with the DOM overlay). */
export function branchYs(count: number): number[] {
  return count <= 2 ? [470, 700] : [380, 530, 680, 830]
}

const FIG_PX = 84
const SMALL_PX = 44
const DOTS_ABOVE = 60

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

const ANON = { color: colors.ink, accessory: 'none' }

/**
 * Path runner scene (game-modes.md#fork-in-the-road): the crowd on a doodled path over a faint
 * slide; branches at the fork are the answer options.
 */
export class ForkScene extends Phaser.Scene {
  private bus: ForkBus
  private off: (() => void) | null = null
  private background: Phaser.GameObjects.Image | null = null
  private backgroundUrl = ''
  private branchSprites: Phaser.GameObjects.Image[] = []
  private branchCount = 0
  private runners = new Map<string, Phaser.GameObjects.Image | Phaser.GameObjects.Arc>()
  private ghostState = new Map<string, boolean>()
  private stacks: { obj: Phaser.GameObjects.Image | Phaser.GameObjects.Text; branch: number }[] = []
  private lastPhase = ''
  private lastFork = -1

  constructor(bus: ForkBus) {
    super({ key: 'fork' })
    this.bus = bus
  }

  create() {
    const trackPts: [number, number][] = []
    for (let x = TRACK.startX; x <= TRACK.forkX; x += 40) {
      trackPts.push([x, TRACK.y + Math.sin(x / 70) * 10])
    }
    const track = sketch(
      { kind: 'curve', points: trackPts },
      { seed: seedOf('track'), strokeWidth: 5 },
    )
    const edge = sketch(
      { kind: 'curve', points: trackPts.map(([x, y]) => [x, y + 26]) },
      { seed: seedOf('track2'), strokeWidth: 3, stroke: colors.muted },
    )
    ensureSketchTexture(this, 'fork-track', 1920, 1080, [...edge, ...track])
    this.add.image(0, 0, 'fork-track').setOrigin(0, 0).setDepth(1)
    for (let i = 0; i <= 4; i++) {
      const x = TRACK.startX + 40 + (i * (TRACK.forkX - TRACK.startX - 80)) / 4
      const key = `flag-${i}`
      ensureSketchTexture(this, key, 40, 70, [
        ...sketch({ kind: 'line', x1: 6, y1: 68, x2: 6, y2: 4 }, { seed: i + 3, strokeWidth: 3 }),
        ...sketch(
          {
            kind: 'polygon',
            points: [
              [6, 4],
              [36, 14],
              [6, 26],
            ],
          },
          { seed: i + 9, fill: colors.defaultAccent, fillStyle: 'hachure', strokeWidth: 2 },
        ),
      ])
      this.add
        .image(x, TRACK.y - 34, key)
        .setDepth(1)
        .setAlpha(0.8)
    }
    this.off = this.bus.on('update', (u) => this.apply(u))
    const last = this.bus.last('update')
    if (last) this.apply(last)
    // The sprite pack can become active after the first snapshot (reload, slow fetch, retry):
    // figures built from stick textures until then are rebuilt with the new look.
    const offPack = subscribeSpritePack(() => this.rebuildFigures())
    // 'shutdown' does not fire when the whole Phaser game is destroyed (round end, unmount), so
    // also unsubscribe on 'destroy' (the listener must never run on a dead scene).
    let unsubscribed = false
    const cleanup = () => {
      if (unsubscribed) return
      unsubscribed = true
      this.off?.()
      offPack()
    }
    this.events.once('shutdown', cleanup)
    this.events.once('destroy', cleanup)
  }

  private rebuildFigures() {
    const last = this.bus.last('update')
    if (!last || !this.sys?.isActive()) return
    for (const obj of this.runners.values()) this.destroyRunner(obj)
    this.runners.clear()
    this.ghostState.clear()
    const hadStacks = this.stacks.length > 0
    this.apply(last)
    if (hadStacks && last.phase !== 'choose') this.drawStacks(last)
  }

  private setBackground(url: string | null) {
    if (!url || url === this.backgroundUrl) return
    this.backgroundUrl = url
    const key = `slide:${url}`
    const show = () => {
      this.background?.destroy()
      const img = this.add.image(960, 540, key).setDepth(0).setAlpha(0.1)
      img.setScale(Math.max(1920 / img.width, 1080 / img.height) * 1.15)
      this.background = img
    }
    if (this.textures.exists(key)) return show()
    this.load.image(key, url)
    this.load.once('complete', show)
    this.load.start()
  }

  private drawBranches(count: number) {
    if (count === this.branchCount) return
    for (const s of this.branchSprites) s.destroy()
    this.branchSprites = []
    this.branchCount = count
    branchYs(count).forEach((y, i) => {
      const key = `branch-${count}-${i}`
      const midX = (TRACK.forkX + TRACK.endX) / 2
      const paths = sketch(
        {
          kind: 'curve',
          points: [
            [TRACK.forkX, TRACK.y],
            [midX, (TRACK.y + y) / 2 + (y - TRACK.y) * 0.15],
            [TRACK.endX, y],
          ],
        },
        { seed: seedOf(key), strokeWidth: 5, stroke: ANSWER_COLORS[answerShape(i)] },
      )
      ensureSketchTexture(this, key, 1920, 1080, paths)
      this.branchSprites.push(this.add.image(0, 0, key).setOrigin(0, 0).setDepth(1))
    })
  }

  private runnerPos(id: string, progress: number, maxProgress: number, ghost: boolean) {
    const h = hash(id)
    const span = TRACK.forkX - TRACK.startX - 120
    const x =
      TRACK.startX + 40 + (maxProgress > 0 ? (progress / maxProgress) * span : 0) + ((h % 50) - 25)
    const y = TRACK.y - 40 + ((h >> 3) % 40) - 20 - (ghost ? 120 : 0)
    return { x, y }
  }

  private syncRunners(u: ForkSceneUpdate, walk: boolean) {
    const many = u.view.runners.length > DOTS_ABOVE
    const maxProgress = Math.max(1, ...u.view.runners.map((r) => r.progress))
    const avatars = new Map(u.players.map((p) => [p.id, p]))
    const seen = new Set<string>()
    for (const r of u.view.runners) {
      seen.add(r.id)
      const player = avatars.get(r.id)
      const ghost = !r.alive || player?.connected === false
      const pos = this.runnerPos(r.id, r.progress, maxProgress, !r.alive)
      let obj = this.runners.get(r.id)
      const wasGhost = this.ghostState.get(r.id)
      if (obj && wasGhost !== ghost) {
        this.destroyRunner(obj)
        obj = undefined
      }
      if (!obj) {
        if (many) {
          const avatar = parseAvatar(player?.avatar)
          obj = this.add.circle(
            pos.x,
            pos.y + 30,
            7,
            canvasColorNumber(ghost ? colors.ghost : avatar.color),
          )
        } else {
          const key = ensureFigureTexture(this, parseAvatar(player?.avatar), 'idle', {
            ghost,
            px: FIG_PX,
          })
          obj = this.add.image(pos.x, pos.y, key)
        }
        obj.setDepth(ghost ? 2 : 3).setAlpha(ghost ? 0.55 : 1)
        if (ghost) {
          this.tweens.add({
            targets: obj,
            y: pos.y - 12,
            duration: 900,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut',
          })
        }
        this.runners.set(r.id, obj)
        this.ghostState.set(r.id, ghost)
      }
      if (Math.abs(obj.x - pos.x) > 2) {
        this.tweens.add({
          targets: obj,
          x: pos.x,
          duration: walk ? 1400 : 300,
          ease: 'Sine.easeInOut',
        })
        if (walk && obj instanceof Phaser.GameObjects.Image && !ghost && !many) {
          const avatar = parseAvatar(player?.avatar)
          const k1 = ensureFigureTexture(this, avatar, 'walk1', { px: FIG_PX })
          const k2 = ensureFigureTexture(this, avatar, 'walk2', { px: FIG_PX })
          const k0 = ensureFigureTexture(this, avatar, 'idle', { px: FIG_PX })
          const img = obj
          let n = 0
          const timer = this.time.addEvent({
            delay: 160,
            repeat: 8,
            callback: () => {
              // The figure may be gone (ghost change, sprite-pack rebuild, runner left).
              if (!img.scene || !img.active) {
                timer.remove()
                return
              }
              n++
              img.setTexture(n >= 9 ? k0 : n % 2 ? k1 : k2)
            },
          })
          this.events.once('shutdown', () => timer.remove())
        }
      }
    }
    for (const [id, obj] of this.runners) {
      if (!seen.has(id)) {
        this.destroyRunner(obj)
        this.runners.delete(id)
      }
    }
  }

  /** Stops the tweens on a runner before destroying it, so none runs on a dead game object. */
  private destroyRunner(obj: Phaser.GameObjects.GameObject) {
    this.tweens.killTweensOf(obj)
    obj.destroy()
  }

  private clearStacks() {
    for (const o of this.stacks) {
      this.tweens.killTweensOf(o.obj)
      o.obj.destroy()
    }
    this.stacks = []
  }

  private drawStacks(u: ForkSceneUpdate) {
    this.clearStacks()
    const ys = branchYs(u.view.branchCounts.length)
    u.view.branchCounts.forEach((count, i) => {
      const y = ys[i] ?? 0
      const shown = Math.min(count, 8)
      for (let k = 0; k < shown; k++) {
        const key = ensureFigureTexture(this, ANON, 'idle', { px: SMALL_PX })
        const img = this.add.image(TRACK.endX - 40 - k * 22, y - 22 + (k % 2) * 6, key).setDepth(4)
        this.stacks.push({ obj: img, branch: i })
      }
      if (count > 0) {
        const txt = this.add
          .text(TRACK.endX - 70 - shown * 22, y - 40, `${count}`, {
            fontFamily: canvasFont(),
            fontSize: '36px',
            color: canvasColor(colors.ink),
          })
          .setDepth(4)
        this.stacks.push({ obj: txt, branch: i })
      }
    })
  }

  private collapse(u: ForkSceneUpdate) {
    const correct = u.view.outcome?.correctIndex ?? -1
    this.branchSprites.forEach((s, i) => {
      if (i === correct) return
      this.tweens.add({ targets: s, alpha: 0.12, duration: 900, ease: 'Quad.easeIn' })
    })
    for (const { obj, branch } of this.stacks) {
      if (branch === correct) continue
      this.tweens.add({
        targets: obj,
        y: obj.y + 420,
        angle: 120,
        alpha: 0,
        duration: 1200,
        delay: Math.random() * 300,
        ease: 'Quad.easeIn',
      })
    }
  }

  private apply(u: ForkSceneUpdate) {
    this.setBackground(u.slideUrl)
    this.drawBranches(u.view.question?.options.length ?? 4)
    const phaseChanged = u.phase !== this.lastPhase || u.view.fork !== this.lastFork
    if (phaseChanged) {
      this.branchSprites.forEach((s) => {
        s.setAlpha(1)
      })
    }
    if (u.phase === 'choose') this.drawStacks(u)
    if (phaseChanged && u.phase === 'collapse') this.collapse(u)
    if (
      phaseChanged &&
      (u.phase === 'reveal' || u.phase === 'risk' || u.phase === 'approach' || u.phase === 'finish')
    ) {
      this.clearStacks()
      const correct = u.phase === 'reveal' ? (u.view.outcome?.correctIndex ?? -1) : -1
      this.branchSprites.forEach((s, i) => {
        s.setAlpha(correct < 0 || i === correct ? 1 : 0.12)
      })
    }
    this.syncRunners(u, phaseChanged && (u.phase === 'approach' || u.phase === 'reveal'))
    this.lastPhase = u.phase
    this.lastFork = u.view.fork
  }
}
