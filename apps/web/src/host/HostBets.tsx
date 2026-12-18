import { BET_TIERS, type BetSeatView, type BetsView, type BetTier } from '@afterparty/engine'
import {
  Chip,
  colors,
  type PlayerSnap,
  parseAvatar,
  SketchBox,
  SketchSvg,
  StickFigure,
  seedOf,
  sketch,
} from '@afterparty/theme'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'
import { faceUrl } from '../net/faces.ts'
import {
  decided,
  type SeatState,
  seatPositions,
  seatState,
  tableLayout,
  tally,
} from './bets-table.ts'
import { StepBar } from './StepBar.tsx'

/** Table geometry on the 1920×1080 stage (below the header and the title block). */
const W = 1760
const H = 700
const CX = W / 2
const CY = H / 2
const TABLE_W = 980
const TABLE_H = 380
const SEAT_RX = 740
const SEAT_RY = 278
const SEAT_W = 280

const TIER_COLOR: Record<BetTier, string> = {
  10: colors.selected,
  25: colors.correct,
  50: colors.highlight,
  100: colors.wrong,
}

function stateLabel(seat: BetSeatView, st: SeatState, t: (k: string) => string): string {
  if (st === 'thinking') return t('bets.thinking')
  if (st === 'fold') return `✕ ${t('bets.folded')}`
  const bet = seat.tier === null ? '' : `${t(`bets.tier_${seat.tier}`)} · ${seat.stake}`
  // Deciding on a call: the bet so far plus a question mark (no emoji: projectors may lack the font).
  return st === 'calling' ? `${bet} ?` : bet
}

function Seat({
  seat,
  player,
  step,
  code,
}: {
  seat: BetSeatView
  player: PlayerSnap | undefined
  step: BetsView['step']
  code: string
}) {
  const { t } = useTranslation()
  const st = seatState(seat, step)
  const folded = st === 'fold'
  return (
    <SketchBox
      seed={`seat-${seat.id}`}
      fill={folded ? colors.paperDeep : colors.card}
      fillStyle="solid"
      shadow={!folded}
      style={{ width: SEAT_W, padding: '6px 10px', opacity: folded ? 0.7 : 1 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {player ? (
          <StickFigure
            avatar={parseAvatar(player.avatar)}
            pose={st === 'thinking' ? 'think' : folded ? 'idle' : st === 100 ? 'cheer' : 'point'}
            ghost={folded || !player.connected}
            size={56}
            face={faceUrl(code, player)}
          />
        ) : null}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {player?.name ?? '?'}
          </div>
          <div
            style={{
              fontSize: 30,
              lineHeight: 1.15,
              color: folded ? colors.muted : colors.ink,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
            }}
          >
            {typeof st === 'number' ? (
              <span
                aria-hidden="true"
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 9,
                  border: `2px solid ${colors.ink}`,
                  background: TIER_COLOR[st],
                  flex: 'none',
                }}
              />
            ) : null}
            {stateLabel(seat, st, t)}
          </div>
        </div>
      </div>
    </SketchBox>
  )
}

/** Crowded table: how many players are at each tier, folded or still thinking. */
function TallyRow({ view }: { view: BetsView }) {
  const { t } = useTranslation()
  const c = tally(view)
  const tiers = BET_TIERS.filter((tier) => c.tiers[tier] > 0)
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 12,
        fontSize: 30,
      }}
    >
      {tiers.map((tier) => (
        <Chip key={tier} color={TIER_COLOR[tier]} size="stage">
          {t(`bets.tier_${tier}`)} × {c.tiers[tier]}
        </Chip>
      ))}
      {c.fold > 0 ? (
        <Chip size="stage">
          ✕ {t('bets.folded')} × {c.fold}
        </Chip>
      ) : null}
      {c.thinking > 0 ? (
        <Chip size="stage">
          {t('bets.thinking')} × {c.thinking}
        </Chip>
      ) : null}
    </div>
  )
}

