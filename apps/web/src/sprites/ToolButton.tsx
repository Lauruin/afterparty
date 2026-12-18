import type { ReactNode } from 'react'

/** One square tool button (44 px, plain CSS so a rail of them stays cheap); `pressed` marks toggles and the active tool. */
export function ToolButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
}: {
  /** Accessible name and tooltip (include the shortcut here). */
  label: string
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="sp-tool"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
