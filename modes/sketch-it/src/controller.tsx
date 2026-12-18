import {
  type ControllerProps,
  colors,
  labelBacking,
  PhoneStatus,
  SketchBox,
  SketchButton,
  SketchCanvas,
} from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SketchPrivate, SketchView } from './logic.ts'

const k = (key: string) => `mode.sketch-it.${key}`
const GUESS_MAX_LENGTH = 40

function GuessForm({
  onGuess,
  feedback,
}: {
  onGuess: (t: string) => void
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
      <SketchButton seed="sk-guess" type="submit" fill={colors.selected} disabled={!text.trim()}>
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

export default function SketchItController(props: ControllerProps<SketchView, SketchPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz, players } = props
  const p = priv && view && priv.index === view.index ? priv : null
  if (!view || !p) return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
  const drawerName = players.find((x) => x.id === view.drawer)?.name ?? '?'

  if (p.role === 'drawer') {
    if (phase === 'pick' && p.options)
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          <div style={{ fontSize: 24 }}>{t(k('pickTitle'))}</div>
          {p.options.map((w, i) => (
            <SketchButton
              key={w}
              seed={`pick${i}`}
              size="big"
              onClick={() => {
                buzz()
                send('pick', { option: i })
              }}
            >
              {w}
            </SketchButton>
          ))}
        </div>
      )
    if (phase === 'draw' && p.word)
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
          <SketchBox
            seed="sk-word"
            fill={colors.highlight}
            style={{ padding: 8, textAlign: 'center' }}
          >
            <span style={{ fontSize: 28, background: labelBacking, padding: '0 8px' }}>
              {t(k('drawThis'))} <b>{p.word}</b>
            </span>
          </SketchBox>
          <div style={{ fontSize: 16, color: colors.muted }}>{t(k('noLetters'))}</div>
          <SketchCanvas
            key={view.index}
            onChunk={(chunk) => send('stroke', chunk)}
            onUndo={() => send('undo')}
            onClear={() => send('clear')}
            labels={{
              undo: t(k('undo')),
              clear: t(k('clear')),
              color: (i) => t(k(`color${i}`)),
              width: (i) => t(k(`width${i}`)),
            }}
          />
        </div>
      )
    return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
  }

  if (phase === 'pick')
    return <PhoneStatus kind="wait" title={t(k('choosing'), { name: drawerName })} />
  if (phase === 'draw') {
    if (p.solved)
      return <PhoneStatus kind="correct" title={t(k('solved'))} detail={t(k('waitOthers'))} />
    const fb = p.last === 'close' ? t(k('close')) : p.last === 'wrong' ? t(k('wrong')) : null
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        <div style={{ fontSize: 22 }}>{t(k('guessHint'), { name: drawerName })}</div>
        {view.hint ? (
          <div style={{ fontSize: 28, letterSpacing: 2, textAlign: 'center' }}>{view.hint}</div>
        ) : null}
        <GuessForm
          key={view.index}
          feedback={fb ? `${fb}${p.n > 1 ? ` (${p.n})` : ''}` : null}
          onGuess={(text) => send('guess', { text })}
        />
      </div>
    )
  }
  if (phase === 'reveal')
    return (
      <PhoneStatus
        kind={p.solved ? 'correct' : 'wrong'}
        title={p.solved ? t(k('solved')) : t(k('missed'))}
        detail={p.points ? t(k('points'), { points: p.points }) : undefined}
      />
    )
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
