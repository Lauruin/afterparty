import { type CatalogueMode, MODE_CATALOGUE, type ModeServer } from '@afterparty/engine'
import bossBattle from '@afterparty/mode-boss-battle/server'
import confidentlyWrong from '@afterparty/mode-confidently-wrong/server'
import dontSayIt from '@afterparty/mode-dont-say-it/server'
import fakeOut from '@afterparty/mode-fake-out/server'
import forkInTheRoad from '@afterparty/mode-fork-in-the-road/server'
import labelIt from '@afterparty/mode-label-it/server'
import matchUp from '@afterparty/mode-match-up/server'
import pieceTogether from '@afterparty/mode-piece-together/server'
import popQuiz from '@afterparty/mode-pop-quiz/server'
import putInOrder from '@afterparty/mode-put-in-order/server'
import sketchIt from '@afterparty/mode-sketch-it/server'
import spotTheMistake from '@afterparty/mode-spot-the-mistake/server'
import whereDoYouStand from '@afterparty/mode-where-do-you-stand/server'

/** Server halves of all implemented modes. The server never imports host/controller code. */
// biome-ignore lint/suspicious/noExplicitAny: heterogeneous mode states
export const serverModes: ReadonlyArray<ModeServer<any>> = [
  popQuiz,
  forkInTheRoad,
  bossBattle,
  labelIt,
  putInOrder,
  spotTheMistake,
  pieceTogether,
  fakeOut,
  sketchIt,
  whereDoYouStand,
  matchUp,
  dontSayIt,
  confidentlyWrong,
]

export const serverModeById = new Map(serverModes.map((m) => [m.meta.id, m]))

export const implementedModeIds: ReadonlySet<string> = new Set(serverModes.map((m) => m.meta.id))

/** The director's catalogue with `implemented` set from this registry. */
export const directorModes: readonly CatalogueMode[] = MODE_CATALOGUE.map((m) => ({
  ...m,
  implemented: implementedModeIds.has(m.id),
}))
