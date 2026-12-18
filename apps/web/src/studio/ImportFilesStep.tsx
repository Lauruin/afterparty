import { ANSWER_COLORS, Chip, colors, SketchButton } from '@afterparty/theme'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ImportResultView } from './ImportResultView.tsx'
import { type ImportProblem, type ImportResult, planImport } from './import.ts'
import { type ImportDeck, submitImport } from './import-api.ts'
import { StudioSection } from './StudioSection.tsx'

const SHOWN_IGNORED = 6

function problemKey(p: ImportProblem): string {
  return `studio.import.problem.${p.code}`
}

/** Import step 3: pick (or drop) what the agent wrote, check it against the deck, save it. */
export function ImportFilesStep({
  deck,
  onImported,
  onPlay,
}: {
  deck: ImportDeck | null
  /** The pack was saved: refresh the deck list. */
  onImported: () => void
  onPlay: (slug: string) => void
}) {
  const { t } = useTranslation()
  const [files, setFiles] = useState<File[]>([])
  const [dragging, setDragging] = useState(false)
  const [replace, setReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ slug: string; value: ImportResult } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const resultBox = useRef<HTMLDivElement>(null)

  // The verdict appears below the button; bring it into view (long page, small screens).
  useEffect(() => {
    if (result) resultBox.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [result])

  const plan = planImport(files)
  const needsReplace = deck?.hasPack === true
  const ready = deck !== null && plan.problem === null && (!needsReplace || replace) && !busy

  function pick(list: FileList | null) {
    setFiles(list ? [...list] : [])
    setResult(null)
    setError(null)
  }

  function drop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    if (deck) pick(e.dataTransfer.files)
  }

  async function send() {
    if (!deck || !ready) return
    setBusy(true)
    setError(null)
    try {
      const value = await submitImport(deck.slug, plan, needsReplace && replace)
      setResult({ slug: deck.slug, value })
      if (value.committed) onImported()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setFiles([])
    setResult(null)
    setError(null)
    setReplace(false)
    if (fileInput.current) fileInput.current.value = ''
    if (folderInput.current) folderInput.current.value = ''
  }

  return (
    <StudioSection num={3} title={t('studio.import.filesTitle')} color={ANSWER_COLORS.square}>
      <p style={{ margin: 0 }}>{t('studio.import.filesIntro')}</p>
      {!deck ? <p className="ap-hint">{t('studio.import.needDeck')}</p> : null}
      <input
        ref={fileInput}
        type="file"
        multiple
        accept=".json,.zip,application/json,application/zip"
        hidden
        onChange={(e) => pick(e.target.files)}
      />
      <input
        ref={(el) => {
          folderInput.current = el
          el?.setAttribute('webkitdirectory', '')
        }}
        type="file"
        hidden
        onChange={(e) => pick(e.target.files)}
      />
      <SketchButton
        seed="import-drop"
        size="big"
        disabled={!deck}
        fill={dragging ? ANSWER_COLORS.star : undefined}
        onClick={() => fileInput.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        style={{ width: '100%', minHeight: 110 }}
      >
        ⇧ {t('studio.import.dropZone')}
      </SketchButton>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <SketchButton
          seed="import-files"
          disabled={!deck}
          onClick={() => fileInput.current?.click()}
        >
          {t('studio.import.chooseFiles')}
        </SketchButton>
        <SketchButton
          seed="import-folder"
          disabled={!deck}
          onClick={() => folderInput.current?.click()}
        >
          {t('studio.import.chooseFolder')}
        </SketchButton>
      </div>
      <small className="ap-hint">{t('studio.import.filesHint')}</small>

      {files.length > 0 ? (
        <div style={{ display: 'grid', gap: 8 }}>
          <ul
            aria-label={t('studio.import.recognised')}
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              listStyle: 'none',
              margin: 0,
              padding: 0,
            }}
          >
            {plan.accepted.map((c) => (
              <li key={c.index}>
                <Chip color={ANSWER_COLORS.circle}>✓ {c.sendName}</Chip>
              </li>
            ))}
          </ul>
          {plan.ignored.length > 0 ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', opacity: 0.6 }}>
              <span className="ap-hint">{t('studio.import.ignored')}</span>
              {plan.ignored.slice(0, SHOWN_IGNORED).map((c) => (
                <Chip key={c.index}>– {c.file.name}</Chip>
              ))}
              {plan.ignored.length > SHOWN_IGNORED ? (
                <span className="ap-hint">
                  {t('studio.import.moreIgnored', { count: plan.ignored.length - SHOWN_IGNORED })}
                </span>
              ) : null}
            </div>
          ) : null}
          {plan.problem ? (
            <p role="alert" className="ap-hint ap-hint--error">
              ⚠ {t(problemKey(plan.problem), plan.problem)}
            </p>
          ) : null}
        </div>
      ) : null}

      {needsReplace && files.length > 0 ? (
        <label className="ap-check">
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          <span>{t('studio.import.replaceConfirm', { slug: deck?.slug })}</span>
        </label>
      ) : null}

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <SketchButton
          seed="import-go"
          size="big"
          fill={colors.correct}
          fillStyle="solid"
          disabled={!ready}
          onClick={() => void send()}
        >
          {busy ? t('studio.import.checking') : `⇩ ${t('studio.import.go')}`}
        </SketchButton>
      </div>
      {error ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ {t('studio.import.requestError', { message: error })}
        </p>
      ) : null}
      {result ? (
        <div ref={resultBox}>
          <ImportResultView
            slug={result.slug}
            result={result.value}
            onPlay={() => onPlay(result.slug)}
            onAgain={reset}
          />
        </div>
      ) : null}
    </StudioSection>
  )
}
