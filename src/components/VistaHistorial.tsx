import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { db, NOMBRE_HISTORIAL, type Ajustes, type Historial, type TipoHistorial } from '../db'
import { useAdmin } from '../lib/contexto'
import { fechaCorta, fechaLarga, hoyISO, normalizar, q, sumarDias } from '../lib/formato'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from './Exportar'
import { Boton, Entrada, Insignia, Segmentado, Selector } from './ui'

/** Grupos de tipos, para filtrar con un toque */
type Grupo = 'todo' | 'llegadas' | 'prestamos' | 'multas' | 'cambios' | 'grupo' | 'accesos'
const GRUPOS: Record<Grupo, { t: string; tipos: TipoHistorial[] | null }> = {
  todo: { t: 'Todo', tipos: null },
  llegadas: { t: 'Llegadas', tipos: ['llegada'] },
  prestamos: { t: 'Préstamos y pagos', tipos: ['prestamo', 'pago'] },
  multas: { t: 'Multas', tipos: ['multa'] },
  cambios: { t: 'Correcciones y borrados', tipos: ['correccion', 'borrado'] },
  grupo: { t: 'Reuniones, personas y ajustes', tipos: ['reunion', 'persona', 'ajustes', 'datos', 'salida', 'usuario'] },
  accesos: { t: 'Entradas a la app', tipos: ['acceso'] },
}
const grupoDeTipo = (t: string | null): Grupo => {
  if (!t) return 'todo'
  return (Object.keys(GRUPOS) as Grupo[]).find((g) => GRUPOS[g].tipos?.includes(t as TipoHistorial)) ?? 'todo'
}

type Periodo = 'hoy' | 'semana' | 'mes' | 'todo' | 'rango'
const POR_PAGINA = [25, 50, 100]

const hora = (m: string) => new Date(m).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })

function colorTipo(h: Historial): 'verde' | 'rojo' | 'amarillo' | 'gris' | 'azul' {
  if (h.tipo === 'borrado') return 'rojo'
  if (h.tipo === 'correccion') return 'amarillo'
  if (h.tipo === 'pago' || h.tipo === 'llegada') return 'verde'
  if (h.tipo === 'prestamo' || h.tipo === 'multa') return 'azul'
  return 'gris'
}

/**
 * Historial de todo lo que se hizo en la app. Agrupado por día, por páginas, con filtros rápidos.
 * El administrador ve lo de todos; el cobrador solo lo que él hizo.
 */
