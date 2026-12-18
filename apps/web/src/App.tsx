import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router'
import { LanguageSwitch } from './components/LanguageSwitch.tsx'
import { JoinRoute } from './routes/JoinRoute.tsx'
import { PlaceholderRoute } from './routes/PlaceholderRoute.tsx'
import { ParamGuard } from './studio/ParamGuard.tsx'

// Host and Studio pull in heavy code (Phaser, director); phones only load the controller.
const HostRoute = lazy(() => import('./routes/HostRoute.tsx'))
const PlayRoute = lazy(() => import('./routes/PlayRoute.tsx'))
const StudioRoute = lazy(() => import('./routes/StudioRoute.tsx'))
const StudioCreateRoute = lazy(() => import('./routes/StudioCreateRoute.tsx'))
const StudioPlayRoute = lazy(() => import('./routes/StudioPlayRoute.tsx'))
const StudioOptionsRoute = lazy(() => import('./routes/StudioOptionsRoute.tsx'))
const LocalAiRoute = lazy(() => import('./routes/LocalAiRoute.tsx'))
const SpriteStudioRoute = lazy(() => import('./routes/SpriteStudioRoute.tsx'))
const DevThemeRoute = lazy(() => import('./routes/DevThemeRoute.tsx'))
const RemoteRoute = lazy(() => import('./routes/RemoteRoute.tsx'))

function LanguageCorner() {
  const { pathname } = useLocation()
  // Join, Studio, phone and host screens have their own header bar with the language switch.
  if (
    pathname === '/' ||
    pathname.startsWith('/host/') ||
    pathname.startsWith('/play/') ||
    pathname.startsWith('/studio') ||
    // The remote shows the switch in its own title row.
    pathname.startsWith('/remote/')
  )
    return null
  return (
    <div style={{ position: 'fixed', top: 4, right: 4, zIndex: 30, fontSize: 16 }}>
      <LanguageSwitch />
    </div>
  )
}

export function App() {
  const { t } = useTranslation()
  return (
    <BrowserRouter>
      <LanguageCorner />
      <Suspense fallback={<p>{t('common.loading')}</p>}>
        <Routes>
          <Route path="/" element={<JoinRoute />} />
          <Route path="/play/:code" element={<PlayRoute />} />
          <Route path="/host/:code" element={<HostRoute />} />
          <Route path="/remote/:code" element={<RemoteRoute />} />
          <Route path="/studio" element={<StudioRoute />} />
          <Route
            path="/studio/create/:how?"
            element={
              <ParamGuard
                param="how"
                allowed={['generate', 'import', 'review']}
                fallback="/studio/create/generate"
                required
              >
                <StudioCreateRoute />
              </ParamGuard>
            }
          />
          <Route
            path="/studio/play/:view?"
            element={
              <ParamGuard param="view" allowed={['history']} fallback="/studio/play">
                <StudioPlayRoute />
              </ParamGuard>
            }
          />
          <Route
            path="/studio/options/:category?"
            element={
              <ParamGuard
                param="category"
                allowed={['ai', 'voice', 'players']}
                fallback="/studio/options/ai"
                required
              >
                <StudioOptionsRoute />
              </ParamGuard>
            }
          />
          <Route path="/studio/local-ai" element={<LocalAiRoute />} />
          <Route path="/studio/sprites" element={<SpriteStudioRoute />} />
          <Route path="/dev/theme" element={<DevThemeRoute />} />
          <Route path="*" element={<PlaceholderRoute routeKey="notFound" />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
