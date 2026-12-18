import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getSpeaker } from '../tts/runtime.ts'
import { SERVER_TIMEOUT_MS, TtsServerError } from '../tts/server-voice.ts'
import {
  normalizeServerUrl,
  TTS_LANGUAGES,
  type TtsLanguage,
  type TtsSettings,
} from '../tts/settings.ts'
import { updateTtsSettings, useTtsSettings } from '../tts/store.ts'
import { useRobotVoices } from '../tts/use-robot-voices.ts'
import { Field } from './Field.tsx'
import { StudioSection } from './StudioSection.tsx'

type TestState =
  { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok' } | { kind: 'error'; key: string }

/** i18n key of a failed test (server voice: connection, CORS, HTTP status). */
function errorKey(error: unknown): string {
  return error instanceof TtsServerError
    ? `studio.tts.error.${error.kind}`
    : 'studio.tts.error.other'
}

/** Studio card "Read aloud" (T7.11): robot voice per language, optional local TTS server. */
export function TtsSettingsCard({ num }: { num: number }) {
  const { t } = useTranslation()
  const s = useTtsSettings()
  const robotVoices = useRobotVoices()
  const [urlText, setUrlText] = useState(s.serverUrl)
  const [test, setTest] = useState<TestState>({ kind: 'idle' })
  const urlInvalid = urlText.trim() !== '' && normalizeServerUrl(urlText) === null

  const patch = (fn: (x: TtsSettings) => TtsSettings) => updateTtsSettings(fn)
  const setVoice = (lng: TtsLanguage, key: 'robot' | 'server', value: string) =>
    patch((x) => ({ ...x, voices: { ...x.voices, [lng]: { ...x.voices[lng], [key]: value } } }))

  const runTest = async (lng: TtsLanguage, engine: 'robot' | 'server') => {
    setTest({ kind: 'busy' })
    const outcome = await getSpeaker().speak(t('studio.tts.sample', { lng }), {
      force: true,
      engine,
      lang: lng,
      interrupt: true,
    })
    if (outcome?.status === 'failed') setTest({ kind: 'error', key: errorKey(outcome.error) })
    else setTest({ kind: outcome?.status === 'stopped' ? 'idle' : 'ok' })
  }

  return (
    <StudioSection num={num} title={t('studio.tts.title')} color={ANSWER_COLORS.triangle}>
      <p style={{ margin: 0 }}>{t('studio.tts.intro')}</p>
      <small className="ap-hint">{t('studio.tts.modesHint')}</small>
      <Field
        label={t('studio.tts.serverUrl')}
        hint={urlInvalid ? `⚠ ${t('studio.tts.urlInvalid')}` : t('studio.tts.serverHint')}
        error={urlInvalid}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="url"
            value={urlText}
            placeholder="http://localhost:8880"
            aria-invalid={urlInvalid}
            onChange={(e) => {
              setUrlText(e.target.value)
              patch((x) => ({ ...x, serverUrl: normalizeServerUrl(e.target.value) ?? '' }))
            }}
            style={{ maxWidth: 460 }}
          />
        )}
      </Field>
      <Field label={t('studio.tts.model')} hint={t('studio.tts.modelHint')}>
        {(control) => (
          <input
            {...control}
            type="text"
            value={s.model}
            onChange={(e) => patch((x) => ({ ...x, model: e.target.value }))}
            style={{ maxWidth: 460 }}
          />
        )}
      </Field>
      {TTS_LANGUAGES.map((lng) => (
        <fieldset
          key={lng}
          style={{
            border: 'none',
            padding: 0,
            margin: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <legend className="ap-field__label">{t(`studio.tts.language.${lng}`)}</legend>
          <label className="ap-field">
            <span className="ap-field__label">{t('studio.tts.robotVoice')}</span>
            <select
              value={s.voices[lng].robot}
              onChange={(e) => setVoice(lng, 'robot', e.target.value)}
              style={{ minHeight: 48, maxWidth: 320 }}
            >
              <option value="">{t('studio.tts.automatic')}</option>
              {robotVoices
                .filter((v) => v.lang.toLowerCase().startsWith(lng))
                .map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
            </select>
          </label>
          <label className="ap-field">
            <span className="ap-field__label">{t('studio.tts.serverVoice')}</span>
            <input
              type="text"
              value={s.voices[lng].server}
              placeholder="alloy"
              onChange={(e) => setVoice(lng, 'server', e.target.value)}
              style={{ maxWidth: 220 }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <SketchButton seed={`tts-robot-${lng}`} onClick={() => void runTest(lng, 'robot')}>
              ▶ {t('studio.tts.testRobot')}
            </SketchButton>
            <SketchButton
              seed={`tts-server-${lng}`}
              disabled={!s.serverUrl}
              onClick={() => void runTest(lng, 'server')}
            >
              ▶ {t('studio.tts.testServer')}
            </SketchButton>
          </div>
        </fieldset>
      ))}
      <p
        role="status"
        className={test.kind === 'error' ? 'ap-hint ap-hint--error' : 'ap-hint'}
        style={{ margin: 0 }}
      >
        {test.kind === 'error'
          ? `⚠ ${t(test.key, { seconds: SERVER_TIMEOUT_MS / 1000 })}`
          : test.kind === 'ok'
            ? `✓ ${t('studio.tts.testOk')}`
            : ''}
      </p>
    </StudioSection>
  )
}
