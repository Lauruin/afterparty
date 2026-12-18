import { colors } from '@afterparty/theme'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { ImportFlow } from '../studio/ImportFlow.tsx'
import { ItemReviewView } from '../studio/ItemReviewView.tsx'
import { NewPackCard, type RegenerateRequest } from '../studio/NewPackCard.tsx'
import { StudioLayout } from '../studio/StudioLayout.tsx'
import { usePacks } from '../studio/use-packs.ts'

/** Studio > Create: `/studio/create/generate` (from a deck with AI), `/import` and `/review` (items). */
export default function StudioCreateRoute() {
  const { how } = useParams()
  if (how === 'import') return <ImportPage />
  if (how === 'review') return <ReviewPage />
  if (how === 'generate') return <GeneratePage />
  return <Navigate to="/studio/create/generate" replace />
}

function GeneratePage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { packs, reload } = usePacks()
  const wanted = params.get('regenerate')
  const [nonce, setNonce] = useState(0)
  // One more request per navigation to ?regenerate=..., so repeating a click still counts.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `params` is the navigation signal
  useEffect(() => setNonce((n) => n + 1), [params])

  const pack = wanted ? packs?.find((p) => p.slug === wanted) : undefined
  const { slug, title, slideCount } = pack ?? {}
  const regenerate = useMemo<RegenerateRequest | null>(
    () =>
      slug !== undefined && title !== undefined
        ? { slug, title, pageCount: slideCount ?? 0, nonce }
        : null,
    [slug, title, slideCount, nonce],
  )

  return (
    <StudioLayout
      title={t('studio.menu.items.generate.label')}
      intro={t('studio.createPage.generateIntro')}
    >
      <Link
        to="/studio/options/ai"
        style={{
          color: colors.ink,
          fontSize: 20,
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: 48,
          width: 'fit-content',
        }}
      >
        {t('studio.createPage.modelLink')} →
      </Link>
      <NewPackCard
        num={1}
        regenerate={regenerate}
        onPackReady={reload}
        onUsePack={(slug) => navigate(`/studio/play?pack=${encodeURIComponent(slug)}`)}
      />
    </StudioLayout>
  )
}

function ImportPage() {
  const { t } = useTranslation()
  return (
    <StudioLayout
      title={t('studio.menu.items.import.label')}
      intro={t('studio.createPage.importIntro')}
    >
      <ImportFlow />
    </StudioLayout>
  )
}

function ReviewPage() {
  const { t } = useTranslation()
  return (
    <StudioLayout
      title={t('studio.menu.items.review.label')}
      intro={t('studio.createPage.reviewIntro')}
    >
      <ItemReviewView />
    </StudioLayout>
  )
}
