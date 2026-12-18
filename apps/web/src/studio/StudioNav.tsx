import { ANSWER_COLORS, SketchButton } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { activeMenu, menuItemsOf, STUDIO_CATEGORIES, type StudioCategoryId } from './menu.ts'

const CATEGORY_COLOR: Record<StudioCategoryId, string> = {
  create: ANSWER_COLORS.circle,
  play: ANSWER_COLORS.triangle,
  options: ANSWER_COLORS.square,
}

const CATEGORY_ICON: Record<StudioCategoryId, string> = {
  create: '✦',
  play: '▶',
  options: '⚙',
}

const rowStyle = { display: 'flex', flexWrap: 'wrap', gap: 10 } as const

/** Persistent Studio navigation: Home, the 3 categories, then the pages of the active one. */
export function StudioNav() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const active = activeMenu(pathname)
  const subItems = active.category ? menuItemsOf(active.category) : []
  const home = active.category === null
  return (
    <nav aria-label={t('studio.nav.label')} style={{ display: 'grid', gap: 10 }}>
      <div style={rowStyle}>
        <SketchButton
          seed="nav-home"
          fill={home ? ANSWER_COLORS.star : undefined}
          fillStyle="solid"
          aria-current={home ? 'page' : undefined}
          onClick={() => navigate('/studio')}
        >
          <span aria-hidden="true">⌂ </span>
          {t('studio.nav.home')}
        </SketchButton>
        {STUDIO_CATEGORIES.map((c) => {
          const current = active.category === c
          const first = menuItemsOf(c)[0]
          return (
            <SketchButton
              key={c}
              seed={`nav-${c}`}
              fill={current ? CATEGORY_COLOR[c] : undefined}
              fillStyle="solid"
              aria-current={current ? 'page' : undefined}
              onClick={() => navigate(first ? first.to : '/studio')}
            >
              <span aria-hidden="true">{CATEGORY_ICON[c]} </span>
              {t(`studio.menu.categories.${c}.label`)}
            </SketchButton>
          )
        })}
      </div>
      {subItems.length > 0 ? (
        <div style={rowStyle}>
          {subItems.map((i) => {
            const current = active.item === i.id
            return (
              <SketchButton
                key={i.id}
                seed={`sub-${i.id}`}
                fill={current ? CATEGORY_COLOR[i.category] : undefined}
                fillStyle="solid"
                aria-current={current ? 'page' : undefined}
                onClick={() => navigate(i.to)}
                style={{ fontSize: 18 }}
              >
                <span aria-hidden="true">{i.icon} </span>
                {t(`studio.menu.items.${i.id}.label`)}
              </SketchButton>
            )
          })}
        </div>
      ) : null}
    </nav>
  )
}
