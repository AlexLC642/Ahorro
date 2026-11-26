import type { PagoPrestamo, Prestamo, FechaISO } from '../db'
import { redondear, sumar, sumarMeses, hoyISO } from './formato'

export interface EstadoPrestamo {
  saldo: number
  totalAbonado: number
  totalIntereses: number
  interesesPagados: number // cuántos pagos de interés se han hecho
  proximoInteres: FechaISO // fecha en que toca el siguiente interés
  vencimiento: FechaISO // fecha final del plazo
  interesMes: number // interés normal sobre el saldo
  interesSugerido: number // doble si está atrasado
  atrasado: boolean
  plazoVencido: boolean
}

export function estadoPrestamo(p: Prestamo, pagos: PagoPrestamo[], hoy: FechaISO = hoyISO()): EstadoPrestamo {
  const mios = pagos.filter((x) => x.prestamoId === p.id).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const totalAbonado = sumar(mios, (x) => x.abono)
  const totalIntereses = sumar(mios, (x) => x.interes)
  const saldo = redondear(Math.max(0, p.monto - totalAbonado))
  const interesesPagados = mios.filter((x) => x.interes > 0).length
  const proximoInteres = sumarMeses(p.fecha, interesesPagados + 1)
  const vencimiento = sumarMeses(p.fecha, p.plazoMeses)
  const interesMes = redondear((saldo * p.tasaMensual) / 100)
  const atrasado = p.estado === 'activo' && saldo > 0 && hoy > proximoInteres
  return {
    saldo,
    totalAbonado,
    totalIntereses,
    interesesPagados,
    proximoInteres,
    vencimiento,
    interesMes,
    interesSugerido: atrasado ? redondear(interesMes * 2) : interesMes,
    atrasado,
    plazoVencido: p.estado === 'activo' && saldo > 0 && hoy > vencimiento,
  }
}

/** "Primer préstamo", "Segundo préstamo"... como en la libreta */
export function ordinal(n: number): string {
  const o = ['Primer', 'Segundo', 'Tercer', 'Cuarto', 'Quinto', 'Sexto', 'Séptimo', 'Octavo', 'Noveno', 'Décimo']
  return o[n - 1] ?? `${n}º`
}

export function nombreCaja(c: Prestamo['caja']): string {
  return c === 'chica' ? 'Caja Chica' : 'Caja Grande'
}
