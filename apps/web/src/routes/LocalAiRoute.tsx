import { colors, SketchBox } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EnginesCard } from '../studio/EnginesCard.tsx'
import { LocalAiHardwareCard } from '../studio/LocalAiHardwareCard.tsx'
import { LocalAiModelsCard } from '../studio/LocalAiModelsCard.tsx'
import { LocalAiOllamaCard } from '../studio/LocalAiOllamaCard.tsx'
import { LocalAiRuntimeCard } from '../studio/LocalAiRuntimeCard.tsx'
import { LocalAiTestCard } from '../studio/LocalAiTestCard.tsx'
import { type Hardware, localAiApi } from '../studio/local-ai.ts'
import { StudioLayout } from '../studio/StudioLayout.tsx'
import { useEngines } from '../studio/use-engines.ts'
import { useLocalAi } from '../studio/use-local-ai.ts'

/** Studio "Local AI" page (T7.10, D80): hardware, models, llama-server, test, Ollama. */
export default function LocalAiRoute() {
  const { t } = useTranslation()
  const { status, error, run } = useLocalAi()
  const { engines, set: setEngines } = useEngines()
  const [hardware, setHardware] = useState<Hardware | null>(null)
  const [hwError, setHwError] = useState<string | null>(null)
  // Free disk space changes with every finished download.
  const finished = status?.task?.state === 'done' ? JSON.stringify(status.task.target) : ''
  useEffect(() => {
    void finished
    localAiApi
      .hardware()
      .then(setHardware)
      .catch((e: unknown) => setHwError(e instanceof Error ? e.message : String(e)))
  }, [finished])

  return (
    <StudioLayout title={t('studio.localAi.heading')} intro={t('studio.localAi.intro')}>
      {error ? (
        <SketchBox seed="err" fill={colors.wrong} style={{ padding: 12, background: colors.card }}>
          <span role="alert" style={{ background: colors.card }}>
            ⚠ {t('studio.localAi.loadError', { message: error })}
          </span>
        </SketchBox>
      ) : null}
      {!status && !error ? <p>{t('common.loading')}</p> : null}
      <LocalAiHardwareCard
        num={1}
        hardware={hardware}
        presets={status?.presets ?? []}
        error={hwError}
      />
      {status ? (
        <>
          <LocalAiModelsCard num={2} status={status} hardware={hardware} run={run} />
          <LocalAiRuntimeCard num={3} status={status} hardware={hardware} run={run} />
          <LocalAiTestCard num={4} status={status} run={run} engines={engines ?? []} />
        </>
      ) : null}
      <EnginesCard num={5} engines={engines ?? []} onEngines={setEngines} />
      <LocalAiOllamaCard num={6} />
    </StudioLayout>
  )
}
