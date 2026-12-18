import { colors } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'
import { groupIssues, type Issue } from './import.ts'

/** Issues grouped by file, capped (the rest is a "+N more" line). Messages are plain text. */
export function ImportIssueList({ issues, mark }: { issues: Issue[]; mark: string }) {
  const { t } = useTranslation()
  const { groups, hidden } = groupIssues(issues)
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {groups.map((g) => (
        <div key={g.file ?? '-'}>
          <b>{g.file ?? t('studio.import.generalIssues')}</b>
          <ul style={{ margin: '4px 0 0', paddingLeft: 24, display: 'grid', gap: 4 }}>
            {g.issues.map((i, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a static list; issues have no id
              <li key={n}>
                <span aria-hidden="true">{mark} </span>
                {i.itemId ? <code>{i.itemId}</code> : null} {i.message}{' '}
                <span style={{ color: colors.muted, fontSize: 15 }}>({i.code})</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {hidden > 0 ? (
        <p className="ap-hint">{t('studio.import.moreIssues', { count: hidden })}</p>
      ) : null}
    </div>
  )
}
