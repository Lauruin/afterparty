import { AVATAR_COLORS } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Frame } from './editor-state.ts'
import { PixelView, type TileBackground } from './PixelView.tsx'
import { SpriteIcon } from './SpriteIcon.tsx'

const BACKGROUNDS: TileBackground[] = ['checker', 'paper', 'dark']

/**
 * Live preview of the current animation, drawn from the in-memory buffers (unsaved strokes show
 * at once): big on a chosen background, 1x on all three, optional player-colour ring.
 */
export function PreviewPanel({
  frames,
  size,
  fps,
  selected,
}: {
  frames: Frame[]
  size: number
  fps: number
  selected: number
}) {
  const { t } = useTranslation()
  const [playing, setPlaying] = useState(true)
  const [background, setBackground] = useState<TileBackground>('checker')
  const [ringOn, setRingOn] = useState(true)
  const [ringColor, setRingColor] = useState<string>(AVATAR_COLORS[1])
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!playing || frames.length < 2) return
    const timer = setInterval(() => setTick((n) => n + 1), 1000 / fps)
    return () => clearInterval(timer)
  }, [playing, frames.length, fps])

  const shown = playing ? tick % Math.max(1, frames.length) : selected
  const data = frames[shown]?.data
  const bigScale = size <= 48 ? 4 : 3
  const ring = ringOn ? ringColor : null
  return (
    <section className="sp-panel sp-preview" aria-label={t('sprites.preview.title')}>
      <div className="sp-preview__head">
        <h2 className="sp-panel__title">{t('sprites.preview.title')}</h2>
        <button
          type="button"
          className="sp-tool"
          title={playing ? t('sprites.preview.pause') : t('sprites.preview.play')}
          aria-label={playing ? t('sprites.preview.pause') : t('sprites.preview.play')}
          aria-pressed={playing}
          onClick={() => setPlaying((p) => !p)}
        >
          <SpriteIcon name={playing ? 'pause' : 'play'} />
        </button>
      </div>
      <div className="sp-preview__big" data-testid="sprite-preview">
        <PixelView
          data={data}
          size={size}
          scale={bigScale}
          background={background}
          ring={ring}
          pad={12}
          label={t('sprites.preview.big', { n: bigScale })}
        />
      </div>
      <p className="ap-hint sp-preview__count">
        {t('sprites.preview.frame', { n: shown + 1, total: frames.length })} ·{' '}
        {t('sprites.fps', { fps })}
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: styled segmented control */}
      <div className="ap-segmented" role="group" aria-label={t('sprites.preview.background')}>
        {BACKGROUNDS.map((b) => (
          <button
            key={b}
            type="button"
            aria-pressed={background === b}
            onClick={() => setBackground(b)}
          >
            {t(`sprites.preview.bg.${b}`)}
          </button>
        ))}
      </div>
      <div className="sp-preview__small">
        {BACKGROUNDS.map((b) => (
          <PixelView
            key={b}
            data={data}
            size={size}
            scale={1}
            background={b}
            ring={ring}
            pad={8}
            label={t('sprites.preview.small', { bg: t(`sprites.preview.bg.${b}`) })}
          />
        ))}
      </div>
      <div className="sp-preview__ring">
        <label className="ap-check sp-preview__ringcheck">
          <input type="checkbox" checked={ringOn} onChange={(e) => setRingOn(e.target.checked)} />
          {t('sprites.preview.ring')}
        </label>
        {ringOn ? (
          <div className="sp-preview__dots" title={t('sprites.preview.ringColor')}>
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className="sp-swatch sp-swatch--round"
                style={{ background: c }}
                aria-label={c}
                aria-pressed={ringColor === c}
                onClick={() => setRingColor(c)}
              />
            ))}
          </div>
        ) : null}
      </div>
      <p className="ap-hint">{t('sprites.preview.note')}</p>
    </section>
  )
}
