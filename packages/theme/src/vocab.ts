/** Fixed product vocabulary shared by every theme (no colours here: see themes/). */

/** Mode categories (engine `ModeMeta.category`). */
export const MODE_CATEGORIES = ['speed', 'slide', 'social', 'creative', 'coop', 'breather'] as const
export type ModeCategory = (typeof MODE_CATEGORIES)[number]

/** Answer slots: colour + shape (never colour alone). Index = option index. */
export const ANSWER_SHAPES = ['circle', 'triangle', 'square', 'star'] as const
export type AnswerShapeName = (typeof ANSWER_SHAPES)[number]

export function answerShape(index: number): AnswerShapeName {
  return ANSWER_SHAPES[((index % 4) + 4) % 4] as AnswerShapeName
}
