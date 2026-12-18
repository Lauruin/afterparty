import { ANSWER_COLORS, colors, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { type EngineView, engineSubtitle, sortEngines } from './engines.ts'
import { Field } from './Field.tsx'
import { type GenSettings, isHttpUrl, PROVIDER_CHOICES } from './generation.ts'

export function TextField({
  label,
  hint,
  value,
  onChange,
  placeholder,
  secret = false,
  invalid = false,
  url = false,
}: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  secret?: boolean
  invalid?: boolean
  url?: boolean
}) {
  return (
    <Field label={label} hint={hint} error={invalid}>
      {(control) => (
        <input
          {...control}
          type={secret ? 'password' : 'text'}
          inputMode={url ? 'url' : undefined}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
          style={{ maxWidth: 520 }}
        />
      )}
    </Field>
  )
}

/** Model backend of a generation (D53/D77): cloud with the presenter's key, or a local server. */
export function ProviderFields({
  settings: s,
  onChange,
  managedAvailable,
  engines,
}: {
  settings: GenSettings
  onChange: (patch: Partial<GenSettings>) => void
  managedAvailable: boolean
  /** Saved external engines (T7.14): one choice each. */
  engines: readonly EngineView[]
}) {
  const { t } = useTranslation()
  const rememberBox = (
    <label className="ap-check">
      <input
        type="checkbox"
        checked={s.remember}
        onChange={(e) => onChange({ remember: e.target.checked })}
      />
      {t('studio.gen.remember')}
    </label>
  )
  const urlField = (key: 'ollamaUrl' | 'customUrl', placeholder: string) => (
    <TextField
      label={t('studio.gen.serverUrl')}
      value={s[key]}
      url
      placeholder={placeholder}
      invalid={!isHttpUrl(s[key])}
      hint={isHttpUrl(s[key]) ? undefined : `⚠ ${t('studio.gen.problem.url')}`}
      onChange={(v) => onChange({ [key]: v })}
    />
  )

  return (
    <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
      <legend className="ap-field__label" style={{ marginBottom: 8 }}>
        {t('studio.gen.provider')}
      </legend>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 12,
        }}
      >
        {PROVIDER_CHOICES.map((c) => (
          <SketchButton
            key={c}
            seed={`prov-${c}`}
            fill={s.choice === c ? ANSWER_COLORS.square : undefined}
            aria-pressed={s.choice === c}
            onClick={() => onChange({ choice: c })}
            style={{ width: '100%', textAlign: 'left', padding: '12px 16px' }}
          >
            <b>{t(`studio.gen.choice.${c}.label`)}</b>
            <br />
            <small style={{ fontSize: 17 }}>{t(`studio.gen.choice.${c}.hint`)}</small>
          </SketchButton>
        ))}
        {sortEngines(engines).map((e) => (
          <SketchButton
            key={e.id}
            seed={`prov-engine-${e.id}`}
            fill={s.choice === 'engine' && s.engineId === e.id ? ANSWER_COLORS.square : undefined}
            aria-pressed={s.choice === 'engine' && s.engineId === e.id}
            onClick={() => onChange({ choice: 'engine', engineId: e.id })}
            style={{ width: '100%', textAlign: 'left', padding: '12px 16px' }}
          >
            <b style={{ overflowWrap: 'anywhere' }}>{e.name}</b>
            <br />
            <small style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{engineSubtitle(e)}</small>
          </SketchButton>
        ))}
      </div>
      {s.choice === 'engine' && !engines.some((e) => e.id === s.engineId) ? (
        <p className="ap-hint ap-hint--error" style={{ margin: 0 }}>
          ⚠ {t('studio.gen.problem.engine')}
        </p>
      ) : null}
      <Link to="/studio/local-ai#engines" style={{ color: colors.ink, fontSize: 18 }}>
        {t('studio.gen.engineAdd')} →
      </Link>
      {s.choice === 'anthropic' ? (
        <>
          <TextField
            label={t('studio.gen.apiKey')}
            secret
            value={s.anthropicKey}
            placeholder="sk-ant-…"
            hint={t('studio.gen.apiKeyHint')}
            onChange={(v) => onChange({ anthropicKey: v })}
          />
          <TextField
            label={t('studio.gen.model')}
            value={s.anthropicModel}
            placeholder={t('studio.gen.modelDefault')}
            onChange={(v) => onChange({ anthropicModel: v })}
          />
          {rememberBox}
        </>
      ) : null}
      {s.choice === 'managed' ? (
        <p
          className={managedAvailable ? 'ap-hint' : 'ap-hint ap-hint--error'}
          style={{ margin: 0 }}
        >
          {managedAvailable ? t('studio.gen.managedReady') : `⚠ ${t('studio.gen.problem.managed')}`}{' '}
          <Link to="/studio/local-ai" style={{ color: colors.ink }}>
            {t('studio.gen.managedSetup')} →
          </Link>
        </p>
      ) : null}
      {s.choice === 'ollama' ? (
        <>
          {urlField('ollamaUrl', 'http://localhost:11434')}
          <TextField
            label={t('studio.gen.model')}
            value={s.ollamaModel}
            placeholder="qwen3-vl:8b"
            hint={t('studio.gen.ollamaModelHint')}
            onChange={(v) => onChange({ ollamaModel: v })}
          />
        </>
      ) : null}
      {s.choice === 'openai' ? (
        <>
          {urlField('customUrl', 'http://localhost:8080/v1')}
          <TextField
            label={t('studio.gen.model')}
            value={s.customModel}
            placeholder="Qwen3-VL-8B-Instruct"
            hint={t('studio.gen.customModelHint')}
            onChange={(v) => onChange({ customModel: v })}
          />
          <TextField
            label={t('studio.gen.apiKeyOptional')}
            secret
            value={s.customKey}
            onChange={(v) => onChange({ customKey: v })}
          />
          {rememberBox}
        </>
      ) : null}
    </fieldset>
  )
}
