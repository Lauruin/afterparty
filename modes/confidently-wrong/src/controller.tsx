import {
  type ControllerProps,
  colors,
  PhoneStatus,
  SketchBox,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_ENTRY_LENGTH } from './constants.ts'
import type { WrongPrivate, WrongView } from './logic.ts'

const k = (key: string) => `mode.confidently-wrong.${key}`

export default function ConfidentlyWrongController(
  props: ControllerProps<WrongView, WrongPrivate>,
) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const p = priv && view && priv.index === view.index ? priv : null
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(true)
  const [seedIdx, setSeedIdx] = useState(0)
  const index = view?.index ?? -1
  useEffect(() => {
    if (index >= 0) {
      setDraft('')
      setEditing(true)
    }
  }, [index])
  if (!view) return null

  const prompt = (
    <SketchBox seed="cw-prompt" style={{ padding: 14, fontSize: 22, width: '100%' }}>
      {view.prompt}
    </SketchBox>
  )

  if (phase === 'write') {
    const saved = p?.myEntry ?? null
    if (saved && !editing)
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          {prompt}
          <PhoneStatus kind="locked" title={t(k('saved'))} detail={`“${saved}”`} />
          <SketchButton seed="cw-edit" onClick={() => setEditing(true)} style={{ width: '100%' }}>
            {t(k('edit'))}
          </SketchButton>
        </div>
      )
    const seeds = p?.seeds ?? []
    return (
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}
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
          <textarea
            value={draft}
            maxLength={MAX_ENTRY_LENGTH}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
            style={{
              display: 'block',
              width: '100%',
              boxSizing: 'border-box',
              marginTop: 6,
              font: 'inherit',
              fontSize: 22,
              padding: '6px 10px',
              resize: 'none',
            }}
          />
        </label>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {seeds.length > 0 ? (
            <SketchButton
              seed="cw-inspire"
              type="button"
              onClick={() => {
                setDraft(seeds[seedIdx % seeds.length] ?? '')
                setSeedIdx((i) => i + 1)
              }}
            >
              💡 {t(k('inspire'))}
            </SketchButton>
          ) : (
            <span />
          )}
          <span style={{ fontSize: 18, color: colors.muted }}>
            {draft.length}/{MAX_ENTRY_LENGTH}
          </span>
        </div>
        <SketchButton
          seed="cw-send"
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

  if (phase === 'vote') {
    const ballot = p?.ballot ?? []
    const voted = p?.myVote ?? null
    const number = (id: string) => (view.ballot?.findIndex((b) => b.id === id) ?? -1) + 1
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {voted ? (
          <PhoneStatus kind="locked" title={t(k('locked'))} />
        ) : (
          <div style={{ fontSize: 24 }}>{t(k('voteTitle'))}</div>
        )}
        {ballot.map((b) => (
          <SketchButton
            key={b.id}
            seed={`cv-${b.id}`}
            fill={voted === b.id ? colors.selected : undefined}
            disabled={voted !== null && voted !== b.id}
            onClick={() => {
              if (voted) return
              buzz()
              send('vote', { entry: b.id })
            }}
            style={{ width: '100%', textAlign: 'left', fontSize: 20 }}
          >
            <b style={{ marginRight: 10 }}>{number(b.id)}</b>
            {b.text}
          </SketchButton>
        ))}
      </div>
    )
  }

  if (phase === 'truth' && p?.result) {
    const r = p.result
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        <PhoneStatus
          kind={r.votes > 0 ? 'correct' : 'wait'}
          title={r.winner ? t(k('winner')) : t(k('yourVotes'), { count: r.votes })}
          detail={t(k('points'), { points: r.points })}
        />
      </div>
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
