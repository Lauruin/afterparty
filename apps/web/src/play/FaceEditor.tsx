import { colors, type DrawnKind, maxPointsFor, SketchButton, SketchCanvas } from '@afterparty/theme'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DrawingGuide } from './DrawingGuide.tsx'

const KINDS: readonly DrawnKind[] = ['face', 'body']

/**
 * Lobby: draw your own avatar while waiting (T5.5, T5.6). Choose "just the face" or "the whole
 * character"; strokes stream to the server like sketch-it chunks; "Save" makes it yours everywhere.
 */
export function FaceEditor({
  send,
  hasFace,
  initialKind = 'face',
  onDone,
}: {
  send: (type: string, data?: unknown) => void
  hasFace: boolean
  initialKind?: DrawnKind
  onDone: () => void
}) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<DrawnKind>(initialKind)
  // The server keeps a draft per player; a fresh canvas must start from an empty one.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per editor opening
  useEffect(() => send('avatar:clear'), [])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
      <div style={{ fontSize: 22 }}>{t(`face.title_${kind}`)}</div>
      <fieldset
        style={{ display: 'flex', gap: 8, border: 'none', padding: 0, margin: 0 }}
        aria-label={t('face.kind')}
      >
        {KINDS.map((k) => (
          <SketchButton
            key={k}
            seed={`face-kind-${k}`}
            fill={kind === k ? colors.note : undefined}
            aria-pressed={kind === k}
            onClick={() => {
              if (k === kind) return
              // A different guide means a different drawing: start fresh on the server too.
              send('avatar:clear')
              setKind(k)
            }}
            style={{ flex: 1 }}
          >
            {t(`face.kind_${k}`)}
          </SketchButton>
        ))}
      </fieldset>
      <div className="ap-hint" style={{ fontSize: 17 }}>
        {t(`face.hint_${kind}`)}
      </div>
      <SketchCanvas
        key={kind}
        guide={<DrawingGuide kind={kind} />}
        maxPoints={maxPointsFor(kind)}
        onChunk={(chunk) => send('avatar:stroke', chunk)}
        onUndo={() => send('avatar:undo')}
        onClear={() => send('avatar:clear')}
        labels={{
          undo: t('face.undo'),
          clear: t('face.clear'),
          color: (i) => t(`face.color${i}`),
          width: (i) => t(`face.width${i}`),
        }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <SketchButton
          seed="face-save"
          fill={colors.correct}
          onClick={() => {
            send('avatar:save', { kind })
            onDone()
          }}
          style={{ flex: 2 }}
        >
          {t(`face.save_${kind}`)}
        </SketchButton>
        <SketchButton seed="face-cancel" onClick={onDone} style={{ flex: 1 }}>
          {t('face.cancel')}
        </SketchButton>
      </div>
      {hasFace ? (
        <SketchButton
          seed="face-remove"
          onClick={() => {
            send('avatar:remove')
            onDone()
          }}
        >
          {t('face.remove')}
        </SketchButton>
      ) : null}
    </div>
  )
}
