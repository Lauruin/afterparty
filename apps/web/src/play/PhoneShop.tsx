import type { PowerUpId, ShopOffer, ShopPrivate } from '@afterparty/engine'
import {
  Chip,
  colors,
  PhoneStatus,
  POWER_UP_SYMBOL,
  SketchBox,
  SketchButton,
} from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { modeKey } from '../i18n/index.ts'

export type ShopStage = 'choose' | 'bought' | 'skipped' | 'broke'

/** What the phone shows: the shelf, the result of a choice, or "not enough coins". */
export function shopStage(shop: ShopPrivate, pending: PowerUpId | 'skip' | null = null): ShopStage {
  const choice = shop.choice ?? pending
  if (choice === 'skip') return 'skipped'
  if (choice) return 'bought'
  return shop.offers.some((o) => o.blocked === null) ? 'choose' : 'broke'
}

function OfferRow({
  offer,
  modeTitle,
  onBuy,
}: {
  offer: ShopOffer
  modeTitle: string
  onBuy: () => void
}) {
  const { t } = useTranslation()
  const blocked =
    offer.blocked === 'notInMode'
      ? t('shop.notInMode', { mode: modeTitle })
      : offer.blocked === 'tooExpensive'
        ? t('shop.tooExpensive')
        : null
  return (
    <SketchBox
      seed={`offer-${offer.id}`}
      fill={colors.card}
      fillStyle="solid"
      shadow={!blocked}
      style={{ padding: '10px 12px', width: '100%', opacity: blocked ? 0.6 : 1 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span aria-hidden="true" style={{ fontSize: 30, minWidth: 40, textAlign: 'center' }}>
          {POWER_UP_SYMBOL[offer.id]}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 22, lineHeight: 1.1 }}>{t(`powerUp.${offer.id}.name`)}</div>
          <div style={{ fontSize: 16, lineHeight: 1.2, color: colors.muted }}>
            {blocked ? `⚠ ${blocked}` : t(`powerUp.${offer.id}.desc`)}
          </div>
        </div>
        <SketchButton
          seed={`buy-${offer.id}`}
          fill={blocked ? undefined : colors.highlight}
          disabled={blocked !== null}
          onClick={onBuy}
          aria-label={`${t('shop.buy')}: ${t(`powerUp.${offer.id}.name`)}`}
          style={{ minHeight: 56, minWidth: 92, fontSize: 18, lineHeight: 1.1 }}
        >
          {t('shop.buy')}
          <br />
          {t('shop.price', { count: offer.price })}
        </SketchButton>
      </div>
    </SketchBox>
  )
}

/** Phone view of the shop phase (T6.2): buy one power-up for the next round, or skip. */
export function PhoneShop({
  shop,
  onChoose,
}: {
  shop: ShopPrivate
  onChoose: (powerUp: PowerUpId | null) => void
}) {
  const { t } = useTranslation()
  const [pending, setPending] = useState<{ round: number; choice: PowerUpId | 'skip' } | null>(null)
  const mine = pending?.round === shop.roundIndex ? pending.choice : null
  const stage = shopStage(shop, mine)
  const modeTitle = t(modeKey(shop.modeId, 'title'))
  const choose = (choice: PowerUpId | 'skip') => {
    if (stage !== 'choose') return
    setPending({ round: shop.roundIndex, choice })
    onChoose(choice === 'skip' ? null : choice)
  }
  const bought = shop.choice ?? mine
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 26, margin: 0 }}>{t('shop.title')}</h2>
        <Chip color={colors.highlight} style={{ fontSize: 20 }}>
          {t('shop.coins', { count: shop.coins })}
        </Chip>
      </div>
      <div style={{ fontSize: 18 }}>{t('shop.forNext', { mode: modeTitle })}</div>
      {stage === 'choose' ? (
        <>
          {shop.offers.map((o) => (
            <OfferRow key={o.id} offer={o} modeTitle={modeTitle} onBuy={() => choose(o.id)} />
          ))}
          <SketchButton seed="shop-skip" onClick={() => choose('skip')} style={{ width: '100%' }}>
            {t('shop.skip')}
          </SketchButton>
        </>
      ) : stage === 'bought' && bought && bought !== 'skip' ? (
        <PhoneStatus
          kind="locked"
          title={`${POWER_UP_SYMBOL[bought]} ${t('shop.bought', { name: t(`powerUp.${bought}.name`) })}`}
          detail={t('shop.boughtHint')}
        />
      ) : stage === 'skipped' ? (
        <PhoneStatus kind="locked" title={t('shop.skipped')} />
      ) : (
        <PhoneStatus kind="wait" title={t('shop.cantAfford')} detail={t('shop.earnHint')} />
      )}
    </div>
  )
}
