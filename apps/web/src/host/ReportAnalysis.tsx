import { SketchBox } from '@afterparty/theme'
import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { ReportFollowUps } from './ReportFollowUps.tsx'
import { ReportFooling } from './ReportFooling.tsx'
import { ReportHeatmap } from './ReportHeatmap.tsx'
import { ReportMisconceptions } from './ReportMisconceptions.tsx'
import { ANALYSIS_SECTIONS, type ReportSectionId } from './report-sections.ts'
import type { SessionReport } from './report-text.ts'

/** One view per section id; the type makes a new section in report-sections.ts need its view. */
const VIEWS: Record<ReportSectionId, ComponentType<{ report: SessionReport }>> = {
  misconceptions: ReportMisconceptions,
  fooling: ReportFooling,
  heatmap: ReportHeatmap,
  followUps: ReportFollowUps,
}

/** The data-driven part of the report: every non-empty analysis section as a card. */
export function ReportAnalysis({ report }: { report: SessionReport }) {
  const { t } = useTranslation()
  return (
    <>
      {ANALYSIS_SECTIONS.filter((s) => !s.isEmpty(report)).map((s) => {
        const View = VIEWS[s.id]
        return (
          <SketchBox key={s.id} seed={`rep-${s.id}`} style={{ padding: 20, marginTop: 24 }}>
            <h2 style={{ marginTop: 0 }}>{t(s.titleKey)}</h2>
            <View report={report} />
          </SketchBox>
        )
      })}
    </>
  )
}
