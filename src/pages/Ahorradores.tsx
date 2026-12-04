import { useMemo, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { anotar, db, idPersona, obtenerAjustes, type Persona } from '../db'
import { useAdmin } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, hoyISO, normalizar, q, sumar } from '../lib/formato'
import { useAjustes } from '../lib/contexto'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from '../components/Exportar'
import { ThOrden, useOrden } from '../components/Orden'
import { FileUp, Search, UserPlus } from 'lucide-react'
import { estadoPrestamo } from '../lib/prestamos'
import { leerListadoExcel } from '../lib/respaldo'
import { Aviso, Boton, Encabezado, Entrada, Insignia, Modal, Tarjeta, Toast, Vacio, EsqueletoPagina } from '../components/ui'
import FormPersona from '../components/FormPersona'

export default function Ahorradores() {
  const { esAdmin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [buscar, setBuscar] = useState('')
  const [verRetirados, setVerRetirados] = useState(false)
  const [nueva, setNueva] = useState(false)
  const [importar, setImportar] = useState(false)

  const datos = useLiveQuery(async () => {
    const [personas, asistencias, prestamos, pagos] = await Promise.all([
      db.personas.toArray(),
      db.asistencias.toArray(),
      db.prestamos.where({ estado: 'activo' }).toArray(),
      db.pagos.toArray(),
    ])
    return { personas, asistencias, prestamos, pagos }
  })

  const filas = useMemo(() => {
    if (!datos) return []
    const ahorro = new Map<number, number>()
    for (const a of datos.asistencias) ahorro.set(a.libreta, (ahorro.get(a.libreta) ?? 0) + a.ahorro)
    const deuda = new Map<number, number>()
    for (const p of datos.prestamos) deuda.set(p.libreta, (deuda.get(p.libreta) ?? 0) + estadoPrestamo(p, datos.pagos).saldo)
    const t = normalizar(buscar)
    return datos.personas
      .filter((p) => verRetirados || p.activo)
      .filter((p) => !t || String(p.libreta) === t || normalizar(p.nombre).includes(t))
      .sort((a, b) => a.libreta - b.libreta)
      .map((p) => ({ p, ahorro: ahorro.get(p.libreta) ?? 0, deuda: deuda.get(p.libreta) ?? 0 }))
  }, [datos, buscar, verRetirados])

  // Ordenar tocando los encabezados (y el PDF/Excel salen en ese mismo orden)
  const orden = useOrden(filas, { libreta: (f) => f.p.libreta, nombre: (f) => f.p.nombre, telefono: (f) => f.p.telefono, ahorro: (f) => f.ahorro, deuda: (f) => f.deuda || null }, 'libreta')

  useCargando(!datos)
  if (!datos) return <EsqueletoPagina />
  const totalActivos = datos.personas.filter((p) => p.activo).length

  const pdf = () =>
    descargarPDF(
      {
        archivo: `ahorradores-${hoyISO()}.pdf`,
        titulo: 'Listado de ahorradores',
        subtitulo: `${filas.length} ${verRetirados ? 'ahorradores (incluye retirados)' : 'ahorradores activos'}${buscar ? ` · búsqueda “${buscar}”` : ''} · al ${fechaCorta(hoyISO())}`,
        resumen: [
          { etiqueta: 'Ahorradores', valor: String(filas.length) },
          { etiqueta: 'Total ahorrado', valor: q(sumar(filas, (f) => f.ahorro)), destacado: true },
          { etiqueta: 'Deben de préstamos', valor: q(sumar(filas, (f) => f.deuda)) },
          { etiqueta: 'Con préstamo activo', valor: String(filas.filter((f) => f.deuda > 0).length) },
        ],
        bloques: [
          {
            columnas: [
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre completo' },
              { t: 'Teléfono', ancho: 22 },
              { t: 'Ingresó', ancho: 20 },
              { t: 'Recomendado por', ancho: 22 },
              { t: 'Ahorrado', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
            ],
            filas: orden.filas.map(({ p, ahorro, deuda }) => [
              p.libreta,
              p.nombre + (p.activo ? '' : ' (retirado)'),
              p.telefono ?? '',
              fechaCorta(p.fechaIngreso),
              p.recomendadoPor ?? '',
              ahorro,
              deuda,
            ]),
            pie: ['', 'TOTAL', '', '', '', sumar(filas, (f) => f.ahorro), sumar(filas, (f) => f.deuda)],
          },
        ],
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`ahorradores-${hoyISO()}.xlsx`, [
      {
        nombre: 'Ahorradores',
        filas: orden.filas.map(({ p, ahorro, deuda }) => ({
          No: p.libreta,
          Nombres: p.nombre,
          Teléfono: p.telefono ?? '',
          Estado: p.activo ? 'Activo' : `Retirado ${fechaCorta(p.fechaRetiro)}`,
          Ingresó: fechaCorta(p.fechaIngreso),
          'Recomendado por': p.recomendadoPor ?? null,
          Ahorrado: ahorro,
          Debe: deuda,
          Notas: p.notas ?? '',
        })),
      },
    ])

  return (
    <div className="space-y-4">
      <Encabezado titulo="Ahorradores" descripcion={`${totalActivos} activos`}>
        <Exportar pdf={pdf} excel={excel} />
        {esAdmin && (
          <Boton variante="secundario" icono={FileUp} onClick={() => setImportar(true)}>
            Importar desde Excel
          </Boton>
        )}
        <Boton icono={UserPlus} onClick={() => setNueva(true)}>
          Inscribir
        </Boton>
      </Encabezado>

      <Tarjeta>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-48">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-500" />
            <Entrada value={buscar} onChange={(e) => setBuscar(e.target.value.slice(0, 60))} placeholder="Buscar por número o nombre" className="pl-9" />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px] text-gray-600">
            <input type="checkbox" checked={verRetirados} onChange={(e) => setVerRetirados(e.target.checked)} className="size-5 accent-anil-700" />
            Ver retirados
          </label>
        </div>
        {filas.length === 0 ? (
          <Vacio>{datos.personas.length === 0 ? 'Todavía no hay ahorradores. Inscríbalos o impórtelos desde Excel.' : 'Nadie coincide con la búsqueda.'}</Vacio>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:-mx-5">
            <table className="tabla">
              <thead>
                <tr>
                  <ThOrden orden={orden} campo="libreta" className="w-16 pl-5">
                    No
                  </ThOrden>
                  <ThOrden orden={orden} campo="nombre">
                    Nombre
                  </ThOrden>
                  <ThOrden orden={orden} campo="telefono" className="hidden sm:table-cell">
                    Teléfono
                  </ThOrden>
                  <ThOrden orden={orden} campo="ahorro" num>
                    Ahorrado
                  </ThOrden>
                  <ThOrden orden={orden} campo="deuda" num className="pr-5">
                    Debe
                  </ThOrden>
                </tr>
              </thead>
              <tbody>
                {orden.filas.map(({ p, ahorro, deuda }) => (
                  <tr
                    key={p.libreta}
                    onClick={() => navegar(`/libreta/${p.libreta}`)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        navegar(`/libreta/${p.libreta}`)
                      }
                    }}
                    tabIndex={0}
                    aria-label={`Abrir la libreta de ${p.nombre}`}
                    className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-anil-600"
                  >
                    <td className="pl-5 font-medium tabular-nums text-gray-500">{p.libreta}</td>
                    <td className="font-medium text-gray-900">
                      {p.nombre} {!p.activo && <Insignia color="rojo">Retirado</Insignia>}
                    </td>
                    <td className="hidden sm:table-cell text-gray-600 tabular-nums">{p.telefono || <span className="text-gray-600">—</span>}</td>
                    <td className="num">{q(ahorro)}</td>
                    <td className={`num pr-5 ${deuda > 0 ? 'text-maiz-700 font-medium' : 'text-gray-500'}`}>{deuda > 0 ? q(deuda) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="pl-5"></td>
                  <td>Total · {filas.length}</td>
                  <td className="hidden sm:table-cell"></td>
                  <td className="num">{q(sumar(filas, (f) => f.ahorro))}</td>
                  <td className="num pr-5">{q(sumar(filas, (f) => f.deuda))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Tarjeta>

      <Modal abierto={nueva} onCerrar={() => setNueva(false)} titulo="Inscribir ahorrador">
        <FormPersona
          inicial={{ libreta: siguienteLibreta(datos.personas) }}
          onGuardado={(p) => {
            setNueva(false)
            mostrar(`Inscrito: ${p.libreta} · ${p.nombre}`)
          }}
        />
      </Modal>

      <Importar abierto={importar} onCerrar={() => setImportar(false)} existentes={datos.personas} onHecho={mostrar} />
      <Toast mensaje={toast} />
    </div>
  )
}

function siguienteLibreta(personas: Persona[]): number {
  return personas.reduce((m, p) => Math.max(m, p.libreta), 0) + 1
}

function Importar({ abierto, onCerrar, existentes, onHecho }: { abierto: boolean; onCerrar: () => void; existentes: Persona[]; onHecho: (m: string) => void }) {
  const [lista, setLista] = useState<Pick<Persona, 'libreta' | 'nombre'>[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importando, setImportando] = useState(false)
  const ya = new Set(existentes.map((p) => p.libreta))
  const nuevos = (lista ?? []).filter((p) => !ya.has(p.libreta))

  const cerrar = () => {
    setLista(null)
    setError(null)
    onCerrar()
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} titulo="Importar ahorradores desde Excel" ancho="max-w-2xl">
      <div className="space-y-4">
        <p className="text-[15px] text-gray-600">
          Elija un Excel como <b>“LISTADO DE AHORRADORAS”</b>. Se toma la columna <b>No</b> como número de libreta y <b>Nombres</b> como nombre. Los
          números que ya existen no se tocan.
        </p>
        <label htmlFor="importar-archivo" className="block text-[15px] font-semibold text-gray-900">
          Archivo de Excel
        </label>
        <input
          id="importar-archivo"
          type="file"
          accept=".xlsx,.xls,.xlsb,.csv"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            setError(null)
            try {
              const r = await leerListadoExcel(f)
              if (!r.length) setError('No encontré una columna “Nombres” con números de libreta en ese archivo.')
              setLista(r)
            } catch (err) {
              setError(`No se pudo leer el archivo: ${(err as Error).message}`)
            }
          }}
          className="block w-full text-[15px] file:mr-3 file:rounded-md file:border-0 file:bg-anil-50 file:px-4 file:py-2 file:font-semibold file:text-anil-800"
        />
        {error && <Aviso tipo="error">{error}</Aviso>}
        {lista && lista.length > 0 && (
          <>
            <Aviso tipo="info">
              Encontré <b>{lista.length}</b> personas. <b>{nuevos.length}</b> son nuevas
              {lista.length - nuevos.length > 0 && `, ${lista.length - nuevos.length} ya estaban`}. Revise los nombres; después puede corregirlos uno por uno.
            </Aviso>
            <div className="max-h-72 overflow-y-auto rounded-md border">
              <table className="tabla">
                <tbody>
                  {lista.map((p) => (
                    <tr key={p.libreta} className={ya.has(p.libreta) ? 'opacity-40' : ''}>
                      <td className="w-14 text-center font-bold">{p.libreta}</td>
                      <td>{p.nombre}</td>
                      <td className="text-[13px] text-gray-500">{ya.has(p.libreta) ? 'ya existe' : 'nuevo'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Boton
              grande
              className="w-full"
              disabled={!nuevos.length}
              cargando={importando}
              onClick={async () => {
                if (importando) return
                setImportando(true)
                setError(null)
                try {
                  // Los que vienen del listado son integrantes desde el inicio del ciclo
                  const { fechaInicio } = await obtenerAjustes()
                  const ingreso = hoyISO() < fechaInicio ? fechaInicio : hoyISO()
                  await db.personas.bulkAdd(nuevos.map((p) => ({ ...p, id: idPersona(p.libreta), activo: true, fechaIngreso: ingreso })))
                  await anotar('persona', `Importó ${nuevos.length} ahorradores desde Excel (libretas ${nuevos[0].libreta} a ${nuevos[nuevos.length - 1].libreta})`)
                  onHecho(`Se importaron ${nuevos.length} ahorradores`)
                  cerrar()
                } catch (err) {
                  setError(`No se pudo importar: ${(err as Error).message || 'error desconocido'}. No se guardó nada; intente de nuevo.`)
                } finally {
                  setImportando(false)
                }
              }}
            >
              Importar {nuevos.length} ahorradores
            </Boton>
            {!nuevos.length && <p className="text-center text-[14px] text-gray-600">No hay nada que importar: todas las libretas de este archivo ya existen.</p>}
          </>
        )}
      </div>
    </Modal>
  )
}
