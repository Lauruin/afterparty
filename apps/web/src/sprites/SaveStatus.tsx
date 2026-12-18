import { Chip, colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import type { SaveStatus as Status } from './autosaver.ts'

const COLOR: Record<Status, string> = {
  saved: colors.correct,
  saving: colors.yellow,
  pending: colors.yellow,
  error: colors.wrong,
}

/** Header chip: Saved / Saving… / Error – retrying, with a retry button after a failure. */
export function SaveStatus({ status, onRetry }: { status: Status; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <span className="sp-status" role="status" aria-live="polite">
      <Chip color={COLOR[status]}>{t(`sprites.status.${status}`)}</Chip>
      {status === 'error' ? (
        <button type="button" className="ap-icon-button" onClick={onRetry}>
          {t('sprites.retry')}
        </button>
      ) : null}
    </span>
  )
}
