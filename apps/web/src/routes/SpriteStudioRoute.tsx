import type { SpriteSize } from '@afterparty/sprites'
import { colors, SketchBox, SketchButton, TopBar, Wordmark } from '@afterparty/theme'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { ActionBar } from '../sprites/ActionBar.tsx'
import { AnimationArea } from '../sprites/AnimationArea.tsx'
import { canRedo, canUndo, currentFrame, currentFrames } from '../sprites/editor-state.ts'
import { NameDialog } from '../sprites/NameDialog.tsx'
import { PackList } from '../sprites/PackList.tsx'
import { PalettePanel } from '../sprites/PalettePanel.tsx'
import { PixelCanvas } from '../sprites/PixelCanvas.tsx'
import { PreviewPanel } from '../sprites/PreviewPanel.tsx'
import { hexToRgba } from '../sprites/palette.ts'
import { SaveStatus } from '../sprites/SaveStatus.tsx'
import { ToolRail } from '../sprites/ToolRail.tsx'
import { compositeOver, isStrokeTool, TRANSPARENT, withAlpha } from '../sprites/tools.ts'
import { useEditorShortcuts } from '../sprites/use-editor-shortcuts.ts'
import { usePackEditor } from '../sprites/use-pack-editor.ts'
import { useSpriteLibrary } from '../sprites/use-sprite-library.ts'
import { useToolSettings } from '../sprites/use-tool-settings.ts'
import '../sprites/sprite-editor.css'

const LAST_KEY = 'afterparty.sprites.last'
const ONION_ALPHA = 0.35

function readLast(): string | null {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}

