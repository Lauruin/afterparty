import {
  clearPixels,
  MAX_FPS,
  MAX_FRAMES,
  MIN_FPS,
  mirrorX,
  type Rgba,
  SPRITE_ANIMATIONS,
  type SpriteAnimation,
  type SpriteSize,
  shiftPixels,
} from '@afterparty/sprites'
import { drawLine, drawRect, fillAt, type StrokeTool, sameBuffer, stamp } from './tools.ts'

/** Undo steps kept per frame. */
export const HISTORY_LIMIT = 50

/** One frame: pixel buffer (never mutated after creation, so identity means "unchanged"). */
export type Frame = { id: number; data: Uint8ClampedArray }

export type EditorDoc = {
  id: string
  name: string
  size: SpriteSize
  fps: number
  /** An empty array means the animation does not exist (only `idle` always has frames). */
  frames: Record<SpriteAnimation, Frame[]>
}

type History = { past: Uint8ClampedArray[]; future: Uint8ClampedArray[] }

export type Stroke = {
  tool: StrokeTool
  color: Rgba
  brush: number
  mirror: boolean
  filled: boolean
  start: readonly [number, number]
  last: readonly [number, number]
  /** Buffer before the stroke (shapes are redrawn from it on every move). */
  base: Uint8ClampedArray
}

export type EditorState = {
  doc: EditorDoc
  anim: SpriteAnimation
  index: number
  history: Record<number, History>
  stroke: Stroke | null
  nextId: number
}

export type EditorAction =
  | { type: 'load'; doc: EditorDoc }
  | { type: 'select-anim'; anim: SpriteAnimation }
  | { type: 'select-frame'; index: number }
  | {
      type: 'stroke-begin'
      tool: StrokeTool
      x: number
      y: number
      color: Rgba
      brush: number
      mirror: boolean
      filled: boolean
    }
  | { type: 'stroke-move'; x: number; y: number }
  | { type: 'stroke-end' }
  | { type: 'fill'; x: number; y: number; color: Rgba; mirror: boolean }
  | { type: 'shift'; dx: number; dy: number }
  | { type: 'flip' }
  | { type: 'clear' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'frame-add' }
  | { type: 'frame-duplicate' }
  | { type: 'frame-delete' }
  | { type: 'frame-move'; dir: -1 | 1 }
  | { type: 'anim-add'; anim: SpriteAnimation }
  | { type: 'anim-remove'; anim: SpriteAnimation }
  | { type: 'set-fps'; fps: number }
  | { type: 'set-name'; name: string }

export const blankBuffer = (size: number) => new Uint8ClampedArray(size * size * 4)

/** Wrap raw buffers into a doc, giving each frame a unique id. */
export function createDoc(
  meta: { id: string; name: string; size: SpriteSize; fps: number },
  buffers: Partial<Record<SpriteAnimation, Uint8ClampedArray[]>>,
): EditorDoc {
  let id = 1
  const frames = {} as Record<SpriteAnimation, Frame[]>
  for (const anim of SPRITE_ANIMATIONS) {
    frames[anim] = (buffers[anim] ?? []).slice(0, MAX_FRAMES).map((data) => ({ id: id++, data }))
  }
  if (frames.idle.length === 0) frames.idle = [{ id: id++, data: blankBuffer(meta.size) }]
  return { ...meta, frames }
}

export function initialState(doc: EditorDoc): EditorState {
  let max = 0
  for (const anim of SPRITE_ANIMATIONS) for (const f of doc.frames[anim]) max = Math.max(max, f.id)
  return { doc, anim: 'idle', index: 0, history: {}, stroke: null, nextId: max + 1 }
}

export const currentFrames = (s: EditorState): Frame[] => s.doc.frames[s.anim]
export const currentFrame = (s: EditorState): Frame | undefined => currentFrames(s)[s.index]

function withFrames(state: EditorState, anim: SpriteAnimation, frames: Frame[]): EditorDoc {
  return { ...state.doc, frames: { ...state.doc.frames, [anim]: frames } }
}

function replaceData(state: EditorState, data: Uint8ClampedArray): EditorState {
  const frames = currentFrames(state).map((f, i) => (i === state.index ? { ...f, data } : f))
  return { ...state, doc: withFrames(state, state.anim, frames) }
}

