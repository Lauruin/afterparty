import { getPixel, MAX_FRAMES } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import {
  blankBuffer,
  canRedo,
  canUndo,
  createDoc,
  currentFrame,
  currentFrames,
  type EditorAction,
  type EditorState,
  HISTORY_LIMIT,
  initialState,
  reduce,
} from './editor-state.ts'
import { TRANSPARENT } from './tools.ts'

const S = 16
const RED = [200, 0, 0, 255] as const
const fresh = () =>
  initialState(createDoc({ id: 'hero', name: 'Hero', size: S, fps: 6 }, { idle: [blankBuffer(S)] }))
const run = (s: EditorState, ...actions: EditorAction[]) => actions.reduce(reduce, s)
const dot = (x: number, y: number): EditorAction[] => [
  {
    type: 'stroke-begin',
    tool: 'pencil',
    x,
    y,
    color: RED,
    brush: 1,
    mirror: false,
    filled: false,
  },
  { type: 'stroke-end' },
]
const pixel = (s: EditorState, x: number, y: number) =>
  getPixel(currentFrame(s)?.data ?? new Uint8ClampedArray(0), S, S, x, y)

describe('strokes and history', () => {
  it('draws a dot and undoes/redoes it', () => {
    let s = run(fresh(), ...dot(3, 4))
    expect(pixel(s, 3, 4)).toEqual([...RED])
    expect(canUndo(s)).toBe(true)
    s = run(s, { type: 'undo' })
    expect(pixel(s, 3, 4)?.[3]).toBe(0)
    expect(canRedo(s)).toBe(true)
    s = run(s, { type: 'redo' })
    expect(pixel(s, 3, 4)).toEqual([...RED])
  })

  it('a whole stroke is one undo step and connects points', () => {
    let s = run(
      fresh(),
      {
        type: 'stroke-begin',
        tool: 'pencil',
        x: 0,
        y: 0,
        color: RED,
        brush: 1,
        mirror: false,
        filled: false,
      },
      { type: 'stroke-move', x: 5, y: 0 },
      { type: 'stroke-move', x: 5, y: 5 },
      { type: 'stroke-end' },
    )
    expect(pixel(s, 3, 0)).toEqual([...RED])
    expect(pixel(s, 5, 4)).toEqual([...RED])
    s = run(s, { type: 'undo' })
    expect(pixel(s, 3, 0)?.[3]).toBe(0)
    expect(canUndo(s)).toBe(false)
  })

  it('a stroke that changes nothing leaves no undo step', () => {
    const s = run(
      fresh(),
      {
        type: 'stroke-begin',
        tool: 'eraser',
        x: 1,
        y: 1,
        color: TRANSPARENT,
        brush: 1,
        mirror: false,
        filled: false,
      },
      { type: 'stroke-end' },
    )
    expect(canUndo(s)).toBe(false)
  })

  it('line tool redraws from the base on every move', () => {
    const s = run(
      fresh(),
      {
        type: 'stroke-begin',
        tool: 'line',
        x: 0,
        y: 0,
        color: RED,
        brush: 1,
        mirror: false,
        filled: false,
      },
      { type: 'stroke-move', x: 10, y: 0 },
      { type: 'stroke-move', x: 0, y: 10 },
      { type: 'stroke-end' },
    )
    expect(pixel(s, 8, 0)?.[3]).toBe(0)
    expect(pixel(s, 0, 8)).toEqual([...RED])
  })

  it('rect tool can fill', () => {
    const s = run(
      fresh(),
      {
        type: 'stroke-begin',
        tool: 'rect',
        x: 2,
        y: 2,
        color: RED,
        brush: 1,
        mirror: false,
        filled: true,
      },
      { type: 'stroke-move', x: 4, y: 4 },
      { type: 'stroke-end' },
    )
    expect(pixel(s, 3, 3)).toEqual([...RED])
  })

  it('limits history to HISTORY_LIMIT steps', () => {
    let s = fresh()
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) s = run(s, ...dot(i % S, Math.floor(i / S)))
    let undone = 0
    while (canUndo(s)) {
      s = run(s, { type: 'undo' })
      undone++
    }
    expect(undone).toBe(HISTORY_LIMIT)
  })

  it('history is per frame', () => {
    let s = run(fresh(), ...dot(1, 1), { type: 'frame-add' })
    expect(canUndo(s)).toBe(false)
    s = run(s, ...dot(2, 2), { type: 'select-frame', index: 0 })
    expect(canUndo(s)).toBe(true)
    s = run(s, { type: 'undo' })
    expect(pixel(s, 1, 1)?.[3]).toBe(0)
    s = run(s, { type: 'select-frame', index: 1 })
    expect(pixel(s, 2, 2)).toEqual([...RED])
  })

  it('does not mutate earlier states', () => {
    const a = run(fresh(), ...dot(1, 1))
    const before = new Uint8ClampedArray(currentFrame(a)?.data ?? [])
    run(a, ...dot(2, 2), { type: 'clear' })
    expect([...(currentFrame(a)?.data ?? [])]).toEqual([...before])
  })
})

