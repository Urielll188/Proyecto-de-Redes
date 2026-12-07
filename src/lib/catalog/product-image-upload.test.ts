import { describe, expect, it, vi } from 'vitest'
import {
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_IMAGE_BUCKET,
  ProductImageUploadError,
  buildProductImagePath,
  detectAllowedImageMime,
  uploadProductImage,
} from './product-image-upload'

const JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
const PNG_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
const WEBP_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
])
const FAKE_SVG_BUFFER = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')

describe('subida de fotos de producto', () => {
  it('detecta JPEG, PNG y WebP reales y rechaza archivos disfrazados', () => {
    expect(detectAllowedImageMime(JPEG_BUFFER)).toBe('image/jpeg')
    expect(detectAllowedImageMime(PNG_BUFFER)).toBe('image/png')
    expect(detectAllowedImageMime(WEBP_BUFFER)).toBe('image/webp')
    expect(detectAllowedImageMime(FAKE_SVG_BUFFER)).toBeNull()
  })

  it('guarda en {businessId}/{uuid}.{ext} dentro del bucket product-images', async () => {
    expect(buildProductImagePath('biz-123', 'image/jpeg', 'u-1')).toBe('biz-123/u-1.jpg')
    expect(buildProductImagePath('biz-123', 'image/png', 'u-2')).toBe('biz-123/u-2.png')
    expect(buildProductImagePath('biz-123', 'image/webp', 'u-3')).toBe('biz-123/u-3.webp')

    const mockUpload = vi.fn().mockResolvedValue({
      publicUrl: 'https://storage.test/product-images/biz-123/u-1.png',
      path: 'biz-123/u-1.png',
    })

    const res = await uploadProductImage(
      { businessId: 'biz-123', buffer: PNG_BUFFER, declaredMimeType: 'image/png' },
      { uploader: { upload: mockUpload }, uuid: 'u-1' }
    )

    expect(mockUpload).toHaveBeenCalledWith({
      bucket: PRODUCT_IMAGE_BUCKET,
      path: 'biz-123/u-1.png',
      buffer: PNG_BUFFER,
      contentType: 'image/png',
    })
    expect(res).toMatchObject({
      url: 'https://storage.test/product-images/biz-123/u-1.png',
      path: 'biz-123/u-1.png',
      contentType: 'image/png',
      size: PNG_BUFFER.length,
    })
  })

  it('rechaza archivos vacíos, mayores a 5 MB o formatos no permitidos', async () => {
    const mockUpload = vi.fn()

    await expect(
      uploadProductImage({ businessId: 'biz-1', buffer: Buffer.alloc(0) }, { uploader: { upload: mockUpload } })
    ).rejects.toMatchObject({ code: 'EMPTY_FILE', status: 400 })

    const bigBuffer = Buffer.alloc(MAX_PRODUCT_IMAGE_BYTES + 1, 0xff)
    await expect(
      uploadProductImage({ businessId: 'biz-1', buffer: bigBuffer }, { uploader: { upload: mockUpload } })
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 413 })

    await expect(
      uploadProductImage(
        { businessId: 'biz-1', buffer: FAKE_SVG_BUFFER, declaredMimeType: 'image/jpeg' },
        { uploader: { upload: mockUpload } }
      )
    ).rejects.toBeInstanceOf(ProductImageUploadError)

    await expect(
      uploadProductImage(
        { businessId: 'biz-1', buffer: JPEG_BUFFER, declaredMimeType: 'image/gif' },
        { uploader: { upload: mockUpload } }
      )
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_TYPE', status: 415 })

    expect(mockUpload).not.toHaveBeenCalled()
  })
})
