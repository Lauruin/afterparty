import { emptyPack, spritePackSchema } from '@afterparty/sprites'
import { describe, expect, it } from 'vitest'
import { docToPack, packToDoc } from './doc-convert.ts'
import { blankBuffer, createDoc, initialState, reduce } from './editor-state.ts'

describe('doc <-> pack', () => {
  it('a new pack round-trips through a doc and stays valid', () => {
    const pack = emptyPack('hero', 'Hero', 16)
    const doc = packToDoc(pack, { idle: [blankBuffer(16)] })
    const back = docToPack(doc)
    expect(spritePackSchema.safeParse(back).success).toBe(true)
    expect(back.animations.idle).toEqual(pack.animations.idle)
    expect(back.animations.walk).toBeUndefined()
  })

  it('writes only animations that exist and keeps order and metadata', () => {
    let s = initialState(
      createDoc({ id: 'a', name: 'A', size: 16, fps: 9 }, { idle: [blankBuffer(16)] }),
    )
    s = reduce(s, { type: 'anim-add', anim: 'cheer' })
    s = reduce(s, { type: 'frame-add' })
    const pack = docToPack(s.doc)
    expect(pack.animations.cheer).toHaveLength(2)
    expect(pack.animations.fall).toBeUndefined()
    expect(pack.fps).toBe(9)
    expect(spritePackSchema.safeParse(pack).success).toBe(true)
  })

  it('encodes painted pixels (not just blanks)', () => {
    const data = blankBuffer(16)
    data.set([255, 0, 0, 255], 0)
    const doc = createDoc({ id: 'a', name: 'A', size: 16, fps: 6 }, { idle: [data] })
    expect(docToPack(doc).animations.idle[0]).not.toBe(emptyPack('a', 'A', 16).animations.idle[0])
  })

  it('adds a blank idle frame when decoding found none', () => {
    const doc = packToDoc(emptyPack('a', 'A', 16), {})
    expect(doc.frames.idle).toHaveLength(1)
  })
})
