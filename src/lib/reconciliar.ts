import { anotar, db, obtenerAjustes, type FechaISO, type Id, type Multa, type PagoPrestamo, type TipoMulta } from '../db'
import { fechaCorta, fechaMedia, porRegistro, q, redondear, sumar } from './formato'
import { calcularCaja } from './caja'
import { estadoPrestamo } from './prestamos'
import { cargarDatos } from './reportes'

/**
 * Reconciliación: con varios aparatos trabajando sin internet, al juntar los datos pueden quedar
 * multas que ya no corresponden o registros repetidos. Aquí se arreglan solas las cosas seguras
 * (multas automáticas sin pagar) y se avisan al administrador las que necesitan una decisión.
 *
 * `reconciliar()` arregla (idempotente: correrla dos veces, o en dos aparatos, da lo mismo).
 * `buscarAlertas()` solo lee (sirve para `useLiveQuery`).
 */

/** Multas que el sistema crea por su cuenta y que pueden repetirse si dos aparatos cierran el mismo día. */
const TIPOS_FALTA: TipoMulta[] = ['semanal', 'no_asistio']
const TIPOS_AUTOMATICOS: TipoMulta[] = ['semanal', 'no_asistio', 'tarde']

export interface RegistroCobro {
  id: Id
  quien?: string
  hora: string
  ahorro: number
  /** Multa semanal (cajaChica + rifa) cobrada en ese registro */
  semanal: number
  tarde: boolean
}

export interface CobroDoble {
  sesionId: Id
  fecha: FechaISO
  libreta: number
  nombre: string
  /** Del más temprano al más tardío: el primero es el que se conserva */
  registros: RegistroCobro[]
}

export interface MultaDeFaltaPagada {
  multaId: Id
  sesionId: Id
  fecha: FechaISO
  libreta: number
  nombre: string
  tipo: TipoMulta
  monto: number
  /** Quién registró que sí llegó */
  registradoPor?: string
}

export interface MultaDoblePagada {
  sesionId: Id
  fecha: FechaISO
  libreta: number
  nombre: string
  tipo: TipoMulta
  /** La que se conserva */
  conservadaId: Id
  /** Las pagadas de más */
  sobrantes: { id: Id; monto: number }[]
  /** Total a devolver */
  monto: number
}

export interface PagoDeMas {
  prestamoId: Id
  caja: 'chica' | 'grande'
  libreta: number
  nombre: string
  /** Lo que se pagó de más */
  monto: number
}

export interface RegistroPago {
  id: Id
  quien?: string
  interes: number
  abono: number
  registradoEn?: string
}

export interface PagoDoble {
  prestamoId: Id
  caja: 'chica' | 'grande'
  libreta: number
  nombre: string
  sesionId?: Id
  fecha: FechaISO
  /** Del más antiguo al más reciente: el último es el que se devuelve */
  pagos: RegistroPago[]
}

export interface CajaNegativa {
  fechas: { fecha: FechaISO; disponible: number }[]
  /** El peor día */
  peor: { fecha: FechaISO; disponible: number }
}

export interface Alertas {
  cobroDoble: CobroDoble[]
  multaFaltaPagada: MultaDeFaltaPagada[]
  multaDoblePagada: MultaDoblePagada[]
  pagoDeMas: PagoDeMas[]
  pagoDoble: PagoDoble[]
  cajaNegativa: CajaNegativa | null
}

export interface Resultado {
  /** Multas quitadas porque la persona sí llegó */
  multasQuitadas: number
  /** Multas automáticas repetidas que se quitaron */
  repetidasQuitadas: number
  alertas: Alertas
}

export const hayAlertas = (a: Alertas) =>
  a.cobroDoble.length > 0 || a.multaFaltaPagada.length > 0 || a.multaDoblePagada.length > 0 || a.pagoDeMas.length > 0 || a.pagoDoble.length > 0 || !!a.cajaNegativa

/** Hora más temprana primero; sin hora, al final; si empatan, el que se registró antes. */
const porHora = (a: { hora: string; id: string; registradoEn?: string }, b: { hora: string; id: string; registradoEn?: string }) =>
  (a.hora || '99:99').localeCompare(b.hora || '99:99') || porRegistro(a, b)

