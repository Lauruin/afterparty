import type { ReactNode } from 'react'

export type SpriteIconName =
  | 'pencil'
  | 'eraser'
  | 'bucket'
  | 'picker'
  | 'line'
  | 'rect'
  | 'rectFill'
  | 'mirror'
  | 'grid'
  | 'onion'
  | 'undo'
  | 'redo'
  | 'flip'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'trash'
  | 'copy'
  | 'plus'
  | 'play'
  | 'pause'
  | 'swap'

const SHAPES: Record<SpriteIconName, ReactNode> = {
  pencil: <path d="M4 20l1-5L16 4l4 4L9 19z M14 6l4 4" />,
  eraser: <path d="M4 16l9-9 6 6-5 5H8z M8 12l6 6 M10 21h10" />,
  bucket: <path d="M5 11l7-7 7 7-7 7z M5 11h14 M20 14c1.4 2 2 3 2 4a2 2 0 0 1-4 0c0-1 .6-2 2-4z" />,
  picker: <path d="M16 3l5 5-3 3-5-5z M13 8L4 17v3h3l9-9" />,
  line: (
    <>
      <path d="M6 18L18 6" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
    </>
  ),
  rect: <rect x="4" y="6" width="16" height="12" />,
  rectFill: <rect x="4" y="6" width="16" height="12" fill="currentColor" fillOpacity="0.45" />,
  mirror: <path d="M12 3v18 M9 7l-6 5 6 5z M15 7l6 5-6 5z" />,
  grid: <path d="M4 4h16v16H4z M4 9.3h16 M4 14.7h16 M9.3 4v16 M14.7 4v16" />,
  onion: (
    <>
      <rect x="3" y="4" width="12" height="12" strokeDasharray="3 2" />
      <rect x="9" y="8" width="12" height="12" />
    </>
  ),
  undo: <path d="M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3" />,
  flip: <path d="M4 9h16 M16 5l4 4-4 4 M20 15H4 M8 11l-4 4 4 4" />,
  left: <path d="M19 12H5 M11 6l-6 6 6 6" />,
  right: <path d="M5 12h14 M13 6l6 6-6 6" />,
  up: <path d="M12 19V5 M6 11l6-6 6 6" />,
  down: <path d="M12 5v14 M6 13l6 6 6-6" />,
  trash: <path d="M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6" />,
  copy: <path d="M9 9h11v11H9z M4 15V4h11" />,
  plus: <path d="M12 5v14 M5 12h14" />,
  play: <path d="M7 4l13 8-13 8z" fill="currentColor" />,
  pause: <path d="M6 5h4v14H6z M14 5h4v14h-4z" fill="currentColor" />,
  swap: <path d="M8 4L4 8l4 4 M4 8h13 M16 20l4-4-4-4 M20 16H7" />,
}

/** Small stroke icon (24 x 24 grid) in the current text colour. */
export function SpriteIcon({ name, size = 22 }: { name: SpriteIconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  )
}
