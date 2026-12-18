import {
  type ControllerProps,
  colors,
  focusBox,
  PhoneStatus,
  PowerUpChip,
  SketchButton,
  SlideThumb,
} from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { spotOverlays } from './host.tsx'
import type { SpotPrivate, SpotView } from './logic.ts'

const k = (key: string) => `mode.spot-the-mistake.${key}`

export default function SpotController(props: ControllerProps<SpotView, SpotPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, slideUrl, buzz } = props
  if (!view) return null
  const p = priv && priv.index === view.index ? priv : null
  const union = focusBox(
    view.marks.map((m) => m.bbox),
    0.2,
  )
  const thumb = (
    <SlideThumb
      src={slideUrl(view.slide, 'small')}
      aspect={view.aspect}
      overlays={spotOverlays(view)}
      focus={union && union[2] * union[3] < 0.35 ? union : null}
      closeLabel={t(k('close'))}
    />
  )
  if (phase === 'look') {
    const chosen = p?.mark ?? null
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {thumb}
        {p?.powerUp ? (
          <PowerUpChip
            id={p.powerUp.id}
            label={t(`powerUp.${p.powerUp.id}.name`)}
            used={p.powerUp.used}
            usedLabel={t('powerUp.used')}
          />
        ) : null}
        {chosen !== null ? <PhoneStatus kind="locked" title={t(k('locked'))} /> : null}
        {view.marks.map((m, i) => (
          <SketchButton
            key={m.letter}
            seed={`sm${i}`}
            fill={chosen === i ? colors.selected : undefined}
            disabled={chosen !== null && chosen !== i}
            onClick={() => {
              if (chosen !== null) return
              buzz()
              send('pick', { mark: i })
            }}
            style={{ textAlign: 'left', width: '100%', fontSize: 19 }}
          >
            <b style={{ fontSize: 26, marginRight: 10 }}>{m.letter}</b>
            {m.text}
          </SketchButton>
        ))}
      </div>
    )
  }
  if (phase === 'reveal' && view.reveal) {
    const letter = view.marks[view.reveal.target]?.letter ?? '?'
    const r = p?.result
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        <PhoneStatus
          kind={r?.correct ? 'correct' : 'wrong'}
          title={p?.mark == null ? t(k('noAnswer')) : r?.correct ? t(k('correct')) : t(k('wrong'))}
          detail={
            r?.correct || r?.powerUp ? (
              <>
                {r.correct ? t(k('points'), { points: r.points }) : null}
                {r.powerUp === 'double' ? <div>{t(k('firedDouble'))}</div> : null}
                {r.powerUp === 'shield' ? <div>{t(k('firedShield'))}</div> : null}
              </>
            ) : undefined
          }
        />
        <PhoneStatus
          kind="wait"
          title={t(k('itWas'), { letter, original: view.reveal.original })}
        />
      </div>
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
