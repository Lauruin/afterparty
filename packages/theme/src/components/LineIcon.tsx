/**
 * A line icon on a 24 px grid for crisp themes (own drawings, no icon set): one path, stroked in
 * the current text colour. Decorative: the text next to it carries the meaning.
 */
export function LineIcon({ d, size = 32 }: { d: string; size?: number | string }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'inline-block', verticalAlign: '-0.15em', flex: 'none' }}
    >
      <path d={d} />
    </svg>
  )
}
