import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { anotar, db, type Persona, type Sesion } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, normalizar, q, sumar } from '../lib/formato'
import { esFechaMovida, numeroSemana, ordenarSesiones, sesionSugerida } from '../lib/sesiones'
import { Aviso, Boton, Insignia, Modal, Selector, Tarjeta, Toast } from '../components/ui'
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

  if (!sesion) {
    return <Aviso>Preparando el calendario de reuniones…</Aviso>
  }

  const cancelada = sesion.estado === 'cancelada'

  return (
    <div className="space-y-4">
      {/* Encabezado de la sesión */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-60">
          <p className="text-sm text-gray-500">Reunión · Semana {numeroSemana(sesiones, sesion)}</p>
          <h2 className="text-2xl font-bold">{fechaLarga(sesion.fecha)}</h2>
          <div className="flex flex-wrap gap-2 mt-1">
            {sesion.fecha === hoyISO() && <Insignia color="verde">Hoy</Insignia>}
            {esFechaMovida(sesion) && <Insignia color="amarillo">Movida del {fechaMedia(sesion.fechaOriginal)}</Insignia>}
            {sesion.estado === 'cerrada' && <Insignia color="gris">Día cerrado</Insignia>}
            {cancelada && <Insignia color="rojo">Cancelada</Insignia>}
            {sesion.nota && <Insignia color="azul">{sesion.nota}</Insignia>}
          </div>
        </div>
        <div className="w-full sm:w-72">
          <Selector
            value={sesionId ?? ''}
            onChange={(e) => {
              setSesionId(Number(e.target.value))
              setSeleccion(null)
            }}
            aria-label="Cambiar fecha de reunión"
          >
            {ordenadas.map((s, i) => (
              <option key={s.id} value={s.id}>
                {String(i + 1).padStart(2, '0')} · {fechaMedia(s.fecha)} {s.fecha.slice(0, 4)}
                {s.estado === 'cancelada' ? ' (cancelada)' : s.estado === 'cerrada' ? ' ✓' : ''}
                {esFechaMovida(s) ? ' *' : ''}
              </option>
            ))}
          </Selector>
        </div>
      </div>

      {cancelada ? (
        <Aviso tipo="alerta">Esta reunión fue cancelada. Elija otra fecha arriba o cámbiela en Calendario.</Aviso>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          {/* Columna principal */}
          <div className="space-y-4">
            {seleccion == null || !mapa.get(seleccion) ? (
              <Tarjeta>
                <form onSubmit={buscar}>
                  <label className="block text-center">
                    <span className="block text-lg font-semibold text-gray-700 mb-3">
                      {porNombre ? 'Escriba el nombre' : 'Número de libreta'}
                    </span>
                    <input
                      ref={buscador}
                      autoFocus
                      value={texto}
                      onChange={(e) => setTexto(e.target.value)}
                      inputMode={porNombre ? 'text' : 'numeric'}
                      placeholder={porNombre ? 'Ej. Rosa' : 'Ej. 15'}
                      className="w-full max-w-sm mx-auto block rounded-2xl border-2 border-emerald-600 bg-white px-4 py-4 text-center text-4xl font-bold tabular-nums outline-none focus:ring-4 focus:ring-emerald-200"
                    />
                  </label>
                  <div className="text-center mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPorNombre(!porNombre)
                        setTexto('')
                        enfocar()
                      }}
                      className="text-sm text-emerald-700 underline cursor-pointer"
                    >
                      {porNombre ? 'Buscar por número de libreta' : '¿No sabe el número? Buscar por nombre'}
                    </button>
                  </div>

                  {/* Vista previa */}
                  <div className="mt-4 max-w-md mx-auto">
                    {encontrada && (
                      <button
                        type="submit"
                        className="w-full rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-left hover:bg-emerald-100 cursor-pointer"
                      >
                        <span className="text-sm text-emerald-700">Libreta {encontrada.libreta}</span>
                        <span className="block text-xl font-bold">{encontrada.nombre}</span>
                        <span className="text-sm text-emerald-700">Presione Enter o toque aquí ➜</span>
                      </button>
                    )}
                    {esNumero && !encontrada && (
                      <Aviso tipo="alerta">
                        No hay nadie con la libreta <b>{num}</b>.
                        {esAdmin && (
                          <Boton variante="secundario" className="mt-2 w-full" onClick={() => setNuevaLibreta(num)}>
                            + Inscribir persona nueva con libreta {num}
                          </Boton>
                        )}
                      </Aviso>
                    )}
                    {coincidencias.length > 0 && (
                      <ul className="divide-y rounded-xl border bg-white">
                        {coincidencias.map((p) => (
                          <li key={p.libreta}>
                            <button
                              type="button"
                              onClick={() => abrir(p.libreta)}
                              className="w-full px-4 py-3 text-left hover:bg-emerald-50 flex items-center gap-3 cursor-pointer"
                            >
                              <span className="w-12 text-center rounded-lg bg-emerald-100 text-emerald-800 font-bold py-1">{p.libreta}</span>
                              <span className="font-medium">{p.nombre}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!porNombre && texto.trim() !== '' && !esNumero && coincidencias.length === 0 && (
                      <Aviso>Escriba solo el número de libreta, o toque “Buscar por nombre”.</Aviso>
                    )}
                  </div>
                </form>
                {personas.length === 0 && (
                  <Aviso tipo="info">
                    Todavía no hay ahorradores inscritos.{' '}
                    {esAdmin ? (
                      <Link to="/ahorradores" className="underline font-semibold">
                        Ir a inscribirlos
                      </Link>
                    ) : (
                      'Pida al administrador que los inscriba.'
                    )}
                  </Aviso>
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
          <div className="space-y-4">
            <Tarjeta>
              <div className="flex items-baseline justify-between">
                <h3 className="font-bold text-gray-800">Han llegado</h3>
                <span className="text-2xl font-bold text-emerald-700 tabular-nums">
                  {asistencias.length}
                  <span className="text-base text-gray-400"> / {activos.length}</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 mt-2 overflow-hidden">
                <div className="h-full bg-emerald-600 transition-all" style={{ width: `${activos.length ? (asistencias.length / activos.length) * 100 : 0}%` }} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-gray-500">Ahorro</dt>
                <dd className="num">{q(totales.ahorro)}</dd>
                <dt className="text-gray-500">Caja chica</dt>
                <dd className="num">{q(totales.cajaChica)}</dd>
                <dt className="text-gray-500">Rifa</dt>
                <dd className="num">{q(totales.rifa)}</dd>
                <dt className="text-gray-500">Multas</dt>
                <dd className="num">{q(totales.multas)}</dd>
                <dt className="text-gray-500">Intereses</dt>
                <dd className="num">{q(totales.intereses)}</dd>
                <dt className="text-gray-500">Abonos a préstamos</dt>
                <dd className="num">{q(totales.abonos)}</dd>
                <dt className="font-bold border-t pt-2 mt-1">Total recibido</dt>
                <dd className="num font-bold border-t pt-2 mt-1 text-emerald-700 text-base">{q(totalDia)}</dd>
              </dl>
              {esAdmin && (
                <Boton variante={sesion.estado === 'cerrada' ? 'secundario' : 'suave'} className="w-full mt-4" onClick={() => setCerrando(true)}>
                  {sesion.estado === 'cerrada' ? 'Reabrir el día' : 'Cerrar el día'}
                </Boton>
              )}
            </Tarjeta>

            <Tarjeta titulo="Registrados">
              {registrados.length === 0 ? (
                <p className="text-sm text-gray-500">Nadie todavía.</p>
              ) : (
                <ul className="divide-y -mx-2 max-h-[420px] overflow-y-auto">
                  {registrados.map((a) => (
                    <li key={a.id}>
                      <button
                        onClick={() => setSeleccion(a.libreta)}
                        className="w-full px-2 py-2 flex items-center gap-3 text-left hover:bg-gray-50 rounded-lg cursor-pointer"
                      >
                        <span className="w-10 text-center rounded-md bg-gray-100 text-sm font-bold">{a.libreta}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-sm font-medium">{mapa.get(a.libreta)?.nombre ?? '¿?'}</span>
                          <span className="text-xs text-gray-500">
                            {a.hora || '—'} {a.tarde && <span className="text-amber-700">· tarde</span>}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums">{q(a.ahorro)}</span>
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
