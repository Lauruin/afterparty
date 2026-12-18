import { type DrawnAvatar, isDrawnKind } from '@afterparty/theme'

/**
 * A player's drawn avatar (T5.5, T5.6): the SVG URL, versioned so a new drawing busts the cache,
 * and its kind. Null when the player has not drawn one.
 */
export function faceUrl(
  code: string,
  player: { id: string; drawn?: number; drawnKind?: string },
): DrawnAvatar | null {
  if (!player.drawn) return null
  const kind = isDrawnKind(player.drawnKind) ? player.drawnKind : 'face'
  return {
    url: `/api/rooms/${encodeURIComponent(code)}/faces/${encodeURIComponent(player.id)}.svg?v=${player.drawn}`,
    kind,
  }
}
