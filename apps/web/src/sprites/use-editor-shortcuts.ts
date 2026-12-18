import { useEffect } from 'react'
import type { EditorAction } from './editor-state.ts'
import { resolveShortcut, type ShortcutAction } from './shortcuts.ts'

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) {
    // Sliders and colour pickers do not take text, so shortcuts keep working there.
    return !['range', 'color', 'checkbox', 'radio', 'button'].includes(target.type)
  }
  return false
}

/** Window-level keyboard shortcuts (B E G I L R X M [ ] and undo/redo); off while typing in a field. */
export function useEditorShortcuts(
  enabled: boolean,
  dispatch: (a: EditorAction) => void,
  apply: (a: ShortcutAction) => void,
): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.defaultPrevented) return
      const action = resolveShortcut(e)
      if (!action) return
      e.preventDefault()
      if (action.type === 'undo') dispatch({ type: 'undo' })
      else if (action.type === 'redo') dispatch({ type: 'redo' })
      else apply(action)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, dispatch, apply])
}