/** Lo mismo que se ve en la libreta: número de la multa más corto primero (la "menor" por id). */
const porId = (a: Multa, b: Multa) => a.id.localeCompare(b.id)

interface Quitar {
  multa: Multa
  motivo: 'llego' | 'repetida'
  /** Quién registró la llegada (si el motivo es que llegó) */
  llegoRegistradoPor?: string
}

/** Decide qué multas sobran y qué queda para el administrador. No toca la base. */
function planear(
  multas: Multa[],
  asistencias: { sesionId: Id; libreta: number; id: string; hora: string; registradoEn?: string; registradoPor?: string }[],
  nombre: (libreta: number) => string,
  fecha: (sesionId: Id) => FechaISO,
) {
  const quitar: Quitar[] = []
  const faltaPagada: MultaDeFaltaPagada[] = []
  const doblePagada: MultaDoblePagada[] = []

  const clave = (sesionId: Id, libreta: number) => `${sesionId}|${libreta}`
  const llegadas = new Map<string, typeof asistencias>()
  for (const a of asistencias) {
    const k = clave(a.sesionId, a.libreta)
    llegadas.set(k, [...(llegadas.get(k) ?? []), a])
  }

  // a) Multa por falta de alguien que sí llegó
  const restantes: Multa[] = []
  const cubiertasPorA = new Set<string>()
  for (const m of multas) {
    const reg = TIPOS_FALTA.includes(m.tipo) ? llegadas.get(clave(m.sesionId, m.libreta)) : undefined
    if (!reg) {
      restantes.push(m)
      continue
    }
    const primero = [...reg].sort(porHora)[0]
    if (!m.pagada) quitar.push({ multa: m, motivo: 'llego', llegoRegistradoPor: primero.registradoPor })
    else {
      cubiertasPorA.add(m.id)
      faltaPagada.push({ multaId: m.id, sesionId: m.sesionId, fecha: fecha(m.sesionId), libreta: m.libreta, nombre: nombre(m.libreta), tipo: m.tipo, monto: m.monto, registradoPor: primero.registradoPor })
    }
  }

  // b) Multas automáticas repetidas (misma reunión, libreta y tipo)
  const grupos = new Map<string, Multa[]>()
  for (const m of restantes.concat(multas.filter((x) => cubiertasPorA.has(x.id)))) {
    if (!TIPOS_AUTOMATICOS.includes(m.tipo)) continue
    const k = `${m.sesionId}|${m.libreta}|${m.tipo}`
    grupos.set(k, [...(grupos.get(k) ?? []), m])
  }
  for (const grupo of grupos.values()) {
    if (grupo.length < 2) continue
    const pagadas = grupo.filter((m) => m.pagada).sort(porId)
    const sinPagar = grupo.filter((m) => !m.pagada).sort(porId)
    // Se conserva la pagada si la hay; si no, la de id menor
    const conservada = pagadas[0] ?? sinPagar[0]
    for (const m of sinPagar) if (m !== conservada) quitar.push({ multa: m, motivo: 'repetida' })
    // Dos o más pagadas: hay dinero de más (si ya se avisó como "pagó la falta y sí llegó", no se repite)
    const sobrantes = pagadas.slice(1).filter((m) => !cubiertasPorA.has(m.id))
    if (sobrantes.length) {
      doblePagada.push({
        sesionId: conservada.sesionId,
        fecha: fecha(conservada.sesionId),
        libreta: conservada.libreta,
        nombre: nombre(conservada.libreta),
        tipo: conservada.tipo,
        conservadaId: conservada.id,
        sobrantes: sobrantes.map((m) => ({ id: m.id, monto: m.monto })),
        monto: redondear(sumar(sobrantes, (m) => m.monto)),
      })
    }
  }
  return { quitar, faltaPagada, doblePagada }
}

/**
 * Pagos de un mismo préstamo y reunión: ¿parecen un cobro repetido?
 * Solo si los registraron cobradores distintos (cada uno en su aparato, sin verse).
 * Un mismo cobrador puede cobrar el interés y luego un abono aparte: eso es normal.
 */
function hayCobroDoble(pagos: { registradoPor?: string }[]): boolean {
  return new Set(pagos.map((p) => p.registradoPor).filter(Boolean)).size > 1
}

