import { useEffect, useMemo, useRef, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { anotar, db, type Persona, type Sesion } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, normalizar, q, sumar } from '../lib/formato'
import { esFechaMovida, numeroSemana, ordenarSesiones, sesionSugerida } from '../lib/sesiones'
import { Aviso, Boton, Insignia, Modal, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { ArrowRight, CalendarDays, Hash, Lock, LockOpen, Search, UserPlus, Wallet } from 'lucide-react'
import { disponibleAl, useCaja } from '../lib/caja'
import PanelPersona from '../components/PanelPersona'
import FormPersona from '../components/FormPersona'

export default function Asistencia() {
  const ajustes = useAjustes()
  const { esAdmin } = useAdmin()
  const [toast, mostrar] = useToast()
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [], [] as Sesion[])
  const personas = useLiveQuery(() => db.personas.toArray(), [], [] as Persona[])
  const [sesionId, setSesionId] = useState<number | null>(null)
  const [texto, setTexto] = useState('')
  const [porNombre, setPorNombre] = useState(false)
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const [nuevaLibreta, setNuevaLibreta] = useState<number | null>(null)
  const [cerrando, setCerrando] = useState(false)
  const buscador = useRef<HTMLInputElement>(null)

  // Elegir la sesión de hoy automáticamente
  useEffect(() => {
    if (sesionId == null && sesiones.length) setSesionId(sesionSugerida(sesiones)?.id ?? null)
  }, [sesiones, sesionId])

  const sesion = sesiones.find((s) => s.id === sesionId)
  const ordenadas = useMemo(() => ordenarSesiones(sesiones), [sesiones])

  const asistencias = useLiveQuery(() => (sesionId ? db.asistencias.where({ sesionId }).toArray() : []), [sesionId], [])
  const multasSesion = useLiveQuery(() => (sesionId ? db.multas.where({ sesionPagoId: sesionId }).toArray() : []), [sesionId], [])
  const pagosSesion = useLiveQuery(() => (sesionId ? db.pagos.where({ sesionId }).toArray() : []), [sesionId], [])

  const mapa = useMemo(() => new Map(personas.map((p) => [p.libreta, p])), [personas])
  const activos = personas.filter((p) => p.activo)

  // Resultados de búsqueda
  const num = Number(texto)
  const esNumero = texto.trim() !== '' && Number.isInteger(num)
  const encontrada = esNumero ? mapa.get(num) : undefined
  const coincidencias = useMemo(() => {
    const t = normalizar(texto)
    if (!t || esNumero) return []
    return personas.filter((p) => normalizar(p.nombre).includes(t)).slice(0, 8)
  }, [texto, esNumero, personas])

  const abrir = (libreta: number) => {
    setSeleccion(libreta)
    setTexto('')
  }

  const enfocar = () => setTimeout(() => buscador.current?.focus(), 50)

  const buscar = (e: React.FormEvent) => {
    e.preventDefault()
    if (encontrada) abrir(encontrada.libreta)
    else if (coincidencias.length === 1) abrir(coincidencias[0].libreta)
  }

  const registrados = [...asistencias].sort((a, b) => (b.hora || '').localeCompare(a.hora || '') || (b.id ?? 0) - (a.id ?? 0))

  const totales = {
    ahorro: sumar(asistencias, (a) => a.ahorro),
    cajaChica: sumar(asistencias, (a) => a.cajaChica),
    rifa: sumar(asistencias, (a) => a.rifa),
    multas: sumar(multasSesion, (m) => m.monto),
    intereses: sumar(pagosSesion, (p) => p.interes),
    abonos: sumar(pagosSesion, (p) => p.abono),
  }
  const totalDia = totales.ahorro + totales.cajaChica + totales.rifa + totales.multas + totales.intereses + totales.abonos

  const libro = useCaja()
  useCargando(!sesion)
  if (!sesion) {
    return <EsqueletoPagina />
  }

  const cancelada = sesion.estado === 'cancelada'

  return (
    <div className="space-y-5">
      {/* Encabezado de la reunión */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-60">
          <p className="text-sm text-gray-500">Reunión · semana {numeroSemana(sesiones, sesion)}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{fechaLarga(sesion.fecha)}</h1>
          <div className="flex flex-wrap gap-1.5 mt-2 empty:hidden">
            {sesion.fecha === hoyISO() && <Insignia color="verde">Hoy</Insignia>}
            {esFechaMovida(sesion) && <Insignia color="amarillo">Movida del {fechaMedia(sesion.fechaOriginal)}</Insignia>}
            {sesion.estado === 'cerrada' && <Insignia color="gris">Día cerrado</Insignia>}
            {cancelada && <Insignia color="rojo">Cancelada</Insignia>}
            {sesion.nota && <Insignia color="azul">{sesion.nota}</Insignia>}
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
          <Selector
            value={sesionId ?? ''}
            onChange={(e) => {
              setSesionId(Number(e.target.value))
              setSeleccion(null)
            }}
            aria-label="Cambiar fecha de reunión"
            className="pl-9 text-sm"
          >
            {ordenadas.map((s, i) => (
              <option key={s.id} value={s.id}>
                {String(i + 1).padStart(2, '0')} · {fechaMedia(s.fecha)} {s.fecha.slice(0, 4)}
                {s.estado === 'cancelada' ? ' (cancelada)' : s.estado === 'cerrada' ? ' · cerrada' : ''}
                {esFechaMovida(s) ? ' *' : ''}
              </option>
            ))}
          </Selector>
        </div>
      </div>

      {cancelada ? (
        <Aviso tipo="alerta">Esta reunión fue cancelada. Elija otra fecha arriba o cámbiela en Calendario.</Aviso>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px] items-start">
          {/* Columna principal */}
          <div className="space-y-4 min-w-0">
            {seleccion == null || !mapa.get(seleccion) ? (
              <Tarjeta className="!py-10 sm:!py-14">
                <form onSubmit={buscar} className="max-w-sm mx-auto">
                  <label className="block text-center">
                    <span className="block text-sm font-medium text-gray-500 mb-3">{porNombre ? 'Nombre del ahorrador' : 'Número de libreta'}</span>
                    <input
                      ref={buscador}
                      autoFocus
                      value={texto}
                      onChange={(e) => setTexto(porNombre ? e.target.value.slice(0, 60) : e.target.value.replace(/\D/g, '').slice(0, 4))}
                      inputMode={porNombre ? 'text' : 'numeric'}
                      autoComplete="off"
                      placeholder={porNombre ? 'Ej. Rosa' : '0'}
                      className={`w-full rounded-xl border border-gray-200 bg-gray-50/50 px-4 text-center font-semibold tabular-nums text-gray-900 placeholder:text-gray-300 outline-none transition focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10 ${
                        porNombre ? 'h-16 text-2xl' : 'h-20 text-5xl tracking-tight'
                      }`}
                    />
                  </label>
                  <div className="text-center mt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setPorNombre(!porNombre)
                        setTexto('')
                        enfocar()
                      }}
                      className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 cursor-pointer"
                    >
                      {porNombre ? <Hash className="size-3.5" /> : <Search className="size-3.5" />}
                      {porNombre ? 'Buscar por número de libreta' : 'Buscar por nombre'}
                    </button>
                  </div>

                  {/* Vista previa */}
                  <div className="mt-6 space-y-2">
                    {encontrada && (
                      <button
                        type="submit"
                        className="group w-full flex items-center gap-3 rounded-xl border border-emerald-600/30 bg-emerald-50/60 px-4 py-3.5 text-left hover:bg-emerald-50 cursor-pointer transition-colors"
                      >
                        <span className="grid size-10 place-items-center rounded-lg bg-white text-sm font-semibold text-emerald-800 ring-1 ring-emerald-600/20 tabular-nums">
                          {encontrada.libreta}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate font-semibold text-gray-900">{encontrada.nombre}</span>
                          <span className="text-xs text-gray-500">{encontrada.activo ? 'Presione Enter para continuar' : 'Retirado'}</span>
                        </span>
                        <ArrowRight className="size-5 text-emerald-700 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    )}
                    {esNumero && !encontrada && (
                      <Aviso tipo="alerta">
                        No hay nadie con la libreta <b>{num}</b>.
                        {esAdmin && (
                          <Boton variante="secundario" icono={UserPlus} className="mt-3 w-full" onClick={() => setNuevaLibreta(num)}>
                            Inscribir con la libreta {num}
                          </Boton>
                        )}
                      </Aviso>
                    )}
                    {coincidencias.length > 0 && (
                      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white overflow-hidden">
                        {coincidencias.map((p) => (
                          <li key={p.libreta}>
                            <button
                              type="button"
                              onClick={() => abrir(p.libreta)}
                              className="w-full px-3 py-2.5 text-left hover:bg-gray-50 flex items-center gap-3 cursor-pointer"
                            >
                              <span className="grid size-8 place-items-center rounded-md bg-gray-100 text-xs font-semibold text-gray-700 tabular-nums">{p.libreta}</span>
                              <span className="flex-1 truncate text-[15px] text-gray-900">{p.nombre}</span>
                              <ArrowRight className="size-4 text-gray-300" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {porNombre && texto.trim().length > 1 && coincidencias.length === 0 && <p className="text-center text-sm text-gray-500">Nadie con ese nombre.</p>}
                  </div>
                </form>
                {personas.length === 0 && (
                  <div className="max-w-sm mx-auto mt-6">
                    <Aviso tipo="info">
                      Todavía no hay ahorradores inscritos.{' '}
                      {esAdmin ? (
                        <Link to="/ahorradores" className="underline font-medium">
                          Ir a inscribirlos
                        </Link>
                      ) : (
                        'Pida al administrador que los inscriba.'
                      )}
                    </Aviso>
                  </div>
                )}
              </Tarjeta>
            ) : (
              <PanelPersona
                key={`${sesion.id}-${seleccion}`}
                persona={mapa.get(seleccion)!}
                sesion={sesion}
                ajustes={ajustes}
                onListo={(msg) => {
                  if (msg) mostrar(msg)
                  setSeleccion(null)
                  enfocar()
                }}
              />
            )}
          </div>

          {/* Columna lateral: resumen del día */}
          <div className="space-y-4 lg:sticky lg:top-8">
            <Tarjeta>
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-gray-500">Han llegado</span>
                <span className="tabular-nums">
                  <span className="text-2xl font-semibold text-gray-900">{asistencias.length}</span>
                  <span className="text-sm text-gray-400"> de {activos.length}</span>
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-gray-100 mt-3 overflow-hidden">
                <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${activos.length ? (asistencias.length / activos.length) * 100 : 0}%` }} />
              </div>
              <dl className="mt-5 space-y-2 text-sm">
                {(
                  [
                    ['Ahorro', totales.ahorro],
                    ['Caja chica', totales.cajaChica],
                    ['Rifa', totales.rifa],
                    ['Multas', totales.multas],
                    ['Intereses', totales.intereses],
                    ['Abonos a préstamos', totales.abonos],
                  ] as [string, number][]
                ).map(([t, v]) => (
                  <div key={t} className="flex justify-between">
                    <dt className="text-gray-500">{t}</dt>
                    <dd className={`num ${v ? 'text-gray-900' : 'text-gray-300'}`}>{q(v)}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-gray-100 pt-3 mt-3">
                  <dt className="font-medium text-gray-900">Total recibido</dt>
                  <dd className="num text-base font-semibold text-emerald-700">{q(totalDia)}</dd>
                </div>
              </dl>
              {/* Dinero disponible al terminar este día: sirve para decidir préstamos */}
              <div className="mt-4 flex items-center gap-3 rounded-lg bg-gray-50 px-3.5 py-3">
                <Wallet className="size-4 text-gray-400" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-gray-500">Disponible en caja al {fechaMedia(sesion.fecha)}</div>
                  <div className="font-semibold tabular-nums text-gray-900">{libro ? q(disponibleAl(libro, sesion.fecha)) : '…'}</div>
                </div>
                {esAdmin && (
                  <Link to="/reportes?vista=caja" className="text-xs font-medium text-emerald-700 hover:underline">
                    Ver caja
                  </Link>
                )}
              </div>
              {esAdmin && (
                <Boton variante="secundario" icono={sesion.estado === 'cerrada' ? LockOpen : Lock} className="w-full mt-5" onClick={() => setCerrando(true)}>
                  {sesion.estado === 'cerrada' ? 'Reabrir el día' : 'Cerrar el día'}
                </Boton>
              )}
            </Tarjeta>

            <Tarjeta titulo="Registrados" accion={<span className="text-xs text-gray-400">más reciente arriba</span>}>
              {registrados.length === 0 ? (
                <p className="text-sm text-gray-400">Nadie todavía.</p>
              ) : (
                <ul className="-mx-2 max-h-[420px] overflow-y-auto">
                  {registrados.map((a) => (
                    <li key={a.id}>
                      <button
                        onClick={() => setSeleccion(a.libreta)}
                        className="w-full px-2 py-2 flex items-center gap-3 text-left hover:bg-gray-50 rounded-lg cursor-pointer"
                      >
                        <span className="grid size-8 place-items-center rounded-md bg-gray-100 text-xs font-semibold text-gray-700 tabular-nums">{a.libreta}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-sm text-gray-900">{mapa.get(a.libreta)?.nombre ?? '¿?'}</span>
                          <span className="text-xs text-gray-400">
                            {a.hora || 'sin hora'}
                            {a.tarde && <span className="text-amber-600"> · tarde</span>}
                          </span>
                        </span>
                        <span className="text-sm font-medium tabular-nums text-gray-900">{q(a.ahorro)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Tarjeta>
          </div>
        </div>
      )}

      <Modal abierto={nuevaLibreta != null} onCerrar={() => setNuevaLibreta(null)} titulo="Inscribir ahorrador">
        {nuevaLibreta != null && (
          <FormPersona
            inicial={{ libreta: nuevaLibreta }}
            onGuardado={(p) => {
              setNuevaLibreta(null)
              mostrar(`Inscrito: ${p.nombre}`)
              abrir(p.libreta)
            }}
          />
        )}
      </Modal>

      <CerrarDia abierto={cerrando} onCerrar={() => setCerrando(false)} sesion={sesion} activos={activos} presentes={new Set(asistencias.map((a) => a.libreta))} onHecho={mostrar} />
      <Toast mensaje={toast} />
    </div>
  )
}

function CerrarDia({
  abierto,
  onCerrar,
  sesion,
  activos,
  presentes,
  onHecho,
}: {
  abierto: boolean
  onCerrar: () => void
  sesion: Sesion
  activos: Persona[]
  presentes: Set<number>
  onHecho: (m: string) => void
}) {
  const ajustes = useAjustes()
  const ausentes = activos.filter((p) => !presentes.has(p.libreta))
  const [multar, setMultar] = useState(true)

  if (sesion.estado === 'cerrada') {
    return (
      <Modal abierto={abierto} onCerrar={onCerrar} titulo="Reabrir el día">
        <p className="mb-4 text-gray-700">El día se volverá a abrir para hacer cambios. Las multas por no asistir que ya se pusieron se mantienen (se quitan solas si la persona se registra).</p>
        <Boton
          className="w-full"
          onClick={async () => {
            await db.sesiones.update(sesion.id!, { estado: 'pendiente' })
            await anotar('reunion', `Reabrió el día ${fechaCorta(sesion.fecha)}`)
            onCerrar()
            onHecho('Día reabierto')
          }}
        >
          Reabrir
        </Boton>
      </Modal>
    )
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Cerrar el día">
      <div className="space-y-4">
        <p>
          Llegaron <b>{presentes.size}</b> de <b>{activos.length}</b> ahorradores. Faltaron <b>{ausentes.length}</b>.
        </p>
        {ausentes.length > 0 && (
          <>
            <div className="max-h-48 overflow-y-auto rounded-xl border p-2 text-sm">
              {ausentes.map((p) => (
                <div key={p.libreta} className="py-0.5">
                  <b className="inline-block w-10">{p.libreta}</b> {p.nombre}
                </div>
              ))}
            </div>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={multar} onChange={(e) => setMultar(e.target.checked)} className="size-5 accent-emerald-700" />
              <span>
                Poner multa <b>“No asistió” ({q(ajustes.multas.no_asistio)})</b> a quienes faltaron. Quedará pendiente para cobrarse la próxima vez.
              </span>
            </label>
          </>
        )}
        <Boton
          className="w-full"
          grande
          onClick={async () => {
            await db.transaction('rw', db.multas, db.sesiones, async () => {
              if (multar && ajustes.multas.no_asistio > 0) {
                const ya = new Set(
                  (await db.multas.where({ sesionId: sesion.id! }).filter((m) => m.tipo === 'no_asistio').toArray()).map((m) => m.libreta),
                )
                await db.multas.bulkAdd(
                  ausentes
                    .filter((p) => !ya.has(p.libreta))
                    .map((p) => ({
                      libreta: p.libreta,
                      sesionId: sesion.id!,
                      tipo: 'no_asistio' as const,
                      descripcion: `No asistió (${fechaMedia(sesion.fecha)})`,
                      monto: ajustes.multas.no_asistio,
                      pagada: false,
                    })),
                )
              }
              await db.sesiones.update(sesion.id!, { estado: 'cerrada' })
            })
            await anotar(
              'reunion',
              `Cerró el día ${fechaCorta(sesion.fecha)}: llegaron ${presentes.size} de ${activos.length}` +
                (multar && ausentes.length
                  ? `; multa por no asistir a ${ausentes.length}${ausentes.length <= 15 ? ` (libretas ${ausentes.map((p) => p.libreta).join(', ')})` : ' (ver detalle en Reportes → Por mes)'}`
                  : ''),
            )
            onCerrar()
            onHecho('Día cerrado')
          }}
        >
          Cerrar el día
        </Boton>
      </div>
    </Modal>
  )
}
