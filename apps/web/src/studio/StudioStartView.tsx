import { MODE_CATALOGUE } from '@afterparty/engine'
import { controllerLoaders } from '@afterparty/registry/web'
import { colors, SketchBox } from '@afterparty/theme'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { saveHostSecret } from '../net/storage.ts'
import { GameOptionsSection } from './GameOptionsSection.tsx'
import { NoPacksState } from './NoPacksState.tsx'
import { PackPicker } from './PackPicker.tsx'
import { PlanPreviewSection } from './PlanPreviewSection.tsx'
import { SessionSetupSection } from './SessionSetupSection.tsx'
import { StartBar } from './StartBar.tsx'
import { StartedBanner } from './StartedBanner.tsx'
import { buildSessionBody } from './session-body.ts'
import { parseSlideRange } from './slide-range.ts'
import { TimeScaleSection } from './TimeScaleSection.tsx'
import { usePacks } from './use-packs.ts'
import { useSessionSetup } from './use-session-setup.ts'

const implemented = MODE_CATALOGUE.filter((m) => controllerLoaders[m.id] !== undefined)

/** Play > Start a game: pick a pack, set up the session, start it (T1.11). */
export function StudioStartView() {
  const { t } = useTranslation()
  const { packs, brokenPacks, error: loadError } = usePacks()
  const [params] = useSearchParams()
  const wanted = params.get('pack')
  const [picked, setPicked] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [started, setStarted] = useState<{ code: string; joinUrl: string } | null>(null)
  const setup = useSessionSetup()

  // ?pack=<slug> preselects that pack; otherwise the first loadable one.
  const slug =
    (picked && packs?.some((p) => p.slug === picked) ? picked : null) ??
    packs?.find((p) => p.slug === wanted)?.slug ??
    packs?.[0]?.slug ??
    null
  const pack = packs?.find((p) => p.slug === slug) ?? null

  const available = useMemo(
    () =>
      implemented.map((m) => {
        const count = m.itemTypes.reduce((n, type) => n + (pack?.itemCounts[type] ?? 0), 0)
        return { mode: m, count, ok: count >= m.minItems }
      }),
    [pack],
  )
  const slides = parseSlideRange(setup.slideText, pack?.slideCount ?? 999)
  const error = loadError ?? startError
  // One body for the plan preview and for starting, so the preview shows what would be played.
  const sessionBody = slug
    ? buildSessionBody({
        packSlug: slug,
        kind: setup.kind,
        durationMin: setup.duration,
        rounds: setup.rounds,
        slides: slides ?? [],
        timeScale: setup.timeScale,
        flags: setup.flags,
        spritePack: setup.spriteChoice.value,
        theme: setup.themeChoice.value,
      })
    : null

  async function start() {
    if (!sessionBody || slides === null) return
    setBusy(true)
    setStartError(null)
    try {
      const r = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(sessionBody),
      })
      const body = (await r.json()) as {
        code?: string
        hostSecret?: string
        joinUrl?: string
        error?: string
      }
      if (!r.ok || !body.code || !body.hostSecret) throw new Error(body.error ?? `HTTP ${r.status}`)
      saveHostSecret(body.code, body.hostSecret)
      setStarted({ code: body.code, joinUrl: body.joinUrl ?? '' })
      window.open(`/host/${body.code}`, '_blank')
    } catch (e) {
      setStartError(t('studio.startError', { message: e instanceof Error ? e.message : String(e) }))
    } finally {
      setBusy(false)
    }
  }

  const startDisabled =
    busy || slides === null || (setup.kind === 'manual' && setup.rounds.length === 0)

  return (
    <>
      {error ? (
        <SketchBox seed="err" fill={colors.wrong} style={{ padding: 12, background: colors.card }}>
          <span style={{ background: colors.card }}>⚠ {error}</span>
        </SketchBox>
      ) : null}
      {packs === null && !loadError ? <p>{t('common.loading')}</p> : null}
      {packs?.length === 0 ? <NoPacksState /> : null}
      {packs && packs.length > 0 ? (
        <PackPicker packs={packs} brokenPacks={brokenPacks} slug={slug} onSelect={setPicked} />
      ) : null}
      {pack ? (
        <>
          <SessionSetupSection setup={setup} available={available} />
          <TimeScaleSection value={setup.timeScale} onChange={setup.setTimeScale} />
          <GameOptionsSection
            setup={setup}
            slideCount={pack.slideCount}
            slidesValid={slides !== null}
          />
          {sessionBody ? (
            <PlanPreviewSection num={5} body={sessionBody} disabled={startDisabled} />
          ) : null}
          <StartBar
            packTitle={pack.title}
            kind={setup.kind}
            duration={setup.duration}
            roundCount={setup.rounds.length}
            timeScale={setup.timeScale}
            busy={busy}
            disabled={startDisabled}
            onStart={() => void start()}
          />
        </>
      ) : null}
      {started ? <StartedBanner code={started.code} joinUrl={started.joinUrl} /> : null}
    </>
  )
}
