import { AiDefaultSection } from './AiDefaultSection.tsx'
import { AiLocalSection } from './AiLocalSection.tsx'
import { AiOnlineSection } from './AiOnlineSection.tsx'
import { useEngines } from './use-engines.ts'
import { useGenSettings } from './use-gen-settings.ts'
import { useLocalAi } from './use-local-ai.ts'

/** Options > AI models: local first, then online via API, then the default for new packs. */
export function AiOptions() {
  const { settings, patch } = useGenSettings()
  const local = useLocalAi()
  const { engines } = useEngines()
  return (
    <>
      <AiLocalSection status={local.status} failed={local.error !== null} />
      <AiOnlineSection settings={settings} onSave={patch} />
      <AiDefaultSection
        settings={settings}
        localReadiness={local.status?.readiness ?? null}
        engines={engines}
        onChange={patch}
      />
    </>
  )
}
