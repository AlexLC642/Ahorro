import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, CircleAlert, HardDriveDownload, PencilLine, ScanLine } from 'lucide-react'
import { db, NOMBRE_HISTORIAL, type Historial, type Id } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useCargando } from '../lib/carga'
import { cargarDatos } from '../lib/reportes'
import { calcularCaja } from '../lib/caja'
import { cuandoPagar, estadoPrestamo, reunionParaPagar } from '../lib/prestamos'
import { diasEntre, numeroSemana, ordenarSesiones } from '../lib/sesiones'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, q, redondear, sumar, sumarDias } from '../lib/formato'
import { ultimoRespaldo } from '../lib/respaldo'
import Revisar from '../components/Revisar'
import { Boton, Cifras, Encabezado, EsqueletoPagina, Tarjeta } from '../components/ui'

/**
 * Inicio: cómo va el grupo de un vistazo.
 * Lo ven todos; el administrador ve además la actividad de todos y el aviso de respaldo.
 */
/** Devuelve la hora actual y la refresca cada 30 segundos, para que los avisos de la pantalla no queden congelados. */
function useAhora(): Date {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])
  return ahora
}

export default function Inicio() {
  const ahoraReloj = useAhora()
  const { esAdmin, usuario } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const d = useLiveQuery(cargarDatos)
  const actividad = useLiveQuery(() => db.historial.orderBy('momento').reverse().limit(200).toArray(), [], [] as Historial[])
  useCargando(!d)

  const hoy = hoyISO()
  const r = useMemo(() => {
    if (!d) return null
    const caja = calcularCaja(d, ajustes)
    const activas = ordenarSesiones(d.sesiones.filter((s) => s.estado !== 'cancelada'))
    const reunionHoy = activas.find((s) => s.fecha === hoy)
    const proxima = activas.find((s) => s.fecha > hoy)
    const personasActivas = d.personas.filter((p) => p.activo)

    // Ahorro y llegadas por reunión
    const porSesion = new Map<Id, { ahorro: number; llegaron: number }>()
    for (const a of d.asistencias) {
      const x = porSesion.get(a.sesionId) ?? { ahorro: 0, llegaron: 0 }
      x.ahorro += a.ahorro
      x.llegaron++
      porSesion.set(a.sesionId, x)
    }
    const hilos = activas.map((s) => ({ fecha: s.fecha, ahorro: redondear(porSesion.get(s.id)?.ahorro ?? 0), llegaron: porSesion.get(s.id)?.llegaron ?? 0 }))
    const tejidas = hilos.filter((x) => x.fecha <= hoy && x.llegaron > 0)
    const ultima = tejidas[tejidas.length - 1]
    const asistenciaProm = tejidas.length && personasActivas.length ? Math.round((sumar(tejidas, (x) => x.llegaron) / tejidas.length / personasActivas.length) * 100) : null

    const prestamos = d.prestamos.map((p) => ({ p, est: estadoPrestamo(p, d.pagos), persona: d.personas.find((x) => x.libreta === p.libreta) }))
    const activos = prestamos.filter((x) => x.p.estado === 'activo')
    const atrasados = activos.filter((x) => x.est.atrasado).sort((a, b) => a.est.diasParaPagar - b.est.diasParaPagar)
    const reunionPago = reunionParaPagar(hoy)
    const pagan = activos.filter((x) => !x.est.atrasado && x.est.proximaReunion <= reunionPago)
    const multasPend = d.multas.filter((m) => !m.pagada)

    return {
      caja,
      activas,
      reunionHoy,
      proxima,
      personasActivas,
      hilos,
      tejidas,
      ultima,
      asistenciaProm,
      totalAhorro: sumar(d.asistencias, (a) => a.ahorro),
      porCobrar: sumar(activos, (x) => x.est.saldo),
      activos,
      atrasados,
      pagan,
      reunionPago,
      interesesCobrados: sumar(d.pagos, (p) => p.interes),
      multasCobradas: sumar(
        d.multas.filter((m) => m.pagada),
        (m) => m.monto,
      ),
      multasPend,
      llegaronHoy: reunionHoy ? d.asistencias.filter((a) => a.sesionId === reunionHoy.id).length : 0,
      tardeHoy: reunionHoy ? d.asistencias.filter((a) => a.sesionId === reunionHoy.id && a.tarde).length : 0,
      entroHoy: caja.dias.find((x) => x.fecha === hoy)?.entra ?? 0,
    }
  }, [d, ajustes, hoy])

  if (!d || !r) return <EsqueletoPagina />

  const hora = ahoraReloj.getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'
  const nombreCorto = usuario?.nombre.split(' ')[0] ?? ''
  const semana = r.reunionHoy ? numeroSemana(d.sesiones, r.reunionHoy) : r.proxima ? numeroSemana(d.sesiones, r.proxima) : r.activas.length
  const respaldo = ultimoRespaldo()
  const diasSinRespaldo = respaldo ? diasEntre(respaldo, hoy) : null
  const avisarRespaldo = esAdmin && (diasSinRespaldo == null || diasSinRespaldo > 7)
  const movimientos = (esAdmin ? actividad : actividad.filter((h) => h.usuario === usuario?.nombre)).filter((h) => h.tipo !== 'acceso').slice(0, 6)
  const multasPendQ = sumar(r.multasPend, (m) => m.monto)
  // Para el administrador: lo que los cobradores corrigieron en la última semana
  const haceSemana = sumarDias(hoy, -7)
  const cambiosCobradores = esAdmin ? actividad.filter((h) => !h.admin && h.usuario && (h.tipo === 'correccion' || h.tipo === 'borrado') && h.fecha >= haceSemana) : []

  // Lo que hay que atender, en orden de urgencia
  const atender: React.ReactNode[] = [
    ...r.atrasados.slice(0, 4).map((x) => (
      <Pendiente key={`a${x.p.id}`} icono={AlertTriangle} tono="grana" a={`/libreta/${x.p.libreta}`} valor={q(x.est.interesSugerido)}>
        <b className="font-semibold">{x.persona?.nombre ?? `Libreta ${x.p.libreta}`}</b>
        <span className="block text-[13px] text-gray-600">
          Interés doble · {x.p.caja === 'grande' ? 'Caja Grande' : 'Caja Chica'} · venció {cuandoPagar(x.est.diasParaPagar)}
        </span>
      </Pendiente>
    )),
    r.atrasados.length > 4 && (
      <Pendiente key="amas" icono={AlertTriangle} tono="grana" a="/prestamos">
        y {r.atrasados.length - 4} préstamos atrasados más
      </Pendiente>
    ),
    r.pagan.length > 0 && (
      <Pendiente key="pagan" icono={CalendarClock} tono="anil" a="/prestamos" valor={q(sumar(r.pagan, (x) => x.est.interesMes))}>
        {r.pagan.length} {r.pagan.length === 1 ? 'paga' : 'pagan'} interés
        <span className="block text-[13px] text-gray-600">Reunión del {fechaMedia(r.reunionPago)}</span>
      </Pendiente>
    ),
    r.multasPend.length > 0 && (
      <Pendiente key="multas" icono={CircleAlert} tono="maiz" a="/ahorradores" valor={q(multasPendQ)}>
        {r.multasPend.length} multa{r.multasPend.length === 1 ? '' : 's'} sin pagar
        <span className="block text-[13px] text-gray-600">Se cobran cuando la persona llegue</span>
      </Pendiente>
    ),
    cambiosCobradores.length > 0 && (
      <Pendiente key="corr" icono={PencilLine} tono="maiz" a="/reportes?vista=historial&tipo=correccion">
        {cambiosCobradores.length} {cambiosCobradores.length === 1 ? 'corrección' : 'correcciones'} de cobradores
        <span className="block text-[13px] text-gray-600">Esta semana · {[...new Set(cambiosCobradores.map((h) => h.usuario))].join(', ')}</span>
      </Pendiente>
    ),
    avisarRespaldo && (
      <Pendiente key="resp" icono={HardDriveDownload} tono="maiz" a="/ajustes?seccion=datos">
        {diasSinRespaldo == null ? 'Haga el primer respaldo' : `Último respaldo hace ${diasSinRespaldo} días`}
        <span className="block text-[13px] text-gray-600">Para no perder datos si falla el aparato</span>
      </Pendiente>
    ),
  ].filter(Boolean)

  return (
    <div className="space-y-6">
      {/* La franja lleva la reunión: es lo primero que se ve */}
      <Encabezado
        titulo={`${saludo}${nombreCorto ? `, ${nombreCorto}` : ''}`}
        descripcion={
          <ReunionEnFranja
            hoy={hoy}
            semana={semana}
            totalSemanas={r.activas.length}
            reunion={r.reunionHoy ?? r.proxima}
            esHoy={!!r.reunionHoy}
            integrantes={r.personasActivas.length}
            llegaron={r.llegaronHoy}
            tarde={r.tardeHoy}
            recibido={r.entroHoy}
            pagan={r.pagan.length}
            interesPagan={sumar(r.pagan, (x) => x.est.interesMes)}
            ajustes={ajustes}
          />
        }
      >
        <Boton grande icono={ScanLine} onClick={() => navegar('/cobro')}>
          {r.reunionHoy ? 'Ir al cobro' : 'Abrir cobro'}
        </Boton>
      </Encabezado>

      {esAdmin && <Revisar />}

      <Cifras
        items={[
          {
            etiqueta: 'Disponible en caja',
            valor: q(r.caja.disponible),
            color: r.caja.disponible < 0 ? 'text-grana-700' : 'text-anil-700',
            atencion: r.caja.disponible < 0,
            detalle: 'Para prestar',
            onClick: esAdmin ? () => navegar('/reportes?vista=caja') : undefined,
          },
          {
            etiqueta: 'Prestado por cobrar',
            valor: q(r.porCobrar),
            detalle: (
              <>
                <span className="block">Caja Grande {q(sumar(r.activos.filter((x) => x.p.caja === 'grande'), (x) => x.est.saldo))}</span>
                <span className="block">Caja Chica {q(sumar(r.activos.filter((x) => x.p.caja === 'chica'), (x) => x.est.saldo))}</span>
              </>
            ),
            onClick: () => navegar('/prestamos'),
          },
          {
            etiqueta: 'Interés doble',
            valor: r.atrasados.length,
            color: r.atrasados.length ? 'text-grana-700' : undefined,
            atencion: r.atrasados.length > 0,
            detalle: r.atrasados.length
              ? `${r.atrasados.filter((x) => x.p.caja === 'grande').length} en Caja Grande · ${r.atrasados.filter((x) => x.p.caja === 'chica').length} en Caja Chica`
              : 'Nadie atrasado',
            onClick: () => navegar('/prestamos'),
          },
          {
            etiqueta: 'Multas sin pagar',
            valor: q(multasPendQ),
            color: multasPendQ ? 'text-grana-700' : undefined,
            atencion: r.multasPend.length > 0,
            detalle: (() => {
              const n = new Set(r.multasPend.map((m) => m.libreta)).size
              return n === 0 ? 'Nadie debe multas' : `${n} persona${n === 1 ? '' : 's'}`
            })(),
          },
        ]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <TelaDelCiclo hilos={r.hilos} hoy={hoy} total={r.totalAhorro} tejidas={r.tejidas.length} ganancia={r.interesesCobrados + r.multasCobradas} asistencia={r.asistenciaProm} />

        <Tarjeta titulo="Para atender" accion={atender.length > 0 && <span className="text-[14px] tabular-nums text-gray-600">{atender.length}</span>}>
          {atender.length === 0 ? (
            <div className="flex items-start gap-3 py-1">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-jade-50 text-jade-700">
                <CheckCircle2 className="size-[18px]" />
              </span>
              <div>
                <p className="text-[15px] font-semibold text-gray-900">Todo en orden</p>
                <p className="text-[14px] text-gray-600">Nadie paga interés doble, no hay multas sin pagar ni avisos.</p>
              </div>
            </div>
          ) : (
            <ul className="-my-1 divide-y divide-gray-100">{atender}</ul>
          )}
        </Tarjeta>
      </div>

      <section className="rounded-md border border-gray-200 bg-white" aria-label="Actividad reciente">
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
          <h2 className="text-[17px] font-semibold text-gray-900">{esAdmin ? 'Actividad reciente' : 'Lo último que usted registró'}</h2>
          {esAdmin && (
            <Link to="/reportes?vista=historial" className="text-[15px] font-semibold text-anil-700 underline-offset-4 hover:underline">
              Ver historial
            </Link>
          )}
        </div>
        {movimientos.length === 0 ? (
          <p className="border-t border-gray-100 px-5 py-6 text-[15px] text-gray-600">Todavía no hay movimientos. Lo que se registre aparecerá aquí con el nombre de quien lo hizo.</p>
        ) : (
          <ul className="divide-y divide-gray-100 border-t border-gray-100">
            {movimientos.map((h) => {
              // Una sola línea: sin el detalle de "antes: …" de las correcciones
              const texto = h.descripcion.replace(/\s*\(antes:[^)]*\)\s*$/, '')
              return (
                <li key={h.id} className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-4 py-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_auto] sm:px-5">
                  <time className="text-[13px] tabular-nums text-gray-500">
                    {h.fecha === hoy ? new Date(h.momento).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' }) : fechaCorta(h.fecha).slice(0, 5)}
                  </time>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] text-gray-900" title={h.descripcion}>
                      {texto}
                    </p>
                    <p className="truncate text-[13px] text-gray-500">
                      {NOMBRE_HISTORIAL[h.tipo]}
                      {h.usuario && ` · ${h.usuario}`}
                    </p>
                  </div>
                  <span className="text-[15px] font-semibold tabular-nums text-gray-900">{h.monto != null ? q(h.monto) : ''}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function Pendiente({ icono: Icono, tono, a, valor, children }: { icono: typeof AlertTriangle; tono: 'grana' | 'maiz' | 'anil'; a: string; valor?: string; children: React.ReactNode }) {
  const c = { grana: 'bg-grana-50 text-grana-700', maiz: 'bg-maiz-50 text-maiz-700', anil: 'bg-anil-50 text-anil-700' }[tono]
  return (
    <li>
      <Link to={a} className="group flex items-center gap-3 py-2.5 text-[15px]">
        <span className={`grid size-9 shrink-0 place-items-center rounded-md ${c}`}>
          <Icono className="size-[18px]" />
        </span>
        <span className="flex-1 min-w-0 leading-snug text-gray-800">{children}</span>
        {valor && <span className="font-semibold tabular-nums text-gray-900">{valor}</span>}
        <ArrowRight className="size-4 text-gray-500 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  )
}

/** Número redondo para la línea guía (500 / 1,000 / 2,000…) */
function topeRedondo(v: number): number {
  if (v <= 0) return 100
  const paso = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * paso >= v) return m * paso
  return 10 * paso
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/**
 * La tela del ciclo. Cada reunión es un hilo de la urdimbre (la línea fina de arriba a abajo);
 * lo ahorrado ese viernes es la trama tejida desde abajo, con altura exacta al monto.
 * Las reuniones que vienen quedan como urdimbre sin tejer. Hoy se marca en maíz.
 */
function TelaDelCiclo({
  hilos,
  hoy,
  total,
  tejidas,
  ganancia,
  asistencia,
}: {
  hilos: { fecha: string; ahorro: number; llegaron: number }[]
  hoy: string
  total: number
  tejidas: number
  ganancia: number
  asistencia: number | null
}) {
  const porDefecto = (() => {
    const i = hilos.findIndex((h) => h.fecha === hoy)
    if (i >= 0) return i
    let ultima = -1
    hilos.forEach((h, j) => {
      if (h.fecha <= hoy && h.llegaron > 0) ultima = j
    })
    return ultima
  })()
  const [sel, setSel] = useState<number | null>(null)
  const activo = sel ?? porDefecto
  const tope = topeRedondo(Math.max(0, ...hilos.map((h) => h.ahorro)))
  const h = activo >= 0 ? hilos[activo] : undefined

  if (hilos.length === 0) return null

  return (
    <section className="rounded-md border border-gray-200 bg-white p-4 sm:p-5" aria-label="La tela del ciclo: ahorro de cada reunión">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-[17px] font-semibold text-gray-900">
          La tela del ciclo{' '}
          <Link to="/calendario" className="ml-2 text-[15px] font-semibold text-anil-700 underline-offset-4 hover:underline">
            Ver calendario
          </Link>
        </h2>
        <p className="text-[15px] text-gray-600">
          <b className="angosta text-[24px] font-bold text-gray-900">{q(total)}</b>{' '}
          {tejidas ? `ahorrado en ${tejidas} de ${hilos.length} reuniones` : `ahorrado · el ciclo empieza el ${fechaMedia(hilos[0].fecha)}`}
          <span className="hidden sm:inline">
            {' '}
            · ganancia {q(ganancia)}
            {asistencia != null && ` · asistencia ${asistencia}%`}
          </span>
        </p>
      </div>

      {/* Lectura del hilo elegido */}
      <div className="mt-2 min-h-6 text-[15px] text-gray-700" aria-live="polite">
        {h ? (
          <>
            <b className="font-semibold text-gray-900">{fechaMedia(h.fecha)}</b>
            {h.fecha > hoy ? ' · todavía no llega' : h.llegaron ? ` · ${q(h.ahorro)} · ${h.llegaron} llegaron` : ' · sin registros'}
            {h.fecha === hoy && <span className="ml-2 rounded-sm bg-maiz-400 px-1.5 py-0.5 text-[12px] font-bold text-maiz-900">HOY</span>}
          </>
        ) : (
          'Toque un hilo para ver esa reunión'
        )}
      </div>

      <div className="relative mt-6 h-28 sm:h-32" onMouseLeave={() => setSel(null)}>
        {/* Línea guía con su valor, encima de la tela para no tapar hilos */}
        <span className="pointer-events-none absolute -top-5 right-0 text-[12px] tabular-nums text-gray-500">{q(tope).replace('.00', '')}</span>
        <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gray-200" />
        <div className="absolute inset-x-0 bottom-0 top-3 flex items-end">
          {hilos.map((x, i) => {
            const futuro = x.fecha > hoy
            const esHoy = x.fecha === hoy
            const alto = (x.ahorro / tope) * 100
            const elegido = i === activo
            return (
              <button
                key={x.fecha}
                type="button"
                onMouseEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                onClick={() => setSel(i)}
                aria-label={`${fechaMedia(x.fecha)}: ${futuro ? 'todavía no llega' : `${q(x.ahorro)}, ${x.llegaron} llegaron`}`}
                className="group relative flex h-full min-w-0 flex-1 cursor-pointer items-end justify-center outline-none"
              >
                {/* Urdimbre: el hilo fino de cada reunión */}
                <span className={`absolute inset-y-0 left-1/2 w-px -translate-x-1/2 ${elegido ? 'bg-gray-600' : futuro ? 'bg-gray-200' : 'bg-gray-300'}`} />
                {/* Trama tejida: altura exacta al ahorro */}
                {x.ahorro > 0 && (
                  // El hilo elegido se levanta del telar
                  <span
                    className={`relative block w-full transition-[transform,box-shadow] duration-200 ease-out ${
                      elegido ? '-translate-y-1.5 shadow-[0_8px_14px_-6px_rgba(27,26,65,0.55)] z-10' : 'group-hover:-translate-y-0.5'
                    }`}
                    style={{ height: `${Math.max(alto, 2)}%` }}
                  >
                    <span
                      className={`tejer trama block h-full w-full ${i % 2 ? 'trama-par' : ''} ${esHoy ? 'trama-hoy' : ''}`}
                      style={{ animationDelay: `${Math.min(i * 14, 600)}ms` }}
                    />
                  </span>
                )}
                {esHoy && x.ahorro === 0 && <span className="relative mb-0.5 size-2.5 rotate-45 bg-maiz-400" />}
                {!futuro && !esHoy && x.ahorro === 0 && <span className="relative mx-px h-1.5 w-full border-t-2 border-dashed border-gray-400" />}
              </button>
            )
          })}
        </div>
      </div>
      {/* Meses debajo de su primer viernes */}
      <div className="mt-2 flex" aria-hidden>
        {hilos.map((x, i) => {
          const m = Number(x.fecha.slice(5, 7)) - 1
          const primero = i === 0 || hilos[i - 1].fecha.slice(5, 7) !== x.fecha.slice(5, 7)
          return (
            <span key={x.fecha} className="relative h-4 min-w-0 flex-1">
              {/* En el celular solo un mes sí y uno no, para que no se encimen */}
              {primero && <span className={`absolute left-0 whitespace-nowrap text-[12px] text-gray-500 ${m % 2 ? 'hidden sm:inline' : ''}`}>{MESES[m]}</span>}
            </span>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-gray-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="trama h-3 w-2.5" /> Ahorro de la reunión
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-px bg-gray-300" /> Reunión por venir
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rotate-45 bg-maiz-400" /> Hoy
        </span>
      </div>
    </section>
  )
}

/**
 * La reunión dentro de la franja de Inicio: hoy (cuántos llegaron, lo recibido, el horario)
 * o la próxima (cuándo y qué intereses tocan). Va dentro del párrafo de la franja: solo spans.
 */
function ReunionEnFranja({
  hoy,
  semana,
  totalSemanas,
  reunion,
  esHoy,
  integrantes,
  llegaron,
  tarde,
  recibido,
  pagan,
  interesPagan,
  ajustes,
}: {
  hoy: string
  semana: number
  totalSemanas: number
  reunion?: { fecha: string; estado: string }
  esHoy: boolean
  integrantes: number
  llegaron: number
  tarde: number
  recibido: number
  pagan: number
  interesPagan: number
  ajustes: { horaInicio: string; horaLimite: string; horaCierre: string }
}) {
  const d = new Date()
  const ahora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const pct = integrantes ? Math.min(100, Math.round((llegaron / integrantes) * 100)) : 0
  const estado = !reunion
    ? ''
    : reunion.estado === 'cerrada' || ahora > ajustes.horaCierre
      ? 'cobro cerrado'
      : ahora < ajustes.horaInicio
        ? `el cobro empieza a las ${ajustes.horaInicio}`
        : ahora <= ajustes.horaLimite
          ? `a tiempo hasta las ${ajustes.horaLimite}`
          : `ya es tarde · cierra ${ajustes.horaCierre}`
  const dias = reunion ? diasEntre(hoy, reunion.fecha) : 0

  return (
    <>
      <span className="block">
        {fechaLarga(hoy)} · semana {semana} de {totalSemanas}
      </span>
      {!reunion ? (
        <span className="mt-4 block text-[20px] font-semibold text-white">El ciclo terminó · revise el cierre y reparto</span>
      ) : esHoy ? (
        <span className="mt-5 block max-w-2xl">
          <span className="block text-[20px] font-semibold leading-snug text-white">
            Hoy hay reunión <span className="font-normal opacity-80">· {estado}</span>
          </span>
          <span className="mt-3 block h-2.5 overflow-hidden rounded-sm bg-white/15" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% llegaron`}>
            <span className="trama-hoy tejer-lado block h-full" style={{ width: `${pct}%` }} />
          </span>
          <span className="mt-2.5 block text-[15px]">
            <b className="font-semibold text-white">
              {llegaron} de {integrantes}
            </b>{' '}
            llegaron · <b className="font-semibold text-white">{q(recibido)}</b> recibido · faltan {Math.max(0, integrantes - llegaron)}
            {tarde > 0 && ` · ${tarde} tarde`}
          </span>
        </span>
      ) : (
        <span className="mt-5 block">
          <span className="block text-[20px] font-semibold leading-snug text-white">
            Próxima reunión: {fechaLarga(reunion.fecha)} <span className="font-normal opacity-80">· {cuandoPagar(dias)}</span>
          </span>
          <span className="mt-1 block text-[15px]">
            Cobro de {ajustes.horaInicio} a {ajustes.horaCierre}
            {pagan > 0 ? ` · ${pagan} ${pagan === 1 ? 'paga' : 'pagan'} interés (${q(interesPagan)})` : ''}
          </span>
        </span>
      )}
    </>
  )
}
