import type { Tool } from './tools.ts'

export type ShortcutAction =
  | { type: 'tool'; tool: Tool }
  | { type: 'swap' }
  | { type: 'brush'; delta: 1 | -1 }
  | { type: 'mirror' }
  | { type: 'undo' }
  | { type: 'redo' }

export type KeyLike = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
}

/** Single-letter shortcuts; shown in the tool tooltips. */
export const TOOL_KEYS: Record<Tool, string> = {
  pencil: 'B',
  eraser: 'E',
  fill: 'G',
  picker: 'I',
  line: 'L',
  rect: 'R',
}

const KEY_TO_TOOL = new Map<string, Tool>(
  (Object.entries(TOOL_KEYS) as [Tool, string][]).map(([tool, key]) => [key.toLowerCase(), tool]),
)

/** Keyboard event -> editor action (or null when the key is not ours). */
export function resolveShortcut(e: KeyLike): ShortcutAction | null {
  const key = e.key.toLowerCase()
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z') return { type: e.shiftKey ? 'redo' : 'undo' }
    if (key === 'y') return { type: 'redo' }
    return null
  }
  if (e.altKey) return null
  if (key === 'x') return { type: 'swap' }
  if (key === 'm') return { type: 'mirror' }
  if (key === '[') return { type: 'brush', delta: -1 }
  if (key === ']') return { type: 'brush', delta: 1 }
  const tool = KEY_TO_TOOL.get(key)
  return tool ? { type: 'tool', tool } : null
}