/** Solo lectura: lo que necesita decisión de una persona. */
export async function buscarAlertas(): Promise<Alertas> {
  const [d, ajustes] = await Promise.all([cargarDatos(), obtenerAjustes()])
  const nombre = (l: number) => d.personas.find((p) => p.libreta === l)?.nombre ?? `Libreta ${l}`
  const fechaDe = new Map(d.sesiones.map((s) => [s.id, s.fecha]))
  const fecha = (id: Id) => fechaDe.get(id) ?? ''

  // Cobro doble: misma reunión y libreta con 2 o más registros
  const porLlegada = new Map<string, typeof d.asistencias>()
  for (const a of d.asistencias) {
    const k = `${a.sesionId}|${a.libreta}`
    porLlegada.set(k, [...(porLlegada.get(k) ?? []), a])
  }
  const cobroDoble: CobroDoble[] = []
  for (const lista of porLlegada.values()) {
    if (lista.length < 2) continue
    const orden = [...lista].sort(porHora)
    cobroDoble.push({
      sesionId: orden[0].sesionId,
      fecha: fecha(orden[0].sesionId),
      libreta: orden[0].libreta,
      nombre: nombre(orden[0].libreta),
      registros: orden.map((a) => ({ id: a.id, quien: a.registradoPor, hora: a.hora, ahorro: a.ahorro, semanal: redondear(a.cajaChica + a.rifa), tarde: a.tarde })),
    })
  }
  cobroDoble.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.libreta - b.libreta)

  const plan = planear(d.multas, d.asistencias, nombre, fecha)

  // Préstamos con más abonos que el monto
  const pagoDeMas: PagoDeMas[] = []
  for (const p of d.prestamos) {
    const demas = redondear(estadoPrestamo(p, d.pagos).totalAbonado - p.monto)
    if (demas > 0.009) pagoDeMas.push({ prestamoId: p.id, caja: p.caja, libreta: p.libreta, nombre: nombre(p.libreta), monto: demas })
  }

  // Cobro doble de un préstamo: dos o más pagos del mismo préstamo en la misma reunión (o el mismo día, si no hay reunión)
  // registrados por cobradores distintos. Pagos en reuniones distintas son normales.
  const porPago = new Map<string, typeof d.pagos>()
  for (const x of d.pagos) {
    const k = `${x.prestamoId}|${x.sesionId ?? 'f' + x.fecha}`
    porPago.set(k, [...(porPago.get(k) ?? []), x])
  }
  const pagoDoble: PagoDoble[] = []
  for (const lista of porPago.values()) {
    if (lista.length < 2) continue
    const orden = [...lista].sort(porRegistro)
    const prestamo = d.prestamos.find((p) => p.id === orden[0].prestamoId)
    if (!prestamo || !hayCobroDoble(orden)) continue
    pagoDoble.push({
      prestamoId: prestamo.id,
      caja: prestamo.caja,
      libreta: prestamo.libreta,
      nombre: nombre(prestamo.libreta),
      sesionId: orden[0].sesionId,
      fecha: orden[0].sesionId ? fecha(orden[0].sesionId) || orden[0].fecha : orden[0].fecha,
      pagos: orden.map((x) => ({ id: x.id, quien: x.registradoPor, interes: x.interes, abono: x.abono, registradoEn: x.registradoEn })),
    })
  }
  pagoDoble.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.libreta - b.libreta)

  // Caja en negativo (misma cuenta que Reportes → Caja)
  const negativos = calcularCaja(d, ajustes).dias.filter((x) => x.disponible < 0).map((x) => ({ fecha: x.fecha, disponible: x.disponible }))
  const cajaNegativa: CajaNegativa | null = negativos.length ? { fechas: negativos, peor: negativos.reduce((a, b) => (b.disponible < a.disponible ? b : a)) } : null

  return { cobroDoble, multaFaltaPagada: plan.faltaPagada, multaDoblePagada: plan.doblePagada, pagoDeMas, pagoDoble, cajaNegativa }
}

let enCurso: Promise<Resultado> | null = null

/**
 * Arregla lo que se puede arreglar solo: quita las multas de falta de quien sí llegó y las multas
 * automáticas repetidas, siempre que no estén pagadas. Anota cada cambio en el historial ("automático: …").
 * Si ya hay una corriendo, espera a esa.
 */
export function reconciliar(): Promise<Resultado> {
  if (!enCurso) enCurso = ejecutar().finally(() => (enCurso = null))
  return enCurso
}

