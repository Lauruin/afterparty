import { describe, expect, it } from 'vitest'
import { detectDeckKind, safeSourceName, uploadQuerySchema, uploadSlug } from './upload.ts'

describe('upload helpers', () => {
  it('detects PDF and PPTX by their magic bytes only', () => {
    expect(detectDeckKind(Buffer.from('%PDF-1.7\n'))).toBe('pdf')
    expect(detectDeckKind(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe('pptx')
    expect(detectDeckKind(Buffer.from('<html>'))).toBeNull()
    expect(detectDeckKind(Buffer.from('%PD'))).toBeNull()
    expect(detectDeckKind(new Uint8Array())).toBeNull()
  })

  it('makes safe source names with the detected extension', () => {
    expect(safeSourceName('Talk (v2).pdf', 'pdf')).toBe('Talk (v2).pdf')
    expect(safeSourceName('../../etc/passwd', 'pdf')).toBe('passwd.pdf')
    expect(safeSourceName('C:\\x\\Vortrag Zahnräder.pptx', 'pptx')).toBe('Vortrag Zahnräder.pptx')
    expect(safeSourceName('fake.pdf', 'pptx')).toBe('fake.pptx')
    expect(safeSourceName('..', 'pdf')).toBe('deck.pdf')
    expect(safeSourceName('a<b>|c$.pdf', 'pdf')).toBe('a_b_c_.pdf')
  })

  it('validates the query and derives the slug', () => {
    expect(uploadQuerySchema.safeParse({ name: 'x.pdf', slug: '../x' }).success).toBe(false)
    expect(uploadQuerySchema.safeParse({ name: '' }).success).toBe(false)
    expect(uploadQuerySchema.safeParse({ name: 'x.pdf', extra: '1' }).success).toBe(false)
    expect(uploadSlug({ name: 'My Talk.pptx' })).toBe('my-talk')
    expect(uploadSlug({ name: 'My Talk.pptx', slug: 'gears' })).toBe('gears')
  })
})