function pushHistory(state: EditorState, frameId: number, before: Uint8ClampedArray): EditorState {
  const h = state.history[frameId] ?? { past: [], future: [] }
  const past = [...h.past, before].slice(-HISTORY_LIMIT)
  return { ...state, history: { ...state.history, [frameId]: { past, future: [] } } }
}

/** Run `edit` on a copy of the current frame; keep the result (and an undo step) when it changed. */
function editCurrent(state: EditorState, edit: (data: Uint8ClampedArray) => void): EditorState {
  const frame = currentFrame(state)
  if (!frame) return state
  const data = new Uint8ClampedArray(frame.data)
  edit(data)
  if (sameBuffer(data, frame.data)) return state
  return replaceData(pushHistory(state, frame.id, frame.data), data)
}

function drawStroke(stroke: Stroke, data: Uint8ClampedArray, size: number, x: number, y: number) {
  const { tool, color, brush, mirror, filled, start, last } = stroke
  if (tool === 'line') drawLine(data, size, start[0], start[1], x, y, color, brush, mirror)
  else if (tool === 'rect')
    drawRect(data, size, start[0], start[1], x, y, color, brush, filled, mirror)
  else drawLine(data, size, last[0], last[1], x, y, color, brush, mirror)
}

function removeFrameHistory(history: Record<number, History>, ids: number[]) {
  const next = { ...history }
  for (const id of ids) delete next[id]
  return next
}

/** Actions that change which frame is current or edit pixels: ignored while a stroke is open. */
const BLOCKED_DURING_STROKE: ReadonlySet<EditorAction['type']> = new Set([
  'fill',
  'shift',
  'flip',
  'clear',
  'frame-add',
  'frame-duplicate',
  'frame-delete',
  'anim-add',
  'anim-remove',
])

