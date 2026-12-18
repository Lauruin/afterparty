import type { ItemType } from '@afterparty/pack-schema'
import type { ModeMeta } from '../types.ts'

/** A catalogue entry: ModeMeta plus whether the mode is implemented in the registry yet. */
export type CatalogueMode = ModeMeta & { implemented: boolean }

type Row = {
  id: string
  itemTypes: ItemType[]
  min: number
  best: [number, number]
  max: number
  teamsAbove?: number
  items: [number, number]
  spi: number
  category: ModeMeta['category']
  energy: ModeMeta['energy']
  milestone: ModeMeta['milestone']
  hostRenderer?: ModeMeta['hostRenderer']
  overhead?: number
  /** See ModeMeta.timeFactor; default 1.15 (every mode got a little more time after playtests). */
  time?: number
  implemented?: boolean
}

function mode(r: Row): CatalogueMode {
  return {
    id: r.id,
    titleKey: `mode.${r.id}.title`,
    rulesKey: `mode.${r.id}.rules`,
    itemTypes: r.itemTypes,
    minPlayers: r.min,
    maxPlayers: r.max,
    bestPlayers: r.best,
    ...(r.teamsAbove === undefined ? {} : { teamsAbove: r.teamsAbove }),
    minItems: r.items[0],
    maxItems: r.items[1],
    secondsPerItem: r.spi,
    overheadSeconds: r.overhead ?? 15,
    timeFactor: r.time ?? 1.15,
    category: r.category,
    energy: r.energy,
    hostRenderer: r.hostRenderer ?? 'dom',
    milestone: r.milestone,
    implemented: r.implemented ?? false,
  }
}

/**
 * All modes of docs/game-modes.md as plain data (`all-in` is a modifier, not a round mode).
 * Item-count ranges are not specified in the docs; they are director planning values (PLAN.md §12).
 * Flip `implemented` when a mode lands in the registry.
 */
export const MODE_CATALOGUE: readonly CatalogueMode[] = [
  mode({
    id: 'pop-quiz',
    itemTypes: ['mcq', 'truefalse', 'oddOneOut'],
    min: 1,
    best: [3, 60],
    max: 150,
    items: [4, 12],
    spi: 25,
    category: 'speed',
    energy: 2,
    milestone: 'M1',
    implemented: true,
  }),
  mode({
    id: 'fork-in-the-road',
    itemTypes: ['mcq', 'truefalse'],
    min: 2,
    best: [4, 60],
    max: 150,
    items: [5, 10],
    spi: 30,
    category: 'speed',
    energy: 3,
    milestone: 'M2',
    hostRenderer: 'phaser',
    implemented: true,
  }),
  mode({
    id: 'boss-battle',
    itemTypes: ['mcq', 'truefalse'],
    min: 1,
    best: [3, 60],
    max: 150,
    items: [6, 12],
    spi: 30,
    category: 'coop',
    energy: 3,
    milestone: 'M2',
    hostRenderer: 'phaser',
    implemented: true,
  }),
  mode({
    id: 'label-it',
    itemTypes: ['label'],
    min: 1,
    best: [2, 60],
    max: 150,
    items: [1, 3],
    spi: 45,
    category: 'slide',
    energy: 1,
    time: 1.6,
    milestone: 'M3',
    implemented: true,
  }),
  mode({
    id: 'put-in-order',
    itemTypes: ['ordering'],
    min: 1,
    best: [2, 60],
    max: 150,
    items: [1, 3],
    spi: 40,
    category: 'slide',
    energy: 1,
    time: 1.35,
    milestone: 'M3',
    implemented: true,
  }),
  mode({
    id: 'spot-the-mistake',
    itemTypes: ['spotError'],
    min: 1,
    best: [2, 60],
    max: 150,
    items: [1, 4],
    spi: 35,
    category: 'slide',
    energy: 2,
    time: 1.6,
    milestone: 'M3',
    implemented: true,
  }),
  mode({
    id: 'piece-together',
    itemTypes: ['puzzle'],
    min: 2,
    best: [3, 20],
    max: 20,
    teamsAbove: 20,
    items: [1, 2],
    spi: 90,
    category: 'breather',
    energy: 2,
    time: 1.3,
    milestone: 'M3',
    implemented: true,
  }),
  mode({
    id: 'fake-out',
    itemTypes: ['bluff'],
    min: 3,
    best: [4, 10],
    max: 10,
    teamsAbove: 10,
    items: [3, 6],
    spi: 90,
    category: 'social',
    energy: 2,
    milestone: 'M4',
    implemented: true,
  }),
  mode({
    id: 'confidently-wrong',
    itemTypes: ['misconception'],
    min: 3,
    best: [4, 10],
    max: 10,
    teamsAbove: 10,
    items: [3, 5],
    spi: 100,
    category: 'creative',
    energy: 2,
    milestone: 'M4',
    implemented: true,
  }),
  mode({
    id: 'dont-say-it',
    itemTypes: ['term'],
    min: 3,
    best: [4, 30],
    max: 150,
    items: [3, 8],
    spi: 60,
    category: 'social',
    energy: 3,
    milestone: 'M4',
    implemented: true,
  }),
  mode({
    id: 'sketch-it',
    itemTypes: ['term'],
    min: 3,
    best: [4, 12],
    max: 150,
    items: [3, 8],
    spi: 90,
    category: 'creative',
    energy: 3,
    milestone: 'M5',
    implemented: true,
  }),
  mode({
    id: 'match-up',
    itemTypes: ['matching'],
    min: 1,
    best: [2, 60],
    max: 150,
    items: [1, 3],
    spi: 40,
    category: 'speed',
    energy: 2,
    time: 1.3,
    milestone: 'M5',
    implemented: true,
  }),
  mode({
    id: 'where-do-you-stand',
    itemTypes: ['opinion'],
    min: 2,
    best: [5, 150],
    max: 150,
    items: [2, 4],
    spi: 40,
    category: 'breather',
    energy: 1,
    milestone: 'M5',
    implemented: true,
  }),
]

/** Ids of the modes flagged `implemented` in a list. */
export function implementedIds(
  modes: readonly { id: string; implemented?: boolean }[],
): Set<string> {
  return new Set(modes.filter((m) => m.implemented).map((m) => m.id))
}

/** ModeMeta of a catalogue mode (single source of truth for `modes/<id>/src/meta.ts`). */
export function catalogueMeta(id: string): ModeMeta {
  const m = MODE_CATALOGUE.find((c) => c.id === id)
  if (!m) throw new Error(`unknown mode ${id}`)
  const { implemented: _i, ...meta } = m
  return meta
}