async function ejecutar(): Promise<Resultado> {
  const quitadas: { q: Quitar; nombre: string; fecha: FechaISO }[] = []
  await db.transaction('rw', [db.multas, db.asistencias, db.personas, db.sesiones], async () => {
    const [multas, asistencias, personas, sesiones] = await Promise.all([db.multas.toArray(), db.asistencias.toArray(), db.personas.toArray(), db.sesiones.toArray()])
    const nombre = (l: number) => personas.find((p) => p.libreta === l)?.nombre ?? `Libreta ${l}`
    const fechaDe = new Map(sesiones.map((s) => [s.id, s.fecha]))
    const { quitar } = planear(multas, asistencias, nombre, (id) => fechaDe.get(id) ?? '')
    if (!quitar.length) return
    await db.multas.bulkDelete(quitar.map((x) => x.multa.id))
    for (const x of quitar) quitadas.push({ q: x, nombre: nombre(x.multa.libreta), fecha: fechaDe.get(x.multa.sesionId) ?? '' })
  })

  for (const { q: x, nombre, fecha } of quitadas) {
    const m = x.multa
    const cuando = fecha ? fechaCorta(fecha) : 'esa reunión'
    await anotar(
      'multa',
      x.motivo === 'llego'
        ? `automático: Se quitó la multa por falta de ${nombre} (libreta ${m.libreta}) del ${cuando}: sí llegó${x.llegoRegistradoPor ? ` (registrado por ${x.llegoRegistradoPor})` : ''}`
        : `automático: Se quitó una multa repetida de ${nombre} (libreta ${m.libreta}) del ${cuando}: "${m.descripcion}" estaba dos veces (dos cierres del mismo día)`,
      { libreta: m.libreta, monto: m.monto },
    )
  }

  return {
    multasQuitadas: quitadas.filter((x) => x.q.motivo === 'llego').length,
    repetidasQuitadas: quitadas.filter((x) => x.q.motivo === 'repetida').length,
    alertas: await buscarAlertas(),
  }
}

// ---------------------------------------------------------------------------
// Decisiones del administrador
// ---------------------------------------------------------------------------

/** Dinero que se recibió en un registro de cobro (ahorro + multa semanal). */
const dineroDe = (a: { ahorro: number; cajaChica: number; rifa: number }) => redondear(a.ahorro + a.cajaChica + a.rifa)

/**
 * Cobro doble → un solo registro (el de hora más temprana) con todo el dinero recibido como ahorro.
 * Devuelve un mensaje corto para mostrar, o null si ya no había nada que juntar.
 */
export async function juntarCobroDoble(c: CobroDoble): Promise<string | null> {
  let juntado = 0
  let conservadoId: Id | null = null
  await db.transaction('rw', db.asistencias, async () => {
    const todos = (await db.asistencias.where('[sesionId+libreta]').equals([c.sesionId, c.libreta]).toArray()).sort((a, b) => (a.hora || '99:99').localeCompare(b.hora || '99:99') || porRegistro(a, b))
    if (todos.length < 2) return
    const [quedan, ...otros] = todos
    juntado = redondear(sumar(otros, dineroDe))
    const atrasado = redondear((quedan.ahorroAtrasado ?? 0) + sumar(otros, (o) => o.ahorroAtrasado ?? 0))
    const de = [...new Set([...(quedan.ahorroAtrasadoDe ?? []), ...otros.flatMap((o) => o.ahorroAtrasadoDe ?? [])])]
    const nota = `Se unieron ${todos.length} registros de la misma llegada: ${q(juntado)} más como ahorro extra (${otros.map((o) => `${o.registradoPor ?? 'sin nombre'} ${o.hora}`).join(', ')}).`
    await db.asistencias.update(quedan.id, {
      ahorro: redondear(quedan.ahorro + juntado),
      nota: quedan.nota ? `${quedan.nota} · ${nota}` : nota,
      ...(atrasado > 0 ? { ahorroAtrasado: atrasado, ahorroAtrasadoDe: de } : {}),
    })
    await db.asistencias.bulkDelete(otros.map((o) => o.id))
    conservadoId = quedan.id
  })
  if (!conservadoId) return null
  await anotar('correccion', `${c.nombre} · ${fechaCorta(c.fecha)}: cobro doble unido en un solo registro; ${q(juntado)} más como ahorro extra`, { libreta: c.libreta, monto: juntado })
  return `Unido: ${q(juntado)} más como ahorro extra`
}

