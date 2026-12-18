import { SLUG_RE, slugFromFileName } from '@afterparty/pack-schema/slug'
import { colors, SketchButton } from '@afterparty/theme'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatMegabytes } from './generation.ts'

const ACCEPT =
  '.pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation'

/**
 * Upload form for a deck (PDF/PPTX): file picker, optional pack name, upload button, hints and
 * the upload error. `onUpload` should throw when the upload fails; the form shows the message.
 */
export function DeckUploadForm({
  maxBytes,
  onUpload,
  seed = 'gen',
}: {
  maxBytes: number
  onUpload: (file: File, slug: string) => Promise<void>
  seed?: string
}) {
  const { t } = useTranslation()
  const [file, setFile] = useState<File | null>(null)
  const [slug, setSlug] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const slugInvalid = slug !== '' && !SLUG_RE.test(slug)
  const tooBig = file !== null && file.size > maxBytes

  async function upload() {
    if (!file || slugInvalid || tooBig) return
    setUploading(true)
    setError(null)
    try {
      await onUpload(file, slug)
      setFile(null)
      setSlug('')
      if (fileInput.current) fileInput.current.value = ''
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setUploading(false)
    }
  }

  return (
    <>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div className="ap-field">
          <span className="ap-field__label">{t('studio.gen.file')}</span>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError(null)
            }}
          />
          <SketchButton seed={`${seed}-pick`} onClick={() => fileInput.current?.click()}>
            {file ? file.name : t('studio.gen.pickFile')}
          </SketchButton>
        </div>
        <label className="ap-field" style={{ flex: 1, minWidth: 220 }}>
          <span className="ap-field__label">{t('studio.gen.slug')}</span>
          <input
            type="text"
            value={slug}
            placeholder={file ? slugFromFileName(file.name) : 'my-talk'}
            aria-invalid={slugInvalid}
            onChange={(e) => setSlug(e.target.value.trim())}
            style={{ maxWidth: 360, borderColor: slugInvalid ? colors.wrong : colors.ink }}
          />
        </label>
        <SketchButton
          seed={`${seed}-upload`}
          fill={colors.correct}
          fillStyle="solid"
          disabled={!file || slugInvalid || tooBig || uploading}
          onClick={() => void upload()}
        >
          {uploading ? t('studio.gen.uploading') : `⬆ ${t('studio.gen.upload')}`}
        </SketchButton>
      </div>
      <small className={slugInvalid || tooBig ? 'ap-hint ap-hint--error' : 'ap-hint'}>
        {slugInvalid
          ? `⚠ ${t('studio.gen.slugInvalid')}`
          : tooBig
            ? `⚠ ${t('studio.gen.tooBig', { max: formatMegabytes(maxBytes) })}`
            : t('studio.gen.fileHint', { max: formatMegabytes(maxBytes) })}
      </small>
      {error ? (
        <p role="alert" className="ap-hint ap-hint--error">
          ⚠ {t('studio.gen.uploadError', { message: error })}
        </p>
      ) : null}
    </>
  )
}
