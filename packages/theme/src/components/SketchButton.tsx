import { type ButtonHTMLAttributes, type ReactNode, useMemo, useRef } from 'react'
import { seedOf, sketch } from '../rough.ts'
import { readableOn, useTheme } from '../themes/active-theme.ts'
import { roughButtonColours } from './button-colours.ts'
import { crispSurface } from './crisp-surface.ts'
import { SketchSvg } from './SketchSvg.tsx'
import { useSize } from './use-size.ts'

export interface SketchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children?: ReactNode
  fill?: string
  /** Solid fill for primary actions; hachure for answer buttons. */
  fillStyle?: 'hachure' | 'solid'
  seed?: string
  size?: 'normal' | 'big'
  /** Paper background behind the label on hachured fills (default true). */
  labelBackground?: boolean
  /**
   * The player's current pick (D95): keeps its colour while disabled; soft glow in crisp themes
   * that have one.
   */
  glow?: boolean
}

/**
 * Hand-drawn button; in crisp themes a flat rounded button (hachure fill = tint with a border
 * in the colour, solid fill = filled with a readable label colour). Minimum tap target 48 px
 * (game-modes.md shared rules).
 */
export function SketchButton({
  children,
  fill,
  fillStyle = 'hachure',
  seed = 'btn',
  size = 'normal',
  style,
  className,
  disabled,
  labelBackground = true,
  glow = false,
  ...rest
}: SketchButtonProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const theme = useTheme()
  const crisp = theme.render === 'crisp'
  const { width, height } = useSize(ref)
  const paths = useMemo(() => {
    if (crisp || width < 4 || height < 4) return []
    const look = roughButtonColours(fill, Boolean(disabled), glow)
    return sketch(
      { kind: 'rect', x: 3, y: 3, w: width - 6, h: height - 6 },
      {
        seed: seedOf(seed),
        stroke: look.stroke,
        ...(look.fill ? { fill: look.fill, fillStyle, hachureGap: 7, fillWeight: 2.5 } : {}),
      },
    )
  }, [crisp, width, height, fill, fillStyle, seed, disabled, glow])
  // A glowing button keeps its colour while disabled: the locked pick on the phone.
  const crispStyle =
    crisp && fill && (!disabled || glow)
      ? {
          ...crispSurface({ fill, fillStyle, glow }),
          ...(fillStyle === 'solid' ? { color: readableOn(fill, theme) } : {}),
        }
      : undefined
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      className={['sk-button', size === 'big' ? 'sk-button--big' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      style={crispStyle ? { ...crispStyle, ...style } : style}
      {...rest}
    >
      <SketchSvg
        paths={paths}
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
      <span
        className="sk-button__label"
        style={
          !crisp && fill && fillStyle === 'hachure' && labelBackground
            ? { background: 'var(--paper)', padding: '0 6px' }
            : undefined
        }
      >
        {children}
      </span>
    </button>
  )
}
