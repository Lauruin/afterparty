/**
 * The avatar palette and accessory list: one source for the stick figure drawing, the server
 * (which only accepts known values) and the phone's cosmetics picker. No React, no DOM.
 */

/** Okabe–Ito colours (docs/art-direction.md §3, colour-blind safe). */
export const AVATAR_COLORS = [
  '#E69F00',
  '#56B4E9',
  '#009E73',
  '#CC79A7',
  '#D55E00',
  '#0072B2',
] as const

/** Accessories drawn in `stickman/draw.ts`, as kebab-case ids (the last six came with T7.8). */
export const ACCESSORIES = [
  'cap',
  'beanie',
  'glasses',
  'bow',
  'headphones',
  'crown',
  'party-hat',
  'scarf',
  'mustache',
  'flower',
  'antenna',
  'bandana',
  'cat-ears',
  'eyepatch',
  'monocle',
  'top-hat',
  'halo',
  'star',
] as const

export type AvatarColor = (typeof AVATAR_COLORS)[number]
export type Accessory = (typeof ACCESSORIES)[number]
