import { useEffect, useMemo, useRef, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useSearchParams } from 'react-router-dom'
import { anotar, db, multaSemanal, type Id, type Asistencia as TAsistencia, type Multa, type PagoPrestamo, type Persona, type Sesion } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useReloj, useToast } from '../lib/hooks'
import { useNube } from '../lib/sincronizacion'
import { aISO, fechaCorta, fechaLarga, fechaMedia, hoyISO, normalizar, porRegistro, q, redondear, sumar } from '../lib/formato'
import { esFechaMovida, numeroSemana, ordenarSesiones, sesionSugerida } from '../lib/sesiones'
import { Aviso, Boton, Encabezado, Insignia, Modal, Segmentado, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { Desglose } from '../components/Cajas'
import { ArrowRight, ArrowUpDown, CalendarDays, Clock, Hash, Lock, LockOpen, Search, UserPlus, Wallet } from 'lucide-react'
import { disponibleAl, useCaja } from '../lib/caja'
import PanelPersona from '../components/PanelPersona'
import FormPersona from '../components/FormPersona'

export default function Asistencia() {
  const ajustes = useAjustes()
  const { esAdmin } = useAdmin()
  const [toast, mostrar] = useToast()
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [], [] as Sesion[])
  // undefined mientras carga; 0 si de verdad no hay reuniones en el calendario
  const totalSesiones = useLiveQuery(() => db.sesiones.count(), [])
  const personas = useLiveQuery(() => db.personas.toArray(), [], [] as Persona[])
  const [sesionId, setSesionId] = useState<Id | null>(null)
  const [texto, setTexto] = useState('')
  const [porNombre, setPorNombre] = useState(false)
  const [seleccion, setSeleccion] = useState<number | null>(null)
  const [nuevaLibreta, setNuevaLibreta] = useState<number | null>(null)
  const [cerrando, setCerrando] = useState(false)
  const buscador = useRef<HTMLInputElement>(null)

  // Elegir la sesión de hoy automáticamente
  // Desde el calendario se puede abrir una reunión en particular (?sesion=ID)
  const [params] = useSearchParams()
  useEffect(() => {
    if (sesionId != null || !sesiones.length) return
    const pedida = params.get('sesion')
    setSesionId(sesiones.some((s) => s.id === pedida) && pedida ? pedida : (sesionSugerida(sesiones)?.id ?? null))
  }, [sesiones, sesionId, params])

  const sesion = sesiones.find((s) => s.id === sesionId)
  const ordenadas = useMemo(() => ordenarSesiones(sesiones), [sesiones])

  const asistencias = useLiveQuery(() => (sesionId ? db.asistencias.where({ sesionId }).toArray() : []), [sesionId], [])
  const multasSesion = useLiveQuery(() => (sesionId ? db.multas.where({ sesionPagoId: sesionId }).toArray() : []), [sesionId], [])
  const pagosSesion = useLiveQuery(() => (sesionId ? db.pagos.where({ sesionId }).toArray() : []), [sesionId], [])
  const cajaDe = useLiveQuery(async () => new Map((await db.prestamos.toArray()).map((p) => [p.id, p.caja])), [], new Map())
  const reloj = useReloj()

  const mapa = useMemo(() => new Map(personas.map((p) => [p.libreta, p])), [personas])
  const activos = personas.filter((p) => p.activo)
  const presentes = useMemo(() => new Set(asistencias.map((a) => a.libreta)), [asistencias])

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


  // Totales del día: ahorro, multas (la semanal + las cobradas) y lo de cada caja por separado
  const deCaja = (p: { prestamoId: Id }) => cajaDe.get(p.prestamoId) ?? 'chica'
  const interesChica = (p: (typeof pagosSesion)[number]) => !!p.interesACajaChica || deCaja(p) === 'chica'
  const totales = {
    ahorro: sumar(asistencias, (a) => a.ahorro),
    semanal: sumar(asistencias, (a) => a.cajaChica + a.rifa),
    multas: sumar(multasSesion, (m) => m.monto),
    interesGrande: sumar(
      pagosSesion.filter((p) => !interesChica(p)),
      (p) => p.interes,
    ),
    interesChica: sumar(pagosSesion.filter(interesChica), (p) => p.interes),
    abonoGrande: sumar(
      pagosSesion.filter((p) => deCaja(p) === 'grande'),
      (p) => p.abono,
    ),
    abonoChica: sumar(
      pagosSesion.filter((p) => deCaja(p) === 'chica'),
      (p) => p.abono,
    ),
  }
  const totalDia = redondear(totales.ahorro + totales.semanal + totales.multas + totales.interesGrande + totales.interesChica + totales.abonoGrande + totales.abonoChica)

  const faltan = activos.filter((p) => !presentes.has(p.libreta)).length
  const tardes = asistencias.filter((a) => a.tarde).length

  const libro = useCaja()
  const sinReuniones = totalSesiones === 0
  useCargando(!sesion && !sinReuniones)
  if (!sesion) {
    if (sinReuniones) {
      return (
        <div className="space-y-4">
          <Encabezado titulo="Cobro" />
          <Aviso tipo="alerta">
            <b>Todavía no hay reuniones en el calendario.</b> Sin reuniones no se puede registrar el cobro.{' '}
            {esAdmin ? (
              <>
                Defina el ciclo y las fechas en{' '}
                <Link to="/ajustes?seccion=calendario" className="font-semibold underline">
                  Ajustes → Calendario
                </Link>
                .
              </>
            ) : (
              'Pida al administrador que prepare el calendario en Ajustes → Calendario.'
            )}
          </Aviso>
        </div>
      )
    }
    return <EsqueletoPagina />
  }

  const cancelada = sesion.estado === 'cancelada'
  // Horario del cobro (solo cuenta si la reunión es hoy)
  const esHoy = sesion.fecha === aISO(reloj)
  const ahora = `${String(reloj.getHours()).padStart(2, '0')}:${String(reloj.getMinutes()).padStart(2, '0')}`
  const estadoHorario: 'antes' | 'abierto' | 'tarde' | 'cerrado' | null = !esHoy
    ? null
    : ahora < ajustes.horaInicio
      ? 'antes'
      : ahora <= ajustes.horaLimite
        ? 'abierto'
        : ahora <= ajustes.horaCierre
          ? 'tarde'
          : 'cerrado'
  const pct = activos.length ? Math.min(100, Math.round((presentes.size / activos.length) * 100)) : 0

  return (
    <div className="space-y-6">
      {/* Franja de la reunión */}
      <Encabezado
        titulo={fechaLarga(sesion.fecha)}
        descripcion={
          <>
            Semana {numeroSemana(sesiones, sesion)} de {ordenadas.filter((s) => s.estado !== 'cancelada').length}
            {sesion.fecha === hoyISO() && ' · hoy'}
            {esFechaMovida(sesion) && ` · movida del ${fechaMedia(sesion.fechaOriginal)}`}
            {` · cobro de ${ajustes.horaInicio} a ${ajustes.horaCierre}`}
            {sesion.estado === 'cerrada' && ' · día cerrado'}
            {cancelada && ' · cancelada'}
            {sesion.nota && ` · ${sesion.nota}`}
          </>
        }
      >
        <div className="relative w-full sm:w-64">
          <CalendarDays className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 opacity-80" />
          <Selector
            value={sesionId ?? ''}
            onChange={(e) => {
              setSesionId(e.target.value)
              setSeleccion(null)
            }}
            aria-label="Cambiar fecha de reunión"
            className="pl-9 !text-[15px] font-semibold"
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
      </Encabezado>

      {cancelada ? (
        <Aviso tipo="alerta">Esta reunión fue cancelada. Elija otra fecha arriba o cámbiela en Calendario.</Aviso>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px] items-start">
          {/* Columna principal */}
          <div className="space-y-4 min-w-0">
            {seleccion == null || !mapa.get(seleccion) ? (
              <>
              <Tarjeta>
                {/* Registrar llegada: el número a la izquierda, a la derecha quién es (o el horario) */}
                <form onSubmit={buscar} className="grid gap-5 md:grid-cols-[16rem_minmax(0,1fr)] md:items-stretch">
                  <div>
                    <label htmlFor="cobro-libreta" className="mb-2 block text-[15px] font-semibold text-gray-900">
                      {porNombre ? 'Nombre del ahorrador' : 'Número de libreta'}
                    </label>
                    <input
                      id="cobro-libreta"
                      ref={buscador}
                      autoFocus
                      value={texto}
                      onChange={(e) => setTexto(porNombre ? e.target.value.slice(0, 60) : e.target.value.replace(/\D/g, '').slice(0, 4))}
                      inputMode={porNombre ? 'text' : 'numeric'}
                      autoComplete="off"
                      placeholder={porNombre ? 'Ej. Rosa' : undefined}
                      className={`angosta w-full rounded-md border-2 border-gray-300 bg-white px-4 font-bold tabular-nums text-gray-900 placeholder:text-gray-300 outline-none transition focus:border-anil-600 focus:ring-4 focus:ring-anil-600/15 ${
                        porNombre ? 'h-20 text-[28px]' : 'h-20 text-center text-[56px]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setPorNombre(!porNombre)
                        setTexto('')
                        enfocar()
                      }}
                      className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-md px-1 text-[15px] text-gray-700 hover:text-gray-900 cursor-pointer sm:h-10"
                    >
                      {porNombre ? <Hash className="size-4" /> : <Search className="size-4" />}
                      {porNombre ? 'Buscar por número' : 'Buscar por nombre'}
                    </button>
                  </div>

                  <div className="flex min-h-[7.5rem] flex-col justify-center gap-2 md:border-l md:border-gray-100 md:pl-6" aria-live="polite">
                    {encontrada ? (
                      <button
                        type="submit"
                        className="group flex w-full items-center gap-4 rounded-md border border-gray-900 bg-white px-4 py-4 text-left transition-colors hover:bg-gray-50 cursor-pointer"
                      >
                        <span className="angosta grid h-14 min-w-14 place-items-center rounded-sm bg-grana-700 px-2 text-[28px] font-bold tabular-nums text-white">{encontrada.libreta}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[20px] font-semibold text-gray-900">{encontrada.nombre}</span>
                          <span className="text-[14px] text-gray-600">
                            {!encontrada.activo ? 'Retirado' : presentes.has(encontrada.libreta) ? 'Ya llegó · Enter para corregir' : 'Presione Enter para cobrar'}
                          </span>
                        </span>
                        <ArrowRight className="size-6 text-gray-900 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    ) : esNumero ? (
                      <Aviso tipo="alerta">
                        No hay nadie con la libreta <b>{num}</b>.
                        <Boton variante="secundario" icono={UserPlus} className="mt-3 w-full sm:w-auto" onClick={() => setNuevaLibreta(num)}>
                          Inscribir con la libreta {num}
                        </Boton>
                      </Aviso>
                    ) : coincidencias.length > 0 ? (
                      <ul className="max-h-56 divide-y divide-gray-100 overflow-y-auto rounded-md border border-gray-200 bg-white">
                        {coincidencias.map((p) => (
                          <li key={p.libreta}>
                            <button type="button" onClick={() => abrir(p.libreta)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 cursor-pointer">
                              <span className="grid h-8 min-w-8 place-items-center rounded-sm bg-gray-100 px-1 text-[13px] font-semibold tabular-nums text-gray-700">{p.libreta}</span>
                              <span className="flex-1 truncate text-[15px] text-gray-900">{p.nombre}</span>
                              <ArrowRight className="size-4 text-gray-500" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : porNombre && texto.trim().length > 1 ? (
                      <p className="text-[15px] text-gray-600">Nadie con ese nombre.</p>
                    ) : personas.length === 0 ? (
                      <Aviso tipo="info">
                        Todavía no hay ahorradores inscritos.{' '}
                        <Link to="/ahorradores" className="font-medium underline">
                          Ir a inscribirlos
                        </Link>
                      </Aviso>
                    ) : (
                      <>
                        <p className="text-[17px] font-semibold text-gray-900">{porNombre ? 'Escriba parte del nombre' : 'Escriba el número y presione Enter'}</p>
                        <p className="text-[15px] text-gray-600">Se abre su cobro: lo que debe, su ahorro y la multa de hoy.</p>
                        {estadoHorario === 'cerrado' ? (
                          <Aviso tipo="error">
                            <b>El cobro terminó a las {ajustes.horaCierre}.</b> Ya no se admiten más ahorrantes; solo se puede corregir a quien ya llegó.
                          </Aviso>
                        ) : (
                          estadoHorario && (
                            <span className="mt-1 inline-flex items-center gap-2 self-start" role="status">
                              <Clock className="size-4 text-gray-500" />
                              <Insignia color={estadoHorario === 'tarde' ? 'amarillo' : estadoHorario === 'abierto' ? 'verde' : 'azul'}>
                                {estadoHorario === 'antes' && `Empieza a las ${ajustes.horaInicio}`}
                                {estadoHorario === 'abierto' && `A tiempo hasta las ${ajustes.horaLimite}`}
                                {estadoHorario === 'tarde' && `Ya es tarde · multa + ${q(ajustes.multas.tarde)}`}
                              </Insignia>
                              <span className="text-[14px] text-gray-600">Cierra {ajustes.horaCierre}</span>
                            </span>
                          )
                        )}
                      </>
                    )}
                  </div>
                </form>
              </Tarjeta>
              <ListaDelDia
                personas={personas}
                asistencias={asistencias}
                multasSesion={multasSesion}
                pagosSesion={pagosSesion}
                onAbrir={abrir}
              />
              </>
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
                <span className="text-[17px] font-semibold text-gray-900">Llegaron</span>
                <span className="tabular-nums">
                  <span className="angosta text-[30px] font-bold text-gray-900">{presentes.size}</span>
                  <span className="text-[15px] text-gray-600"> de {activos.length}</span>
                </span>
              </div>
              {/* Barra de avance: crece con cada llegada, sin importar cuántos sean */}
              <div className="mt-2 h-2 overflow-hidden rounded-sm bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de llegadas">
                <div className="trama h-full transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-[13px] text-gray-600">
                <span>{pct}%</span>
                <span>
                  {faltan ? `Faltan ${faltan}` : activos.length ? 'Llegaron todos' : ''}
                  {tardes > 0 && ` · ${tardes} tarde`}
                </span>
              </div>

              <div className="mt-5 flex items-baseline justify-between border-t-2 border-gray-900 pt-3">
                <span className="font-semibold text-gray-900">Total recibido</span>
                <span className="num angosta text-[28px] font-bold text-gray-900">{q(totalDia)}</span>
              </div>
              <Desglose
                className="mt-3"
                grupos={[
                  {
                    lineas: [
                      { t: 'Ahorro', v: totales.ahorro, siempre: true },
                      { t: 'Multas', v: redondear(totales.semanal + totales.multas), siempre: true },
                    ],
                  },
                  {
                    titulo: 'Caja Grande',
                    caja: 'grande',
                    lineas: [
                      { t: 'Intereses', v: totales.interesGrande },
                      { t: 'Abonos', v: totales.abonoGrande },
                    ],
                  },
                  {
                    titulo: 'Caja Chica',
                    caja: 'chica',
                    lineas: [
                      { t: 'Intereses', v: totales.interesChica },
                      { t: 'Abonos', v: totales.abonoChica },
                    ],
                  },
                ]}
              />
              {/* Dinero disponible al terminar este día: sirve para decidir préstamos */}
              <div className="mt-4 flex items-center gap-3 rounded-md bg-gray-50 px-3.5 py-3">
                <Wallet className="size-4 text-gray-500" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] text-gray-600">Disponible en caja al {fechaMedia(sesion.fecha)}</div>
                  <div className="font-semibold tabular-nums text-gray-900">{libro ? q(disponibleAl(libro, sesion.fecha)) : '…'}</div>
                </div>
                {esAdmin && (
                  <Link to="/reportes?vista=caja" className="text-[13px] font-semibold text-anil-700 hover:underline">
                    Ver caja
                  </Link>
                )}
              </div>
              {esAdmin && (
                <Boton variante="secundario" icono={sesion.estado === 'cerrada' ? LockOpen : Lock} className="w-full mt-4" onClick={() => setCerrando(true)}>
                  {sesion.estado === 'cerrada' ? 'Reabrir el día' : 'Cerrar el día'}
                </Boton>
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
  const nube = useNube()
  const ausentes = activos.filter((p) => !presentes.has(p.libreta))
  const [multar, setMultar] = useState(true)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const correr = async (fn: () => Promise<void>) => {
    if (trabajando) return
    setTrabajando(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(`No se pudo completar: ${(e as Error).message || 'error desconocido'}. No se hizo ningún cambio; intente de nuevo.`)
    } finally {
      setTrabajando(false)
    }
  }

  if (sesion.estado === 'cerrada') {
    return (
      <Modal abierto={abierto} onCerrar={onCerrar} titulo="Reabrir el día">
        <p className="mb-4 text-gray-700">El día se volverá a abrir para hacer cambios. Las multas de quienes faltaron (semanal Q5 + no vino Q2) se mantienen; se quitan solas si la persona se registra en esta reunión.</p>
        {error && (
          <div className="mb-4">
            <Aviso tipo="error">{error}</Aviso>
          </div>
        )}
        <Boton
          className="w-full"
          cargando={trabajando}
          onClick={() =>
            correr(async () => {
              await db.sesiones.update(sesion.id, { estado: 'pendiente' })
              await anotar('reunion', `Reabrió el día ${fechaCorta(sesion.fecha)}`)
              onCerrar()
              onHecho('Día reabierto')
            })
          }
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
            <div className="max-h-48 overflow-y-auto rounded-md border p-2 text-[15px]">
              {ausentes.map((p) => (
                <div key={p.libreta} className="py-0.5">
                  <b className="inline-block w-10">{p.libreta}</b> {p.nombre}
                </div>
              ))}
            </div>
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={multar} onChange={(e) => setMultar(e.target.checked)} className="size-5 shrink-0 accent-anil-700" />
              <span>
                Poner a quienes faltaron la <b>multa semanal ({q(multaSemanal(ajustes))})</b> más <b>“No asistió” ({q(ajustes.multas.no_asistio)})</b>, en total <b>{q(multaSemanal(ajustes) + ajustes.multas.no_asistio)}</b>. Quedará pendiente para cobrarse la próxima vez.
              </span>
            </label>
          </>
        )}
        {!nube.alDia && (
          <Aviso tipo="alerta">
            Este aparato no está sincronizado. Puede que otro cobrador tenga llegadas que aquí no se ven; si cierra ahora, a esas personas se les marcará falta (se corregirá sola al sincronizar). ¿Cerrar de todos modos?
          </Aviso>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Boton
          className="w-full"
          grande
          variante={nube.alDia ? 'primario' : 'secundario'}
          cargando={trabajando}
          onClick={() =>
            correr(async () => {
            await db.transaction('rw', db.multas, db.sesiones, async () => {
              if (multar) {
                // Quien falta debe la multa semanal (Q5) y la de no asistir (Q2); cada una se crea una sola vez por reunión
                const existentes = await db.multas.where({ sesionId: sesion.id }).toArray()
                const crear = (tipo: 'semanal' | 'no_asistio', monto: number, descripcion: string) => {
                  if (!(monto > 0)) return []
                  const ya = new Set(existentes.filter((m) => m.tipo === tipo).map((m) => m.libreta))
                  return ausentes
                    .filter((p) => !ya.has(p.libreta))
                    .map((p) => ({ libreta: p.libreta, sesionId: sesion.id, tipo, descripcion, monto, pagada: false }))
                }
                await db.multas.bulkAdd([
                  ...crear('semanal', multaSemanal(ajustes), `Multa semanal (faltó ${fechaMedia(sesion.fecha)})`),
                  ...crear('no_asistio', ajustes.multas.no_asistio, `No asistió (${fechaMedia(sesion.fecha)})`),
                ])
              }
              await db.sesiones.update(sesion.id, { estado: 'cerrada' })
            })
            await anotar(
              'reunion',
              `Cerró el día ${fechaCorta(sesion.fecha)}: llegaron ${presentes.size} de ${activos.length}` +
                (multar && ausentes.length
                  ? `; multas por faltar (semanal + no vino) a ${ausentes.length}${ausentes.length <= 15 ? ` (libretas ${ausentes.map((p) => p.libreta).join(', ')})` : ' (ver detalle en Reportes → Por mes)'}`
                  : ''),
            )
            onCerrar()
            onHecho('Día cerrado')
            })
          }
        >
          {nube.alDia ? 'Cerrar el día' : 'Cerrar de todos modos'}
        </Boton>
      </div>
    </Modal>
  )
}

type Vista = 'todos' | 'llegaron' | 'faltan'
type OrdenLista = 'numero' | 'llegada'

/**
 * La lista del día, como el listado de papel: un renglón por libreta, en orden de número.
 * Columnas fijas (hora, ahorro, multa, préstamos, total, quién cobró) para que todo quede alineado
 * aunque sean cientos. Se filtra por pestaña (todos / llegaron / faltan) y por número o nombre.
 */
function ListaDelDia({
  personas,
  asistencias,
  multasSesion,
  pagosSesion,
  onAbrir,
}: {
  personas: Persona[]
  asistencias: TAsistencia[]
  multasSesion: Multa[]
  pagosSesion: PagoPrestamo[]
  onAbrir: (libreta: number) => void
}) {
  const [vista, setVista] = useState<Vista>('todos')
  const [orden, setOrden] = useState<OrdenLista>('numero')
  const [filtro, setFiltro] = useState('')

  const filas = useMemo(() => {
    const porLibreta = new Map(asistencias.map((a) => [a.libreta, a]))
    // Activos, más quien llegó aunque esté retirado
    const lista = personas.filter((p) => p.activo || porLibreta.has(p.libreta))
    return lista.map((p) => {
      const a = porLibreta.get(p.libreta)
      const cuota = a ? a.cajaChica + a.rifa : 0
      const multas = sumar(
        multasSesion.filter((m) => m.libreta === p.libreta),
        (m) => m.monto,
      )
      const prestamos = sumar(
        pagosSesion.filter((x) => x.libreta === p.libreta),
        (x) => x.interes + x.abono,
      )
      const multa = redondear(cuota + multas)
      return { p, a, multa, prestamos, total: redondear((a?.ahorro ?? 0) + multa + prestamos) }
    })
  }, [personas, asistencias, multasSesion, pagosSesion])

  const llegaron = filas.filter((f) => f.a).length
  const faltan = filas.length - llegaron
  const t = normalizar(filtro)
  const visibles = filas
    .filter((f) => (vista === 'todos' ? true : vista === 'llegaron' ? !!f.a : !f.a))
    .filter((f) => !t || String(f.p.libreta).startsWith(t) || normalizar(f.p.nombre).includes(t))
    .sort((x, y) =>
      orden === 'numero'
        ? x.p.libreta - y.p.libreta
        : // Por llegada: el último que llegó arriba; los que faltan al final
          (y.a?.hora ?? '').localeCompare(x.a?.hora ?? '') || (y.a && x.a ? porRegistro(y.a, x.a) : 0) || x.p.libreta - y.p.libreta,
    )
  const conLlegada = visibles.filter((f) => f.a)
  const T = {
    ahorro: sumar(conLlegada, (f) => f.a!.ahorro),
    multa: sumar(visibles, (f) => f.multa),
    prestamos: sumar(visibles, (f) => f.prestamos),
    total: sumar(visibles, (f) => f.total),
  }

  return (
    <section className="rounded-md border border-gray-200 bg-white" aria-label="Lista del día">
      <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
        <h2 className="mr-auto text-[17px] font-semibold text-gray-900">Lista del día</h2>
        <Segmentado
          valor={vista}
          onCambio={setVista}
          opciones={[
            { v: 'todos', t: 'Todos', n: filas.length },
            { v: 'llegaron', t: 'Llegaron', n: llegaron },
            { v: 'faltan', t: faltan ? 'Faltan' : 'Faltan · 0', n: faltan },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 px-4 pb-3 sm:px-5">
        <div className="relative w-full min-w-0 sm:w-auto sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" />
          <input
            value={filtro}
            onChange={(e) => setFiltro(e.target.value.slice(0, 40))}
            placeholder="Buscar en la lista por número o nombre"
            aria-label="Buscar en la lista"
            className="h-10 w-full rounded-md border border-gray-300 bg-white pl-9 pr-3 text-[15px] outline-none focus:border-anil-600 focus:ring-2 focus:ring-anil-600/15"
          />
        </div>
        <div className="inline-flex shrink-0 items-center gap-1 text-[14px] text-gray-600" role="group" aria-label="Ordenar">
          <ArrowUpDown className="size-4" />
          {(
            [
              ['numero', 'Por número'],
              ['llegada', 'Por llegada'],
            ] as [OrdenLista, string][]
          ).map(([v, txt]) => (
            <button
              key={v}
              type="button"
              aria-pressed={orden === v}
              onClick={() => setOrden(v)}
              className={`h-11 rounded-md px-3 font-medium cursor-pointer sm:h-10 transition-colors ${orden === v ? 'bg-gray-900 text-white' : 'hover:bg-gray-100 hover:text-gray-900'}`}
            >
              {txt}
            </button>
          ))}
        </div>
      </div>

      <div className="lista-desplazable max-h-[min(64vh,36rem)] overflow-x-hidden overflow-y-auto border-t border-gray-200" tabIndex={0} aria-label="Lista del día, se desplaza hacia abajo">
        <table className="tabla">
          <thead className="sticky top-0 z-[2] bg-white shadow-[0_1px_0_var(--color-gray-300)]">
            <tr>
              <th className="w-14 pl-4 sm:pl-5">No</th>
              <th>Nombre</th>
              <th className="hidden sm:table-cell">Hora</th>
              <th className="num">Ahorro</th>
              <th className="num hidden md:table-cell">Multa</th>
              <th className="num hidden md:table-cell">Préstamos</th>
              <th className="num hidden sm:table-cell pr-4 sm:pr-5">Total</th>
            </tr>
          </thead>
          <tbody>
            {visibles.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[15px] text-gray-500">
                  {filas.length === 0 ? 'Todavía no hay ahorradores inscritos.' : t ? 'Nadie coincide con la búsqueda.' : vista === 'faltan' ? 'Ya llegaron todos.' : 'Nadie ha llegado todavía.'}
                </td>
              </tr>
            )}
            {visibles.map(({ p, a, multa, prestamos, total }) => (
              <tr
                key={p.libreta}
                onClick={() => onAbrir(p.libreta)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onAbrir(p.libreta)
                  }
                }}
                tabIndex={0}
                aria-label={`${a ? 'Corregir' : 'Registrar'} a ${p.nombre}, libreta ${p.libreta}`}
                className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-anil-600"
              >
                <td className="pl-4 sm:pl-5">
                  {/* Lleno = ya llegó; punteado = falta */}
                  <span
                    className={`grid h-8 min-w-8 place-items-center rounded-sm px-1 text-[13px] font-bold tabular-nums ${
                      a ? 'bg-grana-700 text-white' : 'border border-dashed border-gray-400 text-gray-600'
                    }`}
                  >
                    {p.libreta}
                  </span>
                </td>
                <td className="max-w-[14rem]">
                  <span className={`block truncate ${a ? 'text-gray-900' : 'text-gray-600'}`}>{p.nombre}</span>
                  {/* En el celular la hora va debajo del nombre */}
                  <span className="block text-[12px] text-gray-500 sm:hidden">
                    {a ? (
                      <>
                        {a.hora}
                        {a.tarde && <b className="font-semibold text-maiz-700">{a.hora ? ' · ' : ''}tarde</b>}
                      </>
                    ) : (
                      'Falta'
                    )}
                  </span>
                </td>
                <td className="hidden whitespace-nowrap sm:table-cell">
                  {a ? (
                    <span className="inline-flex items-center gap-2 tabular-nums text-gray-700">
                      {a.hora || (!a.tarde && <span className="text-gray-600">—</span>)}
                      {a.tarde && <Insignia color="amarillo">Tarde</Insignia>}
                    </span>
                  ) : (
                    <Insignia color="gris">Falta</Insignia>
                  )}
                </td>
                <td className="num">{a ? q(a.ahorro) : ''}</td>
                <td className="num hidden md:table-cell">{multa ? q(multa) : ''}</td>
                <td className="num hidden md:table-cell">{prestamos ? q(prestamos) : ''}</td>
                <td className="num hidden font-semibold text-gray-900 sm:table-cell pr-4 sm:pr-5">{total ? q(total) : ''}</td>
              </tr>
            ))}
          </tbody>
          {conLlegada.length > 0 && (
            <tfoot className="sticky bottom-0 z-[2]">
              <tr className="font-semibold">
                <td className="pl-4 sm:pl-5" />
                <td>
                  {conLlegada.length} {conLlegada.length === 1 ? 'llegó' : 'llegaron'}
                </td>
                <td className="hidden sm:table-cell" />
                <td className="num">{q(T.ahorro)}</td>
                <td className="num hidden md:table-cell">{q(T.multa)}</td>
                <td className="num hidden md:table-cell">{q(T.prestamos)}</td>
                <td className="num hidden sm:table-cell pr-4 sm:pr-5">{q(T.total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  )
}
