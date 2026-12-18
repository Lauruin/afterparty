import { useTranslation } from 'react-i18next'
import type { EditorAction } from './editor-state.ts'
import { SpriteIcon } from './SpriteIcon.tsx'
import { ToolButton } from './ToolButton.tsx'

/** Undo/redo, flip, shift arrows and clear for the current frame. */
export function ActionBar({
  canUndo,
  canRedo,
  dispatch,
}: {
  canUndo: boolean
  canRedo: boolean
  dispatch: (a: EditorAction) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="sp-actions" role="toolbar" aria-label={t('sprites.actions.title')}>
      <ToolButton
        label={`${t('sprites.actions.undo')} (Ctrl+Z)`}
        disabled={!canUndo}
        onClick={() => dispatch({ type: 'undo' })}
      >
        <SpriteIcon name="undo" />
      </ToolButton>
      <ToolButton
        label={`${t('sprites.actions.redo')} (Ctrl+Shift+Z)`}
        disabled={!canRedo}
        onClick={() => dispatch({ type: 'redo' })}
      >
        <SpriteIcon name="redo" />
      </ToolButton>
      <span className="sp-actions__gap" />
      <ToolButton label={t('sprites.actions.flip')} onClick={() => dispatch({ type: 'flip' })}>
        <SpriteIcon name="flip" />
      </ToolButton>
      <ToolButton
        label={t('sprites.actions.shiftLeft')}
        onClick={() => dispatch({ type: 'shift', dx: -1, dy: 0 })}
      >
        <SpriteIcon name="left" />
      </ToolButton>
      <ToolButton
        label={t('sprites.actions.shiftRight')}
        onClick={() => dispatch({ type: 'shift', dx: 1, dy: 0 })}
      >
        <SpriteIcon name="right" />
      </ToolButton>
      <ToolButton
        label={t('sprites.actions.shiftUp')}
        onClick={() => dispatch({ type: 'shift', dx: 0, dy: -1 })}
      >
        <SpriteIcon name="up" />
      </ToolButton>
      <ToolButton
        label={t('sprites.actions.shiftDown')}
        onClick={() => dispatch({ type: 'shift', dx: 0, dy: 1 })}
      >
        <SpriteIcon name="down" />
      </ToolButton>
      <span className="sp-actions__gap" />
      <ToolButton label={t('sprites.actions.clear')} onClick={() => dispatch({ type: 'clear' })}>
        <SpriteIcon name="trash" />
      </ToolButton>
    </div>
  )
}
