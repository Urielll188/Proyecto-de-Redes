import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { cropToJpeg, parseBox } from './crop'

describe('parseBox', () => {
  it('acepta un recuadro válido y lo limita a 0–1000', () => {
    expect(parseBox([100, 200, 500, 600])).toEqual([100, 200, 500, 600])
    expect(parseBox([-5, 0, 400, 1200])).toEqual([0, 0, 400, 1000])
  })
  it('rechaza recuadros raros, diminutos o de toda la foto', () => {
    expect(parseBox(null)).toBeNull()
    expect(parseBox([1, 2, 3])).toBeNull()
    expect(parseBox([100, 100, 110, 500])).toBeNull()
    expect(parseBox([0, 0, 1000, 1000])).toBeNull()
  })
})

describe('cropToJpeg', () => {
  it('recorta la zona pedida con un margen pequeño', async () => {
    const img = await sharp({ create: { width: 1000, height: 800, channels: 3, background: '#336699' } }).png().toBuffer()
    const out = await cropToJpeg(img, [0, 0, 500, 250])
    const meta = await sharp(out).metadata()
    expect(meta.format).toBe('jpeg')
    expect(meta.width).toBeGreaterThanOrEqual(250)
    expect(meta.width).toBeLessThanOrEqual(262)
    expect(meta.height).toBeGreaterThanOrEqual(400)
    expect(meta.height).toBeLessThanOrEqual(420)
  })
})
