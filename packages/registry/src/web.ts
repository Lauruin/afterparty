import bossBattleDe from '@afterparty/mode-boss-battle/i18n/de'
import bossBattleEn from '@afterparty/mode-boss-battle/i18n/en'
import confidentlyWrongDe from '@afterparty/mode-confidently-wrong/i18n/de'
import confidentlyWrongEn from '@afterparty/mode-confidently-wrong/i18n/en'
import dontSayItDe from '@afterparty/mode-dont-say-it/i18n/de'
import dontSayItEn from '@afterparty/mode-dont-say-it/i18n/en'
import fakeOutDe from '@afterparty/mode-fake-out/i18n/de'
import fakeOutEn from '@afterparty/mode-fake-out/i18n/en'
import forkDe from '@afterparty/mode-fork-in-the-road/i18n/de'
import forkEn from '@afterparty/mode-fork-in-the-road/i18n/en'
import labelItDe from '@afterparty/mode-label-it/i18n/de'
import labelItEn from '@afterparty/mode-label-it/i18n/en'
import matchUpDe from '@afterparty/mode-match-up/i18n/de'
import matchUpEn from '@afterparty/mode-match-up/i18n/en'
import pieceTogetherDe from '@afterparty/mode-piece-together/i18n/de'
import pieceTogetherEn from '@afterparty/mode-piece-together/i18n/en'
import popQuizDe from '@afterparty/mode-pop-quiz/i18n/de'
import popQuizEn from '@afterparty/mode-pop-quiz/i18n/en'
import putInOrderDe from '@afterparty/mode-put-in-order/i18n/de'
import putInOrderEn from '@afterparty/mode-put-in-order/i18n/en'
import sketchItDe from '@afterparty/mode-sketch-it/i18n/de'
import sketchItEn from '@afterparty/mode-sketch-it/i18n/en'
import spotTheMistakeDe from '@afterparty/mode-spot-the-mistake/i18n/de'
import spotTheMistakeEn from '@afterparty/mode-spot-the-mistake/i18n/en'
import whereDoYouStandDe from '@afterparty/mode-where-do-you-stand/i18n/de'
import whereDoYouStandEn from '@afterparty/mode-where-do-you-stand/i18n/en'
import type { ControllerProps, HostProps } from '@afterparty/theme'
import type { ComponentType } from 'react'

// biome-ignore lint/suspicious/noExplicitAny: views are mode-specific
type AnyHost = ComponentType<HostProps<any>>
// biome-ignore lint/suspicious/noExplicitAny: views are mode-specific
type AnyController = ComponentType<ControllerProps<any, any>>

/** Web halves, lazily loaded so phones only download the controller they need. */
export const hostLoaders: Record<string, () => Promise<{ default: AnyHost }>> = {
  'pop-quiz': () => import('@afterparty/mode-pop-quiz/host'),
  'fork-in-the-road': () => import('@afterparty/mode-fork-in-the-road/host'),
  'boss-battle': () => import('@afterparty/mode-boss-battle/host'),
  'label-it': () => import('@afterparty/mode-label-it/host'),
  'put-in-order': () => import('@afterparty/mode-put-in-order/host'),
  'spot-the-mistake': () => import('@afterparty/mode-spot-the-mistake/host'),
  'piece-together': () => import('@afterparty/mode-piece-together/host'),
  'fake-out': () => import('@afterparty/mode-fake-out/host'),
  'sketch-it': () => import('@afterparty/mode-sketch-it/host'),
  'where-do-you-stand': () => import('@afterparty/mode-where-do-you-stand/host'),
  'match-up': () => import('@afterparty/mode-match-up/host'),
  'dont-say-it': () => import('@afterparty/mode-dont-say-it/host'),
  'confidently-wrong': () => import('@afterparty/mode-confidently-wrong/host'),
}

export const controllerLoaders: Record<string, () => Promise<{ default: AnyController }>> = {
  'pop-quiz': () => import('@afterparty/mode-pop-quiz/controller'),
  'fork-in-the-road': () => import('@afterparty/mode-fork-in-the-road/controller'),
  'boss-battle': () => import('@afterparty/mode-boss-battle/controller'),
  'label-it': () => import('@afterparty/mode-label-it/controller'),
  'put-in-order': () => import('@afterparty/mode-put-in-order/controller'),
  'spot-the-mistake': () => import('@afterparty/mode-spot-the-mistake/controller'),
  'piece-together': () => import('@afterparty/mode-piece-together/controller'),
  'fake-out': () => import('@afterparty/mode-fake-out/controller'),
  'sketch-it': () => import('@afterparty/mode-sketch-it/controller'),
  'where-do-you-stand': () => import('@afterparty/mode-where-do-you-stand/controller'),
  'match-up': () => import('@afterparty/mode-match-up/controller'),
  'dont-say-it': () => import('@afterparty/mode-dont-say-it/controller'),
  'confidently-wrong': () => import('@afterparty/mode-confidently-wrong/controller'),
}

/** Mode strings, merged into i18next under `mode.<id>.*`. */
export const modeStrings: Record<'en' | 'de', Record<string, Record<string, string>>> = {
  en: {
    'pop-quiz': popQuizEn,
    'fork-in-the-road': forkEn,
    'boss-battle': bossBattleEn,
    'label-it': labelItEn,
    'put-in-order': putInOrderEn,
    'spot-the-mistake': spotTheMistakeEn,
    'piece-together': pieceTogetherEn,
    'fake-out': fakeOutEn,
    'sketch-it': sketchItEn,
    'where-do-you-stand': whereDoYouStandEn,
    'match-up': matchUpEn,
    'dont-say-it': dontSayItEn,
    'confidently-wrong': confidentlyWrongEn,
  },
  de: {
    'pop-quiz': popQuizDe,
    'fork-in-the-road': forkDe,
    'boss-battle': bossBattleDe,
    'label-it': labelItDe,
    'put-in-order': putInOrderDe,
    'spot-the-mistake': spotTheMistakeDe,
    'piece-together': pieceTogetherDe,
    'fake-out': fakeOutDe,
    'sketch-it': sketchItDe,
    'where-do-you-stand': whereDoYouStandDe,
    'match-up': matchUpDe,
    'dont-say-it': dontSayItDe,
    'confidently-wrong': confidentlyWrongDe,
  },
}
