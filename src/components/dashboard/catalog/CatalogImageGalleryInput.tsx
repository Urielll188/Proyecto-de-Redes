'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Camera, Loader2, Trash2, Upload } from 'lucide-react'
import { uploadProductImageFile } from '@/lib/catalog/client-image-resize'

export const MAX_CATALOG_PHOTOS = 10

interface CatalogImageGalleryInputProps {
  value: string[]
  onChange: (nextUrls: string[]) => void
  disabled?: boolean
}

export function CatalogImageGalleryInput({
  value,
  onChange,
  disabled = false,
}: CatalogImageGalleryInputProps) {
  const [uploadingCount, setUploadingCount] = useState(0)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const galleryInputRef = useRef<HTMLInputElement | null>(null)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)

  const remaining = Math.max(0, MAX_CATALOG_PHOTOS - value.length)
  const isUploading = uploadingCount > 0

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
    if (files.length === 0) return

    setError(null)
    if (remaining <= 0) {
      setError(`Puedes subir máximo ${MAX_CATALOG_PHOTOS} fotos por producto.`)
      return
    }

    const batch = files.slice(0, remaining)
    if (files.length > remaining) {
      setError(`Solo se agregarán ${remaining} fotos para respetar el límite de ${MAX_CATALOG_PHOTOS}.`)
    }

    setUploadingCount((c) => c + batch.length)
    const uploaded: string[] = []
    let lastError: string | null = null

    for (const file of batch) {
      try {
        const res = await uploadProductImageFile(file)
        uploaded.push(res.url)
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'No se pudo subir una de las fotos.'
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1))
      }
    }

    if (uploaded.length > 0) {
      onChange([...value, ...uploaded].slice(0, MAX_CATALOG_PHOTOS))
    }
    if (lastError) {
      setError(lastError)
    }
  }

  const moveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= value.length) return
    const next = [...value]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChange(next)
  }

  const removeImage = (index: number) => {
    onChange(value.filter((_, idx) => idx !== index))
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-foreground">
          Fotos del producto ({value.length}/{MAX_CATALOG_PHOTOS})
        </span>
        {isUploading && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Optimizando y subiendo...
          </span>
        )}
      </div>

      {/* Zona de arrastre + botones de galería y cámara */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled && remaining > 0) setDragActive(true)
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragActive(false)
          if (disabled || remaining <= 0) return
          void handleFiles(e.dataTransfer.files)
        }}
        className={`rounded-[22px] border border-dashed p-4 transition-colors ${
          dragActive ? 'border-accent bg-raised' : 'border-line bg-raised/60'
        }`}
      >
        <p className="text-center text-xs text-muted">
          Arrastra tus fotos aquí o elige desde tu dispositivo. Se optimizan solas a 1600 px (JPG, PNG o WebP, máximo 5 MB).
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={disabled || isUploading || remaining <= 0}
            onClick={() => galleryInputRef.current?.click()}
            className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Upload className="size-4 shrink-0 text-accent" aria-hidden />
            Elegir fotos
          </button>
          <button
            type="button"
            disabled={disabled || isUploading || remaining <= 0}
            onClick={() => cameraInputRef.current?.click()}
            className="bz-press inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Camera className="size-4 shrink-0 text-accent" aria-hidden />
            Tomar foto
          </button>
        </div>

        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {error && (
        <div
          className="bz-tint rounded-[16px] px-3.5 py-2 text-xs font-semibold"
          style={{ '--c': '#ff5fa2' } as CSSProperties}
        >
          {error}
        </div>
      )}

      {/* Miniaturas con quitar y reordenar */}
      {value.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {value.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="overflow-hidden rounded-[20px] border border-line bg-surface"
            >
              <div className="relative aspect-square w-full bg-raised">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Foto ${idx + 1} del producto`}
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span
                    className="bz-tint absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ '--c': '#eba463' } as CSSProperties}
                  >
                    Principal
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-1 border-t border-line p-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled || idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    aria-label="Mover foto antes"
                    className="bz-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowLeft className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || idx === value.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    aria-label="Mover foto después"
                    className="bz-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-line bg-raised text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ArrowRight className="size-4" aria-hidden />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeImage(idx)}
                  aria-label="Quitar foto"
                  className="bz-tint bz-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full disabled:opacity-40"
                  style={{ '--c': '#ff5fa2' } as CSSProperties}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
