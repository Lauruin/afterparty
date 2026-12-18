import { Vibrant } from 'node-vibrant/node'
import sharp from 'sharp'

const MIN_DISTANCE = 40
const MAX_COLOURS = 6

function rgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ]
}

function distance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

/** Deck palette from slide PNGs: swatches by population, near-identical colours skipped. */
export async function deckPalette(images: Buffer[]): Promise<string[]> {
  const swatches: { hex: string; population: number }[] = []
  for (const img of images) {
    const small = await sharp(img).resize(320).png().toBuffer()
    const palette = await Vibrant.from(small).getPalette()
    for (const sw of Object.values(palette)) {
      if (sw) swatches.push({ hex: sw.hex.toLowerCase(), population: sw.population })
    }
  }
  swatches.sort((a, b) => b.population - a.population)
  const out: string[] = []
  for (const sw of swatches) {
    if (out.every((h) => distance(h, sw.hex) >= MIN_DISTANCE)) out.push(sw.hex)
    if (out.length === MAX_COLOURS) break
  }
  return out
}
