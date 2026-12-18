import { DEFAULT_PALETTE } from '@afterparty/sprites'
import { useCallback, useState } from 'react'
import { normalizeHex, pushRecent } from './palette.ts'
import type { ShortcutAction } from './shortcuts.ts'
import { MAX_BRUSH, MIN_BRUSH, type Tool } from './tools.ts'

export type ToolSettings = {
  tool: Tool
  brush: number
  mirror: boolean
  grid: boolean
  onion: boolean
  filled: boolean
  /** Primary colour (left click) and secondary colour (right click), `#rrggbb`. */
  color: string
  color2: string
  recent: string[]
}

export type ToolSettingsApi = ToolSettings & {
  setTool: (tool: Tool) => void
  setBrush: (brush: number) => void
  toggle: (key: 'mirror' | 'grid' | 'onion' | 'filled') => void
  setColor: (hex: string, secondary?: boolean) => void
  swap: () => void
  /** Remember a colour that was just used (adds it to the recent list). */
  rememberColor: (hex: string) => void
  applyShortcut: (action: ShortcutAction) => void
}

const START_COLOR = DEFAULT_PALETTE[2] ?? '#000000'
const START_COLOR_2 = DEFAULT_PALETTE[DEFAULT_PALETTE.length - 1] ?? '#ffffff'

/** UI state of the editor that is not part of the pack: tool, brush, toggles and colours. */
export function useToolSettings(): ToolSettingsApi {
  const [s, setS] = useState<ToolSettings>({
    tool: 'pencil',
    brush: 1,
    mirror: false,
    grid: true,
    onion: true,
    filled: false,
    color: normalizeHex(START_COLOR),
    color2: normalizeHex(START_COLOR_2),
    recent: [],
  })
  const setTool = useCallback((tool: Tool) => setS((p) => ({ ...p, tool })), [])
  const setBrush = useCallback(
    (brush: number) =>
      setS((p) => ({ ...p, brush: Math.min(MAX_BRUSH, Math.max(MIN_BRUSH, brush)) })),
    [],
  )
  const toggle = useCallback(
    (key: 'mirror' | 'grid' | 'onion' | 'filled') => setS((p) => ({ ...p, [key]: !p[key] })),
    [],
  )
  const setColor = useCallback((hex: string, secondary = false) => {
    const h = normalizeHex(hex)
    setS((p) => (secondary ? { ...p, color2: h } : { ...p, color: h }))
  }, [])
  const swap = useCallback(() => setS((p) => ({ ...p, color: p.color2, color2: p.color })), [])
  const rememberColor = useCallback(
    (hex: string) =>
      setS((p) => {
        const recent = pushRecent(p.recent, hex, DEFAULT_PALETTE)
        return recent === p.recent ? p : { ...p, recent }
      }),
    [],
  )
  const applyShortcut = useCallback(
    (a: ShortcutAction) => {
      if (a.type === 'tool') setTool(a.tool)
      else if (a.type === 'swap') swap()
      else if (a.type === 'mirror') toggle('mirror')
      else if (a.type === 'brush')
        setS((p) => ({
          ...p,
          brush: Math.min(MAX_BRUSH, Math.max(MIN_BRUSH, p.brush + a.delta)),
        }))
    },
    [setTool, swap, toggle],
  )
  return { ...s, setTool, setBrush, toggle, setColor, swap, rememberColor, applyShortcut }
}
