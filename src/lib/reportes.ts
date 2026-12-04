import { db, NOMBRE_MULTA, type Ajustes, type Asistencia, type FechaISO, type Id, type Multa, type PagoPrestamo, type Persona, type Prestamo, type Salida, type Sesion } from '../db'
import { deISO, fechaCorta, q, redondear, sumar } from './formato'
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
  const fechaSesion = new Map(d.sesiones.map((s) => [s.id, s.fecha]))
  const persona = new Map(d.personas.map((p) => [p.libreta, p]))
  const prestamo = new Map(d.prestamos.map((p) => [p.id, p]))
  // Fecha en que un préstamo se cerró por reestructuración (= fecha del préstamo nuevo)
  const cerradoEl = new Map<Id, FechaISO>()
  for (const p of d.prestamos) if (p.origenId) cerradoEl.set(p.origenId, p.fecha)
  return { fechaSesion, persona, prestamo, cerradoEl }
}

/** Lo que una persona debe de préstamos en una fecha dada. */
function deudaAl(d: Datos, ix: ReturnType<typeof indices>, libreta: number | null, hasta: FechaISO, caja?: Prestamo['caja']): number {
  let total = 0
  for (const p of d.prestamos) {
    if (libreta != null && p.libreta !== libreta) continue
    if (caja && p.caja !== caja) continue
    if (p.fecha > hasta) continue
    const cerrado = ix.cerradoEl.get(p.id)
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

/** Monto por caja: la Caja Grande y la Caja Chica se llevan siempre por separado. */
export interface PorCaja {
  grande: number
  chica: number
}

export interface FilaListado {
  persona: Persona
  vino: boolean
  hora: string
  tarde: boolean
  ahorro: number
  /** Multa semanal (antes caja chica + rifa) */
  cuota: number
  /** Multas cobradas en la reunión (tarde, sin libreta, atrasadas…) */
  multas: number
  /** cuota + multas: la columna "Multa" del listado */
  multa: number
  prestamo: PorCaja
  interes: PorCaja
  abono: PorCaja
  /** Lo que entregó en total ese día */
  total: number
}

type Indices = ReturnType<typeof indices>
/** El interés va a Caja Chica si el préstamo es de caja chica o si es el último interés de una reestructuración. */
const esPagoChica = (ix: Indices, x: PagoPrestamo) => !!x.interesACajaChica || ix.prestamo.get(x.prestamoId)?.caja === 'chica'
const cajaDePago = (ix: Indices, x: PagoPrestamo): Prestamo['caja'] => ix.prestamo.get(x.prestamoId)?.caja ?? 'chica'

/** Intereses y abonos separados por caja. */
function porCaja(ix: Indices, pagos: PagoPrestamo[]): { interes: PorCaja; abono: PorCaja } {
  const interes = { grande: 0, chica: 0 }
  const abono = { grande: 0, chica: 0 }
  for (const x of pagos) {
    interes[esPagoChica(ix, x) ? 'chica' : 'grande'] += x.interes
    abono[cajaDePago(ix, x)] += x.abono
  }
  return {
    interes: { grande: redondear(interes.grande), chica: redondear(interes.chica) },
    abono: { grande: redondear(abono.grande), chica: redondear(abono.chica) },
  }
}

function prestadoPorCaja(prestamos: Prestamo[]): PorCaja {
  return {
    grande: sumar(
      prestamos.filter((x) => x.caja === 'grande'),
      (x) => x.monto,
    ),
    chica: sumar(
      prestamos.filter((x) => x.caja === 'chica'),
      (x) => x.monto,
    ),
  }
}

export function listadoSemana(d: Datos, sesion: Sesion): FilaListado[] {
  const ix = indices(d)
  return d.personas
    .map((p) => {
      const a = d.asistencias.find((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
      const pg = d.pagos.filter((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
      const prest = d.prestamos.filter((x) => x.libreta === p.libreta && x.fecha === sesion.fecha && !x.origenId)
      const mul = d.multas.filter((x) => x.sesionPagoId === sesion.id && x.libreta === p.libreta && x.pagada)
      const cuota = redondear((a?.cajaChica ?? 0) + (a?.rifa ?? 0))
      const multas = sumar(mul, (x) => x.monto)
      const { interes, abono } = porCaja(ix, pg)
      const ahorro = a?.ahorro ?? 0
      return {
        persona: p,
        vino: !!a,
        hora: a?.hora ?? '',
        tarde: !!a?.tarde,
        ahorro,
        cuota,
        multas,
        multa: redondear(cuota + multas),
        prestamo: prestadoPorCaja(prest),
        interes,
        abono,
        total: redondear(ahorro + cuota + multas + interes.grande + interes.chica + abono.grande + abono.chica),
      }
    })
    .filter((f) => f.persona.activo || f.vino || f.total || f.prestamo.grande || f.prestamo.chica)
}

// ---------- Resumen por periodo (mes o ciclo completo) ----------

export interface FilaPeriodo {
  persona: Persona
  asistencias: number
  ahorro: number
  ahorroAcumulado: number
  cajaChica: number
  rifa: number
  /** Multa semanal pagada en el periodo (cajaChica + rifa) */
  cuota: number
  multasPagadas: number
  multasPendientes: number
  intereses: number
  abonos: number
  prestado: number
  debe: number
  interes: PorCaja
  abono: PorCaja
  prestadoCaja: PorCaja
  debeCaja: PorCaja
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
    abonosChica: number
    abonosGrande: number
    prestado: number
    prestadoChica: number
    prestadoGrande: number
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
    porCobrarChica: number
    porCobrarGrande: number
  }
  detallePrestamos: { fecha: FechaISO; libreta: number; nombre: string; caja: string; monto: number; tasa: number; plazo: number; nota: string }[]
  detallePagos: { fecha: FechaISO; libreta: number; nombre: string; caja: string; interes: number; abono: number; saldo: number; nota: string; doble: boolean }[]
  detalleMultas: { fecha: FechaISO; libreta: number; nombre: string; descripcion: string; monto: number; estado: string }[]
}

export function resumenPeriodo(d: Datos, periodo: Periodo): ResumenPeriodo {
  const ix = indices(d)
  const { desde, hasta } = periodo
  const fechaAsis = (a: Asistencia) => ix.fechaSesion.get(a.sesionId) ?? ''
  const fechaMulta = (m: Multa) => ix.fechaSesion.get(m.sesionId) ?? m.fechaPago ?? ''
  const esChica = (x: PagoPrestamo) => esPagoChica(ix, x)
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
      const misPagos = pagosP.filter((x) => x.libreta === l)
      const misPrest = prestP.filter((x) => x.libreta === l && !x.origenId)
      const { interes, abono } = porCaja(ix, misPagos)
      const debeCaja = { grande: deudaAl(d, ix, l, hasta, 'grande'), chica: deudaAl(d, ix, l, hasta, 'chica') }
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
        cuota: sumar(mias, (a) => a.cajaChica + a.rifa),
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
        prestado: sumar(misPrest, (x) => x.monto),
        debe: redondear(debeCaja.grande + debeCaja.chica),
        interes,
        abono,
        prestadoCaja: prestadoPorCaja(misPrest),
        debeCaja,
      }
    })
    .filter((f) => f.persona.activo || f.ahorroAcumulado || f.asistencias || f.debe || f.multasPendientes || f.intereses)

  const t = (k: 'ahorro' | 'cajaChica' | 'rifa' | 'multasPagadas' | 'multasPendientes' | 'abonos' | 'prestado') => sumar(filas, (f) => f[k])
  const pc = porCaja(ix, pagosP)
  const prestadoP = prestadoPorCaja(prestP.filter((p) => !p.origenId))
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
    abonosChica: pc.abono.chica,
    abonosGrande: pc.abono.grande,
    prestado: t('prestado'),
    prestadoChica: prestadoP.chica,
    prestadoGrande: prestadoP.grande,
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
    porCobrarChica: deudaAl(d, ix, null, hasta, 'chica'),
    porCobrarGrande: deudaAl(d, ix, null, hasta, 'grande'),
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
        caja: nombreCaja(cajaDePago(ix, x)),
        interes: x.interes,
        abono: x.abono,
        saldo: x.saldoDespues,
        doble: !!x.interesDoble,
        nota: [x.interesDoble && 'interés doble', x.interesACajaChica && 'interés a Caja Chica'].filter(Boolean).join(', '),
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
    if (a.cajaChica + a.rifa) lista.push({ fecha: f, concepto: 'Multa semanal', detalle: '', entra: redondear(a.cajaChica + a.rifa), sale: 0 })
  }
  for (const m of d.multas.filter((x) => x.libreta === libreta)) {
    if (m.pagada) lista.push({ fecha: m.fechaPago ?? '', concepto: 'Multa pagada', detalle: m.descripcion, entra: m.monto, sale: 0 })
    else lista.push({ fecha: ix.fechaSesion.get(m.sesionId) ?? '', concepto: 'Multa pendiente', detalle: m.descripcion, entra: 0, sale: 0 })
  }
  for (const p of d.prestamos.filter((x) => x.libreta === libreta)) {
    lista.push({
      fecha: p.fecha,
      concepto: `${p.origenId ? 'Reestructuración' : 'Préstamo'} ${nombreCaja(p.caja)}`,
      detalle: `${p.tasaMensual}% mensual · ${p.plazoMeses} meses`,
      entra: 0,
      sale: p.origenId ? 0 : p.monto,
    })
  }
  for (const x of d.pagos.filter((y) => y.libreta === libreta)) {
    const caja = nombreCaja(cajaDePago(ix, x))
    const notas = [x.interesDoble && 'doble (pagó tarde)', x.interesACajaChica && 'va a Caja Chica'].filter(Boolean).join(' · ')
    if (x.interes) lista.push({ fecha: x.fecha, concepto: `Interés ${caja}`, detalle: notas, entra: x.interes, sale: 0 })
    if (x.abono) lista.push({ fecha: x.fecha, concepto: `Abono ${caja}`, detalle: `Queda debiendo ${q(x.saldoDespues)}`, entra: x.abono, sale: 0 })
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha))
}
