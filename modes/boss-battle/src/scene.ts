import {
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
import type { BossView } from './logic.ts'

export interface BossSceneUpdate {
  phase: string
  view: BossView
  players: PlayerSnap[]
  bossUrl: string | null
}

export type BossBus = Bus<{ update: BossSceneUpdate }>

export const BOSS = { x: 500, y: 560, width: 640 }
const HP = { x: 180, y: 250, w: 640, h: 34 }
const TEAM_Y = 1000
const FIG_PX = 72

function faceTexture(scene: Phaser.Scene, w: number, h: number): string {
  const key = `boss-face-${w}x${h}`
  const pad = 140
  const W = w + pad * 2
  const H = h + pad
  const exL = W / 2 - w * 0.18
  const exR = W / 2 + w * 0.18
  const ex = [exL, exR]
  const ey = pad / 2 + h * 0.32
  const r = Math.min(w, h) * 0.13
  const paths = [
    ...ex.flatMap((x, i) => [
      ...sketch(
        { kind: 'ellipse', cx: x, cy: ey, w: r * 2, h: r * 2 },
        { seed: 5 + i, fill: colors.card, fillStyle: 'solid', strokeWidth: 4 },
      ),
      ...sketch(
        { kind: 'ellipse', cx: x + r * 0.3, cy: ey + r * 0.25, w: r * 0.8, h: r * 0.8 },
        { seed: 7 + i, fill: colors.ink, fillStyle: 'solid', strokeWidth: 2 },
      ),
    ]),
    ...sketch(
      {
        kind: 'linear',
        points: Array.from({ length: 9 }, (_, i): [number, number] => [
          W / 2 - w * 0.25 + (i * w * 0.5) / 8,
          pad / 2 + h * 0.66 + (i % 2 === 0 ? 0 : h * 0.07),
        ]),
      },
      { seed: 11, strokeWidth: 5, fill: colors.wrong, fillStyle: 'hachure' },
    ),
    // noodle arms
    ...sketch(
      {
        kind: 'curve',
        points: [
          [pad, pad / 2 + h * 0.5],
          [pad * 0.55, pad / 2 + h * 0.35],
          [pad * 0.2, pad / 2 + h * 0.6],
          [10, pad / 2 + h * 0.3],
        ],
      },
      { seed: 13, strokeWidth: 6 },
    ),
    ...sketch(
      {
        kind: 'curve',
        points: [
          [W - pad, pad / 2 + h * 0.5],
          [W - pad * 0.55, pad / 2 + h * 0.7],
          [W - pad * 0.2, pad / 2 + h * 0.4],
          [W - 10, pad / 2 + h * 0.55],
        ],
      },
      { seed: 17, strokeWidth: 6 },
    ),
    // angry brows
    ...sketch(
      { kind: 'line', x1: exL - r, y1: ey - r * 1.5, x2: exL + r, y2: ey - r * 1.1 },
      { seed: 19, strokeWidth: 6 },
    ),
    ...sketch(
      { kind: 'line', x1: exR + r, y1: ey - r * 1.5, x2: exR - r, y2: ey - r * 1.1 },
      { seed: 23, strokeWidth: 6 },
    ),
  ]
  return ensureSketchTexture(scene, key, W, H, paths)
}

/** Boss Battle scene: the slide monster, its HP bar and the team with their hearts. */
export class BossScene extends Phaser.Scene {
  private bus: BossBus
  private off: (() => void) | null = null
  private boss: Phaser.GameObjects.Container | null = null
  private bossImage: Phaser.GameObjects.Image | null = null
  private bossUrl = ''
  private hpFill: Phaser.GameObjects.Rectangle | null = null
  private hpText: Phaser.GameObjects.Text | null = null
  private team = new Map<
    string,
    {
      fig: Phaser.GameObjects.Image | Phaser.GameObjects.Arc
      hearts: Phaser.GameObjects.Text
      down: boolean
    }
  >()
  private lastPhase = ''
  private lastIndex = -1
  private gone = false

  constructor(bus: BossBus) {
    super({ key: 'boss' })
    this.bus = bus
  }

  create() {
    ensureSketchTexture(
      this,
      'hp-frame',
      HP.w + 10,
      HP.h + 10,
      sketch(
        { kind: 'rect', x: 5, y: 5, w: HP.w, h: HP.h },
        { seed: seedOf('hp'), strokeWidth: 3 },
      ),
    )
    this.hpFill = this.add
      .rectangle(HP.x, HP.y, HP.w, HP.h, canvasColorNumber(colors.wrong))
      .setOrigin(0, 0)
      .setDepth(5)
    this.add
      .image(HP.x - 5, HP.y - 5, 'hp-frame')
      .setOrigin(0, 0)
      .setDepth(6)
    this.hpText = this.add
      .text(HP.x + HP.w / 2, HP.y + HP.h / 2, '', {
        fontFamily: canvasFont(),
        fontSize: '28px',
        color: canvasColor(colors.ink),
        // Outline in the page colour: the label sits on the red fill and on the empty bar.
        stroke: canvasColor(colors.paper),
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(7)
    this.off = this.bus.on('update', (u) => this.apply(u))
    const last = this.bus.last('update')
    if (last) this.apply(last)
    // The sprite pack can become active after the first snapshot (reload, slow fetch, retry):
    // the team built from stick textures until then is rebuilt with the new look.
    const offPack = subscribeSpritePack(() => this.rebuildTeam())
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

  private rebuildTeam() {
    const last = this.bus.last('update')
    if (!last || !this.sys?.isActive()) return
    for (const e of this.team.values()) {
      e.fig.destroy()
      e.hearts.destroy()
    }
    this.team.clear()
    this.syncTeam(last)
    if (last.view.defeated && (last.phase === 'resolve' || last.phase === 'outro')) this.cheer(last)
  }

  private ensureBoss(url: string | null) {
    if (!url || url === this.bossUrl) return
    this.bossUrl = url
    const key = `boss:${url}`
    const build = () => {
      this.boss?.destroy()
      const img = this.add.image(0, 0, key)
      img.setScale(BOSS.width / img.width)
      const w = img.displayWidth
      const h = img.displayHeight
      const frame = ensureSketchTexture(
        this,
        `boss-frame-${Math.round(w)}`,
        w + 20,
        h + 20,
        sketch({ kind: 'rect', x: 10, y: 10, w, h }, { seed: 3, strokeWidth: 6 }),
      )
      const face = this.add.image(0, 0, faceTexture(this, Math.round(w), Math.round(h)))
      face.setOrigin(0.5, 0.5).setY(-35)
      const container = this.add
        .container(BOSS.x, BOSS.y, [img, this.add.image(0, 0, frame), face])
        .setDepth(3)
      this.tweens.add({
        targets: container,
        angle: { from: -2, to: 2 },
        duration: 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
      this.tweens.add({
        targets: container,
        scale: { from: 1, to: 1.03 },
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
      this.boss = container
      this.bossImage = img
      this.gone = false
    }
    if (this.textures.exists(key)) return build()
    this.load.image(key, url)
    this.load.once('complete', build)
    this.load.start()
  }

  private updateHp(v: BossView) {
    const frac = v.bossMaxHp > 0 ? v.bossHp / v.bossMaxHp : 0
    if (this.hpFill)
      this.tweens.add({
        targets: this.hpFill,
        width: Math.max(0, HP.w * frac),
        duration: 600,
        ease: 'Quad.easeOut',
      })
    this.hpText?.setText(`${v.bossHp} / ${v.bossMaxHp}`)
  }

  private syncTeam(u: BossSceneUpdate) {
    const ids = Object.keys(u.view.hearts)
    const many = ids.length > 40
    const players = new Map(u.players.map((p) => [p.id, p]))
    const spacing = Math.min(110, 1760 / Math.max(1, ids.length))
    ids.forEach((id, i) => {
      const hearts = u.view.hearts[id] ?? 0
      const down = hearts <= 0
      const x = 80 + spacing * (i + 0.5)
      let entry = this.team.get(id)
      if (entry && entry.down !== down) {
        entry.fig.destroy()
        entry.hearts.destroy()
        entry = undefined
      }
      if (!entry) {
        const avatar = parseAvatar(players.get(id)?.avatar)
        const fig = many
          ? this.add.circle(x, TEAM_Y, 8, canvasColorNumber(down ? colors.ghost : avatar.color))
          : this.add.image(
              x,
              TEAM_Y - 10,
              ensureFigureTexture(this, avatar, down ? 'fall' : 'idle', {
                ghost: down,
                px: FIG_PX,
              }),
            )
        const heartsText = this.add
          .text(x, TEAM_Y - 62, '', {
            fontFamily: canvasFont(),
            fontSize: many ? '14px' : '22px',
            color: canvasColor(colors.wrong),
          })
          .setOrigin(0.5)
        fig.setDepth(4)
        heartsText.setDepth(4)
        entry = { fig, hearts: heartsText, down }
        this.team.set(id, entry)
      }
      entry.fig.setX(x)
      entry.hearts.setX(x)
      entry.hearts.setText(many ? '' : '♥'.repeat(Math.max(0, hearts)))
    })
    for (const [id, e] of this.team) {
      if (!(id in u.view.hearts)) {
        e.fig.destroy()
        e.hearts.destroy()
        this.team.delete(id)
      }
    }
  }

  private cheer(u: BossSceneUpdate) {
    const players = new Map(u.players.map((p) => [p.id, p]))
    for (const [id, e] of this.team) {
      if (e.down || !(e.fig instanceof Phaser.GameObjects.Image)) continue
      e.fig.setTexture(
        ensureFigureTexture(this, parseAvatar(players.get(id)?.avatar), 'cheer', { px: FIG_PX }),
      )
    }
  }

  private attackAnimation(v: BossView) {
    const out = v.outcome
    if (!out || !this.boss) return
    const hits = out.hits.slice(0, 14)
    hits.forEach((dmg, i) => {
      const startX = 140 + Math.random() * 1600
      const txt = this.add
        .text(startX, TEAM_Y - 100, `-${dmg}`, {
          fontFamily: canvasFont(),
          fontSize: '44px',
          color: canvasColor(colors.wrong),
          stroke: canvasColor(colors.paper),
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(8)
      this.tweens.add({
        targets: txt,
        x: BOSS.x + (Math.random() - 0.5) * 300,
        y: BOSS.y + (Math.random() - 0.5) * 200,
        duration: 700,
        delay: i * 110,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this.tweens.add({
            targets: txt,
            alpha: 0,
            y: txt.y - 60,
            duration: 600,
            onComplete: () => txt.destroy(),
          })
          if (this.boss) {
            this.tweens.add({
              targets: this.boss,
              x: BOSS.x + 14,
              duration: 50,
              yoyo: true,
              repeat: 2,
            })
            this.bossImage?.setTint(0xffaaaa)
            this.time.delayedCall(120, () => this.bossImage?.setTint(0xffffff))
          }
        },
      })
    })
  }

  private defeat() {
    if (!this.boss || this.gone) return
    this.gone = true
    this.tweens.killTweensOf(this.boss)
    this.tweens.add({
      targets: this.boss,
      angle: 90,
      y: BOSS.y + 500,
      alpha: 0,
      duration: 1600,
      delay: 1500,
      ease: 'Quad.easeIn',
    })
  }

  private escape() {
    if (!this.boss || this.gone) return
    this.gone = true
    this.tweens.killTweensOf(this.boss)
    this.tweens.add({
      targets: this.boss,
      x: 2400,
      duration: 1800,
      delay: 800,
      ease: 'Back.easeIn',
    })
  }

  private apply(u: BossSceneUpdate) {
    this.ensureBoss(u.bossUrl)
    this.updateHp(u.view)
    this.syncTeam(u)
    const changed = u.phase !== this.lastPhase || u.view.index !== this.lastIndex
    if (changed && u.phase === 'resolve') this.attackAnimation(u.view)
    if (changed && u.phase === 'resolve' && u.view.defeated) {
      this.defeat()
      this.cheer(u)
    }
    if (changed && u.phase === 'outro') {
      if (u.view.defeated) {
        this.defeat()
        this.cheer(u)
      } else this.escape()
    }
    this.lastPhase = u.phase
    this.lastIndex = u.view.index
  }
}
