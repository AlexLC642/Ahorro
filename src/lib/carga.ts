import { useEffect, useSyncExternalStore } from 'react'

/**
 * Indicador global de "trabajando": una barra delgada arriba que aparece mientras
 * se cargan datos, se guarda algo o se genera un PDF. No bloquea la pantalla.
 */
let pendientes = 0
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

export function iniciarCarga() {
  pendientes++
  avisar()
}
export function terminarCarga() {
  pendientes = Math.max(0, pendientes - 1)
  avisar()
}

/** Envuelve una tarea para que la barra se vea mientras corre. */
export async function conCarga<T>(tarea: Promise<T> | (() => Promise<T>)): Promise<T> {
  iniciarCarga()
  try {
    return await (typeof tarea === 'function' ? tarea() : tarea)
  } finally {
    terminarCarga()
  }
}

/** true mientras haya algo cargando */
export function useOcupado(): boolean {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f)
      return () => oyentes.delete(f)
    },
    () => pendientes > 0,
  )
}

/** Marca que una pantalla está cargando sus datos (mientras `activo` sea true). */
export function useCargando(activo: boolean) {
  useEffect(() => {
    if (!activo) return
    iniciarCarga()
    return () => terminarCarga()
  }, [activo])
}
