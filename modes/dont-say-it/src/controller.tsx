import {
  type ControllerProps,
  colors,
  labelBacking,
  PhoneStatus,
  SketchBox,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GUESS_MAX_LENGTH } from './constants.ts'
import type { DontPrivate, DontView } from './logic.ts'

const k = (key: string) => `mode.dont-say-it.${key}`

/** The guess field shared with sketch-it's look: unlimited attempts, private feedback. */
export function GuessForm({
  onGuess,
  feedback,
}: {
  onGuess: (text: string) => void
  feedback: string | null
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onGuess(text)
        setText('')
      }}
    >
      <label style={{ fontSize: 22 }}>
        {t(k('guessLabel'))}
        <input
          type="text"
          value={text}
          maxLength={GUESS_MAX_LENGTH}
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="send"
          onChange={(e) => setText(e.target.value)}
          style={{
            display: 'block',
            width: '100%',
            boxSizing: 'border-box',
            marginTop: 6,
            font: 'inherit',
            fontSize: 26,
            minHeight: 56,
            padding: '6px 12px',
          }}
        />
      </label>
      <SketchButton
        seed="guess-send"
        type="submit"
        fill={colors.selected}
        disabled={!text.trim()}
        style={{ width: '100%' }}
      >
        {t(k('send'))}
      </SketchButton>
      {feedback ? (
        <div role="status" style={{ fontSize: 24, textAlign: 'center' }}>
          {feedback}
        </div>
      ) : null}
    </form>
  )
}

export default function DontSayItController(props: ControllerProps<DontView, DontPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const p = priv && view && priv.index === view.index ? priv : null
  const lastN = p?.role === 'guesser' ? p.n : 0
  const lastResult = p?.role === 'guesser' ? p.last : null
  useEffect(() => {
    if (lastN > 0 && lastResult === 'correct') buzz(80)
  }, [lastN, lastResult, buzz])
  if (!view || !p) return <PhoneStatus kind="wait" title={t(k('lookUp'))} />

  if (p.role === 'explainer' && (phase === 'ready' || phase === 'explain')) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
        <div style={{ fontSize: 22 }}>
          {phase === 'ready' ? t(k('getReady')) : t(k('readyHint'))}
        </div>
        <SketchBox seed="word" fill={colors.highlight} style={{ padding: 18, textAlign: 'center' }}>
          <span style={{ fontSize: 44, background: labelBacking, padding: '0 10px' }}>
            {p.word}
          </span>
        </SketchBox>
        <SketchBox seed="taboo" style={{ padding: 14 }}>
          <div style={{ fontSize: 20, marginBottom: 6 }}>🚫 {t(k('forbidden'))}</div>
          {(p.taboo ?? []).map((w) => (
            <div key={w} style={{ fontSize: 28, textDecoration: 'line-through' }}>
              {w}
            </div>
          ))}
        </SketchBox>
      </div>
    )
  }

  if (p.role === 'guesser' && phase === 'explain') {
    if (p.solved)
      return <PhoneStatus kind="correct" title={t(k('solved'))} detail={t(k('waitOthers'))} />
    const feedback = p.last === 'close' ? t(k('close')) : p.last === 'wrong' ? t(k('wrong')) : null
    return (
      <GuessForm
        key={view.index}
        feedback={feedback ? `${feedback}${p.n > 1 ? ` (${p.n})` : ''}` : null}
        onGuess={(text) => send('guess', { text })}
      />
    )
  }

  if (phase === 'reveal') {
    if (p.role === 'explainer') return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
    return (
      <PhoneStatus
        kind={p.solved ? 'correct' : 'wrong'}
        title={p.solved ? t(k('solved')) : t(k('nobody'))}
        detail={p.points ? t(k('points'), { points: p.points }) : undefined}
      />
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
