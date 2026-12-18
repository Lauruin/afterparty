import { useTheme } from '../themes/active-theme.ts'
import { LineIcon } from './LineIcon.tsx'

/** Host controls: the emoji of the hand-drawn theme and the line icon of crisp themes. */
const CONTROLS = {
  timer: { emoji: '⏱', d: 'M12 5a8 8 0 1 0 0 16 8 8 0 1 0 0-16zM12 13V9M10 2.5h4' },
  pause: { emoji: '⏸', d: 'M8 5v14M16 5v14' },
  play: { emoji: '▶', d: 'M7 4.5v15l12-7.5z' },
  next: { emoji: '⏭', d: 'M5 5l9 7-9 7zM18 5v14' },
  soundOn: {
    emoji: '🔊',
    d: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  },
  soundOff: { emoji: '🔇', d: 'M4 9h4l5-4v14l-5-4H4zM17 9.5l5 5M22 9.5l-5 5' },
  voiceOn: {
    emoji: '🗣',
    d: 'M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM2.5 20a6.5 6.5 0 0 1 13 0M18 8a4 4 0 0 1 0 6M20.5 5.5a7.5 7.5 0 0 1 0 11',
  },
  voiceOff: {
    emoji: '🤐',
    d: 'M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM2.5 20a6.5 6.5 0 0 1 13 0M17 8l5 5M22 8l-5 5',
  },
} as const

export type ControlIconName = keyof typeof CONTROLS

/**
 * Icon of a host control (pause, next, sound, voice, pace): an emoji in the hand-drawn theme, a
 * line icon in crisp themes (T7.17: no emoji next to line icons, no tofu without an emoji font).
 * Always next to a text label; decorative for AT.
 */
export function ControlIcon({ name, size = '1em' }: { name: ControlIconName; size?: string }) {
  const theme = useTheme()
  const icon = CONTROLS[name]
  if (theme.render === 'rough') return <span aria-hidden="true">{icon.emoji}</span>
  return <LineIcon d={icon.d} size={size} />
}
