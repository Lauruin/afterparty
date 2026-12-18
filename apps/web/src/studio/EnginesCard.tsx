import { ANSWER_COLORS, Chip, colors, SketchBox, SketchButton } from '@afterparty/theme'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EnginesTestResult } from './EnginesTestResult.tsx'
import {
  ENGINE_DEFAULT_URL,
  ENGINE_KINDS,
  type EngineForm,
  type EngineProblem,
  type EngineView,
  emptyEngineForm,
  engineProblem,
  engineSubtitle,
  formFromEngine,
  MAX_ENGINE_NAME,
  type ProbeResult,
  sortEngines,
  withKind,
} from './engines.ts'
import { enginesApi } from './engines-api.ts'
import { Field } from './Field.tsx'
import { StudioSection } from './StudioSection.tsx'

const INPUT_STYLE = { maxWidth: 520 } as const

function SavedEngine({
  engine: e,
  onEdit,
  onDelete,
}: {
  engine: EngineView
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <li style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ flex: '1 1 260px', minWidth: 0 }}>
        <b style={{ overflowWrap: 'anywhere' }}>{e.name}</b>{' '}
        <Chip>{t(`studio.localAi.engines.kind.${e.kind}`)}</Chip>
        {e.hasKey ? <Chip>🔑 {t('studio.localAi.engines.keySaved')}</Chip> : null}
        <br />
        <small className="ap-hint" style={{ overflowWrap: 'anywhere' }}>
          {engineSubtitle(e)}
        </small>
      </span>
      <SketchButton seed={`eng-edit-${e.id}`} onClick={onEdit}>
        ✎ {t('studio.localAi.engines.edit')}
      </SketchButton>
      <SketchButton seed={`eng-del-${e.id}`} onClick={onDelete}>
        🗑 {t('studio.localAi.engines.delete')}
      </SketchButton>
    </li>
  )
}

/**
 * "Use an engine you already run" (T7.14, D93): Ollama, llama.cpp server, LM Studio or any
 * OpenAI-compatible server (Janas…). The address and key are sent to the Afterparty server, which
 * keeps them; the model comes from the engine's own list or is typed. No download.
 */
