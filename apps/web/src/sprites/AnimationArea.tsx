import { MAX_FPS, MIN_FPS, SPRITE_ANIMATIONS, type SpriteAnimation } from '@afterparty/sprites'
import { useTranslation } from 'react-i18next'
import { currentFrames, type EditorAction, type EditorState } from './editor-state.ts'
import { FrameStrip } from './FrameStrip.tsx'

/** Animation tabs (idle required, others optional), the fps slider, a usage hint and the frame strip. */
export function AnimationArea({
  state,
  dispatch,
}: {
  state: EditorState
  dispatch: (a: EditorAction) => void
}) {
  const { t } = useTranslation()
  const { doc, anim, index } = state
  return (
    <section className="sp-panel sp-anim" aria-label={t('sprites.anim.title')}>
      <div className="sp-anim__head">
        <div className="sp-tabs" role="tablist" aria-label={t('sprites.anim.title')}>
          {SPRITE_ANIMATIONS.map((a: SpriteAnimation) => {
            const exists = doc.frames[a].length > 0
            return (
              <button
                key={a}
                type="button"
                role="tab"
                className={`sp-tab${exists ? '' : ' sp-tab--missing'}`}
                aria-selected={anim === a}
                title={
                  exists
                    ? t(`sprites.anim.${a}`)
                    : t('sprites.anim.add', { name: t(`sprites.anim.${a}`) })
                }
                onClick={() =>
                  exists
                    ? dispatch({ type: 'select-anim', anim: a })
                    : dispatch({ type: 'anim-add', anim: a })
                }
              >
                {exists ? '' : '+ '}
                {t(`sprites.anim.${a}`)}
              </button>
            )
          })}
        </div>
        <label className="sp-fps">
          <span>{t('sprites.fps', { fps: doc.fps })}</span>
          <input
            type="range"
            min={MIN_FPS}
            max={MAX_FPS}
            step={1}
            value={doc.fps}
            aria-label={t('sprites.fpsLabel')}
            onChange={(e) => dispatch({ type: 'set-fps', fps: Number(e.target.value) })}
          />
        </label>
      </div>
      <p className="ap-hint sp-anim__hint">
        {t(`sprites.anim.${anim}Hint`)}
        {anim === 'idle' ? (
          ` ${t('sprites.anim.required')}`
        ) : (
          <>
            {' '}
            <button
              type="button"
              className="sp-link"
              onClick={() => dispatch({ type: 'anim-remove', anim })}
            >
              {t('sprites.anim.remove')}
            </button>
          </>
        )}
      </p>
      <FrameStrip frames={currentFrames(state)} size={doc.size} index={index} dispatch={dispatch} />
    </section>
  )
}