/** Studio "Sprites" page: draw character sprite packs that can be chosen per session. */
export default function SpriteStudioRoute() {
  const { t } = useTranslation()
  const forbidden = t('studio.forbidden')
  const library = useSpriteLibrary(forbidden)
  const { sprites, upsert } = library
  const [selectedId, setSelectedId] = useState<string | null>(readLast)
  const [dialog, setDialog] = useState<'new' | 'rename' | null>(null)
  const tools = useToolSettings()
  const editor = usePackEditor(selectedId, { forbidden, onSaved: upsert })
  const { state, dispatch } = editor

  // Keep the selection valid (fall back to the first pack) and remember it.
  useEffect(() => {
    if (!sprites) return
    if (selectedId && sprites.some((s) => s.id === selectedId)) return
    setSelectedId(sprites[0]?.id ?? null)
  }, [sprites, selectedId])
  useEffect(() => {
    try {
      if (selectedId) localStorage.setItem(LAST_KEY, selectedId)
    } catch {
      // storage unavailable: the choice is just not remembered
    }
  }, [selectedId])

  useEditorShortcuts(state !== null && dialog === null, dispatch, tools.applyShortcut)

  const frame = state ? currentFrame(state) : undefined
  const prevFrame = state && state.index > 0 ? currentFrames(state)[state.index - 1] : undefined
  const shown = useMemo(() => {
    if (!frame) return undefined
    if (!tools.onion || !prevFrame) return frame.data
    return compositeOver(frame.data, withAlpha(prevFrame.data, ONION_ALPHA))
  }, [frame, prevFrame, tools.onion])

  const pick = (x: number, y: number) => {
    if (!state || !frame) return
    const i = (y * state.doc.size + x) * 4
    const d = frame.data
    if ((d[i + 3] ?? 0) === 0) return tools.setTool('eraser')
    const hex = `#${[0, 1, 2].map((k) => (d[i + k] ?? 0).toString(16).padStart(2, '0')).join('')}`
    tools.setColor(hex)
    tools.setTool('pencil')
  }

  const begin = (x: number, y: number, secondary: boolean) => {
    if (!state) return
    const { tool } = tools
    if (tool === 'picker') return pick(x, y)
    const hex = secondary ? tools.color2 : tools.color
    const color = tool === 'eraser' ? TRANSPARENT : hexToRgba(hex)
    if (tool !== 'eraser') tools.rememberColor(hex)
    if (tool === 'fill') dispatch({ type: 'fill', x, y, color, mirror: tools.mirror })
    else if (isStrokeTool(tool))
      dispatch({
        type: 'stroke-begin',
        tool,
        x,
        y,
        color,
        brush: tools.brush,
        mirror: tools.mirror,
        filled: tools.filled,
      })
  }
  const move = (x: number, y: number) => {
    if (tools.tool === 'picker') pick(x, y)
    else dispatch({ type: 'stroke-move', x, y })
  }

  const selected = sprites?.find((s) => s.id === selectedId) ?? null
  const banner = library.error ?? editor.error ?? editor.saveError

  async function submitDialog(name: string, size: SpriteSize) {
    if (dialog === 'new') {
      const id = await library.create(name, size)
      if (id) setSelectedId(id)
    } else if (dialog === 'rename') {
      dispatch({ type: 'set-name', name })
    }
    setDialog(null)
  }

  async function duplicate() {
    if (!selected) return
    await editor.flush() // the copy is made from the server's version
    const id = await library.duplicate(selected.id, t('sprites.copyName', { name: selected.name }))
    if (id) setSelectedId(id)
  }

  async function remove() {
    if (!selected) return
    await editor.cancelSaves()
    const gone = await library.remove(selected.id)
    // The delete failed: the pack stays selected, so its autosaver must come back.
    if (!gone) editor.resumeSaves()
  }

  return (
    <div className="sp-page">
      <TopBar
        left={
          <>
            <Link to="/studio" className="sp-back">
              ← {t('sprites.back')}
            </Link>
            <Wordmark name={t('common.appName')} suffix={t('sprites.title')} size={28} />
          </>
        }
        right={
          <>
            <SaveStatus status={editor.status} onRetry={editor.retry} />
            <LanguageSwitch />
          </>
        }
      />
      <div className="sp-body">
        <aside className="sp-col sp-col--left">
          <PackList
            sprites={sprites}
            selectedId={selectedId}
            busy={library.busy}
            onSelect={setSelectedId}
            onNew={() => setDialog('new')}
            onRename={() => setDialog('rename')}
            onDuplicate={() => void duplicate()}
            onDelete={() => void remove()}
          />
          <PalettePanel settings={tools} />
        </aside>
        <main className="sp-col sp-col--centre">
          {banner ? (
            <SketchBox
              seed="sp-err"
              fill={colors.wrong}
              style={{ padding: 8, background: colors.card }}
            >
              <span role="alert" style={{ background: colors.card }}>
                ⚠ {banner}
              </span>
            </SketchBox>
          ) : null}
          {editor.draft ? (
            <SketchBox seed="sp-draft" fill={colors.note} fillStyle="solid" style={{ padding: 10 }}>
              <div className="sp-draft">
                <span>{t('sprites.draft.found')}</span>
                <SketchButton
                  seed="sp-restore"
                  fill={colors.yellow}
                  fillStyle="solid"
                  onClick={() => void editor.restoreDraft()}
                >
                  {t('sprites.draft.restore')}
                </SketchButton>
                <SketchButton seed="sp-discard" onClick={editor.discardDraft}>
                  {t('sprites.draft.discard')}
                </SketchButton>
              </div>
            </SketchBox>
          ) : null}
          {state ? (
            <>
              <ActionBar canUndo={canUndo(state)} canRedo={canRedo(state)} dispatch={dispatch} />
              <div className="sp-work">
                <ToolRail settings={tools} />
                <PixelCanvas
                  data={shown}
                  size={state.doc.size}
                  grid={tools.grid}
                  label={t('sprites.canvas')}
                  onBegin={begin}
                  onMove={move}
                  onEnd={() => dispatch({ type: 'stroke-end' })}
                />
              </div>
              <AnimationArea state={state} dispatch={dispatch} />
            </>
          ) : (
            <p className="ap-hint sp-empty">
              {editor.loading || sprites === null ? t('common.loading') : t('sprites.noSelection')}
            </p>
          )}
        </main>
        <aside className="sp-col sp-col--right">
          {state ? (
            <PreviewPanel
              frames={currentFrames(state)}
              size={state.doc.size}
              fps={state.doc.fps}
              selected={state.index}
            />
          ) : null}
        </aside>
      </div>
      {dialog ? (
        <NameDialog
          mode={dialog}
          initialName={
            dialog === 'rename' ? (state?.doc.name ?? '') : t('sprites.dialog.defaultName')
          }
          busy={library.busy}
          onSubmit={(name, size) => void submitDialog(name, size)}
          onCancel={() => setDialog(null)}
        />
      ) : null}
    </div>
  )
}