export function EnginesCard({
  num,
  engines,
  onEngines,
}: {
  num: number
  engines: readonly EngineView[]
  onEngines: (list: EngineView[]) => void
}) {
  const { t } = useTranslation()
  const [form, setForm] = useState<EngineForm>(() => emptyEngineForm())
  const [result, setResult] = useState<ProbeResult | null>(null)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const editing = form.id !== null ? engines.find((e) => e.id === form.id) : undefined

  useEffect(() => {
    if (window.location.hash === '#engines') top.current?.scrollIntoView({ block: 'start' })
  }, [])

  const patch = (p: Partial<EngineForm>) => {
    setForm((f) => ({ ...f, ...p }))
    setSaved(null)
    // The test result belongs to the address and key it ran with.
    if ('baseUrl' in p || 'kind' in p || 'apiKey' in p) setResult(null)
  }
  const reset = () => {
    setForm(emptyEngineForm())
    setResult(null)
    setError(null)
    setTouched(false)
  }
  const problem = engineProblem(form, engines)
  const urlOk = problem !== 'url'

  async function test() {
    setTesting(true)
    setError(null)
    setResult(null)
    try {
      setResult(await enginesApi.test(form))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setTesting(false)
    }
  }

  async function save() {
    setTouched(true)
    if (problem) return
    setSaving(true)
    setError(null)
    try {
      const r = await enginesApi.save(form)
      onEngines(r.engines)
      setSaved(r.engine.name)
      setForm(emptyEngineForm())
      setResult(null)
      setTouched(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function remove(e: EngineView) {
    if (!window.confirm(t('studio.localAi.engines.deleteConfirm', { name: e.name }))) return
    try {
      onEngines(await enginesApi.remove(e.id))
      if (form.id === e.id) reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  /** The error text when this field is the one to fix (after the first save try), else its hint. */
  const hint = (fields: EngineProblem[], ok: string): string =>
    touched && problem && fields.includes(problem)
      ? `⚠ ${t(`studio.localAi.engines.problem.${problem}`)}`
      : ok
  const nameBad = touched && (problem === 'name' || problem === 'nameTaken')
  const modelButtons: ReactNode =
    result && result.models.length > 0 ? (
      <fieldset style={{ border: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        <legend className="ap-hint" style={{ marginBottom: 8 }}>
          {t('studio.localAi.engines.pick')}
        </legend>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {result.models.slice(0, 40).map((m) => (
            <SketchButton
              key={m}
              seed={`eng-model-${m}`}
              aria-pressed={form.model === m}
              fill={form.model === m ? ANSWER_COLORS.square : undefined}
              onClick={() => patch({ model: m })}
              style={{ overflowWrap: 'anywhere' }}
            >
              {form.model === m ? '✓ ' : ''}
              {m}
            </SketchButton>
          ))}
        </div>
      </fieldset>
    ) : null

  return (
    <div id="engines" ref={top} style={{ scrollMarginTop: 16 }}>
      <StudioSection
        num={num}
        title={t('studio.localAi.engines.title')}
        color={ANSWER_COLORS.circle}
      >
        <p style={{ margin: 0 }}>{t('studio.localAi.engines.intro')}</p>
        {engines.length > 0 ? (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 12 }}>
            {sortEngines(engines).map((e) => (
              <SavedEngine
                key={e.id}
                engine={e}
                onEdit={() => {
                  setForm(formFromEngine(e))
                  setResult(null)
                  setSaved(null)
                  setError(null)
                }}
                onDelete={() => void remove(e)}
              />
            ))}
          </ul>
        ) : null}
        {saved ? (
          <p role="status" className="ap-hint" style={{ fontSize: 20, color: colors.correct }}>
            ✓ {t('studio.localAi.engines.saved', { name: saved })}
          </p>
        ) : null}
        <SketchBox seed="engine-form" fill={colors.paper} fillStyle="solid" style={{ padding: 16 }}>
          <form
            style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14 }}
            onSubmit={(ev) => {
              ev.preventDefault()
              void save()
            }}
          >
            <h3 style={{ margin: 0, fontSize: 24 }}>
              {editing
                ? t('studio.localAi.engines.editing', { name: editing.name })
                : t('studio.localAi.engines.add')}
            </h3>
            <Field label={t('studio.localAi.engines.type')}>
              {(control) => (
                <select
                  {...control}
                  value={form.kind}
                  onChange={(e) => {
                    const next = withKind(form, e.target.value as EngineForm['kind'])
                    patch({ kind: next.kind, baseUrl: next.baseUrl })
                  }}
                  style={{ minHeight: 48, maxWidth: 520 }}
                >
                  {ENGINE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`studio.localAi.engines.kind.${k}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field
              label={t('studio.localAi.engines.name')}
              hint={hint(['name', 'nameTaken'], t('studio.localAi.engines.nameHint'))}
              error={nameBad}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  autoComplete="off"
                  maxLength={MAX_ENGINE_NAME}
                  value={form.name}
                  placeholder={t('studio.localAi.engines.namePlaceholder')}
                  aria-invalid={nameBad}
                  onChange={(e) => patch({ name: e.target.value })}
                  style={INPUT_STYLE}
                />
              )}
            </Field>
            <Field
              label={t('studio.localAi.engines.address')}
              hint={
                urlOk
                  ? t(`studio.localAi.engines.addressHint.${form.kind}`)
                  : `⚠ ${t('studio.localAi.engines.problem.url')}`
              }
              error={!urlOk}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  value={form.baseUrl}
                  placeholder={ENGINE_DEFAULT_URL[form.kind]}
                  aria-invalid={!urlOk}
                  onChange={(e) => patch({ baseUrl: e.target.value })}
                  style={INPUT_STYLE}
                />
              )}
            </Field>
            <Field
              label={t('studio.localAi.engines.key')}
              hint={t(
                editing?.hasKey && !form.clearKey
                  ? 'studio.localAi.engines.keyKept'
                  : 'studio.localAi.engines.keyHint',
              )}
            >
              {(control) => (
                <input
                  {...control}
                  type="password"
                  autoComplete="new-password"
                  spellCheck={false}
                  value={form.apiKey}
                  placeholder={editing?.hasKey && !form.clearKey ? '••••••••••••' : ''}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  style={INPUT_STYLE}
                />
              )}
            </Field>
            {editing?.hasKey ? (
              <label className="ap-check">
                <input
                  type="checkbox"
                  checked={form.clearKey}
                  onChange={(e) => patch({ clearKey: e.target.checked, apiKey: '' })}
                />
                {t('studio.localAi.engines.clearKey')}
              </label>
            ) : null}
            <Field
              label={t('studio.localAi.engines.model')}
              hint={hint(['model'], t('studio.localAi.engines.modelHint'))}
              error={touched && problem === 'model'}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={form.model}
                  placeholder="qwen3-vl:8b"
                  aria-invalid={touched && problem === 'model'}
                  onChange={(e) => patch({ model: e.target.value })}
                  style={INPUT_STYLE}
                />
              )}
            </Field>
            {modelButtons}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <SketchButton
                type="button"
                seed="engine-test"
                disabled={!urlOk || testing}
                onClick={() => void test()}
              >
                {testing
                  ? t('studio.localAi.engines.testing')
                  : `⚡ ${t('studio.localAi.engines.test')}`}
              </SketchButton>
              <SketchButton
                type="submit"
                seed="engine-save"
                fill={colors.correct}
                fillStyle="solid"
                disabled={saving}
              >
                {editing
                  ? t('studio.localAi.engines.saveChanges')
                  : t('studio.localAi.engines.save')}
              </SketchButton>
              {editing ? (
                <SketchButton type="button" seed="engine-cancel" onClick={reset}>
                  ✕ {t('studio.localAi.engines.cancelEdit')}
                </SketchButton>
              ) : null}
            </div>
            {testing ? (
              <p role="status" className="ap-hint" style={{ fontSize: 20 }}>
                ⏳ {t('studio.localAi.engines.testingHint')}
              </p>
            ) : null}
            {result ? <EnginesTestResult result={result} /> : null}
            {error ? (
              <p role="alert" className="ap-hint ap-hint--error" style={{ fontSize: 20 }}>
                ⚠ {error}
              </p>
            ) : null}
          </form>
        </SketchBox>
        <small className="ap-hint">{t('studio.localAi.engines.privacy')}</small>
      </StudioSection>
    </div>
  )
}
