import type { ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'

/** Renders the page only for a known route param; an unknown value redirects to the default. */
export function ParamGuard({
  param,
  allowed,
  fallback,
  required = false,
  children,
}: {
  param: string
  allowed: readonly string[]
  fallback: string
  /** A missing value redirects too (the category has no page of its own). */
  required?: boolean
  children: ReactNode
}) {
  const value = useParams()[param]
  if ((value === undefined && required) || (value !== undefined && !allowed.includes(value)))
    return <Navigate to={fallback} replace />
  return children
}
