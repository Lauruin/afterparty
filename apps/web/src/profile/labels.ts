import type { Unlockable } from '@afterparty/theme/progress'

const COLOR_NAMES: Record<string, string> = {
  '#E69F00': 'orange',
  '#56B4E9': 'sky',
  '#009E73': 'green',
  '#CC79A7': 'pink',
  '#D55E00': 'red',
  '#0072B2': 'blue',
}

/** i18n key of a cosmetic's name (`cosmetics.accessory.<id>` / `cosmetics.color.<name>`). */
export function cosmeticLabelKey(item: Unlockable): string {
  return item.kind === 'color'
    ? `cosmetics.color.${COLOR_NAMES[item.id] ?? 'orange'}`
    : `cosmetics.accessory.${item.id}`
}
