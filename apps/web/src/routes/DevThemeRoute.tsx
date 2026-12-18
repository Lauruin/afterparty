import {
  ACCESSORIES,
  AnswerShape,
  CategorySymbol,
  Chip,
  Countdown,
  Cross,
  colors,
  getActiveTheme,
  MODE_CATEGORIES,
  OptionCard,
  POSES,
  type PoseName,
  SketchBox,
  SketchButton,
  StickFigure,
  THEME_IDS,
  type ThemeId,
  Tick,
  useApplyTheme,
} from '@afterparty/theme'
import { ensureFigureTexture, PhaserStage } from '@afterparty/theme/phaser'
import Phaser from 'phaser'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'

const COLORS = ['#E69F00', '#56B4E9', '#009E73', '#CC79A7', '#D55E00', '#0072B2']

/** 50 walking stick figures with an FPS counter (T2.1 "done when"). */
class CrowdScene extends Phaser.Scene {
  private fpsText: Phaser.GameObjects.Text | null = null
  create() {
    for (let i = 0; i < 50; i++) {
      const avatar = {
        color: COLORS[i % COLORS.length] ?? '#000',
        accessory: ACCESSORIES[i % ACCESSORIES.length] ?? 'cap',
      }
      const k1 = ensureFigureTexture(this, avatar, 'walk1', { px: 72 })
      const k2 = ensureFigureTexture(this, avatar, 'walk2', { px: 72 })
      const img = this.add.image(100 + (i % 10) * 170, 160 + Math.floor(i / 10) * 170, k1)
      this.tweens.add({
        targets: img,
        x: img.x + 120,
        duration: 2000 + i * 20,
        yoyo: true,
        repeat: -1,
      })
      let f = 0
      this.time.addEvent({
        delay: 125,
        loop: true,
        callback: () => img.setTexture(++f % 2 ? k2 : k1),
      })
    }
    const theme = getActiveTheme()
    this.fpsText = this.add.text(20, 20, '', {
      fontFamily: theme.font.body,
      fontSize: '40px',
      color: theme.colors.ink,
    })
  }
  update() {
    this.fpsText?.setText(`${Math.round(this.game.loop.actualFps)} fps`)
  }
}

export default function DevThemeRoute() {
  const { t } = useTranslation()
  const [crowd, setCrowd] = useState(false)
  // Local theme switch (T7.17); not stored, the page goes back to the default on leave.
  const [theme, setTheme] = useState<ThemeId>('scribble')
  useApplyTheme(theme)
  const now = useCallback(() => Date.now(), [])
  const [endsAt] = useState(() => Date.now() + 60_000)
  return (
    <main style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24 }}>
      <h1 style={{ fontSize: 44 }}>{t('routes.devTheme.title')}</h1>
      <fieldset
        className="ap-segmented"
        aria-label={t('studio.look')}
        style={{ margin: 0, padding: 0, alignSelf: 'flex-start' }}
      >
        {THEME_IDS.map((id) => (
          <button key={id} type="button" aria-pressed={theme === id} onClick={() => setTheme(id)}>
            {t(`theme.names.${id}`)}
          </button>
        ))}
      </fieldset>
      <section style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {MODE_CATEGORIES.map((c) => (
          <Chip key={c} color={`var(--category-${c})`}>
            <CategorySymbol category={c} size={22} /> {c}
          </Chip>
        ))}
        <Countdown endsAt={endsAt} totalMs={90_000} serverNow={now} />
        <SketchButton seed="primary" fill={colors.defaultAccent} fillStyle="solid">
          Primary
        </SketchButton>
      </section>
      <section style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {[0, 1, 2, 3].map((i) => (
          <AnswerShape key={i} index={i} size={72} />
        ))}
        <Tick size={56} />
        <Cross size={56} />
        <SketchButton seed="a">Sketch button</SketchButton>
        <SketchButton seed="b" fill="#56B4E9" size="big">
          Big hachured
        </SketchButton>
        <SketchButton seed="c" disabled>
          Disabled
        </SketchButton>
      </section>
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 1400 }}>
        <OptionCard index={0} text="Option text" />
        <OptionCard index={1} text="Correct option" state="correct" count={7} maxCount={9} />
        <OptionCard index={2} text="Dimmed option" state="dimmed" count={2} maxCount={9} />
        <SketchBox seed="card" shadow tilt={-1} style={{ padding: 24, fontSize: 32 }}>
          Sketch card with shadow and tilt
        </SketchBox>
      </section>
      <section style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(Object.keys(POSES) as PoseName[]).map((pose, i) => (
          <div key={pose} style={{ textAlign: 'center' }}>
            <StickFigure
              avatar={{
                color: COLORS[i % COLORS.length] ?? '#000',
                accessory: ACCESSORIES[i] ?? 'cap',
              }}
              pose={pose}
              size={120}
              boil
            />
            <div>{pose}</div>
          </div>
        ))}
      </section>
      <section style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {ACCESSORIES.map((acc, i) => (
          <div key={acc} style={{ textAlign: 'center' }}>
            <StickFigure
              avatar={{ color: COLORS[i % COLORS.length] ?? '#000', accessory: acc }}
              size={96}
            />
            <div>{acc}</div>
          </div>
        ))}
      </section>
      <section>
        <SketchButton seed="crowd" onClick={() => setCrowd((c) => !c)}>
          Phaser: 50 figures
        </SketchButton>
        {crowd ? (
          <div
            style={{
              position: 'relative',
              width: 960,
              height: 540,
              border: `2px solid ${colors.line}`,
              marginTop: 12,
            }}
          >
            <PhaserStage scene={() => new CrowdScene({ key: 'crowd' })} />
          </div>
        ) : null}
      </section>
    </main>
  )
}
