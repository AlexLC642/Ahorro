import { useEffect, useState } from 'react'

/**
 * Android y computadoras (Chrome/Edge) avisan con "beforeinstallprompt" que la app se puede instalar.
 * Hay que atrapar ese aviso apenas carga la página, por eso este archivo se importa en main.tsx.
 * En iPhone no existe ese aviso: se instala desde Safari → Compartir → "Agregar a inicio".
 */
interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let aviso: EventoInstalar | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  aviso = e as EventoInstalar
  avisar()
})
window.addEventListener('appinstalled', () => {
  aviso = null
  avisar()
})

export const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function estaInstalada(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function useInstalar() {
  const [, refrescar] = useState(0)
  useEffect(() => {
    const f = () => refrescar((n) => n + 1)
    oyentes.add(f)
    return () => {
      oyentes.delete(f)
    }
  }, [])
  return {
    instalada: estaInstalada(),
    /** true si el navegador puede mostrar su ventana de instalación (Android / PC) */
    puedeInstalar: !!aviso,
    esIOS,
    instalar: async () => {
      if (!aviso) return false
      await aviso.prompt()
      const r = await aviso.userChoice
      aviso = null
      avisar()
      return r.outcome === 'accepted'
    },
  }
}
