import { anotar, completarAjustes, db, sinSello, type Ajustes, type Asistencia, type Persona } from '../db'
import { hoyISO, limpiarNombre } from './formato'
import { convertirRespaldoViejo } from './migracion'

/** Versión del formato del respaldo: 4 = ids de texto (los anteriores usaban números). */
const VERSION_RESPALDO = 4
const CLAVE_ULTIMO = 'ultimo-respaldo'
const TABLAS = ['personas', 'sesiones', 'asistencias', 'multas', 'prestamos', 'pagos', 'ajustes', 'historial', 'salidas', 'usuarios'] as const

export function descargar(nombre: string, contenido: Blob) {
  const url = URL.createObjectURL(contenido)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Descarga TODO en un archivo .json que se puede volver a cargar. */
export async function exportarRespaldo() {
  const datos: Record<string, unknown[]> = {}
  for (const t of TABLAS) datos[t] = await db.table(t).toArray()
  const archivo = { app: 'grupo-ahorro', version: VERSION_RESPALDO, fecha: new Date().toISOString(), datos }
  descargar(`respaldo-ahorro-${hoyISO()}.json`, new Blob([JSON.stringify(archivo)], { type: 'application/json' }))
  await anotar('datos', 'Se descargó un respaldo')
  try {
    localStorage.setItem(CLAVE_ULTIMO, hoyISO())
  } catch {
    /* sin almacenamiento */
  }
}

export function ultimoRespaldo(): string | null {
  try {
    return localStorage.getItem(CLAVE_ULTIMO)
  } catch {
    return null
  }
}

/** Lee, sin cargar nada, la fecha y la cantidad de ahorradores de un respaldo (para mostrarlas antes de reemplazar). */
export async function leerInfoRespaldo(archivo: File): Promise<{ fecha: string | null; ahorradores: number | null }> {
  try {
    if (archivo.size > 50 * 1024 * 1024) return { fecha: null, ahorradores: null }
    const json = JSON.parse(await archivo.text()) as { fecha?: string; datos?: { personas?: unknown } }
    const f = json.fecha ? new Date(json.fecha) : null
    return {
      fecha: f && !isNaN(f.getTime()) ? f.toLocaleString('es-GT', { dateStyle: 'long', timeStyle: 'short' }) : null,
      ahorradores: Array.isArray(json.datos?.personas) ? json.datos.personas.length : null,
    }
  } catch {
    return { fecha: null, ahorradores: null }
  }
}

/** Palabra que se debe escribir para reemplazar los datos de TODOS los aparatos del grupo. */
export const PALABRA_REEMPLAZAR = 'REEMPLAZAR'

/** ¿Ya hay datos en la base? (con la nube, cargar un respaldo los reemplaza en todos los aparatos) */
export async function baseConDatos(): Promise<boolean> {
  return (await db.usuarios.count()) + (await db.personas.count()) + (await db.historial.count()) > 0
}

/**
 * Reemplaza todos los datos con los del archivo.
 * Con la nube esto borra los datos de TODOS los aparatos del grupo: si la base ya tiene datos hay que confirmarlo (`confirmado`).
 */
export async function importarRespaldo(archivo: File, confirmado = false) {
  if (!confirmado && (await baseConDatos())) throw new Error('Falta confirmar: esto reemplaza los datos de todos los aparatos del grupo.')
  if (archivo.size > 50 * 1024 * 1024) throw new Error('El archivo es demasiado grande para ser un respaldo.')
  let json: { app?: string; version?: number; fecha?: string; datos?: Record<string, unknown> }
  try {
    json = JSON.parse(await archivo.text())
  } catch {
    throw new Error('El archivo está dañado o no es un respaldo (.json).')
  }
  if (json?.app !== 'grupo-ahorro' || !json.datos) throw new Error('El archivo no es un respaldo de esta aplicación.')
  // Revisar que cada tabla sea una lista y que los ahorradores tengan libreta y nombre
  for (const t of TABLAS) {
    const v = json.datos[t]
    if (v !== undefined && !Array.isArray(v)) throw new Error(`El respaldo está dañado (sección “${t}”).`)
  }
  const personas = (json.datos.personas ?? []) as Partial<Persona>[]
  if (personas.some((p) => !Number.isInteger(p.libreta) || !p.nombre)) throw new Error('El respaldo tiene ahorradores sin número de libreta o sin nombre.')

  // Respaldos viejos (versión 3 o menos): ids numéricos → ids de texto
  const version = typeof json.version === 'number' ? json.version : 0
  if (version > VERSION_RESPALDO) throw new Error('El respaldo es de una versión más nueva de la aplicación. Actualice la aplicación e intente de nuevo.')
  let datos = json.datos
  if (version < 4) datos = convertirRespaldoViejo(datos).datos
  else
    for (const t of TABLAS) {
      if (t !== 'ajustes' && (datos[t] as { id?: unknown }[] | undefined)?.some((x) => typeof x?.id !== 'string')) throw new Error(`El respaldo está dañado (sección “${t}”).`)
    }
  const usuarios = datos.usuarios as { nombre?: string; rol?: string; pinHash?: string; sal?: string }[] | undefined
  if (usuarios?.some((u) => !u.nombre || !u.pinHash || !u.sal || (u.rol !== 'admin' && u.rol !== 'cobrador'))) throw new Error('El respaldo tiene usuarios dañados.')
  await sinSello(() =>
    db.transaction('rw', TABLAS.map((t) => db.table(t)), async () => {
      for (const t of TABLAS) {
        // Un respaldo viejo (sin usuarios) no borra los usuarios de este aparato
        if (t === 'usuarios' && !Array.isArray(datos.usuarios)) continue
        await db.table(t).clear()
        let filas = datos[t]
        // La multa semanal la pagan todos: llegadas de respaldos viejos que no la tenían se completan
        if (t === 'asistencias' && Array.isArray(filas)) {
          const aj = completarAjustes(((datos.ajustes as Partial<Ajustes>[] | undefined)?.[0] ?? {}) as Partial<Ajustes>)
          filas = filas.map((x: Asistencia) => (!x.cajaChica && !x.rifa ? { ...x, cajaChica: aj.cuotaCajaChica, rifa: aj.cuotaRifa } : x))
        }
        if (Array.isArray(filas) && filas.length) await db.table(t).bulkAdd(filas)
      }
    }),
  )
  await anotar('datos', `Se cargó un respaldo del ${json.fecha ? new Date(json.fecha).toLocaleString('es-GT') : '¿?'} (${personas.length} ahorradores)`)
}

/**
 * Lee un Excel como "LISTADO DE AHORRADORAS" y saca No + Nombres.
 * Busca en todas las hojas una fila de encabezado con "Nombre".
 */
export async function leerListadoExcel(archivo: File): Promise<Pick<Persona, 'libreta' | 'nombre'>[]> {
  const XLSX = await import('xlsx') // se carga solo cuando se necesita
  const wb = XLSX.read(await archivo.arrayBuffer())
  for (const nombreHoja of wb.SheetNames) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nombreHoja], { header: 1, blankrows: false })
    for (let i = 0; i < filas.length; i++) {
      // Array.from rellena las celdas vacías (los arreglos de SheetJS tienen huecos)
      const fila = Array.from(filas[i] ?? [], (c) => String(c ?? '').trim().toLowerCase())
      const colNombre = fila.findIndex((c) => c.startsWith('nombre'))
      if (colNombre < 0) continue
      let colNo = fila.findIndex((c) => ['no', 'no.', 'numero', 'número', 'libreta', 'no. libreta'].includes(c))
      if (colNo < 0) colNo = colNombre - 1
      const resultado: Pick<Persona, 'libreta' | 'nombre'>[] = []
      for (const f of filas.slice(i + 1)) {
        const nombre = String(f?.[colNombre] ?? '').trim()
        const libreta = Number(f?.[colNo])
        if (nombre && Number.isInteger(libreta) && libreta > 0) resultado.push({ libreta, nombre: limpiarNombre(nombre) })
      }
      if (resultado.length) return resultado
    }
  }
  return []
}

/** Crea y descarga un Excel a partir de filas (arreglo de objetos). */
export async function exportarExcel(nombreArchivo: string, hojas: { nombre: string; filas: Record<string, unknown>[] }[]) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const h of hojas) {
    const ws = XLSX.utils.json_to_sheet(h.filas)
    const cols = Object.keys(h.filas[0] ?? {})
    ws['!cols'] = cols.map((c) => ({ wch: Math.max(c.length + 2, c.toLowerCase().includes('nombre') ? 28 : 12) }))
    XLSX.utils.book_append_sheet(wb, ws, h.nombre.slice(0, 31))
  }
  XLSX.writeFile(wb, nombreArchivo)
}