describe('whole-frame edits', () => {
  it('fill, shift, flip and clear each make an undo step', () => {
    let s = run(fresh(), { type: 'fill', x: 0, y: 0, color: RED, mirror: false })
    expect(pixel(s, 15, 15)).toEqual([...RED])
    s = run(s, { type: 'clear' })
    expect(pixel(s, 15, 15)?.[3]).toBe(0)
    s = run(s, ...dot(0, 0), { type: 'flip' })
    expect(pixel(s, 15, 0)).toEqual([...RED])
    s = run(s, { type: 'shift', dx: 0, dy: 3 })
    expect(pixel(s, 15, 3)).toEqual([...RED])
    s = run(s, { type: 'undo' }, { type: 'undo' })
    expect(pixel(s, 0, 0)).toEqual([...RED])
  })

  it('clearing an empty frame is not a step', () => {
    expect(canUndo(run(fresh(), { type: 'clear' }))).toBe(false)
  })
})

describe('frames and animations', () => {
  it('adds up to MAX_FRAMES, then stops', () => {
    let s = fresh()
    for (let i = 0; i < 10; i++) s = run(s, { type: 'frame-add' })
    expect(currentFrames(s)).toHaveLength(MAX_FRAMES)
    expect(new Set(currentFrames(s).map((f) => f.id)).size).toBe(MAX_FRAMES)
  })

  it('duplicates a frame next to the current one', () => {
    const s = run(fresh(), ...dot(1, 1), { type: 'frame-duplicate' })
    expect(s.index).toBe(1)
    expect(pixel(s, 1, 1)).toEqual([...RED])
  })

  it('moves frames and keeps the selection on the moved frame', () => {
    let s = run(fresh(), ...dot(1, 1), { type: 'frame-add' }, { type: 'frame-move', dir: -1 })
    expect(s.index).toBe(0)
    expect(pixel(s, 1, 1)?.[3]).toBe(0)
    s = run(s, { type: 'frame-move', dir: -1 })
    expect(s.index).toBe(0)
  })

  it('never deletes the last frame', () => {
    let s = run(fresh(), { type: 'frame-delete' })
    expect(currentFrames(s)).toHaveLength(1)
    s = run(s, { type: 'frame-add' }, { type: 'frame-delete' })
    expect(currentFrames(s)).toHaveLength(1)
    expect(s.index).toBe(0)
  })

  it('adds an animation from the first idle frame and removes it again', () => {
    let s = run(fresh(), ...dot(2, 2), { type: 'anim-add', anim: 'walk' })
    expect(s.anim).toBe('walk')
    expect(pixel(s, 2, 2)).toEqual([...RED])
    s = run(s, { type: 'anim-add', anim: 'walk' })
    expect(currentFrames(s)).toHaveLength(1)
    s = run(s, { type: 'anim-remove', anim: 'walk' })
    expect(s.anim).toBe('idle')
    expect(s.doc.frames.walk).toHaveLength(0)
    s = run(s, { type: 'anim-remove', anim: 'idle' })
    expect(s.doc.frames.idle).toHaveLength(1)
  })

  it('does not select a missing animation', () => {
    expect(run(fresh(), { type: 'select-anim', anim: 'fall' }).anim).toBe('idle')
  })

  it('clamps fps and keeps the doc identity when nothing changes', () => {
    const s = fresh()
    expect(run(s, { type: 'set-fps', fps: 99 }).doc.fps).toBe(12)
    expect(run(s, { type: 'set-fps', fps: 0 }).doc.fps).toBe(1)
    expect(run(s, { type: 'set-fps', fps: 6 }).doc).toBe(s.doc)
    expect(run(s, { type: 'select-frame', index: 0 }).doc).toBe(s.doc)
  })

  it('load resets history and selection', () => {
    const s = run(fresh(), ...dot(1, 1), { type: 'anim-add', anim: 'cheer' })
    const loaded = run(s, { type: 'load', doc: fresh().doc })
    expect(loaded.anim).toBe('idle')
    expect(canUndo(loaded)).toBe(false)
  })
})

describe('actions while a stroke is open', () => {
  const open = (): EditorState =>
    run(
      fresh(),
      {
        type: 'stroke-begin',
        tool: 'line',
        x: 1,
        y: 1,
        color: RED,
        brush: 1,
        mirror: false,
        filled: false,
      },
      { type: 'stroke-move', x: 5, y: 1 },
    )

  it('ignores frame, animation and whole-frame actions (second finger on a button)', () => {
    const base = open()
    const blocked: EditorAction[] = [
      { type: 'frame-add' },
      { type: 'frame-duplicate' },
      { type: 'frame-delete' },
      { type: 'anim-add', anim: 'walk' },
      { type: 'anim-remove', anim: 'walk' },
      { type: 'clear' },
      { type: 'flip' },
      { type: 'shift', dx: 1, dy: 0 },
    ]
    for (const action of blocked) expect(reduce(base, action)).toBe(base)
  })

  it('keeps drawing into the same frame after a blocked frame-add', () => {
    const s = run(
      open(),
      { type: 'frame-add' },
      { type: 'stroke-move', x: 8, y: 1 },
      { type: 'stroke-end' },
    )
    expect(currentFrames(s)).toHaveLength(1)
    expect(pixel(s, 8, 1)).toEqual([...RED])
    expect(pixel(s, 3, 1)).toEqual([...RED])
  })
})
