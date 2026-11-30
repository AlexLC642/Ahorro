import type { Ajustes, FechaISO } from '../db'
import { redondear, sumar } from './formato'
import { estadoPrestamo, nombreCaja } from './prestamos'
import { cargarDatos, type Datos } from './reportes'
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAjustes } from './contexto'

/**
 * Libro de caja: todo el dinero que entra y sale, día por día.
 * Sirve para saber cuánto hay disponible para prestar en una fecha.
 *
 * Entra:  ahorro, caja chica, rifa, multas pagadas, intereses y abonos a préstamos.
 * Sale:   préstamos entregados (en una reestructuración, solo el dinero extra) y salidas registradas.
 */

export interface DiaCaja {
  fecha: FechaISO
  esReunion: boolean
  ahorro: number
  cajaChica: number
  rifa: number
  multas: number
  /** Multa semanal (cajaChica + rifa) + multas cobradas ese día */
  multaTotal: number
  intereses: number
  interesesGrande: number
  interesesChica: number
  abonos: number
  abonosGrande: number
  abonosChica: number
  entra: number
  prestamos: number
  prestamosGrande: number
  prestamosChica: number
  salidas: number
  sale: number
  disponible: number // lo que queda en caja al terminar ese día
  detalleSalidas: { concepto: string; monto: number; libreta?: number }[]
}

export interface Caja {
  saldoInicial: number
  dias: DiaCaja[]
  totalEntra: number
  totalSale: number
  disponible: number
}

/** Dinero nuevo que sale con un préstamo (en reestructuración, solo lo extra). */
function dineroEntregado(d: Datos, idPrestamo: number): number {
  const p = d.prestamos.find((x) => x.id === idPrestamo)
  if (!p) return 0
  if (!p.origenId) return p.monto
  const origen = d.prestamos.find((x) => x.id === p.origenId)
  if (!origen) return p.monto
  const saldoAntes = estadoPrestamo(
    origen,
    d.pagos.filter((x) => x.fecha <= p.fecha),
    p.fecha,
  ).saldo
  return redondear(Math.max(0, p.monto - saldoAntes))
}

/** Campos de dinero de un día (para sumar y redondear). */
export const CAMPOS = [
  'ahorro',
  'cajaChica',
  'rifa',
  'multas',
  'intereses',
  'interesesGrande',
  'interesesChica',
  'abonos',
  'abonosGrande',
  'abonosChica',
  'prestamos',
  'prestamosGrande',
  'prestamosChica',
  'salidas',
] as const

/** Suma de un campo en todos los días del libro. */
export function totalCampo(c: Caja, k: (typeof CAMPOS)[number] | 'multaTotal'): number {
  return redondear(c.dias.reduce((s, r) => s + r[k], 0))
}

export function calcularCaja(d: Datos, a: Ajustes): Caja {
  const fechaSesion = new Map(d.sesiones.map((s) => [s.id!, s.fecha]))
  const reuniones = new Set(d.sesiones.filter((s) => s.estado !== 'cancelada').map((s) => s.fecha))
  const dias = new Map<FechaISO, DiaCaja>()
  const dia = (f: FechaISO): DiaCaja => {
    let x = dias.get(f)
    if (!x) {
      x = {
        fecha: f,
        esReunion: reuniones.has(f),
        ahorro: 0,
        cajaChica: 0,
        rifa: 0,
        multas: 0,
        multaTotal: 0,
        intereses: 0,
        interesesGrande: 0,
        interesesChica: 0,
        abonos: 0,
        abonosGrande: 0,
        abonosChica: 0,
        entra: 0,
        prestamos: 0,
        prestamosGrande: 0,
        prestamosChica: 0,
        salidas: 0,
        sale: 0,
        disponible: 0,
        detalleSalidas: [],
      }
      dias.set(f, x)
    }
    return x
  }
  const nombre = (l?: number) => (l ? (d.personas.find((p) => p.libreta === l)?.nombre ?? `Libreta ${l}`) : '')

  for (const x of d.asistencias) {
    const f = fechaSesion.get(x.sesionId)
    if (!f) continue
    const r = dia(f)
    r.ahorro += x.ahorro
    r.cajaChica += x.cajaChica
    r.rifa += x.rifa
  }
  for (const m of d.multas) if (m.pagada && m.fechaPago) dia(m.fechaPago).multas += m.monto
  const cajaDe = new Map(d.prestamos.map((p) => [p.id!, p.caja]))
  for (const p of d.pagos) {
    const r = dia(p.fecha)
    const caja = cajaDe.get(p.prestamoId) ?? 'chica'
    r.intereses += p.interes
    // El último interés de una reestructuración va a caja chica
    if (p.interesACajaChica || caja === 'chica') r.interesesChica += p.interes
    else r.interesesGrande += p.interes
    r.abonos += p.abono
    if (caja === 'chica') r.abonosChica += p.abono
    else r.abonosGrande += p.abono
  }
  for (const p of d.prestamos) {
    const monto = dineroEntregado(d, p.id!)
    if (!monto) continue
    const r = dia(p.fecha)
    r.prestamos += monto
    if (p.caja === 'chica') r.prestamosChica += monto
    else r.prestamosGrande += monto
    r.detalleSalidas.push({ concepto: `Préstamo ${nombreCaja(p.caja)}${p.origenId ? ' (extra en reestructuración)' : ''} · ${nombre(p.libreta)}`, monto, libreta: p.libreta })
  }
  for (const s of d.salidas) {
    const r = dia(s.fecha)
    r.salidas += s.monto
    r.detalleSalidas.push({ concepto: s.motivo + (s.libreta ? ` · ${nombre(s.libreta)}` : ''), monto: s.monto, libreta: s.libreta })
  }

  const saldoInicial = a.saldoInicial || 0
  let acumulado = saldoInicial
  const lista = [...dias.values()].sort((x, y) => x.fecha.localeCompare(y.fecha))
  for (const r of lista) {
    for (const k of CAMPOS) r[k] = redondear(r[k])
    r.multaTotal = redondear(r.cajaChica + r.rifa + r.multas)
    r.entra = redondear(r.ahorro + r.cajaChica + r.rifa + r.multas + r.intereses + r.abonos)
    r.sale = redondear(r.prestamos + r.salidas)
    acumulado = redondear(acumulado + r.entra - r.sale)
    r.disponible = acumulado
  }

  return {
    saldoInicial,
    dias: lista,
    totalEntra: sumar(lista, (r) => r.entra),
    totalSale: sumar(lista, (r) => r.sale),
    disponible: acumulado,
  }
}

/** Dinero disponible al terminar una fecha (incluye todo lo de ese día). */
export function disponibleAl(c: Caja, fecha: FechaISO): number {
  let v = c.saldoInicial
  for (const r of c.dias) if (r.fecha <= fecha) v = r.disponible
  return v
}

/** Lo que entró en una fecha. */
export function entradoEl(c: Caja, fecha: FechaISO): number {
  return c.dias.find((r) => r.fecha === fecha)?.entra ?? 0
}

/** Caja calculada y siempre al día (se actualiza sola al guardar cualquier cosa). */
export function useCaja(): Caja | undefined {
  const ajustes = useAjustes()
  const datos = useLiveQuery(cargarDatos)
  return useMemo(() => (datos ? calcularCaja(datos, ajustes) : undefined), [datos, ajustes])
}
