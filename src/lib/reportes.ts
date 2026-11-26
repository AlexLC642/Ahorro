import { db, NOMBRE_MULTA, type Ajustes, type Asistencia, type FechaISO, type Multa, type PagoPrestamo, type Persona, type Prestamo, type Salida, type Sesion } from '../db'
import { deISO, fechaCorta, redondear, sumar } from './formato'
import { nombreCaja } from './prestamos'

/**
 * Cálculos de reportes. Todo sale de aquí para que la pantalla, el PDF y el Excel
 * siempre muestren exactamente los mismos números.
 */

export interface Datos {
  personas: Persona[]
  sesiones: Sesion[]
  asistencias: Asistencia[]
  multas: Multa[]
  prestamos: Prestamo[]
  pagos: PagoPrestamo[]
  salidas: Salida[]
}

export async function cargarDatos(): Promise<Datos> {
  const [personas, sesiones, asistencias, multas, prestamos, pagos, salidas] = await Promise.all([
    db.personas.toArray(),
    db.sesiones.toArray(),
    db.asistencias.toArray(),
    db.multas.toArray(),
    db.prestamos.toArray(),
    db.pagos.toArray(),
    db.salidas.toArray(),
  ])
  return {
    personas: personas.sort((a, b) => a.libreta - b.libreta),
    sesiones: sesiones.sort((a, b) => a.fecha.localeCompare(b.fecha)),
    asistencias,
    multas,
    prestamos,
    pagos,
    salidas,
  }
}

// ---------- Periodos ----------

