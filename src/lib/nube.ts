/** Dirección de la base en Dexie Cloud (no es secreta: los datos están protegidos por el inicio de sesión). */
export const URL_NUBE = 'https://zz7n4i6nn.dexie.cloud'

/** Este aparato ya bajó los datos del grupo al menos una vez (después puede trabajar sin internet). */
export const CLAVE_SINCRONIZADO = 'nube-sincronizado-una-vez'

/** Hora (ISO) de la última vez que quedó al día con la nube. */
export const CLAVE_ULTIMA_SINCRONIZACION = 'nube-ultima-sincronizacion'

export function leerClave(clave: string): string | null {
  try {
    return localStorage.getItem(clave)
  } catch {
    return null
  }
}

export function guardarClave(clave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(clave)
    else localStorage.setItem(clave, valor)
  } catch {
    /* sin almacenamiento */
  }
}

/** "hace 3 min", "hace 2 h"… (para el indicador de sincronización) */
export function haceCuanto(iso: string | null, ahora: Date = new Date()): string {
  if (!iso) return ''
  const min = Math.max(0, Math.floor((ahora.getTime() - new Date(iso).getTime()) / 60000))
  if (min < 1) return 'hace un momento'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}
