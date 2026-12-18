import { isMuted } from '@afterparty/theme/sound'
import i18next from '../i18n/index.ts'
import { createRobotEngine, type SynthLike, speechSynthesisAvailable } from './robot.ts'
import { createServerEngine } from './server-voice.ts'
import { toTtsLanguage } from './settings.ts'
import { createSpeaker, type Speaker } from './speaker.ts'
import { getTtsSettings } from './store.ts'

const silent = { speak: async () => {} }

let instance: Speaker | null = null

/** The one speaker of this page: robot voice (Web Speech) with the optional local server voice. */
export function getSpeaker(): Speaker {
  instance ??= createSpeaker({
    getSettings: getTtsSettings,
    isMuted,
    getLang: () => toTtsLanguage(i18next.resolvedLanguage),
    robot: speechSynthesisAvailable()
      ? createRobotEngine(
          window.speechSynthesis as SynthLike,
          (lang) => getTtsSettings().voices[toTtsLanguage(lang)].robot,
        )
      : silent,
    server: createServerEngine(getTtsSettings),
  })
  return instance
}
