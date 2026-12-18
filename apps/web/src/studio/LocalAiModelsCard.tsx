import { ANSWER_COLORS, Chip, colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LocalAiTaskLine } from './LocalAiTaskLine.tsx'
import {
  fits,
  formatBytes,
  type Hardware,
  isTaskFor,
  type LocalAiStatus,
  localAiApi,
  type PresetView,
  presetState,
} from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'
import type { useLocalAi } from './use-local-ai.ts'

type Run = ReturnType<typeof useLocalAi>['run']

function PresetCard({
  preset: p,
  status,
  hardware,
  run,
}: {
  preset: PresetView
  status: LocalAiStatus
  hardware: Hardware | null
  run: Run
}) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const state = presetState(p, status.task)
  const active = status.activePreset === p.id
  const fit = fits(p, hardware)
  const recommended = hardware?.recommendation.presetId === p.id
  const otherTask = status.task?.state === 'running' && !isTaskFor(status.task, p.id)
  const act = async (fn: () => Promise<LocalAiStatus>) => setError(await run(fn))
  const size = formatBytes(p.sizeBytes)

  return (
    <SketchBox
      seed={`preset-${p.id}`}
      fill={active ? colors.note : colors.card}
      fillStyle="solid"
      style={{ padding: 16 }}
    >
      <div style={{ display: 'grid', gap: 10 }}>
        {/* The chip wraps below the name instead of squeezing it (it used to break the name). */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 8px' }}>
          <b style={{ fontSize: 22, lineHeight: 1.2 }}>{p.name}</b>
          {recommended ? (
            <Chip color={colors.correct}>★ {t('studio.localAi.models.recommended')}</Chip>
          ) : null}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <Chip color={ANSWER_COLORS.triangle}>{t(`studio.localAi.models.role.${p.role}`)}</Chip>
          <Chip>
            {t(p.exactSize ? 'studio.localAi.models.size' : 'studio.localAi.models.sizeApprox', {
              size,
            })}
          </Chip>
          <Chip>{t('studio.localAi.models.ram', { ram: formatBytes(p.ramBytes) })}</Chip>
          <Chip>
            {t('studio.localAi.models.germanLabel')}:{' '}
            {t(`studio.localAi.models.german.${p.german}`)}
          </Chip>
          <Chip>{p.license}</Chip>
        </div>
        {fit === false ? (
          <small className="ap-hint ap-hint--error">⚠ {t('studio.localAi.models.tooBig')}</small>
        ) : null}
        <small className="ap-hint" style={{ overflowWrap: 'anywhere' }}>
          {p.repo}
          {p.revision ? ` @ ${p.revision.slice(0, 8)}` : ''}
        </small>
        {status.task && isTaskFor(status.task, p.id) ? (
          <LocalAiTaskLine task={status.task} />
        ) : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {state === 'installed' ? (
            <SketchButton
              seed={`use-${p.id}`}
              fill={active ? colors.correct : undefined}
              aria-pressed={active}
              onClick={() => void act(() => localAiApi.setActive(active ? null : p.id))}
            >
              {active ? `✓ ${t('studio.localAi.models.active')}` : t('studio.localAi.models.use')}
            </SketchButton>
          ) : null}
          {state === 'none' || state === 'partial' ? (
            <SketchButton
              seed={`dl-${p.id}`}
              fill={colors.note}
              fillStyle="solid"
              disabled={otherTask}
              title={otherTask ? t('studio.localAi.models.busy') : undefined}
              onClick={() => void act(() => localAiApi.download(p.id))}
            >
              ⬇{' '}
              {state === 'partial'
                ? t('studio.localAi.models.resume', {
                    done: formatBytes(p.downloadedBytes),
                    total: size,
                  })
                : t('studio.localAi.models.download')}
            </SketchButton>
          ) : null}
          {state === 'downloading' ? (
            <SketchButton
              seed={`cancel-${p.id}`}
              onClick={() => void act(localAiApi.cancelDownload)}
            >
              ✕ {t('studio.localAi.cancel')}
            </SketchButton>
          ) : null}
          {state === 'installed' || state === 'partial' ? (
            <SketchButton
              seed={`del-${p.id}`}
              onClick={() => {
                if (
                  window.confirm(t('studio.localAi.models.deleteConfirm', { name: p.name, size }))
                )
                  void act(() => localAiApi.remove(p.id))
              }}
            >
              🗑 {t('studio.localAi.models.delete')}
            </SketchButton>
          ) : null}
        </div>
        {error ? <small className="ap-hint ap-hint--error">⚠ {error}</small> : null}
      </div>
    </SketchBox>
  )
}

/** "Models" (T7.10, D53): presets with size, RAM, German rating, license; download/select/delete. */
export function LocalAiModelsCard({
  num,
  status,
  hardware,
  run,
}: {
  num: number
  status: LocalAiStatus
  hardware: Hardware | null
  run: Run
}) {
  const { t } = useTranslation()
  return (
    <StudioSection
      num={num}
      title={t('studio.localAi.models.title')}
      color={ANSWER_COLORS.triangle}
    >
      <p style={{ margin: 0 }}>{t('studio.localAi.models.intro')}</p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: 16,
        }}
      >
        {status.presets.map((p) => (
          <PresetCard key={p.id} preset={p} status={status} hardware={hardware} run={run} />
        ))}
      </div>
      <small className="ap-hint" style={{ overflowWrap: 'anywhere' }}>
        {t('studio.localAi.models.folder', { dir: status.modelsDir })}
      </small>
    </StudioSection>
  )
}
