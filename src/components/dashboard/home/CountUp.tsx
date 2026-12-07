'use client'

import { useEffect, useState } from 'react'

/** Número que sube contando desde 0 al aparecer (respeta "reducir movimiento"). */
export function CountUp({ value, prefix = '', duration = 1100 }: { value: number; prefix?: string; duration?: number }) {
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const id = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(id)
    }
    let raf = 0
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      setShown(Math.round(value * (1 - Math.pow(1 - p, 4))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return (
    <span aria-label={`${prefix}${value.toLocaleString('es-MX')}`}>
      <span aria-hidden>
        {prefix}
        {shown.toLocaleString('es-MX')}
      </span>
    </span>
  )
}