/** Cobro doble → se conserva el de hora más temprana; lo demás se devolvió a la persona (el dinero sale de quien lo recibió de más). */
export async function devolverCobroDoble(c: CobroDoble): Promise<string | null> {
  let devuelto = 0
  let hubo = false
  await db.transaction('rw', db.asistencias, async () => {
    const todos = (await db.asistencias.where('[sesionId+libreta]').equals([c.sesionId, c.libreta]).toArray()).sort((a, b) => (a.hora || '99:99').localeCompare(b.hora || '99:99') || porRegistro(a, b))
    if (todos.length < 2) return
    const otros = todos.slice(1)
    devuelto = redondear(sumar(otros, dineroDe))
    await db.asistencias.bulkDelete(otros.map((o) => o.id))
    hubo = true
  })
  if (!hubo) return null
  await anotar(
    'correccion',
    `${c.nombre} · ${fechaCorta(c.fecha)}: cobro doble; se conservó el primero y se devolvió ${q(devuelto)} a la persona (lo tenía ${[...new Set(c.registros.slice(1).map((r) => r.quien ?? 'sin nombre'))].join(', ')})`,
    { libreta: c.libreta, monto: devuelto },
  )
  return `Se quitó el cobro de más: devuelva ${q(devuelto)}`
}

/** Borra multas pagadas de más (el dinero se devuelve a la persona) y lo anota. */
export async function devolverMultas(ids: Id[], libreta: number, nombre: string, fecha: FechaISO, motivo: string): Promise<string | null> {
  let total = 0
  await db.transaction('rw', db.multas, async () => {
    const m = (await db.multas.bulkGet(ids)).filter((x): x is Multa => !!x && x.pagada)
    total = redondear(sumar(m, (x) => x.monto))
    await db.multas.bulkDelete(m.map((x) => x.id))
  })
  if (!total) return null
  await anotar('correccion', `${nombre} (libreta ${libreta}) · ${fechaMedia(fecha)}: se devolvió ${q(total)} (${motivo})`, { libreta, monto: total })
  return `Devuelva ${q(total)}`
}

/** Borra un pago y recalcula los saldos de los pagos siguientes (y reabre el préstamo si ya no queda pagado). */
export async function borrarPago(pago: PagoPrestamo) {
  await db.transaction('rw', db.pagos, db.prestamos, async () => {
    await db.pagos.delete(pago.id)
    const p = await db.prestamos.get(pago.prestamoId)
    if (!p) return
    const resto = (await db.pagos.where({ prestamoId: p.id }).toArray()).sort((a, b) => a.fecha.localeCompare(b.fecha) || porRegistro(a, b))
    let saldo = p.monto
    for (const r of resto) {
      saldo = redondear(saldo - r.abono)
      if (r.saldoDespues !== saldo) await db.pagos.update(r.id, { saldoDespues: saldo })
    }
    if (p.estado === 'pagado' && saldo > 0) await db.prestamos.update(p.id, { estado: 'activo' })
  })
}

/** Cobro doble de un préstamo: se borra el pago más reciente (el dinero se devuelve a la persona) y queda anotado. */
export async function devolverPagoDoble(c: PagoDoble): Promise<string | null> {
  const todos = (await db.pagos.where({ prestamoId: c.prestamoId }).toArray()).filter((x) => (c.sesionId ? x.sesionId === c.sesionId : !x.sesionId && x.fecha === c.fecha)).sort(porRegistro)
  if (todos.length < 2) return null
  const borrado = todos[todos.length - 1]
  await borrarPago(borrado)
  const total = redondear(borrado.interes + borrado.abono)
  await anotar(
    'correccion',
    `${c.nombre} (libreta ${c.libreta}) · ${fechaMedia(c.fecha)}: pago de préstamo cobrado dos veces; se borró el más reciente (${q(borrado.interes)} de interés y ${q(borrado.abono)} de abono, registrado por ${borrado.registradoPor ?? 'sin nombre'}) y se devolvió ${q(total)}`,
    { libreta: c.libreta, monto: total },
  )
  return `Se quitó el pago de más: devuelva ${q(total)}`
}