export interface Periodo {
  clave: string
  nombre: string
  desde: FechaISO
  hasta: FechaISO
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

/** Los meses que abarca el ciclo, más "todo el ciclo". */
export function periodosDelCiclo(a: Ajustes): Periodo[] {
  const lista: Periodo[] = [{ clave: 'ciclo', nombre: `Todo el ciclo (${fechaCorta(a.fechaInicio)} al ${fechaCorta(a.fechaCierre)})`, desde: a.fechaInicio, hasta: a.fechaCierre }]
  const d = deISO(a.fechaInicio)
  d.setDate(1)
  const fin = deISO(a.fechaCierre)
  while (d <= fin) {
    const y = d.getFullYear()
    const m = d.getMonth()
    const ultimo = new Date(y, m + 1, 0).getDate()
    const mm = String(m + 1).padStart(2, '0')
    lista.push({ clave: `${y}-${mm}`, nombre: `${MESES[m]} ${y}`, desde: `${y}-${mm}-01`, hasta: `${y}-${mm}-${String(ultimo).padStart(2, '0')}` })
    d.setMonth(m + 1)
  }
  return lista
}

export function periodoActual(lista: Periodo[], hoy: FechaISO): Periodo {
  return lista.find((p) => p.clave !== 'ciclo' && p.desde <= hoy && hoy <= p.hasta) ?? lista[0]
}

// ---------- Ayudas ----------

function indices(d: Datos) {
  const fechaSesion = new Map(d.sesiones.map((s) => [s.id!, s.fecha]))
  const persona = new Map(d.personas.map((p) => [p.libreta, p]))
  const prestamo = new Map(d.prestamos.map((p) => [p.id!, p]))
  // Fecha en que un préstamo se cerró por reestructuración (= fecha del préstamo nuevo)
  const cerradoEl = new Map<number, FechaISO>()
  for (const p of d.prestamos) if (p.origenId) cerradoEl.set(p.origenId, p.fecha)
  return { fechaSesion, persona, prestamo, cerradoEl }
}

/** Lo que una persona debe de préstamos en una fecha dada. */
function deudaAl(d: Datos, ix: ReturnType<typeof indices>, libreta: number | null, hasta: FechaISO): number {
  let total = 0
  for (const p of d.prestamos) {
    if (libreta != null && p.libreta !== libreta) continue
    if (p.fecha > hasta) continue
    const cerrado = ix.cerradoEl.get(p.id!)
    if (cerrado && cerrado <= hasta) continue
    const abonado = sumar(
      d.pagos.filter((x) => x.prestamoId === p.id && x.fecha <= hasta),
      (x) => x.abono,
    )
    total += Math.max(0, p.monto - abonado)
  }
  return redondear(total)
}

const enRango = (f: FechaISO | undefined, desde: FechaISO, hasta: FechaISO) => !!f && f >= desde && f <= hasta

// ---------- Listado semanal ----------

export interface FilaListado {
  persona: Persona
  vino: boolean
  hora: string
  tarde: boolean
  ahorro: number
  prestamos: number
  intereses: number
  abono: number
  cajaChica: number
  rifa: number
  multa: number
}

export function listadoSemana(d: Datos, sesion: Sesion): FilaListado[] {
  return d.personas
    .map((p) => {
      const a = d.asistencias.find((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
      const pg = d.pagos.filter((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
      const prest = d.prestamos.filter((x) => x.libreta === p.libreta && x.fecha === sesion.fecha && !x.origenId)
      const mul = d.multas.filter((x) => x.sesionPagoId === sesion.id && x.libreta === p.libreta && x.pagada)
      return {
        persona: p,
        vino: !!a,
        hora: a?.hora ?? '',
        tarde: !!a?.tarde,
        ahorro: a?.ahorro ?? 0,
        prestamos: sumar(prest, (x) => x.monto),
        intereses: sumar(pg, (x) => x.interes),
        abono: sumar(pg, (x) => x.abono),
        cajaChica: a?.cajaChica ?? 0,
        rifa: a?.rifa ?? 0,
        multa: sumar(mul, (x) => x.monto),
      }
    })
    .filter((f) => f.persona.activo || f.vino || f.intereses || f.abono || f.multa)
}

// ---------- Resumen por periodo (mes o ciclo completo) ----------

export interface FilaPeriodo {
  persona: Persona
  asistencias: number
  ahorro: number
  ahorroAcumulado: number
  cajaChica: number
  rifa: number
  multasPagadas: number
  multasPendientes: number
  intereses: number
  abonos: number
  prestado: number
  debe: number
}

export interface ResumenPeriodo {
  periodo: Periodo
  reuniones: Sesion[]
  filas: FilaPeriodo[]
  totales: {
    ahorro: number
    cajaChica: number
    rifa: number
    multasPagadas: number
    multasPendientes: number
    interesesChica: number
    interesesGrande: number
    abonos: number
    prestado: number
    recibido: number
  }
  acumulado: {
    ahorro: number
    cajaChica: number
    rifa: number
    multas: number
    interesesChica: number
    interesesGrande: number
    porCobrar: number
  }
  detallePrestamos: { fecha: FechaISO; libreta: number; nombre: string; caja: string; monto: number; tasa: number; plazo: number; nota: string }[]
  detallePagos: { fecha: FechaISO; libreta: number; nombre: string; caja: string; interes: number; abono: number; saldo: number; nota: string }[]
  detalleMultas: { fecha: FechaISO; libreta: number; nombre: string; descripcion: string; monto: number; estado: string }[]
}

export function resumenPeriodo(d: Datos, periodo: Periodo): ResumenPeriodo {
  const ix = indices(d)
  const { desde, hasta } = periodo
  const fechaAsis = (a: Asistencia) => ix.fechaSesion.get(a.sesionId) ?? ''
  const fechaMulta = (m: Multa) => ix.fechaSesion.get(m.sesionId) ?? m.fechaPago ?? ''
  const esChica = (x: PagoPrestamo) => x.interesACajaChica || ix.prestamo.get(x.prestamoId)?.caja === 'chica'
  const nombre = (l: number) => ix.persona.get(l)?.nombre ?? `Libreta ${l}`

  const asisP = d.asistencias.filter((a) => enRango(fechaAsis(a), desde, hasta))
  const asisHasta = d.asistencias.filter((a) => fechaAsis(a) <= hasta)
  const multasPagadasP = d.multas.filter((m) => m.pagada && enRango(m.fechaPago, desde, hasta))
  const multasPendHasta = d.multas.filter((m) => fechaMulta(m) <= hasta && (!m.pagada || (m.fechaPago ?? '') > hasta))
  const pagosP = d.pagos.filter((x) => enRango(x.fecha, desde, hasta))
  const prestP = d.prestamos.filter((p) => enRango(p.fecha, desde, hasta))

  const filas: FilaPeriodo[] = d.personas
    .map((p) => {
      const l = p.libreta
      const mias = asisP.filter((a) => a.libreta === l)
      return {
        persona: p,
        asistencias: mias.length,
        ahorro: sumar(mias, (a) => a.ahorro),
        ahorroAcumulado: sumar(
          asisHasta.filter((a) => a.libreta === l),
          (a) => a.ahorro,
        ),
        cajaChica: sumar(mias, (a) => a.cajaChica),
        rifa: sumar(mias, (a) => a.rifa),
        multasPagadas: sumar(
          multasPagadasP.filter((m) => m.libreta === l),
          (m) => m.monto,
        ),
        multasPendientes: sumar(
          multasPendHasta.filter((m) => m.libreta === l),
          (m) => m.monto,
        ),
        intereses: sumar(
          pagosP.filter((x) => x.libreta === l),
          (x) => x.interes,
        ),
        abonos: sumar(
          pagosP.filter((x) => x.libreta === l),
          (x) => x.abono,
        ),
        prestado: sumar(
          prestP.filter((x) => x.libreta === l && !x.origenId),
          (x) => x.monto,
        ),
        debe: deudaAl(d, ix, l, hasta),
      }
    })
    .filter((f) => f.persona.activo || f.ahorroAcumulado || f.asistencias || f.debe || f.multasPendientes || f.intereses)

  const t = (k: keyof Omit<FilaPeriodo, 'persona'>) => sumar(filas, (f) => f[k] as number)
  const totales = {
    ahorro: t('ahorro'),
    cajaChica: t('cajaChica'),
    rifa: t('rifa'),
    multasPagadas: t('multasPagadas'),
    multasPendientes: t('multasPendientes'),
    interesesChica: sumar(pagosP.filter(esChica), (x) => x.interes),
    interesesGrande: sumar(
      pagosP.filter((x) => !esChica(x)),
      (x) => x.interes,
    ),
    abonos: t('abonos'),
    prestado: t('prestado'),
    recibido: 0,
  }
  totales.recibido = redondear(
    totales.ahorro + totales.cajaChica + totales.rifa + totales.multasPagadas + totales.interesesChica + totales.interesesGrande + totales.abonos,
  )

  const pagosHasta = d.pagos.filter((x) => x.fecha <= hasta)
  const acumulado = {
    ahorro: sumar(asisHasta, (a) => a.ahorro),
    cajaChica: sumar(asisHasta, (a) => a.cajaChica),
    rifa: sumar(asisHasta, (a) => a.rifa),
    multas: sumar(
      d.multas.filter((m) => m.pagada && (m.fechaPago ?? '') <= hasta),
      (m) => m.monto,
    ),
    interesesChica: sumar(pagosHasta.filter(esChica), (x) => x.interes),
    interesesGrande: sumar(
      pagosHasta.filter((x) => !esChica(x)),
      (x) => x.interes,
    ),
    porCobrar: deudaAl(d, ix, null, hasta),
  }

  return {
    periodo,
    reuniones: d.sesiones.filter((s) => s.estado !== 'cancelada' && enRango(s.fecha, desde, hasta)),
    filas,
    totales,
    acumulado,
    detallePrestamos: prestP
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((p) => ({
        fecha: p.fecha,
        libreta: p.libreta,
        nombre: nombre(p.libreta),
        caja: nombreCaja(p.caja),
        monto: p.monto,
        tasa: p.tasaMensual,
        plazo: p.plazoMeses,
        nota: p.origenId ? 'Reestructuración' : (p.nota ?? ''),
      })),
    detallePagos: pagosP
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.libreta - b.libreta)
      .map((x) => ({
        fecha: x.fecha,
        libreta: x.libreta,
        nombre: nombre(x.libreta),
        caja: nombreCaja(ix.prestamo.get(x.prestamoId)?.caja ?? 'chica'),
        interes: x.interes,
        abono: x.abono,
        saldo: x.saldoDespues,
        nota: [x.interesDoble && 'interés doble', x.interesACajaChica && 'interés a caja chica'].filter(Boolean).join(', '),
      })),
    detalleMultas: d.multas
      .filter((m) => enRango(fechaMulta(m), desde, hasta) || (m.pagada && enRango(m.fechaPago, desde, hasta)))
      .sort((a, b) => fechaMulta(a).localeCompare(fechaMulta(b)) || a.libreta - b.libreta)
      .map((m) => ({
        fecha: fechaMulta(m),
        libreta: m.libreta,
        nombre: nombre(m.libreta),
        descripcion: m.descripcion || NOMBRE_MULTA[m.tipo],
        monto: m.monto,
        estado: m.pagada ? `Pagada ${fechaCorta(m.fechaPago)}` : 'Pendiente',
      })),
  }
}

// ---------- Movimientos de una persona (su historial de dinero) ----------

export interface Movimiento {
  fecha: FechaISO
  concepto: string
  detalle: string
  entra: number // dinero que la persona entregó al grupo
  sale: number // dinero que el grupo le entregó (préstamos)
}

export function movimientosPersona(d: Datos, libreta: number): Movimiento[] {
  const ix = indices(d)
  const lista: Movimiento[] = []
  for (const a of d.asistencias.filter((x) => x.libreta === libreta)) {
    const f = ix.fechaSesion.get(a.sesionId) ?? ''
    if (a.ahorro) lista.push({ fecha: f, concepto: 'Ahorro', detalle: a.hora ? `Llegó ${a.hora}${a.tarde ? ' (tarde)' : ''}` : '', entra: a.ahorro, sale: 0 })
    if (a.cajaChica) lista.push({ fecha: f, concepto: 'Caja chica', detalle: '', entra: a.cajaChica, sale: 0 })
    if (a.rifa) lista.push({ fecha: f, concepto: 'Rifa', detalle: '', entra: a.rifa, sale: 0 })
  }
  for (const m of d.multas.filter((x) => x.libreta === libreta)) {
    if (m.pagada) lista.push({ fecha: m.fechaPago ?? '', concepto: 'Multa pagada', detalle: m.descripcion, entra: m.monto, sale: 0 })
    else lista.push({ fecha: ix.fechaSesion.get(m.sesionId) ?? '', concepto: 'Multa pendiente', detalle: m.descripcion, entra: 0, sale: 0 })
  }
  for (const p of d.prestamos.filter((x) => x.libreta === libreta)) {
    lista.push({
      fecha: p.fecha,
      concepto: p.origenId ? 'Préstamo (reestructuración)' : 'Préstamo recibido',
      detalle: `${nombreCaja(p.caja)} · ${p.tasaMensual}% mensual · ${p.plazoMeses} meses`,
      entra: 0,
      sale: p.origenId ? 0 : p.monto,
    })
  }
  for (const x of d.pagos.filter((y) => y.libreta === libreta)) {
    const caja = nombreCaja(ix.prestamo.get(x.prestamoId)?.caja ?? 'chica')
    if (x.interes)
      lista.push({ fecha: x.fecha, concepto: 'Interés', detalle: `${caja}${x.interesDoble ? ' · doble' : ''}${x.interesACajaChica ? ' · a caja chica' : ''}`, entra: x.interes, sale: 0 })
    if (x.abono) lista.push({ fecha: x.fecha, concepto: 'Abono a préstamo', detalle: `${caja} · queda debiendo ${x.saldoDespues.toFixed(2)}`, entra: x.abono, sale: 0 })
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha))
}
