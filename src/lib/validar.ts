import type { Ajustes, FechaISO } from '../db'
import { q } from './formato'

/**
 * Reglas de validación compartidas. Cada función devuelve un mensaje de error
 * en español, o null si todo está bien.
 */

export const LIMITE_MONTO = 100000 // ningún movimiento razonable del grupo pasa de Q100,000

export function validarLibreta(n: unknown): string | null {
  const v = Number(n)
  if (n === '' || n == null || !Number.isInteger(v)) return 'El número de libreta debe ser un número entero.'
  if (v <= 0) return 'El número de libreta debe ser mayor que cero.'
  if (v > 9999) return 'El número de libreta no puede pasar de 9999.'
  return null
}

export function validarNombre(nombre: string): string | null {
  const s = nombre.trim().replace(/\s+/g, ' ')
  if (s.length < 3) return 'Escriba el nombre completo.'
  if (s.length > 80) return 'El nombre es demasiado largo (máximo 80 letras).'
  if (!/^[\p{L} .'-]+$/u.test(s)) return 'El nombre solo puede tener letras y espacios.'
  if (s.split(' ').length < 2) return 'Escriba nombre y apellido.'
  return null
}

/** Teléfono de Guatemala: 8 dígitos (se aceptan espacios, guiones y +502). */
export function validarTelefono(tel: string): string | null {
  const s = tel.replace(/[\s-]/g, '').replace(/^\+?502/, '')
  if (!s) return null
  if (!/^\d{8}$/.test(s)) return 'El teléfono debe tener 8 números (ej. 5555 5555).'
  return null
}

export function formatearTelefono(tel: string): string | undefined {
  const s = tel.replace(/[\s-]/g, '').replace(/^\+?502/, '')
  return s ? `${s.slice(0, 4)} ${s.slice(4)}` : undefined
}

/** Monto de dinero: no negativo, máximo 2 decimales y razonable. */
export function validarMonto(v: number | '', nombre: string, opciones: { requerido?: boolean; min?: number; max?: number } = {}): string | null {
  if (v === '' || v == null) return opciones.requerido ? `Escriba ${nombre}.` : null
  if (!Number.isFinite(v)) return `${mayus(nombre)} no es un número válido.`
  if (v < 0) return `${mayus(nombre)} no puede ser negativo.`
  if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) return `${mayus(nombre)} solo puede tener 2 decimales (centavos).`
  if (opciones.requerido && v === 0) return `${mayus(nombre)} debe ser mayor que cero.`
  if (opciones.min != null && v < opciones.min) return `${mayus(nombre)} debe ser al menos ${q(opciones.min)}.`
  const max = opciones.max ?? LIMITE_MONTO
  if (v > max) return `${mayus(nombre)} no puede pasar de ${q(max)}.`
  return null
}

export function validarFecha(f: string, nombre = 'la fecha'): string | null {
  if (!f || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return `Escriba ${nombre}.`
  const anio = Number(f.slice(0, 4))
  if (anio < 2020 || anio > 2100) return `${mayus(nombre)} no parece correcta.`
  return null
}

export function validarTasa(t: number | ''): string | null {
  if (t === '' || !Number.isFinite(t)) return 'Escriba el interés mensual.'
  if (t < 0 || t > 50) return 'El interés mensual debe estar entre 0% y 50%.'
  return null
}

export function validarPlazo(p: number | ''): string | null {
  if (p === '' || !Number.isInteger(p)) return 'El periodo debe ser un número entero de meses.'
  if (p < 1 || p > 36) return 'El periodo debe ser de 1 a 36 meses.'
  return null
}

export function validarAjustes(a: Ajustes): string | null {
  if (!a.nombreGrupo.trim()) return 'Escriba el nombre del grupo.'
  if (!/^\d{4,8}$/.test(a.pinAdmin)) return 'El PIN debe tener de 4 a 8 números.'
  for (const [f, n] of [
    [a.fechaInicio, 'la fecha de inicio'],
    [a.fechaCierre, 'la fecha de cierre'],
  ] as [FechaISO, string][]) {
    const e = validarFecha(f, n)
    if (e) return e
  }
  if (a.fechaInicio >= a.fechaCierre) return 'La fecha de cierre debe ser después de la de inicio.'
  if (!(a.horaInicio < a.horaLimite && a.horaLimite < a.horaCierre)) return 'Las horas deben ir en orden: inicio, luego “tarde”, luego cierre.'
  if (a.ahorroMin > a.ahorroMax) return 'El ahorro mínimo no puede ser mayor que el máximo.'
  if (a.prestamoMin > a.prestamoMax) return 'El préstamo mínimo no puede ser mayor que el máximo.'
  const montos: [number, string][] = [
    [a.ahorroMin, 'el ahorro mínimo'],
    [a.ahorroMax, 'el ahorro máximo'],
    [a.cuotaCajaChica, 'la cuota de caja chica'],
    [a.cuotaRifa, 'la rifa'],
    [a.prestamoMin, 'el préstamo mínimo'],
    [a.prestamoMax, 'el préstamo máximo'],
    [a.saldoInicial ?? 0, 'el dinero en caja al empezar'],
    ...Object.entries(a.multas).map(([k, v]) => [v, `la multa “${k}”`] as [number, string]),
  ]
  for (const [v, n] of montos) {
    const e = validarMonto(v, n)
    if (e) return e
  }
  return validarTasa(a.tasaChica) ?? validarTasa(a.tasaGrande) ?? validarPlazo(a.plazoChica) ?? validarPlazo(a.plazoGrande)
}

function mayus(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
