import { useLocation } from 'react-router-dom'

/**
 * Cada sección es dueña de un hilo (color entero). La franja de arriba de cada pantalla,
 * la marca del menú y la orilla toman ese color.
 */
export interface Seccion {
  /** color de la franja */
  color: string
  /** color de los rombos de la orilla */
  orilla: string
  /** 'oscuro' = letra blanca sobre la franja; 'claro' = letra oscura */
  tono: 'oscuro' | 'claro'
  /** marca en el menú lateral (si el color de la franja no se ve sobre el añil del menú) */
  marca?: string
}

const SECCIONES: [string, Seccion][] = [
  ['/cobro', { color: 'var(--color-grana-700)', orilla: 'var(--color-maiz-400)', tono: 'oscuro' }],
  ['/ahorradores', { color: 'var(--color-jade-700)', orilla: 'var(--color-maiz-400)', tono: 'oscuro' }],
  ['/libreta', { color: 'var(--color-jade-700)', orilla: 'var(--color-maiz-400)', tono: 'oscuro' }],
  ['/prestamos/grande', { color: 'var(--color-maiz-700)', orilla: 'var(--color-maiz-400)', tono: 'oscuro', marca: 'var(--color-maiz-200)' }],
  ['/prestamos', { color: 'var(--color-maiz-400)', orilla: 'var(--color-grana-700)', tono: 'claro' }],
  ['/calendario', { color: 'var(--color-anil-600)', orilla: 'var(--color-maiz-400)', tono: 'oscuro', marca: 'var(--color-anil-300)' }],
  ['/reportes', { color: 'var(--color-mora-700)', orilla: 'var(--color-maiz-400)', tono: 'oscuro', marca: 'var(--color-mora-300)' }],
  ['/ajustes', { color: 'var(--color-gray-800)', orilla: 'var(--color-maiz-400)', tono: 'oscuro', marca: 'var(--color-gray-300)' }],
]
const INICIO: Seccion = { color: 'var(--color-anil-800)', orilla: 'var(--color-grana-700)', tono: 'oscuro', marca: 'var(--color-maiz-400)' }

export function seccionDe(ruta: string): Seccion {
  return SECCIONES.find(([r]) => ruta === r || ruta.startsWith(r + '/') || ruta.startsWith(r + '?'))?.[1] ?? INICIO
}

export function useSeccion(): Seccion {
  return seccionDe(useLocation().pathname)
}
