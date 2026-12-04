import { useEffect, useState } from 'react'

/**
 * Android y computadoras (Chrome/Edge) avisan con "beforeinstallprompt" que la app se puede instalar.
 * Hay que atrapar ese aviso apenas carga la página, por eso este archivo se importa en main.tsx.
 * En iPhone no existe ese aviso: se instala desde Safari → Compartir → "Agregar a inicio".
 *
 * Cómo se sabe si ya está instalada en el aparato:
 * - Abierta desde su ícono: el navegador lo dice con display-mode standalone.
 * - Abierta en el navegador: se recuerda cuando se instala (appinstalled) o cuando se abre desde el ícono, y Chrome
 *   también lo confirma con getInstalledRelatedApps.
 * - Si la desinstalan, el navegador vuelve a mandar "beforeinstallprompt": se olvida lo recordado y vuelve a ofrecerse.
 */
interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const CLAVE_INSTALADA = 'app-instalada'
/** La franja amarilla de instalar se ocultó con la X (el botón del encabezado sigue). */
export const OCULTAR_FRANJA = 'ocultar-instalar'

let aviso: EventoInstalar | null = null
let instaladaAqui = leer()
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

function leer(): boolean {
  try {
    return localStorage.getItem(CLAVE_INSTALADA) === '1'
  } catch {
    return false
  }
}

function recordar(si: boolean) {
  instaladaAqui = si
  try {
    if (si) localStorage.setItem(CLAVE_INSTALADA, '1')
    else localStorage.removeItem(CLAVE_INSTALADA)
  } catch {
    /* ignorar */
  }
  avisar()
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  aviso = e as EventoInstalar
  // Solo llega si la app NO está instalada: si estaba recordada, es que la desinstalaron y se vuelve a ofrecer todo
  if (instaladaAqui) {
    try {
      localStorage.removeItem(OCULTAR_FRANJA)
    } catch {
      /* ignorar */
    }
  }
  recordar(false)
})
window.addEventListener('appinstalled', () => {
  aviso = null
  recordar(true)
})

export const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** ¿Está abierta desde el ícono de la app (y no en el navegador)? */
export function estaInstalada(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

if (estaInstalada()) recordar(true)
else {
  // Chrome (Android y computadora) puede confirmar si esta misma app ya está instalada
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
  nav
    .getInstalledRelatedApps?.()
    .then((apps) => {
      if (apps.length > 0 && !aviso) recordar(true)
    })
    .catch(() => {})
}

/**
 * - `dentro`: abierta desde el ícono de la app.
 * - `instalada`: abierta en el navegador, pero la app ya está instalada en este aparato.
 * - `instalable`: el navegador puede mostrar su ventana para instalarla (Android / computadora).
 * - `iphone`: hay que instalarla a mano desde Safari.
 * - `manual`: el navegador no avisó; se explica cómo hacerlo desde su menú.
 */
export type EstadoInstalar = 'dentro' | 'instalada' | 'instalable' | 'iphone' | 'manual'

export function useInstalar() {
  const [, refrescar] = useState(0)
  useEffect(() => {
    const f = () => refrescar((n) => n + 1)
    oyentes.add(f)
    const modo = window.matchMedia('(display-mode: standalone)')
    modo.addEventListener('change', f)
    return () => {
      oyentes.delete(f)
      modo.removeEventListener('change', f)
    }
  }, [])

  const estado: EstadoInstalar = estaInstalada() ? 'dentro' : aviso ? 'instalable' : instaladaAqui ? 'instalada' : esIOS ? 'iphone' : 'manual'

  return {
    estado,
    instalada: estado === 'dentro' || estado === 'instalada',
    /** true si el navegador puede mostrar su ventana de instalación (Android / PC) */
    puedeInstalar: !!aviso,
    esIOS,
    instalar: async () => {
      if (!aviso) return false
      await aviso.prompt()
      const r = await aviso.userChoice
      aviso = null
      if (r.outcome === 'accepted') recordar(true)
      else avisar()
      return r.outcome === 'accepted'
    },
  }
}
