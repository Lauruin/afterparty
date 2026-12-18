import { colors, SketchBox, SketchButton } from '@afterparty/theme'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

const MAX = 500

/** End-of-session feedback on the phone (D51): optional 1–5 rating plus free text. */
export function FeedbackForm({
  onSend,
}: {
  onSend: (data: { text: string; rating: number | null }) => void
}) {
  const { t } = useTranslation()
  const [rating, setRating] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  if (sent)
    return (
      <SketchBox seed="fb-sent" style={{ padding: 16, width: '100%', textAlign: 'center' }}>
        <div style={{ fontSize: 24 }}>{t('feedback.thanks')}</div>
        <button
          type="button"
          onClick={() => setSent(false)}
          style={{
            marginTop: 8,
            minHeight: 48,
            background: 'none',
            border: 'none',
            font: 'inherit',
            fontSize: 20,
            textDecoration: 'underline',
            cursor: 'pointer',
          }}
        >
          {t('feedback.edit')}
        </button>
      </SketchBox>
    )
  return (
    <SketchBox seed="fb" style={{ padding: 16, width: '100%' }}>
      <div style={{ fontSize: 24, marginBottom: 8 }}>{t('feedback.title')}</div>
      <fieldset
        aria-label={t('feedback.rating')}
        style={{ display: 'flex', gap: 6, border: 'none', margin: 0, padding: 0 }}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={rating === n}
            aria-label={t('feedback.stars', { count: n })}
            onClick={() => setRating(rating === n ? null : n)}
            style={{
              flex: 1,
              minHeight: 48,
              fontSize: 28,
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              color: rating !== null && n <= rating ? colors.highlight : colors.ghost,
            }}
          >
            ★
          </button>
        ))}
      </fieldset>
      <textarea
        value={text}
        maxLength={MAX}
        rows={3}
        placeholder={t('feedback.placeholder')}
        onChange={(e) => setText(e.target.value)}
        style={{
          width: '100%',
          boxSizing: 'border-box',
          font: 'inherit',
          fontSize: 20,
          padding: 8,
          margin: '8px 0',
          resize: 'vertical',
        }}
      />
      <SketchButton
        seed="fb-send"
        disabled={text.trim() === '' && rating === null}
        onClick={() => {
          onSend({ text: text.trim(), rating })
          setSent(true)
        }}
        style={{ width: '100%' }}
      >
        {t('feedback.send')}
      </SketchButton>
    </SketchBox>
  )
}
