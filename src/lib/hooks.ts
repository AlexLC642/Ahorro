import { useCallback, useEffect, useRef, useState } from 'react'

/** Muestra un mensaje temporal. */
export function useToast(): [string | null, (m: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  const t = useRef<number | undefined>(undefined)
  const mostrar = useCallback((m: string) => {
    setMsg(m)
    window.clearTimeout(t.current)
    t.current = window.setTimeout(() => setMsg(null), 2500)
  }, [])
  useEffect(() => () => window.clearTimeout(t.current), [])
  return [msg, mostrar]
}

/** true si hay conexión a internet (solo informativo; la app funciona igual sin ella). */
export function useEnLinea(): boolean {
  const [en, setEn] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setEn(true)
    const off = () => setEn(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return en
}

/** Hora actual que se actualiza cada 30 segundos. */
export function useReloj(): Date {
  const [d, setD] = useState(new Date())
  useEffect(() => {
    const i = window.setInterval(() => setD(new Date()), 30000)
    return () => window.clearInterval(i)
  }, [])
  return d
}
