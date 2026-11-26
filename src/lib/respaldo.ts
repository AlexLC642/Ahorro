import { db, type Persona } from '../db'
import { hoyISO, limpiarNombre } from './formato'

const CLAVE_ULTIMO = 'ultimo-respaldo'
const TABLAS = ['personas', 'sesiones', 'asistencias', 'multas', 'prestamos', 'pagos', 'ajustes'] as const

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
  const archivo = { app: 'grupo-ahorro', version: 1, fecha: new Date().toISOString(), datos }
  descargar(`respaldo-ahorro-${hoyISO()}.json`, new Blob([JSON.stringify(archivo)], { type: 'application/json' }))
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

/** Reemplaza todos los datos con los del archivo. */
export async function importarRespaldo(archivo: File) {
  const texto = await archivo.text()
  const json = JSON.parse(texto)
  if (json?.app !== 'grupo-ahorro' || !json.datos) throw new Error('El archivo no es un respaldo de esta aplicación.')
  await db.transaction('rw', TABLAS.map((t) => db.table(t)), async () => {
    for (const t of TABLAS) {
      await db.table(t).clear()
      const filas = json.datos[t]
      if (Array.isArray(filas) && filas.length) await db.table(t).bulkAdd(filas)
    }
  })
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
