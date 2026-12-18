import {
  ANSWER_COLORS,
  CATEGORY_STYLE,
  type ControllerProps,
  colors,
  PhoneStatus,
  readableOn,
  SketchButton,
} from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MatchPrivate, MatchView } from './logic.ts'

const k = (key: string) => `mode.match-up.${key}`

/**
 * Pair colours from the active theme (the four answer colours, then two category colours), so
 * every theme keeps its tuned, colour-blind-safe hues; every pair also shows its number, so
 * colour is never the only cue.
 */
export const PAIR_COLORS = [
  ...Object.values(ANSWER_COLORS),
  CATEGORY_STYLE.creative.color,
  CATEGORY_STYLE.breather.color,
]

export function PairBadge({ n }: { n: number }) {
  const fill = PAIR_COLORS[n % PAIR_COLORS.length] ?? colors.defaultAccent
  const text = readableOn(fill)
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 30,
        height: 30,
        borderRadius: 15,
        border: `2px solid ${text}`,
        background: fill,
        color: text,
        fontWeight: 700,
        fontSize: 18,
        marginRight: 8,
      }}
    >
      {n + 1}
    </span>
  )
}

export default function MatchUpController(props: ControllerProps<MatchView, MatchPrivate>) {
  const { t } = useTranslation()
  const { view, priv, phase, send, buzz } = props
  const p = priv && view && priv.index === view.index ? priv : null
  const n = view?.lefts.length ?? 0
  const [pairs, setPairs] = useState<(number | null)[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  // New set or reconnect: start from what the server has (p is null until the new set arrives).
  const serverPairs = JSON.stringify(p?.pairs ?? null)
  useEffect(() => {
    const fromServer = JSON.parse(serverPairs) as (number | null)[] | null
    setPairs(fromServer ?? Array(n).fill(null))
    setSelected(null)
  }, [n, serverPairs])
  if (!view) return null

  if (phase === 'match') {
    if (p?.submitted)
      return <PhoneStatus kind="locked" title={t(k('locked'))} detail={t(k('waiting'))} />
    const update = (next: (number | null)[], submit = false) => {
      setPairs(next)
      send('pairs', { pairs: next, submit })
    }
    const tapLeft = (i: number) => {
      buzz(15)
      if (pairs[i] != null) {
        update(pairs.map((r, j) => (j === i ? null : r)))
        setSelected(null)
        return
      }
      setSelected(selected === i ? null : i)
    }
    const tapRight = (r: number) => {
      const owner = pairs.indexOf(r)
      if (owner >= 0) {
        buzz(15)
        update(pairs.map((x, j) => (j === owner ? null : x)))
        return
      }
      if (selected === null) return
      buzz(15)
      update(pairs.map((x, j) => (j === selected ? r : x)))
      setSelected(null)
    }
    const done = pairs.length === n && pairs.every((x) => x !== null)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        <div style={{ fontSize: 18, color: colors.muted }}>{t(k('hint'))}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {view.lefts.map((left, i) => (
              <SketchButton
                key={left}
                seed={`ml${i}`}
                fill={selected === i ? colors.selected : undefined}
                aria-pressed={selected === i}
                onClick={() => tapLeft(i)}
                style={{ textAlign: 'left', fontSize: 17, padding: '6px 8px', minHeight: 56 }}
              >
                {pairs[i] != null ? <PairBadge n={i} /> : null}
                {left}
              </SketchButton>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {view.rights.map((right, r) => {
              const owner = pairs.indexOf(r)
              return (
                <SketchButton
                  key={right}
                  seed={`mr${r}`}
                  disabled={selected === null && owner < 0}
                  onClick={() => tapRight(r)}
                  style={{ textAlign: 'left', fontSize: 15, padding: '6px 8px', minHeight: 56 }}
                >
                  {owner >= 0 ? <PairBadge n={owner} /> : null}
                  {right}
                </SketchButton>
              )
            })}
          </div>
        </div>
        <SketchButton
          seed="m-done"
          fill={colors.correct}
          disabled={!done}
          onClick={() => update(pairs, true)}
          style={{ width: '100%' }}
        >
          {t(k('submit'))}
        </SketchButton>
      </div>
    )
  }
  if (phase === 'reveal' && p?.result) {
    const r = p.result
    return (
      <PhoneStatus
        kind={r.correct === r.total ? 'correct' : r.correct > 0 ? 'locked' : 'wrong'}
        title={t(k('result'), { correct: r.correct, total: r.total })}
        detail={t(k('points'), { points: r.points })}
      />
    )
  }
  return <PhoneStatus kind="wait" title={t(k('lookUp'))} />
}
