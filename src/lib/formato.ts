import type { FechaISO } from '../db'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export const NOMBRE_DIA = DIAS

/** Orden por momento de registro (y si falta, por id, que también sigue el tiempo). Más antiguo primero. */
export const porRegistro = (a: { id: string; registradoEn?: string }, b: { id: string; registradoEn?: string }): number =>
  (a.registradoEn ?? '').localeCompare(b.registradoEn ?? '') || a.id.localeCompare(b.id)

const dos = (n: number) => String(n).padStart(2, '0')

export function aISO(d: Date): FechaISO {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}

export function deISO(f: FechaISO): Date {
  const [y, m, d] = f.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function hoyISO(): FechaISO {
  return aISO(new Date())
}

export function horaActual(): string {
  const d = new Date()
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/** '15:00' → '15:01' (el primer minuto que ya cuenta como tarde) */
export function horaMas1(h: string): string {
  const [a, b] = h.split(':').map(Number)
  const m = a * 60 + b + 1
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function sumarDias(f: FechaISO, dias: number): FechaISO {
  const d = deISO(f)
  d.setDate(d.getDate() + dias)
  return aISO(d)
}

/** Suma meses respetando fin de mes (31 ene + 1 mes = 28/29 feb). */
export function sumarMeses(f: FechaISO, meses: number): FechaISO {
  const d = deISO(f)
  const dia = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + meses)
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(dia, ultimo))
  return aISO(d)
}

/** 12/12/2025 */
export function fechaCorta(f?: FechaISO): string {
  if (!f) return ''
  const [y, m, d] = f.split('-')
  return `${d}/${m}/${y}`
}

/** Viernes 12 de diciembre de 2025 */
export function fechaLarga(f?: FechaISO): string {
  if (!f) return ''
  const d = deISO(f)
  const dia = DIAS[d.getDay()]
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`
}

/** vie 12 dic */
export function fechaMedia(f?: FechaISO): string {
  if (!f) return ''
  const d = deISO(f)
  return `${DIAS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`
}

export function diaSemana(f: FechaISO): number {
  return deISO(f).getDay()
}

const fmtQ = new Intl.NumberFormat('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Q 1,234.50  ·  -Q 50.00 */
export function q(n: number | undefined | null): string {
  const v = n ?? 0
  return v < 0 ? `-Q\u00a0${fmtQ.format(-v)}` : `Q\u00a0${fmtQ.format(v)}`
}

export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function sumar<T>(lista: T[], f: (x: T) => number): number {
  return redondear(lista.reduce((s, x) => s + (f(x) || 0), 0))
}

/** Quita acentos y pasa a minúsculas para buscar. */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'van', 'von'])

/** "  rosa   ical " -> "Rosa Ical" · "ana DEL rosario" -> "Ana del Rosario" */
export function limpiarNombre(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((p, i) => {
      const min = p.toLowerCase()
      if (i > 0 && PARTICULAS.has(min)) return min
      return min.charAt(0).toUpperCase() + min.slice(1)
    })
    .join(' ')
}
