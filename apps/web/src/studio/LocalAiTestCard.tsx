import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type EngineView, sortEngines } from './engines.ts'
import { errorTitleKey } from './generation.ts'
import { type LocalAiStatus, localAiApi, type SampleItem, type SampleView } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'
import type { useLocalAi } from './use-local-ai.ts'

type PackOption = { slug: string; title: string }

function SampleRow({ item, n }: { item: SampleItem; n: number }) {
  const { t } = useTranslation()
  return (
    <li
      style={{
        display: 'grid',
        gap: 4,
        borderBottom: `1px solid ${colors.shadow}`,
        paddingBottom: 10,
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 20 }}>
          {n}. {item.text}
        </b>
        <Chip>{item.type}</Chip>
        <small className="ap-hint">
          {t('studio.localAi.test.slides', { slides: item.slideRefs.join(', ') })}
        </small>
      </div>
      {item.options ? (
        <ol type="A" style={{ margin: 0, paddingLeft: 28 }}>
          {item.options.map((o, i) => (
            <li
              key={o}
              style={{
                fontWeight: i === item.correctIndex ? 700 : 400,
                color: i === item.correctIndex ? colors.correct : colors.ink,
              }}
            >
              {o}
              {i === item.correctIndex ? ' ✓' : ''}
            </li>
          ))}
        </ol>
      ) : null}
      {item.isTrue !== null ? (
        <span style={{ color: colors.correct, fontWeight: 700 }}>
          ✓ {t(item.isTrue ? 'studio.localAi.test.true' : 'studio.localAi.test.false')}
        </span>
      ) : null}
      <small className="ap-hint">{item.explanation}</small>
    </li>
  )
}

/** "Test on my deck" (T7.10): 5 items from a pack with the model in use, shown, not saved. */
export function LocalAiTestCard({
  num,
  status: s,
  run,
  engines,
}: {
  num: number
  status: LocalAiStatus
  run: ReturnType<typeof useLocalAi>['run']
  /** Saved external engines (T7.14): they can run the test instead of the built-in model. */
  engines: readonly EngineView[]
}) {
  const { t } = useTranslation()
  const [packs, setPacks] = useState<PackOption[] | null>(null)
  const [slug, setSlug] = useState('')
  // '' = the built-in model, else a saved engine's id.
  const [engineId, setEngineId] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/packs')
      .then(async (r) =>
        r.ok ? ((await r.json()) as { packs: (PackOption | { error: string })[] }) : null,
      )
      .then((d) => {
        const ok = (d?.packs ?? []).filter((p): p is PackOption => !('error' in p))
        setPacks(ok)
        setSlug((cur) => cur || ok[0]?.slug || '')
      })
      .catch(() => setPacks([]))
  }, [])
  const sample = s.sample
  const running = sample?.state === 'running'
  const engine = engines.find((e) => e.id === engineId)
  const modelName = (v: SampleView) =>
    v.engineName ?? s.presets.find((p) => p.id === v.presetId)?.name ?? v.presetId
  const canRun = Boolean(slug) && (engine ? true : s.readiness === 'ready')
  const act = async (fn: () => Promise<LocalAiStatus>) => setError(await run(fn))

  return (
    <StudioSection num={num} title={t('studio.localAi.test.title')} color={ANSWER_COLORS.star}>
      <p style={{ margin: 0 }}>{t('studio.localAi.test.intro')}</p>
      {packs?.length === 0 ? <p className="ap-hint">{t('studio.localAi.test.noPacks')}</p> : null}
      {packs && packs.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <label className="ap-field" style={{ flex: '1 1 260px' }}>
            <span className="ap-field__label">{t('studio.localAi.test.pack')}</span>
            <select
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              style={{ minHeight: 48, maxWidth: 460 }}
            >
              {packs.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          {engines.length > 0 ? (
            <label className="ap-field" style={{ flex: '1 1 260px' }}>
              <span className="ap-field__label">{t('studio.localAi.test.engine')}</span>
              <select
                value={engine ? engineId : ''}
                disabled={running}
                onChange={(e) => setEngineId(e.target.value)}
                style={{ minHeight: 48, maxWidth: 460 }}
              >
                <option value="">{t('studio.localAi.test.builtIn')}</option>
                {sortEngines(engines).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.model})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {running ? (
            <SketchButton seed="test-cancel" onClick={() => void act(localAiApi.cancelTest)}>
              ✕ {t('studio.localAi.cancel')}
            </SketchButton>
          ) : (
            <SketchButton
              seed="test-run"
              fill={colors.correct}
              fillStyle="solid"
              disabled={!canRun}
              onClick={() => void act(() => localAiApi.test(slug, engine?.id))}
            >
              ▶ {t('studio.localAi.test.run')}
            </SketchButton>
          )}
        </div>
      ) : null}
      {!engine && s.readiness !== 'ready' && !running ? (
        <p className="ap-hint">{t('studio.localAi.test.notReady')}</p>
      ) : null}
      {error ? <p className="ap-hint ap-hint--error">⚠ {error}</p> : null}
      {sample?.state === 'running' ? (
        <p role="status" className="ap-hint" style={{ fontSize: 20 }}>
          ⏳ {t('studio.localAi.test.running', { name: modelName(sample) })}
        </p>
      ) : null}
      {sample?.state === 'cancelled' ? (
        <p className="ap-hint">{t('studio.localAi.test.cancelled')}</p>
      ) : null}
      {sample?.state === 'failed' && sample.error ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ <b>{t(errorTitleKey(sample.error.code))}</b>{' '}
          <code style={{ fontSize: 15, color: colors.muted, overflowWrap: 'anywhere' }}>
            {sample.error.message}
          </code>
        </p>
      ) : null}
      {sample?.state === 'done' ? (
        <section aria-label={t('studio.localAi.test.title')} style={{ display: 'grid', gap: 8 }}>
          <p style={{ margin: 0, fontSize: 20 }}>
            {t('studio.localAi.test.result', {
              count: sample.items.length,
              slides: sample.slides.join(', '),
              name: modelName(sample),
              pack: sample.slug,
            })}
          </p>
          {sample.items.length === 0 ? (
            <p className="ap-hint ap-hint--error">⚠ {t('studio.localAi.test.none')}</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
              {sample.items.map((it, i) => (
                <SampleRow key={it.id} item={it} n={i + 1} />
              ))}
            </ul>
          )}
          {sample.dropped > 0 ? (
            <small className="ap-hint">
              {t('studio.localAi.test.dropped', { count: sample.dropped })}
            </small>
          ) : null}
        </section>
      ) : null}
    </StudioSection>
  )
}
