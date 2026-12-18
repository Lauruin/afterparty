import { useTheme } from '../themes/active-theme.ts'
import { categoryStyle, type ModeCategory } from '../tokens.ts'
import { LineIcon } from './LineIcon.tsx'

/** Line icons on a 24 px grid for crisp themes (own drawings, no icon set). */
const ICONS: Record<ModeCategory | 'other', string> = {
  speed: 'M13 2 4 14h8l-1 8 9-12h-8z',
  slide:
    'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 17l6-6 5 5 3-3 4 4',
  social: 'M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  creative: 'M4 20l1.2-4.8L16 4.4l3.6 3.6L8.8 18.8zM13.6 6.8l3.6 3.6',
  coop: 'M9 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10zM15 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z',
  breather:
    'M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v3M12 3.5v3',
  other: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
}

/**
 * The symbol of a mode category: an emoji in the hand-drawn theme, a line icon in crisp themes
 * (T7.17: no emoji decoration). Always shown next to the category name; decorative for AT.
 */
export function CategorySymbol({ category, size = 32 }: { category?: string; size?: number }) {
  const theme = useTheme()
  if (theme.render === 'rough')
    return <span aria-hidden="true">{categoryStyle(category).symbol}</span>
  const d = ICONS[(category && category in ICONS ? category : 'other') as keyof typeof ICONS]
  return <LineIcon d={d} size={size} />
}
