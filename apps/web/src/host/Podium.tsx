import {
  ANSWER_COLORS,
  Chip,
  colors,
  type PlayerSnap,
  parseAvatar,
  rankPlayers,
  SketchBox,
  StickFigure,
} from '@afterparty/theme'
import { faceUrl } from '../net/faces.ts'

const HEIGHTS = [230, 170, 130]
const ORDER = [1, 0, 2] // 2nd, 1st, 3rd from left
/** Gold-ish orange, sky blue, purple: answer colours, always with the rank number on top. */
const BLOCK_COLORS = [ANSWER_COLORS.circle, ANSWER_COLORS.triangle, ANSWER_COLORS.star]

export function Podium({ players, code }: { players: PlayerSnap[]; code?: string }) {
  const ranked = rankPlayers(players)
  const top = ranked.slice(0, 3)
  const rest = ranked.slice(3, 10)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 32 }}>
        {ORDER.map((i) => {
          const entry = top[i]
          if (!entry) return <div key={i} style={{ width: 300 }} />
          return (
            <div
              key={entry.player.id}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 300 }}
            >
              <StickFigure
                avatar={parseAvatar(entry.player.avatar)}
                pose="cheer"
                size={i === 0 ? 150 : 130}
                boil
                face={code ? faceUrl(code, entry.player) : null}
              />
              <div
                style={{
                  fontSize: i === 0 ? 44 : 38,
                  textAlign: 'center',
                  maxWidth: 300,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {entry.player.name}
              </div>
              <Chip size="stage" style={{ margin: '6px 0 12px' }}>
                {entry.player.score}
              </Chip>
              <SketchBox
                seed={`pod${i}`}
                fill={BLOCK_COLORS[i]}
                shadow
                style={{
                  width: 260,
                  height: HEIGHTS[i],
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  paddingTop: 18,
                }}
              >
                <span
                  style={{
                    fontSize: 60,
                    lineHeight: 1,
                    background: colors.paper,
                    border: `2.5px solid ${colors.ink}`,
                    borderRadius: '50%',
                    width: 88,
                    height: 88,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {entry.rank}
                </span>
              </SketchBox>
            </div>
          )
        })}
      </div>
      {rest.length > 0 ? (
        <div
          style={{
            display: 'flex',
            gap: 16,
            flexWrap: 'wrap',
            justifyContent: 'center',
            maxWidth: 1600,
          }}
        >
          {rest.map((r) => (
            <Chip key={r.player.id} size="stage" style={{ fontSize: 28 }}>
              <span style={{ color: colors.muted }}>#{r.rank}</span> {r.player.name} ·{' '}
              {r.player.score}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  )
}
