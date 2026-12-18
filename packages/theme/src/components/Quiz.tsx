import type { CSSProperties, ReactNode } from 'react'
import type { PlayerSnap } from '../mode-ui.ts'
import { type DrawnAvatar, StickFigure } from '../stickman/StickFigure.tsx'
import { parseAvatar } from '../stickman/skeleton.ts'
import { useTheme } from '../themes/active-theme.ts'
import { ANSWER_COLORS, answerShape, colors, labelBacking } from '../tokens.ts'
import { AnswerShape } from './AnswerShape.tsx'
import { Cross, Tick } from './Doodles.tsx'
import { SketchBox } from './SketchBox.tsx'
import { SketchButton } from './SketchButton.tsx'

/** Shared quiz building blocks for host screens (1920×1080 stage) and phones. */

export function OptionCard({
  index,
  text,
  state = 'normal',
  count,
  maxCount,
  style,
}: {
  index: number
  text: ReactNode
  /** reveal: 'correct' highlighted, 'dimmed' for wrong options. */
  state?: 'normal' | 'correct' | 'dimmed'
  /** Answer distribution at reveal. */
  count?: number
  maxCount?: number
  style?: CSSProperties
}) {
  const barFrac = count !== undefined && maxCount ? count / maxCount : null
  const crisp = useTheme().render === 'crisp'
  return (
    <SketchBox
      seed={`opt${index}`}
      shadow={state !== 'dimmed'}
      glow={state === 'correct'}
      fill={state === 'correct' ? colors.correct : undefined}
      fillStyle="hachure"
      strokeWidth={state === 'correct' ? 4 : undefined}
      style={{
        padding: '18px 24px',
        opacity: state === 'dimmed' ? 0.45 : 1,
        minHeight: 120,
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <AnswerShape index={index} size={64} />
        <span
          style={{
            fontSize: 38,
            lineHeight: 1.15,
            flex: 1,
            background: state === 'correct' ? labelBacking : undefined,
            padding: state === 'correct' ? '2px 8px' : undefined,
          }}
        >
          {text}
        </span>
        {state === 'correct' ? <Tick size={56} /> : null}
        {count !== undefined ? (
          <span style={{ fontSize: 34, minWidth: 60, textAlign: 'right' }}>{count}</span>
        ) : null}
      </div>
      {barFrac !== null ? (
        <div
          style={{
            marginTop: 10,
            height: 12,
            width: `${Math.max(2, barFrac * 100)}%`,
            background: ANSWER_COLORS[answerShape(index)],
            border: crisp ? 'none' : `2px solid ${colors.ink}`,
            borderRadius: crisp ? 6 : 3,
          }}
        />
      ) : null}
    </SketchBox>
  )
}

/** Explanation as a margin note, with the source slide taped on. */
export function ExplanationNote({
  title,
  text,
  slideUrl,
  style,
}: {
  title?: ReactNode
  text: ReactNode
  slideUrl?: string | null
  style?: CSSProperties
}) {
  return (
    <SketchBox
      seed="note"
      fill={colors.note}
      fillStyle="solid"
      shadow
      tilt={-0.8}
      style={{ padding: 24, ...style }}
    >
      <div style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          {title ? <div style={{ fontSize: 34, marginBottom: 8 }}>{title}</div> : null}
          <div style={{ fontSize: 34, lineHeight: 1.2 }}>{text}</div>
        </div>
        {slideUrl ? <TapedSlide src={slideUrl} width={360} /> : null}
      </div>
    </SketchBox>
  )
}

/**
 * A slide image with a paper border and "tape" at the corners (art-direction §3); crisp themes
 * show a straight framed image without tape.
 */
export function TapedSlide({
  src,
  width,
  opacity = 1,
  style,
}: {
  src: string
  width: number | string
  opacity?: number
  style?: CSSProperties
}) {
  const crisp = useTheme().render === 'crisp'
  if (crisp)
    return (
      <div
        style={{
          width,
          padding: 6,
          background: colors.card,
          borderRadius: 8,
          boxShadow: `inset 0 0 0 var(--stroke-ui) ${colors.line}`,
          flex: 'none',
          ...style,
        }}
      >
        <img
          src={src}
          alt=""
          style={{ display: 'block', width: '100%', opacity, borderRadius: 4 }}
        />
      </div>
    )
  const tape: CSSProperties = {
    position: 'absolute',
    width: 54,
    height: 18,
    background: 'rgba(216, 211, 200, 0.85)',
    border: '1px solid #c8c2b4',
  }
  return (
    <div
      style={{
        position: 'relative',
        width,
        padding: 6,
        background: '#fff',
        border: `2px solid ${colors.ink}`,
        transform: 'rotate(0.8deg)',
        flex: 'none',
        ...style,
      }}
    >
      <img src={src} alt="" style={{ display: 'block', width: '100%', opacity }} />
      <span style={{ ...tape, top: -9, left: -14, transform: 'rotate(-35deg)' }} />
      <span style={{ ...tape, top: -9, right: -14, transform: 'rotate(35deg)' }} />
    </div>
  )
}

/** Top-N leaderboard with stick figures. */
export function Leaderboard({
  players,
  title,
  deltas,
  limit = 5,
  highlightId,
  faceUrl,
}: {
  players: PlayerSnap[]
  title?: ReactNode
  /** Points gained this round/item, shown as "+120". */
  deltas?: Record<string, number>
  limit?: number
  highlightId?: string
  /** Drawn avatars (T5.6) replace the stick figures. */
  faceUrl?: (player: PlayerSnap) => DrawnAvatar | null
}) {
  const ranked = rankPlayers(players).slice(0, limit)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'stretch' }}>
      {title ? <h2 style={{ fontSize: 56, textAlign: 'center' }}>{title}</h2> : null}
      {ranked.map(({ player, rank }) => (
        <SketchBox
          key={player.id}
          seed={`lb${rank}`}
          shadow
          fill={player.id === highlightId ? colors.note : undefined}
          fillStyle="solid"
          style={{ padding: '8px 24px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 40 }}>
            <span className="ap-num" style={{ width: 60 }}>
              #{rank}
            </span>
            <StickFigure
              avatar={parseAvatar(player.avatar)}
              size={64}
              ghost={!player.connected}
              face={faceUrl?.(player) ?? null}
            />
            {/* One line: long names are cut with an ellipsis instead of wrapping the row. */}
            <span
              style={{
                flex: 1,
                minWidth: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {player.name}
            </span>
            {deltas?.[player.id] ? (
              <span className="ap-num" style={{ color: colors.correct, fontSize: 32 }}>
                +{deltas[player.id]}
              </span>
            ) : null}
            <span className="ap-num" style={{ minWidth: 120, textAlign: 'right' }}>
              {player.score}
            </span>
          </div>
        </SketchBox>
      ))}
    </div>
  )
}

/** Ranks with ties (same score → same rank). */
export function rankPlayers(
  players: readonly PlayerSnap[],
): { player: PlayerSnap; rank: number }[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  let rank = 0
  let last = Number.NaN
  return sorted.map((p, i) => {
    if (p.score !== last) {
      rank = i + 1
      last = p.score
    }
    return { player: p, rank }
  })
}

/** Phone answer pad: big colour + shape buttons (2 or 4), optional text. */
export function AnswerPad({
  count,
  labels,
  chosen,
  disabled,
  hidden = [],
  onChoose,
}: {
  count: number
  /** Text per option (true/false, or option texts when shown on phones). */
  labels?: (string | null)[]
  chosen: number | null
  disabled?: boolean
  /** Options removed by a fifty-fifty power-up: shown faded with a cross, not tappable. */
  hidden?: readonly number[]
  onChoose: (index: number) => void
}) {
  const crisp = useTheme().render === 'crisp'
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: count > 2 ? '1fr 1fr' : '1fr',
        gap: 12,
        width: '100%',
        flex: 1,
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <SketchButton
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed option slots
          key={i}
          seed={`pad${i}`}
          fill={ANSWER_COLORS[answerShape(i)]}
          disabled={disabled || hidden.includes(i) || (chosen !== null && chosen !== i)}
          onClick={() => onChoose(i)}
          glow={chosen === i}
          aria-label={labels?.[i] ?? answerShape(i)}
          labelBackground={false}
          style={{
            minHeight: count > 2 ? 120 : 110,
            width: '100%',
            ...(hidden.includes(i) ? { opacity: 0.25 } : {}),
          }}
        >
          {hidden.includes(i) ? (
            <span aria-hidden="true" style={{ fontSize: 56, lineHeight: 1 }}>
              ✕
            </span>
          ) : null}
          <span
            style={{
              display: hidden.includes(i) ? 'none' : 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span
              style={{
                background: crisp ? colors.card : colors.paper,
                border: crisp ? 'none' : `2.5px solid ${colors.ink}`,
                borderRadius: '50%',
                padding: 10,
                display: 'inline-flex',
              }}
            >
              <AnswerShape index={i} size={56} />
            </span>
            {labels?.[i] ? (
              <span
                style={{
                  background: labelBacking,
                  padding: '2px 8px',
                  fontSize: 20,
                  lineHeight: 1.1,
                }}
              >
                {labels[i]}
              </span>
            ) : null}
          </span>
        </SketchButton>
      ))}
    </div>
  )
}

/** Phone status card: waiting, locked, correct, wrong. */
export function PhoneStatus({
  kind,
  title,
  detail,
}: {
  kind: 'wait' | 'locked' | 'correct' | 'wrong'
  title: ReactNode
  detail?: ReactNode
}) {
  return (
    <SketchBox
      seed={`ps${kind}`}
      shadow
      glow={kind === 'correct'}
      fill={kind === 'correct' ? colors.correct : kind === 'wrong' ? colors.wrong : undefined}
      fillStyle="hachure"
      style={{ padding: 24, textAlign: 'center', width: '100%' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        {kind === 'correct' ? <Tick size={64} /> : null}
        {kind === 'wrong' ? <Cross size={64} /> : null}
        {kind === 'locked' ? <Tick size={48} color={colors.ink} /> : null}
        <span style={{ fontSize: 30, background: labelBacking, padding: '0 8px' }}>{title}</span>
        {detail ? (
          <span style={{ fontSize: 24, background: labelBacking, padding: '0 8px' }}>{detail}</span>
        ) : null}
      </div>
    </SketchBox>
  )
}
