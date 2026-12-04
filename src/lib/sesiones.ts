import { db, idSesion, obtenerAjustes, type Sesion } from '../db'
import { hoyISO, sumarDias, diaSemana, deISO } from './formato'
import { nombreFeriado } from './feriados'

/**
 * Crea las sesiones semanales (viernes) entre la fecha de inicio y la de cierre.
 * - Las que ya existen no se tocan (así no se pierden cambios por días festivos).
 * - Si un viernes es feriado, se le pone una nota para que el administrador decida si la mueve.
 * - Las sesiones fuera del ciclo que no tienen ningún registro se eliminan.
 */
/** Si ya se está generando, se espera esa misma vez (evita meter dos veces el mismo viernes). */
let enCurso: Promise<number> | null = null
export function generarCalendario(): Promise<number> {
  enCurso ??= generar().finally(() => {
    enCurso = null
  })
  return enCurso
}

async function generar(): Promise<number> {
  const a = await obtenerAjustes()
  let f = a.fechaInicio
  // Avanzar hasta el primer día de reunión
  while (diaSemana(f) !== a.diaReunion) f = sumarDias(f, 1)

  const todas = await db.sesiones.toArray()
  const existentes = new Set(todas.map((s) => s.fechaOriginal))
  const nuevas: Sesion[] = []
  while (f <= a.fechaCierre) {
    if (!existentes.has(f)) {
      const feriado = nombreFeriado(f)
      nuevas.push({ id: idSesion(f), fechaOriginal: f, fecha: f, estado: 'pendiente', ...(feriado ? { nota: `Feriado: ${feriado}` } : {}) })
    }
    f = sumarDias(f, 7)
  }

  await db.transaction('rw', [db.sesiones, db.asistencias, db.multas, db.pagos], async () => {
    // Quitar reuniones fuera del ciclo que estén vacías (por ejemplo, si se cambiaron las fechas del ciclo)
    const fuera = todas.filter((s) => s.fechaOriginal < a.fechaInicio || s.fechaOriginal > a.fechaCierre)
    for (const s of fuera) {
      const usada =
        (await db.asistencias.where({ sesionId: s.id }).count()) +
        (await db.multas.where({ sesionId: s.id }).count()) +
        (await db.pagos.where({ sesionId: s.id }).count())
      if (!usada) await db.sesiones.delete(s.id)
    }
    if (nuevas.length) await db.sesiones.bulkAdd(nuevas)
  })
  return nuevas.length
}

export function ordenarSesiones(s: Sesion[]): Sesion[] {
  return [...s].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

/**
 * La sesión "de hoy": la que cae hoy; si no hay, la próxima pendiente;
 * si ya pasaron todas, la última.
 */
export function sesionSugerida(sesiones: Sesion[]): Sesion | undefined {
  const hoy = hoyISO()
  const activas = ordenarSesiones(sesiones.filter((s) => s.estado !== 'cancelada'))
  return (
    activas.find((s) => s.fecha === hoy) ??
    activas.find((s) => s.fecha > hoy && s.estado === 'pendiente') ??
    [...activas].reverse().find((s) => s.fecha <= hoy) ??
    activas[0]
  )
}

/** Número de semana dentro del ciclo (1, 2, 3...) */
export function numeroSemana(sesiones: Sesion[], s: Sesion): number {
  const activas = ordenarSesiones(sesiones.filter((x) => x.estado !== 'cancelada'))
  return activas.findIndex((x) => x.id === s.id) + 1
}

export function esFechaMovida(s: Sesion): boolean {
  return s.fecha !== s.fechaOriginal
}

export function diasEntre(a: string, b: string): number {
  return Math.round((deISO(b).getTime() - deISO(a).getTime()) / 86400000)
}
