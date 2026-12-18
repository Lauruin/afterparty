import { controllerLoaders, hostLoaders } from '@afterparty/registry/web'
import type { ControllerProps, HostProps } from '@afterparty/theme'
import { type ComponentType, lazy, Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

// biome-ignore lint/suspicious/noExplicitAny: mode-specific view types
const hostCache = new Map<string, ComponentType<HostProps<any>>>()
// biome-ignore lint/suspicious/noExplicitAny: mode-specific view types
const controllerCache = new Map<string, ComponentType<ControllerProps<any, any>>>()

// biome-ignore lint/suspicious/noExplicitAny: mode-specific view types
export function ModeHost(props: HostProps<any>) {
  const { t } = useTranslation()
  const Comp = useMemo(() => {
    const loader = hostLoaders[props.modeId]
    if (!loader) return null
    let c = hostCache.get(props.modeId)
    if (!c) {
      c = lazy(loader)
      hostCache.set(props.modeId, c)
    }
    return c
  }, [props.modeId])
  if (!Comp) return <p style={{ fontSize: 40, padding: 80 }}>{t('host.modeMissing')}</p>
  return (
    <Suspense fallback={<p style={{ fontSize: 40, padding: 80 }}>{t('common.loading')}</p>}>
      <Comp {...props} />
    </Suspense>
  )
}

// biome-ignore lint/suspicious/noExplicitAny: mode-specific view types
export function ModeController(props: ControllerProps<any, any>) {
  const { t } = useTranslation()
  const Comp = useMemo(() => {
    const loader = controllerLoaders[props.modeId]
    if (!loader) return null
    let c = controllerCache.get(props.modeId)
    if (!c) {
      c = lazy(loader)
      controllerCache.set(props.modeId, c)
    }
    return c
  }, [props.modeId])
  if (!Comp) return <p>{t('host.modeMissing')}</p>
  return (
    <Suspense fallback={<p>{t('common.loading')}</p>}>
      <Comp {...props} />
    </Suspense>
  )
}
