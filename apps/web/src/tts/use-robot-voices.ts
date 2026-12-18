import { useEffect, useState } from 'react'
import { speechSynthesisAvailable } from './robot.ts'

/** Voices the browser offers for Web Speech (they load asynchronously in Chromium). */
export function useRobotVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    if (!speechSynthesisAvailable()) return
    const synth = window.speechSynthesis
    const update = () => setVoices(synth.getVoices())
    update()
    synth.addEventListener('voiceschanged', update)
    return () => synth.removeEventListener('voiceschanged', update)
  }, [])
  return voices
}
