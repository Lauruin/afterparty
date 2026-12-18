import { type BetPrompt, type BetsView, type BetTier, betPrompt } from '@afterparty/engine'
import { Chip, colors, PhoneStatus, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'

export type BetChoice = BetTier | 'fold' | 'call'

const TIER_FILL: Record<BetTier, string> = {
  10: colors.selected,
  25: colors.correct,
  50: colors.highlight,
  100: colors.wrong,
}

/**
 * The prompt to show: the server's view, or "waiting" right after a tap in this step (so a
 * second tap cannot go out before the server answers).
 */
export function shownPrompt(view: BetsView, playerId: string, tapped: boolean): BetPrompt {
  const p = betPrompt(view, playerId)
  if (!tapped || (p.kind !== 'open' && p.kind !== 'call')) return p
  const seat = view.seats.find((s) => s.id === playerId)
  return { kind: 'waiting', folded: false, tier: seat?.tier ?? null, stake: seat?.stake ?? 0 }
}

/** Phone view of the bets phase (T6.7): open bet (tiers with their stake) or call / fold. */
export function PhoneBets({
  view,
  playerId,
  onChoose,
}: {
  view: BetsView
  playerId: string
  onChoose: (choice: BetChoice) => void
}) {
  const { t } = useTranslation()
  const stepKey = `${view.roundIndex}:${view.step}`
  const [tapped, setTapped] = useState<string | null>(null)
  const prompt = shownPrompt(view, playerId, tapped === stepKey)
  const choose = (c: BetChoice) => {
    if (tapped === stepKey) return
    setTapped(stepKey)
    onChoose(c)
  }
  const me = view.seats.find((s) => s.id === playerId)
  const tierName = (tier: BetTier) => t(`bets.tier_${tier}`)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 26, margin: 0 }}>♠ {t('bets.title')}</h2>
        <Chip color={colors.highlight} style={{ fontSize: 20 }}>
          {t('bets.pot')} {view.pot}
        </Chip>
      </div>
      {me ? (
        <div style={{ fontSize: 18 }}>
          {t('bets.forMode', { mode: t(modeKey(view.modeId, 'title')) })} ·{' '}
          {t('bets.youHave', { points: me.points })}
        </div>
      ) : null}
      {prompt.kind === 'open' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
            {prompt.options.map((o) => (
              <SketchButton
                key={o.tier}
                seed={`bet-${o.tier}`}
                size="big"
                fill={TIER_FILL[o.tier]}
                onClick={() => choose(o.tier)}
                style={{ minHeight: 88, fontSize: 26, lineHeight: 1.1 }}
              >
                {tierName(o.tier)}
                <br />
                <span style={{ fontSize: 18 }}>{t('bets.stake', { stake: o.stake })}</span>
              </SketchButton>
            ))}
          </div>
          <SketchButton
            seed="bet-fold"
            onClick={() => choose('fold')}
            style={{ width: '100%', minHeight: 56 }}
          >
            ✕ {t('bets.fold')}
          </SketchButton>
        </>
      ) : prompt.kind === 'call' ? (
        <>
          <div style={{ fontSize: 22, textAlign: 'center' }}>
            {t('bets.callTitle', { tier: tierName(prompt.tier) })}
          </div>
          <SketchButton
            seed="bet-call"
            size="big"
            fill={TIER_FILL[prompt.tier]}
            onClick={() => choose('call')}
            style={{ width: '100%', minHeight: 88, fontSize: 28, lineHeight: 1.1 }}
          >
            {t('bets.call', { extra: prompt.extra })}
            <br />
            <span style={{ fontSize: 18 }}>{t('bets.callTotal', { total: prompt.total })}</span>
          </SketchButton>
          <SketchButton
            seed="bet-fold-call"
            onClick={() => choose('fold')}
            style={{ width: '100%', minHeight: 64, fontSize: 22 }}
          >
            ✕ {t('bets.foldLose', { stake: prompt.stake })}
          </SketchButton>
        </>
      ) : prompt.kind === 'waiting' ? (
        prompt.folded ? (
          <PhoneStatus
            kind="locked"
            title={t('bets.youFolded')}
            detail={prompt.stake > 0 ? t('bets.youFoldedLost', { stake: prompt.stake }) : undefined}
          />
        ) : prompt.tier !== null ? (
          <PhoneStatus
            kind="locked"
            title={t('bets.locked', { tier: tierName(prompt.tier), stake: prompt.stake })}
            detail={t('bets.lockedHint')}
          />
        ) : (
          <PhoneStatus kind="wait" title={t('play.lookUp')} />
        )
      ) : (
        <PhoneStatus kind="wait" title={t('bets.out')} detail={t('bets.outHint')} />
      )}
      <div style={{ fontSize: 16, color: colors.muted, textAlign: 'center' }}>
        {t(view.step === 'open' ? 'bets.hint_open' : 'bets.hint_call')}
      </div>
    </div>
  )
}
