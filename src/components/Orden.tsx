import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'

/**
 * Ordenar tablas tocando el encabezado: un toque ordena, otro toque invierte.
 *
 *   const orden = useOrden(filas, { libreta: (f) => f.p.libreta, nombre: (f) => f.p.nombre }, 'libreta')
 *   <ThOrden orden={orden} campo="nombre">Nombre</ThOrden>
 *   orden.filas.map(...)
 */
export type Direccion = 'asc' | 'desc'
type Clave<T> = (fila: T) => string | number | null | undefined

export function useOrden<T, C extends Record<string, Clave<T>>>(filas: T[], claves: C, inicial: keyof C & string, dirInicial: Direccion = 'asc') {
  type K = keyof C & string
  const [campo, setCampo] = useState<K>(inicial)
  const [dir, setDir] = useState<Direccion>(dirInicial)

  const ordenadas = useMemo(() => {
    const f = claves[campo]
    const col = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
    return [...filas].sort((a, b) => {
      const x = f(a)
      const y = f(b)
      let r: number
      if (x == null || x === '') r = y == null || y === '' ? 0 : 1 // vacíos siempre al final
      else if (y == null || y === '') r = -1
      else if (typeof x === 'number' && typeof y === 'number') r = x - y
      else r = col.compare(String(x), String(y))
      return dir === 'asc' ? r : -r
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, campo, dir])

  return {
    filas: ordenadas,
    campo,
    dir,
    /** Toca un encabezado: si es el mismo, invierte; si es otro, empieza con el orden natural */
    tocar: (c: K, natural: Direccion = 'asc') => {
      if (c === campo) setDir(dir === 'asc' ? 'desc' : 'asc')
      else {
        setCampo(c)
        setDir(natural)
      }
    },
  }
}

export function ThOrden<K extends string>({
  orden,
  campo,
  children,
  num,
  natural,
  className = '',
  rowSpan,
}: {
  orden: { campo: K; dir: Direccion; tocar: (c: K, natural?: Direccion) => void }
  campo: K
  children: ReactNode
  num?: boolean
  /** Para montos conviene empezar de mayor a menor */
  natural?: Direccion
  className?: string
  rowSpan?: number
}) {
  const activo = orden.campo === campo
  const Icono = !activo ? ChevronsUpDown : orden.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th rowSpan={rowSpan} className={`${num ? 'num' : ''} ${className}`} aria-sort={activo ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => orden.tocar(campo, natural ?? (num ? 'desc' : 'asc'))}
        className={`inline-flex items-center gap-1 cursor-pointer select-none hover:text-gray-900 ${activo ? 'text-gray-900' : ''} ${num ? 'flex-row-reverse justify-end' : ''}`}
      >
        {children}
        <Icono className={`size-3.5 ${activo ? 'text-anil-700' : 'text-gray-500'}`} />
      </button>
    </th>
  )
}
