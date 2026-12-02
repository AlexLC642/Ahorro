import type { Ajustes, Asistencia, Multa, PagoPrestamo, Persona, Prestamo } from '../db'
import { redondear, sumar } from './formato'
import { estadoPrestamo } from './prestamos'

export interface DatosCierre {
  personas: Persona[]
  asistencias: Asistencia[]
  multas: Multa[]
  prestamos: Prestamo[]
  pagos: PagoPrestamo[]
}

export interface FilaCierre {
  persona: Persona
  ahorro: number
  elegible: boolean
  parteReparto: number // su parte del fondo general (intereses de caja chica, cuotas, rifa y otras multas)
  parteExtras: number // su parte de la ganancia de los Q2 (tarde y faltas)
  interesesGrande: number // intereses que pagó en caja grande: se le devuelven
  debePrestamos: number
  debeGrande: number
  debeChica: number
  multasPendientes: number
  totalEntregar: number
}

export interface ResultadoCierre {
  /** `total` es el fondo general. `extras` es la ganancia de los Q2 (tarde y faltas): solo suma al total si `extrasAlGeneral`. */
  fondo: { intereses: number; cuotas: number; multas: number; rifa: number; total: number; extras: number }
  elegibles: number
  parte: number
  sobrante: number // centavos que no se pueden dividir parejo (fondo general)
  /** Quienes comparten la ganancia de los Q2 (activos con préstamo de Caja Chica) */
  elegiblesExtras: number
  parteExtras: number
  sobranteExtras: number
  /** true si los Q2 se repartieron con el fondo general (el ajuste lo pide, o nadie prestó de Caja Chica) */
  extrasAlGeneral: boolean
  /** true si el ajuste pedía repartirlos solo entre quienes prestaron pero nadie prestó de Caja Chica */
  extrasSinElegibles: boolean
  filas: FilaCierre[]
}

/**
 * Reglas del grupo:
 * - Los intereses de CAJA CHICA se juntan y se reparten en partes iguales entre los integrantes.
 *   (También entra el último interés de una reestructuración, que va a caja chica.)
 * - Los intereses de CAJA GRANDE son de quien los pagó: se le devuelven.
 * - Si alguien se retira a medio año, solo se le devuelve lo ahorrado.
 * - Los Q2 de llegar tarde y de no asistir (multas PAGADAS de tipo "tarde" y "no_asistio") son una ganancia aparte:
 *   se reparten en partes iguales SOLO entre quienes sacaron al menos un préstamo de Caja Chica (en cualquier estado).
 *   Si nadie prestó de Caja Chica, o el ajuste `extrasSoloCajaChica` está apagado, pasan al fondo general.
 * - El fondo general (intereses de caja chica + cuotas + rifa + las otras multas pagadas: multa semanal, no ahorró,
 *   sin libreta, pérdida de libreta, otras) se reparte entre todos los activos
 *   (o solo entre quienes prestaron de Caja Chica si `soloConPrestamoChica` está prendido).
 * - Cada fondo se redondea hacia abajo al centavo y guarda su propio sobrante.
 * - A lo que se entrega se le descuenta lo que deba (préstamos y multas pendientes).
 */
export function calcularCierre(d: DatosCierre, a: Ajustes): ResultadoCierre {
  const cajaDe = new Map(d.prestamos.map((p) => [p.id!, p.caja]))
  const vaAlFondo = (x: PagoPrestamo) => x.interesACajaChica || cajaDe.get(x.prestamoId) === 'chica'

  const intereses = sumar(d.pagos.filter(vaAlFondo), (x) => x.interes)
  const cuotas = a.reparto.incluirCuotasCaja ? sumar(d.asistencias, (x) => x.cajaChica) : 0
  const pagadas = d.multas.filter((m) => m.pagada)
  const esQ2 = (m: Multa) => m.tipo === 'tarde' || m.tipo === 'no_asistio'
  // Los Q2 siempre forman su fondo; el ajuste "incluirMultas" solo controla las otras multas
  const extras = sumar(pagadas.filter(esQ2), (m) => m.monto)
  const multas = a.reparto.incluirMultas
    ? sumar(
        pagadas.filter((m) => !esQ2(m)),
        (m) => m.monto,
      )
    : 0
  const rifa = a.reparto.incluirRifa ? sumar(d.asistencias, (x) => x.rifa) : 0

  const conPrestamoChica = new Set(d.prestamos.filter((p) => p.caja === 'chica').map((p) => p.libreta))
  const extrasEligible = (p: Persona) => p.activo && conPrestamoChica.has(p.libreta)
  const elegiblesExtras = d.personas.filter(extrasEligible).length
  const extrasSinElegibles = a.reparto.extrasSoloCajaChica && elegiblesExtras === 0
  const extrasAlGeneral = !a.reparto.extrasSoloCajaChica || elegiblesExtras === 0
  const extrasSeparados = extrasAlGeneral ? 0 : extras
  const parteExtras = extrasSeparados && elegiblesExtras ? Math.floor((extrasSeparados / elegiblesExtras) * 100) / 100 : 0
  const sobranteExtras = extrasSeparados ? redondear(extrasSeparados - parteExtras * elegiblesExtras) : 0

  const total = redondear(intereses + cuotas + multas + rifa + (extrasAlGeneral ? extras : 0))

  const esElegible = (p: Persona) => p.activo && (!a.reparto.soloConPrestamoChica || conPrestamoChica.has(p.libreta))
  const elegibles = d.personas.filter(esElegible).length
  const parte = elegibles ? Math.floor((total / elegibles) * 100) / 100 : 0
  const sobrante = redondear(total - parte * elegibles)

  const filas = d.personas.map((persona) => {
    const lib = persona.libreta
    const ahorro = sumar(
      d.asistencias.filter((x) => x.libreta === lib),
      (x) => x.ahorro,
    )
    const elegible = esElegible(persona)
    const parteReparto = elegible ? parte : 0
    const parteEx = !extrasAlGeneral && extrasEligible(persona) ? parteExtras : 0
    const interesesGrande = persona.activo
      ? sumar(
          d.pagos.filter((x) => x.libreta === lib && !vaAlFondo(x)),
          (x) => x.interes,
        )
      : 0
    const debeEn = (caja: Prestamo['caja']) =>
      sumar(
        d.prestamos.filter((p) => p.libreta === lib && p.estado === 'activo' && p.caja === caja),
        (p) => estadoPrestamo(p, d.pagos).saldo,
      )
    const debeGrande = debeEn('grande')
    const debeChica = debeEn('chica')
    const debePrestamos = redondear(debeGrande + debeChica)
    const multasPendientes = sumar(
      d.multas.filter((m) => m.libreta === lib && !m.pagada),
      (m) => m.monto,
    )
    return {
      persona,
      ahorro,
      elegible,
      parteReparto,
      parteExtras: parteEx,
      interesesGrande,
      debePrestamos,
      debeGrande,
      debeChica,
      multasPendientes,
      totalEntregar: redondear(ahorro + parteReparto + parteEx + interesesGrande - debePrestamos - multasPendientes),
    }
  })

  return {
    fondo: { intereses, cuotas, multas, rifa, total, extras },
    elegibles,
    parte,
    sobrante,
    elegiblesExtras,
    parteExtras,
    sobranteExtras,
    extrasAlGeneral,
    extrasSinElegibles,
    filas,
  }
}
