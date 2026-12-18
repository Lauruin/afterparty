import { colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProgressBar } from '../play/ProgressBar.tsx'
import {
  errorTitleKey,
  isActiveJob,
  type JobView,
  jobFraction,
  jobStatus,
  progressSignature,
  STALL_MS,
  sortJobs,
  stallHintKey,
} from './generation.ts'
import { cancelJob } from './generation-api.ts'
import { useStalled } from './use-stalled.ts'

function JobRow({
  job,
  onCancelled,
  onSetUp,
  onUsePack,
}: {
  job: JobView
  onCancelled: (job: JobView) => void
  /** Null when the deck has questions already or a job for it runs: nothing to set up. */
  onSetUp: ((job: JobView) => void) | null
  onUsePack: (slug: string) => void
}) {
  const { t } = useTranslation()
  const [cancelError, setCancelError] = useState<string | null>(null)
  const active = isActiveJob(job)
  const slowKey = stallHintKey(job)
  const stalled = useStalled(progressSignature(job), slowKey !== null, STALL_MS)
  const r = job.result
  const model = job.provider
    ? `${t(`studio.gen.choice.${job.provider.kind}.label`)}${job.provider.model ? ` · ${job.provider.model}` : ''}`
    : null

  async function cancel() {
    setCancelError(null)
    try {
      onCancelled(await cancelJob(job.id))
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <li
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        borderBottom: `1px solid ${colors.shadow}`,
        paddingBottom: 10,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <b>{t(`studio.gen.kind.${job.kind}`, { slug: job.slug })}</b>
          {model ? <div style={{ color: colors.muted, fontSize: 16 }}>{model}</div> : null}
        </div>
        {active && job.state !== 'cancelling' ? (
          <SketchButton seed={`cancel-${job.id}`} onClick={() => void cancel()}>
            ✕ {t('studio.gen.cancel')}
          </SketchButton>
        ) : null}
        {job.state === 'done' && r?.phase === 'ingest' && onSetUp ? (
          <SketchButton
            seed={`setup-${job.id}`}
            fill={colors.note}
            fillStyle="solid"
            onClick={() => onSetUp(job)}
          >
            → {t('studio.gen.setUp')}
          </SketchButton>
        ) : null}
        {job.state === 'done' && r?.phase === 'generate' ? (
          <SketchButton
            seed={`use-${job.id}`}
            fill={colors.note}
            fillStyle="solid"
            onClick={() => onUsePack(job.slug)}
          >
            → {t('studio.gen.usePack')}
          </SketchButton>
        ) : null}
      </div>
      {active ? <ProgressBar fraction={jobFraction(job)} /> : null}
      {job.state !== 'failed' && !(job.state === 'done' && r) ? (
        <span role="status" className="ap-hint">
          {jobStatus(job)
            .map((p) => t(p.key, p.values ?? {}))
            .join(' · ')}
        </span>
      ) : null}
      {stalled && slowKey ? <small className="ap-hint">{t(slowKey)}</small> : null}
      {job.state === 'done' && r?.phase === 'ingest' ? (
        <span style={{ color: colors.correct }}>
          ✓ {t('studio.gen.ingestDone', { count: r.pageCount, file: r.sourceFile })}
        </span>
      ) : null}
      {job.state === 'done' && r?.phase === 'ingest'
        ? r.warnings.map((w) => (
            <small key={w} className="ap-hint">
              ⚠ {w}
            </small>
          ))
        : null}
      {job.state === 'done' && r?.phase === 'generate' ? (
        <span style={{ color: r.errors > 0 ? colors.wrong : colors.correct }}>
          {r.errors > 0 ? '⚠' : '✓'}{' '}
          {t('studio.gen.generateDone', { count: r.items, dropped: r.dropped })} ·{' '}
          {t('studio.gen.validator', { errors: r.errors, warnings: r.warnings })}
        </span>
      ) : null}
      {job.state === 'failed' && job.error ? (
        <SketchBox
          seed={`err-${job.id}`}
          fill={colors.wrong}
          style={{ padding: 12, background: colors.card }}
        >
          <div
            role="alert"
            style={{ background: colors.card, padding: 8, display: 'grid', gap: 4 }}
          >
            <b>⚠ {t(errorTitleKey(job.error.code))}</b>
            <span>{t(`${errorTitleKey(job.error.code)}Hint`)}</span>
            <code style={{ fontSize: 15, color: colors.muted, overflowWrap: 'anywhere' }}>
              {job.error.message}
            </code>
          </div>
        </SketchBox>
      ) : null}
      {cancelError ? <span className="ap-hint ap-hint--error">⚠ {cancelError}</span> : null}
    </li>
  )
}

/** Running, waiting and recent generation jobs with progress, cancel and the error view. */
export function GenerationJobs({
  jobs,
  onChanged,
  onSetUp,
  canSetUp,
  onUsePack,
}: {
  jobs: readonly JobView[]
  onChanged: (job: JobView) => void
  onSetUp: (job: JobView) => void
  /** Whether the deck of a finished upload still waits for questions (a draft, no job). */
  canSetUp: (slug: string) => boolean
  onUsePack: (slug: string) => void
}) {
  const { t } = useTranslation()
  if (jobs.length === 0) return null
  return (
    <section aria-label={t('studio.gen.jobs')} style={{ display: 'grid', gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 24 }}>{t('studio.gen.jobs')}</h3>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {sortJobs(jobs).map((j) => (
          <JobRow
            key={j.id}
            job={j}
            onCancelled={onChanged}
            onSetUp={canSetUp(j.slug) ? onSetUp : null}
            onUsePack={onUsePack}
          />
        ))}
      </ul>
    </section>
  )
}
