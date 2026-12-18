import { type CSSProperties, type ReactNode, useId } from 'react'

export type FieldControlProps = { id: string; 'aria-describedby': string | undefined }

/**
 * A labelled form control with its hint underneath. The hint is tied to the control with
 * `aria-describedby`, so the accessible name stays the short label (it used to swallow the hint).
 */
export function Field({
  label,
  hint,
  error = false,
  style,
  children,
}: {
  label: string
  hint?: string
  /** The hint is an error message (red, announced with the control). */
  error?: boolean
  style?: CSSProperties
  children: (control: FieldControlProps) => ReactNode
}) {
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className="ap-field" style={style}>
      <label htmlFor={id} className="ap-field__label">
        {label}
      </label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint ? (
        <small id={hintId} className={error ? 'ap-hint ap-hint--error' : 'ap-hint'}>
          {hint}
        </small>
      ) : null}
    </div>
  )
}
