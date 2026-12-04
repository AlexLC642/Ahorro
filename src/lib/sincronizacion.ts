import { useEffect, useState } from 'react'
import { db } from '../db'
import { CLAVE_SINCRONIZADO, CLAVE_ULTIMA_SINCRONIZACION, guardarClave, leerClave } from './nube'
import { reconciliar } from './reconciliar'
import { useEnLinea, useReloj } from './hooks'

/** Cualquier observable con valor actual de Dexie Cloud (BehaviorSubject) como estado de React. */
export function useSujeto<T>(s: { value: T; subscribe: (f: (v: T) => void) => { unsubscribe: () => void } }): T {
  const [v, setV] = useState<T>(s.value)
  useEffect(() => {
    setV(s.value)
    const sub = s.subscribe(setV)
    return () => sub.unsubscribe()
  }, [s])
  return v
}

const EVENTO = 'nube-cambio'

function anotarAlDia() {
  guardarClave(CLAVE_ULTIMA_SINCRONIZACION, new Date().toISOString())
  guardarClave(CLAVE_SINCRONIZADO, '1')
  window.dispatchEvent(new Event(EVENTO))
}

// Después de cada sincronización se corrigen las cosas que pudieron juntarse de varios aparatos (sin correr dos a la vez)
let reconciliando = false
let repetir = false
function reconciliarAlSincronizar() {
  if (!db.isOpen()) return
  if (reconciliando) {
    repetir = true
    return
  }
  reconciliando = true
  reconciliar()
    .catch((e) => console.error('No se pudo reconciliar', e))
    .finally(() => {
      reconciliando = false
      if (repetir) {
        repetir = false
        reconciliarAlSincronizar()
      }
    })
}

let iniciada = false
/** Engancha, una sola vez, lo que hay que hacer cuando termina una sincronización. */
export function iniciarSincronizacion() {
  if (iniciada) return
  iniciada = true
  db.cloud.events.syncComplete.subscribe(() => {
    anotarAlDia()
    reconciliarAlSincronizar()
  })
  let fase = db.cloud.syncState.value.phase
  db.cloud.syncState.subscribe((s) => {
    if (s.phase === 'in-sync' && fase !== 'in-sync') anotarAlDia()
    fase = s.phase
  })
}

export const yaSincronizoUnaVez = () => leerClave(CLAVE_SINCRONIZADO) === '1'

export type EstadoNube = 'al-dia' | 'sincronizando' | 'sin-internet' | 'error' | 'vencida'

export interface InfoNube {
  estado: EstadoNube
  /** true solo cuando todo lo de este aparato ya está arriba y lo de arriba ya está aquí */
  alDia: boolean
  error?: string
  ultima: string | null
  correo?: string
  reintentar: () => void
}

/** Estado de la sincronización para mostrarlo en pantalla. */
export function useNube(): InfoNube {
  const sync = useSujeto(db.cloud.syncState)
  const usuario = useSujeto(db.cloud.currentUser)
  const enLinea = useEnLinea()
  useReloj() // para que "hace N min" avance solo
  const [, otra] = useState(0)
  useEffect(() => {
    const f = () => otra((n) => n + 1)
    window.addEventListener(EVENTO, f)
    return () => window.removeEventListener(EVENTO, f)
  }, [])

  const licencia = sync.license ?? usuario.license?.status
  let estado: EstadoNube
  if (licencia === 'expired' || licencia === 'deactivated') estado = 'vencida'
  else if (!enLinea || sync.phase === 'offline') estado = 'sin-internet'
  else if (sync.phase === 'in-sync') estado = 'al-dia'
  else if (sync.phase === 'error') estado = 'error'
  else estado = 'sincronizando'

  return {
    estado,
    alDia: estado === 'al-dia',
    error: sync.error?.message,
    ultima: leerClave(CLAVE_ULTIMA_SINCRONIZACION),
    correo: usuario.email,
    reintentar: () => {
      db.cloud.sync({ wait: false, purpose: 'push' }).catch((e) => console.error('No se pudo sincronizar', e))
    },
  }
}
