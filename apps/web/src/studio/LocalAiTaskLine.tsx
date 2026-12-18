import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { ProgressBar } from '../play/ProgressBar.tsx'
import {
  formatBytes,
  showTaskDetail,
  type TaskView,
  taskErrorKey,
  taskFraction,
} from './local-ai.ts'

/** Progress of a download, or the outcome of the last one (model and llama-server cards). */
export function LocalAiTaskLine({ task }: { task: TaskView }) {
  const { t } = useTranslation()
  if (task.state === 'running') {
    return (
      <div role="status" style={{ display: 'grid', gap: 4 }}>
        <ProgressBar fraction={taskFraction(task)} />
        <span className="ap-hint">
          {t(`studio.localAi.task.${task.step ?? 'resolving'}`, {
            file: task.file ?? '',
            done: formatBytes(task.doneBytes),
            total: formatBytes(task.totalBytes),
          })}
        </span>
      </div>
    )
  }
  if (task.state === 'failed' && task.error) {
    return (
      <p role="alert" className="ap-hint ap-hint--error" style={{ margin: 0 }}>
        ⚠ <b>{t(taskErrorKey(task.error.code))}</b>
        {showTaskDetail(task.error.code) ? (
          <>
            {' '}
            <code style={{ fontSize: 15, color: colors.muted, overflowWrap: 'anywhere' }}>
              {task.error.message}
            </code>
          </>
        ) : null}
      </p>
    )
  }
  if (task.state === 'cancelled') {
    return (
      <p className="ap-hint" style={{ margin: 0 }}>
        {t('studio.localAi.task.cancelled')}
      </p>
    )
  }
  return null
}