export function reduce(state: EditorState, action: EditorAction): EditorState {
  const size = state.doc.size
  // A second finger can tap a button while the first one draws; the stroke owns the current frame.
  if (state.stroke && BLOCKED_DURING_STROKE.has(action.type)) return state
  switch (action.type) {
    case 'load':
      return initialState(action.doc)
    case 'select-anim':
      if (state.doc.frames[action.anim].length === 0 || state.stroke) return state
      return { ...state, anim: action.anim, index: 0 }
    case 'select-frame':
      if (action.index < 0 || action.index >= currentFrames(state).length || state.stroke)
        return state
      return { ...state, index: action.index }
    case 'stroke-begin': {
      const frame = currentFrame(state)
      if (!frame) return state
      const data = new Uint8ClampedArray(frame.data)
      const stroke: Stroke = {
        tool: action.tool,
        color: action.color,
        brush: action.brush,
        mirror: action.mirror,
        filled: action.filled,
        start: [action.x, action.y],
        last: [action.x, action.y],
        base: frame.data,
      }
      // The first dot of every tool; shapes show a single pixel until the pointer moves.
      stamp(data, size, action.x, action.y, action.color, action.brush, action.mirror)
      const next = pushHistory(state, frame.id, frame.data)
      return { ...replaceData(next, data), stroke }
    }
    case 'stroke-move': {
      const { stroke } = state
      const frame = currentFrame(state)
      if (!stroke || !frame) return state
      if (stroke.last[0] === action.x && stroke.last[1] === action.y) return state
      const shape = stroke.tool === 'line' || stroke.tool === 'rect'
      const data = new Uint8ClampedArray(shape ? stroke.base : frame.data)
      drawStroke(stroke, data, size, action.x, action.y)
      return { ...replaceData(state, data), stroke: { ...stroke, last: [action.x, action.y] } }
    }
    case 'stroke-end': {
      const { stroke } = state
      const frame = currentFrame(state)
      if (!stroke || !frame) return { ...state, stroke: null }
      let next: EditorState = { ...state, stroke: null }
      // A stroke that changed nothing (erasing empty space) leaves no undo step behind.
      if (sameBuffer(frame.data, stroke.base)) {
        const h = next.history[frame.id]
        if (h) {
          next = {
            ...next,
            history: { ...next.history, [frame.id]: { ...h, past: h.past.slice(0, -1) } },
          }
        }
        next = replaceData(next, stroke.base)
      }
      return next
    }
    case 'fill':
      return editCurrent(state, (d) =>
        fillAt(d, size, action.x, action.y, action.color, action.mirror),
      )
    case 'shift':
      return editCurrent(state, (d) => shiftPixels(d, size, size, action.dx, action.dy))
    case 'flip':
      return editCurrent(state, (d) => mirrorX(d, size, size))
    case 'clear':
      return editCurrent(state, (d) => clearPixels(d))
    case 'undo':
    case 'redo': {
      const frame = currentFrame(state)
      const h = frame ? state.history[frame.id] : undefined
      if (!frame || !h || state.stroke) return state
      const undo = action.type === 'undo'
      const from = undo ? h.past : h.future
      const target = from[from.length - 1]
      if (!target) return state
      const rest = from.slice(0, -1)
      const other = [...(undo ? h.future : h.past), frame.data]
      const entry: History = undo
        ? { past: rest, future: other }
        : { past: other.slice(-HISTORY_LIMIT), future: rest }
      return replaceData({ ...state, history: { ...state.history, [frame.id]: entry } }, target)
    }
    case 'frame-add': {
      const frames = currentFrames(state)
      if (frames.length >= MAX_FRAMES) return state
      const added: Frame = { id: state.nextId, data: blankBuffer(size) }
      const next = [...frames.slice(0, state.index + 1), added, ...frames.slice(state.index + 1)]
      return {
        ...state,
        doc: withFrames(state, state.anim, next),
        index: state.index + 1,
        nextId: state.nextId + 1,
      }
    }
    case 'frame-duplicate': {
      const frames = currentFrames(state)
      const frame = currentFrame(state)
      if (!frame || frames.length >= MAX_FRAMES) return state
      const added: Frame = { id: state.nextId, data: frame.data }
      const next = [...frames.slice(0, state.index + 1), added, ...frames.slice(state.index + 1)]
      return {
        ...state,
        doc: withFrames(state, state.anim, next),
        index: state.index + 1,
        nextId: state.nextId + 1,
      }
    }
    case 'frame-delete': {
      const frames = currentFrames(state)
      const frame = currentFrame(state)
      if (!frame || frames.length <= 1) return state
      const next = frames.filter((_, i) => i !== state.index)
      return {
        ...state,
        doc: withFrames(state, state.anim, next),
        index: Math.min(state.index, next.length - 1),
        history: removeFrameHistory(state.history, [frame.id]),
      }
    }
    case 'frame-move': {
      const frames = [...currentFrames(state)]
      const to = state.index + action.dir
      const frame = frames[state.index]
      const other = frames[to]
      if (!frame || !other || state.stroke) return state
      frames[state.index] = other
      frames[to] = frame
      return { ...state, doc: withFrames(state, state.anim, frames), index: to }
    }
    case 'anim-add': {
      if (state.doc.frames[action.anim].length > 0) return state
      // Start from the first idle frame: the body is already there, the user only changes the pose.
      const first = state.doc.frames.idle[0]
      const added: Frame = { id: state.nextId, data: first ? first.data : blankBuffer(size) }
      return {
        ...state,
        doc: withFrames(state, action.anim, [added]),
        anim: action.anim,
        index: 0,
        nextId: state.nextId + 1,
      }
    }
    case 'anim-remove': {
      if (action.anim === 'idle') return state
      const removed = state.doc.frames[action.anim].map((f) => f.id)
      const gone = state.anim === action.anim
      return {
        ...state,
        doc: withFrames(state, action.anim, []),
        anim: gone ? 'idle' : state.anim,
        index: gone ? 0 : state.index,
        history: removeFrameHistory(state.history, removed),
      }
    }
    case 'set-fps': {
      const fps = Math.min(MAX_FPS, Math.max(MIN_FPS, Math.round(action.fps)))
      return fps === state.doc.fps ? state : { ...state, doc: { ...state.doc, fps } }
    }
    case 'set-name':
      return action.name === state.doc.name
        ? state
        : { ...state, doc: { ...state.doc, name: action.name } }
  }
}

export const canUndo = (s: EditorState) => {
  const f = currentFrame(s)
  return !!f && (s.history[f.id]?.past.length ?? 0) > 0
}
export const canRedo = (s: EditorState) => {
  const f = currentFrame(s)
  return !!f && (s.history[f.id]?.future.length ?? 0) > 0
}