/**
 * Host screen of the bets phase (T6.7): a doodle poker table with the pot in the middle and
 * every player's chips and fold state around it, live. Crowded tables (> 12) seat the biggest
 * stakes and count everyone in a tally row.
 */
export function HostBets({
  view,
  players,
  code,
  phaseEndsAt,
  serverNow,
}: {
  view: BetsView
  players: PlayerSnap[]
  code: string
  phaseEndsAt: number
  serverNow: () => number
}) {
  const { t } = useTranslation()
  const layout = tableLayout(view)
  const slots = layout.seats.length + (layout.hidden > 0 ? 1 : 0)
  const positions = seatPositions(slots, CX, CY, SEAT_RX, SEAT_RY)
  const byId = new Map(players.map((p) => [p.id, p]))
  const progress = decided(view)
  const felt = useMemo(
    () =>
      sketch(
        { kind: 'ellipse', cx: CX, cy: CY, w: TABLE_W, h: TABLE_H },
        {
          seed: seedOf('bets-table'),
          fill: colors.correct,
          fillStyle: 'hachure',
          hachureGap: 10,
          strokeWidth: 4,
        },
      ),
    [],
  )
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '4px 80px 0',
        minHeight: 0,
      }}
    >
      <div className="ap-eyebrow" style={{ fontSize: 30 }}>
        ♠ {t('bets.title')} · {t(modeKey(view.modeId, 'title'))}
      </div>
      <StepBar
        title={
          <h1 style={{ fontSize: 64, lineHeight: 1.05, margin: 0 }}>
            {t(view.step === 'open' ? 'bets.step_open' : 'bets.step_call')}
          </h1>
        }
        status={t('bets.decided', progress)}
        phaseEndsAt={phaseEndsAt}
        serverNow={serverNow}
      />
      <div style={{ position: 'relative', width: W, height: H, flex: 'none' }}>
        <SketchSvg paths={felt} width={W} height={H} style={{ position: 'absolute', inset: 0 }} />
        <div
          style={{
            position: 'absolute',
            left: CX - TABLE_W / 2 + 90,
            top: CY - TABLE_H / 2 + 40,
            width: TABLE_W - 180,
            height: TABLE_H - 80,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            textAlign: 'center',
          }}
        >
          <SketchBox
            seed="bets-pot"
            fill={colors.note}
            fillStyle="solid"
            shadow
            style={{ padding: '4px 36px' }}
          >
            <div style={{ fontSize: 36, lineHeight: 1 }}>{t('bets.pot')}</div>
            <div style={{ fontSize: 96, lineHeight: 1 }}>{view.pot}</div>
          </SketchBox>
          {layout.crowded ? (
            <TallyRow view={view} />
          ) : (
            <div style={{ fontSize: 32, lineHeight: 1.2, background: colors.paper }}>
              {t(view.step === 'open' ? 'bets.hint_open' : 'bets.hint_call')}
            </div>
          )}
        </div>
        {layout.seats.map((seat, i) => {
          const pos = positions[i] ?? { x: CX, y: CY }
          return (
            <div
              key={seat.id}
              style={{
                position: 'absolute',
                left: pos.x - SEAT_W / 2,
                top: pos.y,
                transform: 'translateY(-50%)',
              }}
            >
              <Seat seat={seat} player={byId.get(seat.id)} step={view.step} code={code} />
            </div>
          )
        })}
        {layout.hidden > 0 ? (
          <div
            style={{
              position: 'absolute',
              left: (positions[slots - 1]?.x ?? CX) - SEAT_W / 2,
              top: positions[slots - 1]?.y ?? CY,
              width: SEAT_W,
              transform: 'translateY(-50%)',
              textAlign: 'center',
              fontSize: 34,
            }}
          >
            <Chip size="stage">{t('bets.more', { count: layout.hidden })}</Chip>
          </div>
        ) : null}
      </div>
    </div>
  )
}
