import Dexie from 'dexie'
import { anotar, db, idPersona, idSesion, nuevoId, sinSello, type Id } from '../db'

/**
 * Paso de los datos al formato nuevo (ids de texto, base `grupo-ahorro-nube`).
 * - `convertirRespaldoViejo`: arregla un respaldo con ids numéricos (versión 3 o menos).
 * - `migrarBaseVieja`: copia la base vieja `grupo-ahorro` a la nueva (la vieja NO se borra: queda de respaldo).
 */

const BASE_VIEJA = 'grupo-ahorro'
const TABLAS = ['personas', 'sesiones', 'asistencias', 'multas', 'prestamos', 'pagos', 'ajustes', 'historial', 'salidas', 'usuarios'] as const

type Fila = Record<string, unknown>
type Mapa = Map<number, Id>

export interface Conversion {
  /** Las mismas tablas, con ids de texto y todas las referencias reescritas */
  datos: Record<string, unknown[]>
  /** Usuario viejo (número) → usuario nuevo (id de texto) */
  usuarios: Mapa
}

const filas = (v: unknown): Fila[] => (Array.isArray(v) ? (v as Fila[]) : [])

/** Filas en el orden de su id numérico viejo (las que no lo tienen conservan su lugar, al final). */
function porIdViejo(v: unknown): Fila[] {
  const num = (f: Fila) => (typeof f.id === 'number' ? f.id : Infinity)
  return filas(v)
    .map((f, i) => ({ f, i }))
    .sort((a, b) => (num(a.f) === num(b.f) ? a.i - b.i : num(a.f) < num(b.f) ? -1 : 1))
    .map((x) => x.f)
}

const sinId = (f: Fila): Fila => {
  const { id: _viejo, ...resto } = f
  return resto
}

const referencia = (mapa: Mapa, v: unknown): Id | undefined => (typeof v === 'number' ? mapa.get(v) : undefined)

/** Pone en `campo` el id nuevo; si apunta a algo que no existe, se quita (o queda '' si el campo es obligatorio). */
function reescribir(f: Fila, campo: string, mapa: Mapa, obligatorio: boolean) {
  if (!(campo in f) && !obligatorio) return
  const nuevo = referencia(mapa, f[campo])
  if (nuevo !== undefined) f[campo] = nuevo
  else if (obligatorio) f[campo] = ''
  else delete f[campo]
}

/** Convierte las tablas de un respaldo viejo (ids numéricos) a ids de texto. No cambia el original. */
export function convertirRespaldoViejo(datos: Record<string, unknown>): Conversion {
  const total = TABLAS.reduce((n, t) => n + filas(datos[t]).length, 0)
  // Los ids nuevos siguen el orden de los viejos: cada uno lleva 1 ms más que el anterior (todos antes de "ahora")
  const base = Date.now() - total
  let n = 0
  const generar = (prefijo: string): Id => nuevoId(prefijo, base + n++)

  const salida: Record<string, unknown[]> = { ...datos } as Record<string, unknown[]>
  const mapaSesiones: Mapa = new Map()
  const mapaPrestamos: Mapa = new Map()
  const usuarios: Mapa = new Map()

  // 1) Ids de lo que se referencia desde otras tablas
  const sesiones = porIdViejo(datos.sesiones).map((f) => {
    const id = idSesion(String(f.fechaOriginal))
    if (typeof f.id === 'number') mapaSesiones.set(f.id, id)
    return { id, ...sinId(f) }
  })
  const prestamos = porIdViejo(datos.prestamos).map((f) => {
    const id = generar('pre')
    if (typeof f.id === 'number') mapaPrestamos.set(f.id, id)
    return { id, ...sinId(f) }
  })
  const nuevosUsuarios = porIdViejo(datos.usuarios).map((f) => {
    const id = generar('usu')
    if (typeof f.id === 'number') usuarios.set(f.id, id)
    return { id, ...sinId(f) }
  })

  // 2) Ahorradores, y el resto de tablas con sus referencias reescritas
  if (Array.isArray(datos.personas)) salida.personas = filas(datos.personas).map((f) => ({ id: idPersona(Number(f.libreta)), ...sinId(f) }))
  if (Array.isArray(datos.sesiones)) salida.sesiones = sesiones
  if (Array.isArray(datos.usuarios)) salida.usuarios = nuevosUsuarios
  if (Array.isArray(datos.prestamos)) {
    salida.prestamos = prestamos.map((f) => {
      reescribir(f, 'origenId', mapaPrestamos, false)
      return f
    })
  }
  if (Array.isArray(datos.asistencias)) {
    salida.asistencias = porIdViejo(datos.asistencias).map((f) => {
      const x: Fila = { id: generar('asi'), ...sinId(f) }
      reescribir(x, 'sesionId', mapaSesiones, true)
      if (Array.isArray(x.ahorroAtrasadoDe)) x.ahorroAtrasadoDe = x.ahorroAtrasadoDe.map((s) => referencia(mapaSesiones, s)).filter((s): s is Id => s !== undefined)
      return x
    })
  }
  if (Array.isArray(datos.multas)) {
    salida.multas = porIdViejo(datos.multas).map((f) => {
      const x: Fila = { id: generar('mul'), ...sinId(f) }
      reescribir(x, 'sesionId', mapaSesiones, true)
      reescribir(x, 'sesionPagoId', mapaSesiones, false)
      return x
    })
  }
  if (Array.isArray(datos.pagos)) {
    salida.pagos = porIdViejo(datos.pagos).map((f) => {
      const x: Fila = { id: generar('pag'), ...sinId(f) }
      reescribir(x, 'prestamoId', mapaPrestamos, true)
      reescribir(x, 'sesionId', mapaSesiones, false)
      return x
    })
  }
  if (Array.isArray(datos.salidas)) salida.salidas = porIdViejo(datos.salidas).map((f) => ({ id: generar('sal'), ...sinId(f) }))
  if (Array.isArray(datos.historial)) salida.historial = porIdViejo(datos.historial).map((f) => ({ id: generar('his'), ...sinId(f) }))

  return { datos: salida, usuarios }
}