export default function VistaHistorial({ ajustes }: { ajustes: Ajustes }) {
  const { esAdmin, usuario } = useAdmin()
  const [params] = useSearchParams()
  const [texto, setTexto] = useState('')
  const [grupo, setGrupo] = useState<Grupo>(() => grupoDeTipo(params.get('tipo')))
  const [periodo, setPeriodo] = useState<Periodo>('todo')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [quien, setQuien] = useState('')
  const [pagina, setPagina] = useState(1)
  const [porPagina, setPorPagina] = useState(25)

  // Lo más reciente primero, por fecha y hora (no por número de registro: un respaldo cargado puede venir en otro orden)
  const todos = useLiveQuery(async () => (await db.historial.toArray()).sort((a, b) => b.momento.localeCompare(a.momento)), [], [] as Historial[])
  const propios = useMemo(() => (esAdmin ? todos : todos.filter((h) => h.usuario === usuario?.nombre)), [todos, esAdmin, usuario])
  const personas = useLiveQuery(() => db.personas.toArray(), [], [])
  const mapaNombres = useMemo(() => new Map(personas.map((p) => [p.libreta, p.nombre])), [personas])
  const nombres = useMemo(() => [...new Set(propios.map((h) => h.usuario).filter((x): x is string => !!x))].sort(), [propios])

  const hoy = hoyISO()
  const rango: [string, string] =
    periodo === 'hoy' ? [hoy, hoy] : periodo === 'semana' ? [sumarDias(hoy, -6), hoy] : periodo === 'mes' ? [hoy.slice(0, 8) + '01', hoy] : periodo === 'rango' ? [desde, hasta] : ['', '']

  const t = normalizar(texto)
  const tipos = GRUPOS[grupo].tipos
  const filtrados = propios.filter(
    (h) =>
      // "Todo" no muestra las entradas y salidas de la app (tienen su propio filtro)
      (tipos ? tipos.includes(h.tipo) : h.tipo !== 'acceso') &&
      (!quien || h.usuario === quien) &&
      (!rango[0] || h.fecha >= rango[0]) &&
      (!rango[1] || h.fecha <= rango[1]) &&
      (!t || String(h.libreta ?? '') === t || normalizar(h.descripcion).includes(t) || normalizar(h.usuario ?? '').includes(t)),
  )

  // Al cambiar un filtro se vuelve a la primera página
  useEffect(() => setPagina(1), [texto, grupo, periodo, desde, hasta, quien, porPagina])

  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina))
  const actual = Math.min(pagina, paginas)
  const visibles = filtrados.slice((actual - 1) * porPagina, actual * porPagina)

  // Agrupar los de esta página por día
  const dias: { fecha: string; filas: Historial[] }[] = []
  for (const h of visibles) {
    const ultimo = dias[dias.length - 1]
    if (ultimo && ultimo.fecha === h.fecha) ultimo.filas.push(h)
    else dias.push({ fecha: h.fecha, filas: [h] })
  }
  const totalDia = (f: string) => filtrados.filter((h) => h.fecha === f).length

  const titulo = [
    grupo !== 'todo' && GRUPOS[grupo].t,
    quien && `hecho por ${quien}`,
    !esAdmin && usuario && `solo ${usuario.nombre}`,
    rango[0] && `desde ${fechaCorta(rango[0])}`,
    rango[1] && `hasta ${fechaCorta(rango[1])}`,
    texto && `“${texto}”`,
  ]
    .filter(Boolean)
    .join(' · ')
  const hechoPor = (h: Historial) => (h.usuario ? `${h.usuario} (${h.admin ? 'administrador' : 'cobrador'})` : '')

  const pdf = () =>
    descargarPDF(
      {
        archivo: `historial-${hoy}.pdf`,
        titulo: 'Historial de movimientos',
        subtitulo: `${filtrados.length} ${filtrados.length === 1 ? 'registro' : 'registros'}${titulo ? ` · ${titulo}` : ''}`,
        bloques: [
          {
            columnas: [
              { t: 'Fecha', ancho: 18 },
              { t: 'Hora', ancho: 17 },
              { t: 'Tipo', ancho: 24 },
              { t: 'Hecho por', ancho: 32 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Qué pasó' },
              { t: 'Monto', tipo: 'q', ancho: 22 },
            ],
            filas: filtrados.map((h) => [fechaCorta(h.fecha), hora(h.momento), NOMBRE_HISTORIAL[h.tipo], hechoPor(h), h.libreta ?? '', h.descripcion, h.monto ?? '']),
            vacio: 'Sin registros con esos filtros',
          },
        ],
      },
      ajustes,
    )
  const excel = () =>
    exportarExcel(`historial-${hoy}.xlsx`, [
      {
        nombre: 'Historial',
        filas: filtrados.map((h) => ({
          Fecha: fechaCorta(h.fecha),
          Hora: hora(h.momento),
          Tipo: NOMBRE_HISTORIAL[h.tipo],
          'Hecho por': h.usuario ?? '',
          Rol: h.usuario ? (h.admin ? 'Administrador' : 'Cobrador') : '',
          Libreta: h.libreta ?? null,
          'Qué pasó': h.descripcion,
          Monto: h.monto ?? null,
        })),
      },
    ])

  const hayFiltros = texto || grupo !== 'todo' || periodo !== 'todo' || quien
  const limpiar = () => {
    setTexto('')
    setGrupo('todo')
    setPeriodo('todo')
    setDesde('')
    setHasta('')
    setQuien('')
  }

  const n = filtrados.length
  const registros = (k: number) => `${k} ${k === 1 ? 'registro' : 'registros'}`

  return (
    <>
      {/* Filtros: todo en una franja */}
      <section className="rounded-md border border-gray-200 bg-white p-4 sm:p-5" aria-label="Filtros del historial">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_13rem]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" />
            <Entrada value={texto} onChange={(e) => setTexto(e.target.value.slice(0, 60))} placeholder="Buscar por nombre, número o texto" className="pl-9" aria-label="Buscar en el historial" />
          </div>
          <Selector value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)} aria-label="Periodo">
            <option value="todo">Todas las fechas</option>
            <option value="hoy">Hoy</option>
            <option value="semana">Últimos 7 días</option>
            <option value="mes">Este mes</option>
            <option value="rango">Elegir fechas…</option>
          </Selector>
          {esAdmin ? (
            <Selector value={quien} onChange={(e) => setQuien(e.target.value)} aria-label="Hecho por">
              <option value="">Todos los usuarios</option>
              {nombres.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Selector>
          ) : (
            <span className="flex h-12 items-center rounded-md bg-gray-50 px-3 text-[14px] text-gray-700">Solo lo que usted hizo</span>
          )}
        </div>
        {periodo === 'rango' && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Entrada type="date" value={desde} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" className="!w-auto" />
            <span className="text-[15px] text-gray-600">a</span>
            <Entrada type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} aria-label="Hasta" className="!w-auto" />
          </div>
        )}
        <div className="mt-3">
          <Segmentado
            valor={grupo}
            onCambio={setGrupo}
            opciones={(Object.keys(GRUPOS) as Grupo[]).map((g) => ({
              v: g,
              t: GRUPOS[g].t,
              n: g === 'cambios' ? propios.filter((h) => h.tipo === 'correccion' || h.tipo === 'borrado').length : undefined,
              alerta: g === 'cambios',
            }))}
          />
        </div>
      </section>

      <section className="rounded-md border border-gray-200 bg-white" aria-label="Registros">
        <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
          <p className="min-w-0 flex-1 text-[15px] text-gray-700">
            <b className="angosta text-[22px] font-bold text-gray-900">{n}</b> {n === 1 ? 'registro' : 'registros'}
            {titulo && <span className="text-gray-600"> · {titulo}</span>}
          </p>
          {hayFiltros && (
            <Boton variante="fantasma" icono={X} onClick={limpiar}>
              Quitar filtros
            </Boton>
          )}
          <Exportar pdf={pdf} excel={excel} />
        </div>

        {n === 0 ? (
          <p className="border-t border-gray-100 px-5 py-12 text-center text-[15px] text-gray-600">No hay registros con esos filtros.</p>
        ) : (
          <>
            {/* Encabezado de columnas (computadora) */}
            <div className="hidden grid-cols-[4.5rem_9rem_minmax(0,1fr)_9.5rem_7rem] gap-4 border-y border-gray-300 bg-white px-5 py-2 text-[13px] font-semibold text-gray-600 md:grid">
              <span>Hora</span>
              <span>Tipo</span>
              <span>Qué pasó</span>
              <span>Hecho por</span>
              <span className="text-right">Monto</span>
            </div>
            {dias.map((dia) => (
              <div key={dia.fecha}>
                <div className="flex items-baseline justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2 sm:px-5">
                  <h3 className="text-[15px] font-semibold text-gray-900">{dia.fecha === hoy ? `Hoy · ${fechaLarga(dia.fecha)}` : fechaLarga(dia.fecha)}</h3>
                  <span className="text-[13px] text-gray-600">{registros(totalDia(dia.fecha))}</span>
                </div>
                <ul className="divide-y divide-gray-100">
                  {dia.filas.map((h) => {
                    const { texto: que, antes } = legible(h, mapaNombres)
                    const persona = h.libreta != null ? mapaNombres.get(h.libreta) : undefined
                    return (
                      <li key={h.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 gap-y-1 px-4 py-3 sm:px-5 md:grid-cols-[4.5rem_9rem_minmax(0,1fr)_9.5rem_7rem] md:items-start md:gap-4">
                        <span className="pt-0.5 text-[14px] tabular-nums text-gray-600">{hora(h.momento)}</span>
                        <span className="md:pt-0">
                          <Insignia color={colorTipo(h)}>{NOMBRE_HISTORIAL[h.tipo]}</Insignia>
                        </span>
                        <span className="text-right text-[15px] font-semibold tabular-nums text-gray-900 md:hidden">{h.monto != null ? q(h.monto) : ''}</span>
                        <div className="col-span-3 min-w-0 md:col-span-1">
                          {h.libreta != null && (
                            <Link to={`/libreta/${h.libreta}`} className="mb-0.5 inline-flex max-w-full items-center gap-2 align-top hover:underline underline-offset-4">
                              <span className="grid h-7 min-w-7 place-items-center rounded-sm bg-gray-100 px-1.5 text-[13px] font-semibold tabular-nums text-gray-700">{h.libreta}</span>
                              {persona && <span className="truncate text-[15px] font-semibold text-gray-900">{persona}</span>}
                            </Link>
                          )}
                          <p className="text-[15px] leading-snug text-gray-800">{que}</p>
                          {antes && <p className="mt-0.5 text-[13px] text-gray-500">Antes: {antes}</p>}
                        </div>
                        <div className="col-span-3 text-[13px] text-gray-600 md:col-span-1 md:pt-0.5 md:text-[14px]">
                          {h.usuario ? (
                            <>
                              <span className="font-medium text-gray-800">{h.usuario}</span>
                              <span className="md:block"> {h.admin ? 'administrador' : 'cobrador'}</span>
                            </>
                          ) : (
                            <span className="text-gray-500">Sin dato</span>
                          )}
                        </div>
                        <span className="hidden text-right text-[15px] font-semibold tabular-nums text-gray-900 md:block md:pt-0.5">{h.monto != null ? q(h.monto) : ''}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </>
        )}

        {/* Páginas */}
        {n > POR_PAGINA[0] && (
          <nav className="flex flex-wrap items-center gap-3 border-t border-gray-200 px-4 py-4 sm:px-5" aria-label="Páginas del historial">
            <Boton variante="secundario" icono={ChevronLeft} disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>
              Anterior
            </Boton>
            <span className="text-[15px] text-gray-700">
              Página <b className="font-semibold">{actual}</b> de {paginas}
              <span className="text-gray-500">
                {' '}
                · {(actual - 1) * porPagina + 1}–{Math.min(actual * porPagina, n)} de {n}
              </span>
            </span>
            <Boton variante="secundario" disabled={actual >= paginas} onClick={() => setPagina(actual + 1)}>
              Siguiente <ChevronRight className="size-4" />
            </Boton>
            <label className="ml-auto flex items-center gap-2 text-[15px] text-gray-700">
              Ver
              <Selector value={porPagina} onChange={(e) => setPorPagina(Number(e.target.value))} className="!h-10 !w-auto">
                {POR_PAGINA.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </Selector>
              por página
            </label>
          </nav>
        )}
      </section>
    </>
  )
}

/**
 * Texto del historial más fácil de leer:
 * - sin el nombre al principio (ya se muestra con su número),
 * - "caja chica Q4 + rifa Q1" de registros viejos se lee como "multa semanal Q5",
 * - el "(antes: …)" de las correcciones va en su propia línea.
 */
function legible(h: Historial, nombres: Map<number, string>): { texto: string; antes?: string } {
  let t = h.descripcion
  const nombre = h.libreta != null ? nombres.get(h.libreta) : undefined
  if (nombre && t.startsWith(`${nombre} · `)) t = t.slice(nombre.length + 3)
  // "Préstamo para Rosa Pop (libreta 7): …" → "Préstamo: …"
  if (nombre) t = t.replace(` para ${nombre} (libreta ${h.libreta})`, '')
  t = t.replace(/ \(libreta \d+\)/, '')
  let antes: string | undefined
  const m = t.match(/\s*\(antes: ([^)]*)\)\s*$/)
  if (m) {
    antes = m[1]
    t = t.slice(0, m.index)
  }
  const unir = (s: string) =>
    s.replace(/caja(?: chica)? Q\s?([\d,]+\.\d{2}), rifa Q\s?([\d,]+\.\d{2})/g, (_, a: string, b: string) => {
      const v = Number(a.replace(/,/g, '')) + Number(b.replace(/,/g, ''))
      return `multa semanal ${q(v)}`
    })
  return { texto: unir(t), antes: antes && unir(antes) }
}
