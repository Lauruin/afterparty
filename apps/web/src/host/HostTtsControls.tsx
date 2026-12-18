import { ControlIcon, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { updateTtsSettings, useTtsSettings } from '../tts/store.ts'

/**
 * Read-aloud switch and volume next to the mute button (T7.11). `stage` is sized for the host
 * header, `bar` for the small control strip during a round. Switching off stops speech at once
 * (HostRoute watches `enabled`).
 */
export function HostTtsControls({ variant }: { variant: 'stage' | 'bar' }) {
  const { t } = useTranslation()
  const s = useTtsSettings()
  const stage = variant === 'stage'
  const toggle = () => updateTtsSettings((x) => ({ ...x, enabled: !x.enabled }))
  const label = (
    <>
      <ControlIcon name={s.enabled ? 'voiceOn' : 'voiceOff'} />{' '}
      {s.enabled ? t('host.voiceOn') : t('host.voiceOff')}
    </>
  )
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: stage ? 12 : 6 }}>
      {stage ? (
        <button
          type="button"
          className="ap-icon-button ap-icon-button--stage"
          aria-pressed={s.enabled}
          onClick={toggle}
        >
          {label}
        </button>
      ) : (
        <SketchButton seed="c5" aria-pressed={s.enabled} onClick={toggle}>
          {label}
        </SketchButton>
      )}
      {s.enabled ? (
        <input
          type="range"
          min={0}
          max={1}
          step={0.1}
          value={s.volume}
          aria-label={t('host.voiceVolume')}
          onChange={(e) => updateTtsSettings((x) => ({ ...x, volume: Number(e.target.value) }))}
          style={{ width: stage ? 160 : 96, height: 48, accentColor: 'var(--ink)' }}
        />
      ) : null}
    </span>
  )
}
