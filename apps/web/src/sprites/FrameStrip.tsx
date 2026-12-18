import { MAX_FRAMES } from '@afterparty/sprites'
import { useTranslation } from 'react-i18next'
import type { EditorAction, Frame } from './editor-state.ts'
import { PixelView } from './PixelView.tsx'
import { SpriteIcon } from './SpriteIcon.tsx'
import { ToolButton } from './ToolButton.tsx'

/** Frame thumbnails of the current animation plus add / duplicate / delete / reorder. */
export function FrameStrip({
  frames,
  size,
  index,
  dispatch,
}: {
  frames: Frame[]
  size: number
  index: number
  dispatch: (a: EditorAction) => void
}) {
  const { t } = useTranslation()
  const full = frames.length >= MAX_FRAMES
  const scale = Math.max(1, Math.floor(64 / size))
  return (
    <div className="sp-frames">
      <ol className="sp-frames__list" aria-label={t('sprites.frames.title')}>
        {frames.map((f, i) => (
          <li key={f.id}>
            <button
              type="button"
              className="sp-frame"
              aria-pressed={i === index}
              aria-label={t('sprites.frames.frame', { n: i + 1 })}
              title={t('sprites.frames.frame', { n: i + 1 })}
              onClick={() => dispatch({ type: 'select-frame', index: i })}
            >
              <PixelView data={f.data} size={size} scale={scale} background="checker" />
              <span className="sp-frame__n">{i + 1}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="sp-frames__buttons" role="toolbar" aria-label={t('sprites.frames.title')}>
        <ToolButton
          label={full ? t('sprites.frames.full', { max: MAX_FRAMES }) : t('sprites.frames.add')}
          disabled={full}
          onClick={() => dispatch({ type: 'frame-add' })}
        >
          <SpriteIcon name="plus" />
        </ToolButton>
        <ToolButton
          label={t('sprites.frames.duplicate')}
          disabled={full}
          onClick={() => dispatch({ type: 'frame-duplicate' })}
        >
          <SpriteIcon name="copy" />
        </ToolButton>
        <ToolButton
          label={t('sprites.frames.moveLeft')}
          disabled={index === 0}
          onClick={() => dispatch({ type: 'frame-move', dir: -1 })}
        >
          <SpriteIcon name="left" />
        </ToolButton>
        <ToolButton
          label={t('sprites.frames.moveRight')}
          disabled={index >= frames.length - 1}
          onClick={() => dispatch({ type: 'frame-move', dir: 1 })}
        >
          <SpriteIcon name="right" />
        </ToolButton>
        <ToolButton
          label={t('sprites.frames.delete')}
          disabled={frames.length <= 1}
          onClick={() => dispatch({ type: 'frame-delete' })}
        >
          <SpriteIcon name="trash" />
        </ToolButton>
      </div>
    </div>
  )
}
