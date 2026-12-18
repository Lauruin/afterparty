import { MAX_NAME_CHARS } from '@afterparty/sprites'

/** Fit a generated pack name (e.g. "<name> copy") into the schema's limit (UTF-16 units). */
export function clampName(name: string): string {
  let out = name.trim().slice(0, MAX_NAME_CHARS)
  if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1) // do not leave half an emoji
  return out.trimEnd()
}
