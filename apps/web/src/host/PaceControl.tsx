import type { Pace } from '@afterparty/engine'
import { Chip, ControlIcon, SketchButton } from '@afterparty/theme'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { formatPace, nextPace } from './pace.ts'

/** A fieldset without its default frame: groups the three parts for screen readers. */
const group: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  border: 0,
  margin: 0,
  padding: 0,
  minWidth: 0,
}

/**
 * Live speed control (T7.16, D92): "Less time" / "More time" around the current multiplier.
 * `stage` sits in the host header, `bar` in the small control strip during a round, `remote`
 * is the full-width row on the presenter remote. The server owns the pace; this only asks.
 */
export function PaceControl({
  pace,
  onChange,
  variant,
}: {
  pace: number
  onChange: (pace: Pace) => void
  variant: 'stage' | 'bar' | 'remote'
}) {
  const { t, i18n } = useTranslation()
  const value = formatPace(pace, i18n.language)
  const less = nextPace(pace, -1)
  const more = nextPace(pace, 1)
  const label = t('host.pace.value', { value })
  const hint = t('host.pace.hint', { value })
  const lessLabel = t('host.pace.less')
  const moreLabel = t('host.pace.more')
  const send = (p: Pace | null) => {
    if (p !== null) onChange(p)
  }

  if (variant === 'remote')
    return (
      <fieldset
        aria-label={t('host.pace.hintTouch', { value })}
        style={{ ...group, display: 'flex', flexDirection: 'column', gap: 8 }}
      >
        <b style={{ fontSize: 26 }} aria-live="polite">
          {label}
        </b>
        <div style={{ display: 'flex', gap: 8, width: '100%' }}>
          <SketchButton
            seed="r-pace-less"
            disabled={less === null}
            onClick={() => send(less)}
            style={{ flex: 1 }}
          >
            {`−\u00a0${lessLabel}`}
          </SketchButton>
          <SketchButton
            seed="r-pace-more"
            disabled={more === null}
            onClick={() => send(more)}
            style={{ flex: 1 }}
          >
            {`+\u00a0${moreLabel}`}
          </SketchButton>
        </div>
      </fieldset>
    )

  if (variant === 'bar')
    return (
      <fieldset aria-label={hint} title={hint} style={{ ...group, gap: 6 }}>
        <SketchButton
          seed="c-pace-less"
          aria-label={lessLabel}
          title={lessLabel}
          disabled={less === null}
          onClick={() => send(less)}
        >
          −
        </SketchButton>
        <Chip>
          <ControlIcon name="timer" /> {label}
        </Chip>
        <SketchButton
          seed="c-pace-more"
          aria-label={moreLabel}
          title={moreLabel}
          disabled={more === null}
          onClick={() => send(more)}
        >
          +
        </SketchButton>
      </fieldset>
    )

  return (
    <fieldset aria-label={hint} title={hint} style={{ ...group, gap: 8 }}>
      <button
        type="button"
        className="ap-icon-button ap-icon-button--stage"
        aria-label={lessLabel}
        title={lessLabel}
        disabled={less === null}
        onClick={() => send(less)}
      >
        −
      </button>
      <Chip size="stage">
        <ControlIcon name="timer" /> {label}
      </Chip>
      <button
        type="button"
        className="ap-icon-button ap-icon-button--stage"
        aria-label={moreLabel}
        title={moreLabel}
        disabled={more === null}
        onClick={() => send(more)}
      >
        +
      </button>
    </fieldset>
  )
}
