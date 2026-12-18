import {
  type ControllerProps,
  colors,
  PhoneStatus,
  SketchBox,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_LIE_LENGTH } from './constants.ts'
import { BlankPrompt } from './host.tsx'
import type { FakePrivate, FakeView } from './logic.ts'

const k = (key: string) => `mode.fake-out.${key}`

export default function FakeOutController(props: ControllerProps<FakeView, FakePrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const p = priv && view && priv.index === view.index ? priv : null
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(true)
  // New fact: start with an empty field.
  const index = view?.index ?? -1
  useEffect(() => {
    if (index >= 0) {
      setDraft('')
      setEditing(true)
    }
  }, [index])
  if (!view) return null

  const prompt = (
    <SketchBox seed="fo-prompt" style={{ padding: 14, fontSize: 22, width: '100%' }}>
      <BlankPrompt prompt={view.prompt} />
    </SketchBox>
  )

  if (phase === 'write') {
    const saved = p?.myLie ?? null
    if (saved && !editing)
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          {prompt}
          <PhoneStatus kind="locked" title={t(k('saved'))} detail={`“${saved}”`} />
          <SketchButton seed="fo-edit" onClick={() => setEditing(true)} style={{ width: '100%' }}>
            {t(k('edit'))}
          </SketchButton>
        </div>
      )
    return (
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!draft.trim()) return
          buzz()
          send('write', { text: draft })
          setEditing(false)
        }}
      >
        {prompt}
        <label style={{ fontSize: 22 }}>
          {t(k('writePrompt'))}
          <input
            type="text"
            value={draft}
            maxLength={MAX_LIE_LENGTH}
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => setDraft(e.target.value)}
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
        <div style={{ fontSize: 18, color: colors.muted, textAlign: 'right' }}>
          {draft.length}/{MAX_LIE_LENGTH}
        </div>
        <SketchButton
          seed="fo-send"
          type="submit"
          fill={colors.highlight}
          disabled={!draft.trim()}
          style={{ width: '100%' }}
        >
          {t(k('submit'))}
        </SketchButton>
      </form>
    )
  }

  if (phase === 'choose') {
    const options = p?.options ?? []
    const chosen = p?.myChoice ?? null
    // Numbers match the host list (the full list includes your own lie).
    const number = (id: string) => (view.options?.findIndex((o) => o.id === id) ?? -1) + 1
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {prompt}
        {chosen ? (
          <PhoneStatus kind="locked" title={t(k('locked'))} />
        ) : (
          <div style={{ fontSize: 22 }}>{t(k('findTruth'))}</div>
        )}
        {options.map((o) => (
          <SketchButton
            key={o.id}
            seed={`fc-${o.id}`}
            fill={chosen === o.id ? colors.selected : undefined}
            disabled={chosen !== null && chosen !== o.id}
            onClick={() => {
              if (chosen) return
              buzz()
              send('choose', { option: o.id })
            }}
            style={{ width: '100%', textAlign: 'left', fontSize: 22 }}
          >
            <b style={{ marginRight: 10 }}>{number(o.id)}</b>
            {o.text}
          </SketchButton>
        ))}
      </div>
    )
  }

  if (phase === 'reveal' && p?.result) {
    const r = p.result
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        <PhoneStatus
          kind={r.pickedTruth ? 'correct' : 'wrong'}
          title={r.pickedTruth ? t(k('foundTruth')) : t(k('missedTruth'))}
          detail={t(k('points'), { points: r.points })}
        />
        {r.fooled > 0 ? (
          <PhoneStatus kind="correct" title={t(k('youFooled'), { count: r.fooled })} />
        ) : null}
      </div>
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
