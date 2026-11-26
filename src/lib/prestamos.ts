import type { PagoPrestamo, Prestamo, FechaISO } from '../db'
import { redondear, sumar, sumarMeses, sumarDias, hoyISO, deISO } from './formato'

/**
 * Fechas de las reuniones (las pone App al cargar el calendario).
 * Sirven para saber en qué reunión toca pagar: los pagos se hacen los viernes,
 * así que si el mes se cumple un lunes, se paga en la reunión de esa semana o la siguiente.
 */
let reuniones: FechaISO[] = []
export function fijarReuniones(fechas: FechaISO[]) {
  reuniones = [...fechas].sort()
}

/** Primera reunión en la fecha dada o después. Si no hay calendario, se da una semana de margen. */
export function reunionParaPagar(f: FechaISO): FechaISO {
  return reuniones.find((r) => r >= f) ?? sumarDias(f, 6)
}

export interface CuotaInteres {
  numero: number // 1, 2, 3…
  fecha: FechaISO // se cumple el mes
  reunion: FechaISO // reunión en que se paga
  estado: 'pagado' | 'atrasado' | 'toca' | 'pendiente'
}

export interface EstadoPrestamo {
  saldo: number
  totalAbonado: number
  totalIntereses: number
  interesesPagados: number // cuántos pagos de interés se han hecho
  proximoInteres: FechaISO // fecha en que se cumple el siguiente mes
  proximaReunion: FechaISO // reunión en que debe pagarlo
  diasParaPagar: number // negativo = atrasado
  vencimiento: FechaISO // fecha final del plazo
  interesMes: number // interés normal sobre el saldo
  interesSugerido: number // doble si está atrasado
  atrasado: boolean
  plazoVencido: boolean
  cuotas: CuotaInteres[] // calendario de pagos de interés
}

const dias = (a: FechaISO, b: FechaISO) => Math.round((deISO(b).getTime() - deISO(a).getTime()) / 86400000)

export function estadoPrestamo(p: Prestamo, pagos: PagoPrestamo[], hoy: FechaISO = hoyISO()): EstadoPrestamo {
  const mios = pagos.filter((x) => x.prestamoId === p.id).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const totalAbonado = sumar(mios, (x) => x.abono)
  const totalIntereses = sumar(mios, (x) => x.interes)
  const saldo = redondear(Math.max(0, p.monto - totalAbonado))
  const interesesPagados = mios.filter((x) => x.interes > 0).length
  const proximoInteres = sumarMeses(p.fecha, interesesPagados + 1)
  const proximaReunion = reunionParaPagar(proximoInteres)
  const vencimiento = sumarMeses(p.fecha, p.plazoMeses)
  const interesMes = redondear((saldo * p.tasaMensual) / 100)
  const activo = p.estado === 'activo' && saldo > 0
  const atrasado = activo && hoy > proximaReunion

  // Calendario de pagos: los meses del plazo, y si sigue debiendo después, los meses que sigan
  const totalCuotas = Math.max(p.plazoMeses, activo ? interesesPagados + 1 : interesesPagados)
  const cuotas: CuotaInteres[] = []
  for (let i = 1; i <= totalCuotas; i++) {
    const fecha = sumarMeses(p.fecha, i)
    const reunion = reunionParaPagar(fecha)
    const estado: CuotaInteres['estado'] =
      i <= interesesPagados ? 'pagado' : !activo ? 'pendiente' : hoy > reunion ? 'atrasado' : i === interesesPagados + 1 ? 'toca' : 'pendiente'
    if (!activo && i > interesesPagados) break
    cuotas.push({ numero: i, fecha, reunion, estado })
  }

  return {
    saldo,
    totalAbonado,
    totalIntereses,
    interesesPagados,
    proximoInteres,
    proximaReunion,
    diasParaPagar: dias(hoy, proximaReunion),
    vencimiento,
    interesMes,
    interesSugerido: atrasado ? redondear(interesMes * 2) : interesMes,
    atrasado,
    plazoVencido: activo && hoy > reunionParaPagar(vencimiento),
    cuotas,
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

/** "hoy", "en 3 días", "hace 5 días" */
export function cuandoPagar(diasFaltan: number): string {
  if (diasFaltan === 0) return 'hoy'
  if (diasFaltan === 1) return 'mañana'
  if (diasFaltan > 0) return diasFaltan < 7 ? `en ${diasFaltan} días` : `en ${Math.round(diasFaltan / 7)} semana${Math.round(diasFaltan / 7) > 1 ? 's' : ''}`
  const n = -diasFaltan
  return n === 1 ? 'ayer' : `hace ${n} días`
}