// ---------- Llaves guardadas en este aparato, una por usuario ----------

/** Pasa lo guardado por usuario (huella, bloqueo por PIN, "no ofrecer huella") del id viejo al nuevo. */
function moverLlavesDeUsuario(usuarios: Mapa) {
  // Mismos nombres que usan biometria.ts, Acceso.tsx y OfrecerHuella.tsx
  const claves = [(id: Id | number) => `llave-biometria-${id}`, (id: Id | number) => `acceso-bloqueo-${id}`, (id: Id | number) => `no-ofrecer-huella-${id}`]
  for (const [viejo, nuevo] of usuarios) {
    for (const clave of claves) {
      for (const almacen of [() => localStorage, () => sessionStorage]) {
        try {
          const a = almacen()
          const v = a.getItem(clave(viejo))
          if (v == null) continue
          a.setItem(clave(nuevo), v)
          a.removeItem(clave(viejo))
        } catch {
          /* sin almacenamiento */
        }
      }
    }
  }
}

// ---------- Base vieja → base nueva ----------

/** Si ya se está migrando, se espera esa misma vez (no se copia dos veces). */
let enCurso: Promise<boolean> | null = null

/** Devuelve true si copió datos. Seguro de llamar varias veces: solo copia si la base nueva está vacía. */
export function migrarBaseVieja(): Promise<boolean> {
  enCurso ??= migrar().finally(() => {
    enCurso = null
  })
  return enCurso
}

/** Este aparato ya decidió qué hacer con su base vieja (copiarla o dejarla): no se vuelve a decidir. */
const CLAVE_RESUELTA = 'base-vieja-resuelta'
const yaResuelta = () => {
  try {
    return localStorage.getItem(CLAVE_RESUELTA) === '1'
  } catch {
    return false
  }
}
const marcarResuelta = () => {
  try {
    localStorage.setItem(CLAVE_RESUELTA, '1')
  } catch {
    /* sin almacenamiento */
  }
}

async function migrar(): Promise<boolean> {
  if (yaResuelta()) return false
  if (!(await Dexie.exists(BASE_VIEJA))) return false
  // La base nueva ya tiene lo de la nube: si trae datos, NO se copia nada (así otro aparato no duplica ni pisa lo del grupo)
  const nubeConDatos = !!((await db.usuarios.count()) || (await db.personas.count()) || (await db.historial.count()))

  // Se abre con el esquema que ya tiene (sin declarar versiones): así no se modifica la base vieja
  const vieja = new Dexie(BASE_VIEJA)
  const datos: Record<string, unknown[]> = {}
  try {
    await vieja.open()
    const existentes = new Set(vieja.tables.map((t) => t.name))
    for (const t of TABLAS) if (existentes.has(t)) datos[t] = await vieja.table(t).toArray()
  } finally {
    vieja.close()
  }

  const hayViejos = TABLAS.some((t) => t !== 'ajustes' && (datos[t]?.length ?? 0) > 0)
  if (nubeConDatos) {
    if (hayViejos) {
      await anotar('datos', 'En este aparato había datos de la versión anterior (base "grupo-ahorro") que no se copiaron, porque el grupo ya tiene sus datos en la nube. Siguen guardados en este aparato.')
    }
    marcarResuelta()
    return false
  }
  if (!hayViejos) {
    marcarResuelta()
    return false
  }

  const { datos: nuevos, usuarios } = convertirRespaldoViejo(datos)
  await sinSello(() =>
    db.transaction(
      'rw',
      TABLAS.map((t) => db.table(t)),
      async () => {
        for (const t of TABLAS) {
          const f = nuevos[t]
          if (f?.length) await db.table(t).bulkPut(f)
        }
      },
    ),
  )
  moverLlavesDeUsuario(usuarios)
  marcarResuelta()
  await anotar(
    'datos',
    `Datos pasados al formato nuevo (${nuevos.personas?.length ?? 0} ahorradores, ${nuevos.sesiones?.length ?? 0} reuniones, ${nuevos.asistencias?.length ?? 0} llegadas, ${nuevos.prestamos?.length ?? 0} préstamos, ${nuevos.pagos?.length ?? 0} pagos)`,
  )
  return true
}
