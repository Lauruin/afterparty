import type { BotFactory } from '@afterparty/engine'
import bossBattleBot from '@afterparty/mode-boss-battle/bot'
import confidentlyWrongBot from '@afterparty/mode-confidently-wrong/bot'
import dontSayItBot from '@afterparty/mode-dont-say-it/bot'
import fakeOutBot from '@afterparty/mode-fake-out/bot'
import forkBot from '@afterparty/mode-fork-in-the-road/bot'
import labelItBot from '@afterparty/mode-label-it/bot'
import matchUpBot from '@afterparty/mode-match-up/bot'
import pieceTogetherBot from '@afterparty/mode-piece-together/bot'
import popQuizBot from '@afterparty/mode-pop-quiz/bot'
import putInOrderBot from '@afterparty/mode-put-in-order/bot'
import sketchItBot from '@afterparty/mode-sketch-it/bot'
import spotTheMistakeBot from '@afterparty/mode-spot-the-mistake/bot'
import whereDoYouStandBot from '@afterparty/mode-where-do-you-stand/bot'

/** Bot behaviour per mode (T1.12). */
export const botFactories: Record<string, BotFactory> = {
  'fake-out': fakeOutBot,
  'sketch-it': sketchItBot,
  'where-do-you-stand': whereDoYouStandBot,
  'match-up': matchUpBot,
  'dont-say-it': dontSayItBot,
  'confidently-wrong': confidentlyWrongBot,
  'pop-quiz': popQuizBot,
  'fork-in-the-road': forkBot,
  'boss-battle': bossBattleBot,
  'label-it': labelItBot,
  'put-in-order': putInOrderBot,
  'spot-the-mistake': spotTheMistakeBot,
  'piece-together': pieceTogetherBot,
}
