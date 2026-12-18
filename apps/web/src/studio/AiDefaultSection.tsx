import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { choiceHint, DEFAULT_CHOICES } from './default-choice.ts'
import { type EngineView, engineSubtitle, sortEngines } from './engines.ts'
import type { GenSettings } from './generation.ts'
import type { Readiness } from './local-ai.ts'
import { StudioSection } from './StudioSection.tsx'

const GRID = {
  border: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
  gap: 12,
} as const

const BUTTON = { width: '100%', textAlign: 'left', padding: '12px 16px', minHeight: 48 } as const

/** Section 3: which model the Generate form starts with, and whether it is ready. */
export function AiDefaultSection({
  settings,
  localReadiness,
  engines,
  onChange,
}: {
  settings: GenSettings
  localReadiness: Readiness | null
  /** Saved external engines (T7.14), `null` while they load. */
  engines: readonly EngineView[] | null
  onChange: (patch: Partial<GenSettings>) => void
}) {
  const { t } = useTranslation()
  const active = settings.choice
  const hint = choiceHint(
    settings,
    active,
    localReadiness,
    engines?.map((e) => e.id),
  )
  const saved = sortEngines(engines ?? [])
  const [builtIn, ...rest] = DEFAULT_CHOICES
  const choiceButton = (c: (typeof DEFAULT_CHOICES)[number]) => (
    <SketchButton
      key={c}
      seed={`default-${c}`}
      fill={active === c ? ANSWER_COLORS.square : undefined}
      aria-pressed={active === c}
      onClick={() => onChange({ choice: c })}
      style={BUTTON}
    >
      {active === c ? '✓ ' : ''}
      <b>{t(`studio.optionsAi.default.choice.${c}`)}</b>
    </SketchButton>
  )
  return (
    <StudioSection num={3} title={t('studio.optionsAi.default.title')} color={ANSWER_COLORS.square}>
      <p style={{ margin: 0 }}>{t('studio.optionsAi.default.intro')}</p>
      <fieldset aria-label={t('studio.optionsAi.default.title')} style={GRID}>
        {builtIn ? choiceButton(builtIn) : null}
        {saved.map((e) => {
          const on = active === 'engine' && settings.engineId === e.id
          return (
            <SketchButton
              key={e.id}
              seed={`default-engine-${e.id}`}
              fill={on ? ANSWER_COLORS.square : undefined}
              aria-pressed={on}
              onClick={() => onChange({ choice: 'engine', engineId: e.id })}
              style={BUTTON}
            >
              {on ? '✓ ' : ''}
              <b>{t('studio.optionsAi.default.engineChoice', { name: e.name })}</b>
              <br />
              <small style={{ fontSize: 17, overflowWrap: 'anywhere' }}>{engineSubtitle(e)}</small>
            </SketchButton>
          )
        })}
        {rest.map(choiceButton)}
      </fieldset>
      <p
        role="status"
        className={hint === 'ready' ? undefined : 'ap-hint ap-hint--error'}
        style={{ margin: 0 }}
      >
        {hint === 'ready' ? '✓' : '⚠'} {t(`studio.optionsAi.ready.${hint}`)}
      </p>
    </StudioSection>
  )
}
