import { SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_CUSTOM_URL, type GenSettings, isHttpUrl, MODEL_NAME } from './generation.ts'
import { OnlineField } from './OnlineField.tsx'
import { OnlineTestResult as TestResultList } from './OnlineTestResult.tsx'
import { looksLikeAnthropicKey, type OnlinePreset, presetForUrl } from './online-presets.ts'
import { describeTest, type OnlineTestResult, testOnline } from './online-test.ts'
import { rememberDefault } from './use-gen-settings.ts'

type Problem = 'key' | 'url' | 'model'
type TestState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'done'; result: OnlineTestResult }
  | { kind: 'failed' }

/** Connect one hosted provider: address, model, key, remember, save and (OpenAI-style) test. */
export function OnlineProviderForm({
  preset,
  settings,
  onSave,
}: {
  preset: OnlinePreset
  settings: GenSettings
  onSave: (patch: Partial<GenSettings>) => void
}) {
  const { t } = useTranslation()
  const anthropic = preset.choice === 'anthropic'
  // The saved OpenAI-style fields belong to this preset only while their address matches it.
  const mine = !anthropic && presetForUrl(settings.customUrl) === preset.id
  const [url, setUrl] = useState(
    mine && settings.customUrl !== DEFAULT_CUSTOM_URL ? settings.customUrl : preset.url,
  )
  const [model, setModel] = useState(
    anthropic ? settings.anthropicModel : mine ? settings.customModel : '',
  )
  const [key, setKey] = useState(anthropic ? settings.anthropicKey : mine ? settings.customKey : '')
  const [remember, setRemember] = useState(rememberDefault(settings))
  const [problem, setProblem] = useState<Problem | null>(null)
  const [saved, setSaved] = useState(false)
  const [test, setTest] = useState<TestState>({ kind: 'idle' })

  const check = (): Problem | null => {
    if (anthropic) return key.trim().length >= 8 ? null : 'key'
    if (!isHttpUrl(url)) return 'url'
    return MODEL_NAME.test(model.trim()) ? null : 'model'
  }

  const save = () => {
    const p = check()
    setProblem(p)
    setSaved(false)
    if (p) return
    onSave(
      anthropic
        ? { choice: 'anthropic', anthropicKey: key.trim(), anthropicModel: model.trim(), remember }
        : {
            choice: 'openai',
            customUrl: url.trim(),
            customModel: model.trim(),
            customKey: key.trim(),
            remember,
          },
    )
    setSaved(true)
  }

  const runTest = async () => {
    setTest({ kind: 'busy' })
    try {
      const modelName = model.trim()
      setTest({
        kind: 'done',
        result: await testOnline({
          baseUrl: url,
          ...(MODEL_NAME.test(modelName) ? { model: modelName } : {}),
          apiKey: key,
        }),
      })
    } catch {
      setTest({ kind: 'failed' })
    }
  }

  const keyHint =
    anthropic && key.trim() !== '' && !looksLikeAnthropicKey(key)
      ? `⚠ ${t('studio.optionsAi.form.anthropicKeyShape')}`
      : anthropic
        ? t('studio.optionsAi.form.anthropicKeyHint')
        : t('studio.optionsAi.form.keyOptional')

  return (
    <form
      style={{ display: 'grid', gap: 14 }}
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      {anthropic ? null : (
        <OnlineField
          label={t('studio.optionsAi.form.url')}
          value={url}
          url
          placeholder="https://…/v1"
          invalid={url.trim() !== '' && !isHttpUrl(url)}
          hint={
            isHttpUrl(url) || url.trim() === '' ? undefined : `⚠ ${t('studio.gen.problem.url')}`
          }
          onChange={(v) => {
            setUrl(v)
            setSaved(false)
          }}
        />
      )}
      <OnlineField
        label={t('studio.optionsAi.form.model')}
        value={model}
        placeholder={t(
          anthropic
            ? 'studio.optionsAi.form.modelOptional'
            : 'studio.optionsAi.form.modelPlaceholder',
        )}
        hint={t(
          anthropic
            ? 'studio.optionsAi.form.anthropicModelHint'
            : 'studio.optionsAi.form.visionHint',
        )}
        onChange={(v) => {
          setModel(v)
          setSaved(false)
        }}
      />
      <OnlineField
        label={t(anthropic ? 'studio.gen.apiKey' : 'studio.gen.apiKeyOptional')}
        secret
        value={key}
        placeholder={anthropic ? 'sk-ant-…' : undefined}
        hint={keyHint}
        onChange={(v) => {
          setKey(v)
          setSaved(false)
        }}
      />
      <label className="ap-check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        {t('studio.optionsAi.form.remember')}
      </label>
      <small className="ap-hint">{t('studio.optionsAi.form.privacy')}</small>
      {problem ? (
        <p role="alert" className="ap-hint ap-hint--error" style={{ margin: 0 }}>
          ⚠ {t(`studio.optionsAi.problem.${problem}`)}
        </p>
      ) : null}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <SketchButton type="submit" seed={`online-save-${preset.id}`} style={{ minHeight: 48 }}>
          {t('studio.optionsAi.form.save')}
        </SketchButton>
        {anthropic ? null : (
          <SketchButton
            type="button"
            seed={`online-test-${preset.id}`}
            disabled={test.kind === 'busy' || !isHttpUrl(url)}
            onClick={() => void runTest()}
            style={{ minHeight: 48 }}
          >
            {test.kind === 'busy'
              ? t('studio.optionsAi.test.busy')
              : t('studio.optionsAi.test.button')}
          </SketchButton>
        )}
        <span role="status" aria-live="polite">
          {saved ? `✓ ${t('studio.optionsAi.form.saved')}` : null}
        </span>
      </div>
      {test.kind === 'done' ? <TestResultList lines={describeTest(test.result)} /> : null}
      {test.kind === 'failed' ? (
        <p role="alert" className="ap-hint ap-hint--error" style={{ margin: 0 }}>
          ⚠ {t('studio.optionsAi.test.failed')}
        </p>
      ) : null}
    </form>
  )
}
