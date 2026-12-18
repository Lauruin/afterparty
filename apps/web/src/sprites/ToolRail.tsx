import { useTranslation } from 'react-i18next'
import { SpriteIcon, type SpriteIconName } from './SpriteIcon.tsx'
import { TOOL_KEYS } from './shortcuts.ts'
import { ToolButton } from './ToolButton.tsx'
import { TOOLS, type Tool } from './tools.ts'
import type { ToolSettingsApi } from './use-tool-settings.ts'

const TOOL_ICON: Record<Tool, SpriteIconName> = {
  pencil: 'pencil',
  eraser: 'eraser',
  fill: 'bucket',
  picker: 'picker',
  line: 'line',
  rect: 'rect',
}

/** Drawing tools, brush size and the draw/view toggles, three buttons per row. */
export function ToolRail({ settings }: { settings: ToolSettingsApi }) {
  const { t } = useTranslation()
  const { tool, brush, mirror, grid, onion, filled } = settings
  return (
    <div className="sp-rail" role="toolbar" aria-label={t('sprites.tools.title')}>
      {TOOLS.map((id) => (
        <ToolButton
          key={id}
          label={`${t(`sprites.tools.${id}`)} (${TOOL_KEYS[id]})`}
          pressed={tool === id}
          onClick={() => settings.setTool(id)}
        >
          <SpriteIcon name={TOOL_ICON[id]} />
        </ToolButton>
      ))}
      {[1, 2, 3].map((n) => (
        <ToolButton
          key={n}
          label={`${t('sprites.tools.brush', { n })} ([ ])`}
          pressed={brush === n}
          onClick={() => settings.setBrush(n)}
        >
          <span className="sp-tool__num" style={{ fontSize: 14 + n * 3 }}>
            {n}
          </span>
        </ToolButton>
      ))}
      <ToolButton
        label={`${t('sprites.tools.mirror')} (M)`}
        pressed={mirror}
        onClick={() => settings.toggle('mirror')}
      >
        <SpriteIcon name="mirror" />
      </ToolButton>
      <ToolButton
        label={t('sprites.tools.grid')}
        pressed={grid}
        onClick={() => settings.toggle('grid')}
      >
        <SpriteIcon name="grid" />
      </ToolButton>
      <ToolButton
        label={t('sprites.tools.onion')}
        pressed={onion}
        onClick={() => settings.toggle('onion')}
      >
        <SpriteIcon name="onion" />
      </ToolButton>
      <ToolButton
        label={t('sprites.tools.rectFilled')}
        pressed={filled}
        onClick={() => settings.toggle('filled')}
      >
        <SpriteIcon name="rectFill" />
      </ToolButton>
    </div>
  )
}
