import { teamColor } from '@afterparty/engine/teams'
import { colors, type PlayerSnap, SketchBox } from '@afterparty/theme'
import { useTranslation } from 'react-i18next'

/** Teams of a team round (T4.6): one card per team in its colour, with the members' names. */
export function TeamList({
  players,
  size = 'stage',
}: {
  players: PlayerSnap[]
  size?: 'stage' | 'phone'
}) {
  const { t } = useTranslation()
  const teams = new Map<string, string[]>()
  for (const p of players) if (p.team) teams.set(p.team, [...(teams.get(p.team) ?? []), p.name])
  if (teams.size === 0) return null
  const big = size === 'stage'
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: big ? 20 : 8, justifyContent: 'center' }}>
      {[...teams.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
        .map(([team, names]) => (
          <SketchBox
            key={team}
            seed={`team-${team}`}
            fill={teamColor(team)}
            fillStyle="hachure"
            style={{ padding: big ? '10px 20px' : '6px 10px', minWidth: big ? 220 : undefined }}
          >
            <div style={{ background: colors.paper, padding: '2px 8px' }}>
              <b style={{ fontSize: big ? 34 : 20 }}>{t('teams.name', { n: team.slice(1) })}</b>
              <div style={{ fontSize: big ? 28 : 16 }}>{names.join(', ')}</div>
            </div>
          </SketchBox>
        ))}
    </div>
  )
}
