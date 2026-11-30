import { useEffect, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, CalendarClock, ChevronRight, HandCoins, Plus, Search } from 'lucide-react'
import { db, type Caja, type Historial } from '../db'
import { useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaMedia, hoyISO, normalizar, q, redondear, sumar } from '../lib/formato'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { cuandoPagar, estadoPrestamo, nombreCaja, ordinal, reunionParaPagar, type EstadoPrestamo } from '../lib/prestamos'
import Exportar from '../components/Exportar'
import { Boton, Cifras, Encabezado, Entrada, Insignia, Modal, Segmentado, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { FormPago, FormPrestamo, numeroPrestamo } from '../components/Prestamo'
import { ThOrden, useOrden } from '../components/Orden'
import type { Persona, Prestamo } from '../db'

type Filtro = 'activos' | 'atrasados' | 'pagados' | 'todos'
type Vista = 'prestamos' | 'movimientos'

const CLAVE_CAJA = 'ultima-caja'

/** /prestamos abre la última caja que se usó (o Caja Chica). */
export function IrACaja() {
  let c: Caja = 'chica'
  try {
    if (localStorage.getItem(CLAVE_CAJA) === 'grande') c = 'grande'
  } catch {
    /* ignorar */
  }
  return <Navigate to={`/prestamos/${c}`} replace />
}

interface Fila {
  p: Prestamo
  est: EstadoPrestamo
  persona?: Persona
  numero: number
}

/** Un renglón del historial de la caja: qué pasó, cuándo (fecha y hora) y quién lo registró. */
interface Movimiento {
  clave: string
  fecha: string
  momento?: string
  tipo: 'prestamo' | 'reestructura' | 'pago' | 'borrado'
  titulo: string
  detalle: string
  persona?: Persona
  entra: number
  sale: number
  quien?: string
}

/** Etiqueta de estado del préstamo */
function Estado({ p, est }: { p: Prestamo; est: EstadoPrestamo }) {
  if (p.estado === 'pagado') return <Insignia color="verde">Pagado</Insignia>
  if (p.estado === 'reestructurado') return <Insignia>Reestructurado</Insignia>
  if (est.atrasado) return <Insignia color="rojo">Atrasado</Insignia>
  if (est.plazoVencido) return <Insignia color="amarillo">Plazo vencido</Insignia>
  return <Insignia color="azul">Al día</Insignia>
}

/** Próximo pago: fecha + "en 3 días" / "hace 5 días" */
function ProximoPago({ p, est }: { p: Prestamo; est: EstadoPrestamo }) {
  if (p.estado !== 'activo') return <span className="text-gray-500">—</span>
  return (
    <span className="whitespace-nowrap">
      <span className={`font-semibold ${est.atrasado ? 'text-grana-700' : 'text-gray-900'}`}>{fechaMedia(est.proximaReunion)}</span>
      <span className="block text-[13px] text-gray-600">{cuandoPagar(est.diasParaPagar)}</span>
    </span>
  )
}

const hora = (m?: string) => (m && m.length > 10 ? new Date(m).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' }) : '')

export default function Prestamos() {
  const { caja: param } = useParams()
  const caja: Caja | null = param === 'chica' || param === 'grande' ? param : null
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [vista, setVista] = useState<Vista>('prestamos')
  const [filtro, setFiltro] = useState<Filtro>('activos')
  const [buscar, setBuscar] = useState('')
  const [cobrar, setCobrar] = useState<Prestamo | null>(null)
  const [nuevo, setNuevo] = useState(false)

  useEffect(() => {
    if (!caja) return
    try {
      localStorage.setItem(CLAVE_CAJA, caja)
    } catch {
      /* ignorar */
    }
  }, [caja])

  const d = useLiveQuery(async () => {
    const [prestamos, pagos, personas, borrados] = await Promise.all([
      db.prestamos.toArray(),
      db.pagos.toArray(),
      db.personas.toArray(),
      db.historial.where({ tipo: 'borrado' }).toArray() as Promise<Historial[]>,
    ])
    return { prestamos, pagos, personas: new Map(personas.map((p) => [p.libreta, p])), borrados }
  })

  useCargando(!d)
  if (!caja) return <IrACaja />
  if (!d) return <EsqueletoPagina />

  const nombre = nombreCaja(caja)
  const deCaja = d.prestamos.filter((p) => p.caja === caja)
  const idsCaja = new Set(deCaja.map((p) => p.id!))
  const pagosCaja = d.pagos.filter((x) => idsCaja.has(x.prestamoId))
  const todas: Fila[] = deCaja.map((p) => ({ p, est: estadoPrestamo(p, d.pagos), persona: d.personas.get(p.libreta), numero: numeroPrestamo(p, d.prestamos) }))

  const hoy = hoyISO()
  const proximaReunion = reunionParaPagar(hoy)
  const activos = todas.filter((f) => f.p.estado === 'activo')
  const atrasados = activos.filter((f) => f.est.atrasado)
  const pagan = activos.filter((f) => !f.est.atrasado && f.est.proximaReunion <= proximaReunion).sort((a, b) => a.p.libreta - b.p.libreta)

  // ---------- Historial de la caja ----------
  const movimientos: Movimiento[] = [
    ...deCaja.map((p) => ({
      clave: `p${p.id}`,
      fecha: p.fecha,
      momento: p.registradoEn,
      tipo: (p.origenId ? 'reestructura' : 'prestamo') as Movimiento['tipo'],
      titulo: p.origenId ? 'Reestructuración' : 'Préstamo entregado',
      detalle: `${q(p.monto)} al ${p.tasaMensual}% mensual por ${p.plazoMeses} meses${p.nota ? ` · ${p.nota}` : ''}`,
      persona: d.personas.get(p.libreta),
      entra: 0,
      sale: p.monto,
      quien: p.registradoPor,
    })),
    ...pagosCaja.map((x) => ({
      clave: `g${x.id}`,
      fecha: x.fecha,
      momento: x.registradoEn,
      tipo: 'pago' as const,
      titulo: 'Pago',
      detalle: [x.interes ? `interés ${q(x.interes)}${x.interesDoble ? ' (doble)' : ''}` : '', x.abono ? `abono ${q(x.abono)}` : '', `queda debiendo ${q(x.saldoDespues)}`]
        .filter(Boolean)
        .join(' · '),
      persona: d.personas.get(x.libreta),
      entra: redondear(x.interes + x.abono),
      sale: 0,
      quien: x.registradoPor,
    })),
    ...d.borrados
      .filter((h) => h.descripcion.includes(nombre))
      .map((h) => ({
        clave: `h${h.id}`,
        fecha: h.fecha,
        momento: h.momento,
        tipo: 'borrado' as const,
        titulo: 'Borrado',
        detalle: h.descripcion,
        persona: h.libreta ? d.personas.get(h.libreta) : undefined,
        entra: 0,
        sale: 0,
        quien: h.usuario,
      })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.momento ?? '').localeCompare(a.momento ?? ''))

  const t = normalizar(buscar)
  const coincide = (persona?: Persona, libreta?: number) => !t || String(libreta ?? persona?.libreta ?? '') === t || normalizar(persona?.nombre ?? '').includes(t)
  const visibles = todas
    .filter((f) => {
      if (filtro === 'activos') return f.p.estado === 'activo'
      if (filtro === 'atrasados') return f.p.estado === 'activo' && (f.est.atrasado || f.est.plazoVencido)
      if (filtro === 'pagados') return f.p.estado !== 'activo'
      return true
    })
    .filter((f) => coincide(f.persona, f.p.libreta))
  const movVisibles = movimientos.filter((m) => coincide(m.persona))

  return (
    <PantallaCaja
      caja={caja}
      nombre={nombre}
      ajustes={ajustes}
      todas={todas}
      activos={activos}
      atrasados={atrasados}
      pagan={pagan}
      proximaReunion={proximaReunion}
      interesesCobrados={sumar(pagosCaja, (x) => x.interes)}
      visibles={visibles}
      movimientos={movVisibles}
      vista={vista}
      setVista={setVista}
      filtro={filtro}
      setFiltro={setFiltro}
      buscar={buscar}
      setBuscar={setBuscar}
      onNuevo={() => setNuevo(true)}
      onIr={(l) => navegar(`/libreta/${l}`)}
      onCobrar={(p) => setCobrar(p)}
      hoy={hoy}
    >
      <Modal abierto={!!cobrar} onCerrar={() => setCobrar(null)} titulo={`Cobrar interés o abono · ${cobrar ? (d.personas.get(cobrar.libreta)?.nombre ?? `Libreta ${cobrar.libreta}`) : ''}`} ancho="max-w-xl">
        {cobrar && (
          <FormPago
            prestamo={cobrar}
            pagos={d.pagos}
            onListo={() => {
              setCobrar(null)
              mostrar('Pago guardado')
            }}
          />
        )}
      </Modal>
      <Modal abierto={nuevo} onCerrar={() => setNuevo(false)} titulo={`Nuevo préstamo · ${nombre}`} ancho="max-w-3xl">
        {nuevo && (
          <FormPrestamo
            cajaInicial={caja}
            onListo={() => {
              setNuevo(false)
              mostrar('Préstamo guardado')
            }}
          />
        )}
      </Modal>
      <Toast mensaje={toast} />
    </PantallaCaja>
  )
}

function PantallaCaja({
  caja,
  nombre,
  ajustes,
  todas,
  activos,
  atrasados,
  pagan,
  proximaReunion,
  interesesCobrados,
  visibles,
  movimientos,
  vista,
  setVista,
  filtro,
  setFiltro,
  buscar,
  setBuscar,
  onNuevo,
  onIr,
  onCobrar,
  hoy,
  children,
}: {
  caja: Caja
  nombre: string
  ajustes: ReturnType<typeof useAjustes>
  todas: Fila[]
  activos: Fila[]
  atrasados: Fila[]
  pagan: Fila[]
  proximaReunion: string
  interesesCobrados: number
  visibles: Fila[]
  movimientos: Movimiento[]
  vista: Vista
  setVista: (v: Vista) => void
  filtro: Filtro
  setFiltro: (f: Filtro) => void
  buscar: string
  setBuscar: (s: string) => void
  onNuevo: () => void
  onIr: (libreta: number) => void
  onCobrar: (p: Prestamo) => void
  hoy: string
  children: React.ReactNode
}) {
  const orden = useOrden(
    visibles,
    {
      pago: (f) => (f.p.estado === 'activo' ? f.est.proximaReunion : null),
      libreta: (f) => f.p.libreta,
      nombre: (f) => f.persona?.nombre ?? '',
      monto: (f) => f.p.monto,
      debe: (f) => f.est.saldo,
      fecha: (f) => f.p.fecha,
    },
    'pago',
  )
  const tasa = caja === 'chica' ? ajustes.tasaChica : ajustes.tasaGrande
  const plazo = caja === 'chica' ? ajustes.plazoChica : ajustes.plazoGrande
  const estadoTexto = ({ p, est }: Fila) =>
    p.estado === 'activo' ? (est.atrasado ? 'Atrasado' : est.plazoVencido ? 'Plazo vencido' : 'Al día') : p.estado === 'pagado' ? 'Pagado' : 'Reestructurado'
  const nombreFiltro = { activos: 'activos', atrasados: 'atrasados', pagados: 'pagados / cerrados', todos: 'todos' }[filtro]
  const archivo = `${caja === 'chica' ? 'caja-chica' : 'caja-grande'}-${vista}-${hoy}`

  const pdf = () =>
    vista === 'prestamos'
      ? descargarPDF(
          {
            archivo: `${archivo}.pdf`,
            titulo: `Préstamos de ${nombre}`,
            subtitulo: `Lista: ${nombreFiltro} · al ${fechaCorta(hoy)}`,
            horizontal: true,
            resumen: [
              { etiqueta: 'Préstamos en la lista', valor: String(orden.filas.length) },
              { etiqueta: 'Monto prestado', valor: q(sumar(orden.filas, (f) => f.p.monto)) },
              { etiqueta: 'Por cobrar (saldo)', valor: q(sumar(orden.filas, (f) => f.est.saldo)), destacado: true },
              { etiqueta: 'Intereses cobrados', valor: q(sumar(orden.filas, (f) => f.est.totalIntereses)) },
            ],
            bloques: [
              {
                columnas: [
                  { t: 'No', tipo: 'n', ancho: 10 },
                  { t: 'Nombre' },
                  { t: 'Número' },
                  { t: 'Fecha', ancho: 20 },
                  { t: 'Monto', tipo: 'q' },
                  { t: 'Interés', tipo: 'n', ancho: 14 },
                  { t: 'Intereses pagados', tipo: 'q' },
                  { t: 'Abonado', tipo: 'q' },
                  { t: 'Debe', tipo: 'q' },
                  { t: 'Próximo pago', ancho: 22 },
                  { t: 'Estado' },
                  { t: 'Registró' },
                ],
                filas: orden.filas.map((f) => [
                  f.p.libreta,
                  f.persona?.nombre ?? '',
                  ordinal(f.numero),
                  fechaCorta(f.p.fecha),
                  f.p.monto,
                  `${f.p.tasaMensual}%`,
                  f.est.totalIntereses,
                  f.est.totalAbonado,
                  f.est.saldo,
                  f.p.estado === 'activo' ? fechaCorta(f.est.proximaReunion) : '',
                  estadoTexto(f),
                  f.p.registradoPor ?? '',
                ]),
                pie: ['', 'TOTAL', '', '', sumar(orden.filas, (f) => f.p.monto), '', sumar(orden.filas, (f) => f.est.totalIntereses), sumar(orden.filas, (f) => f.est.totalAbonado), sumar(orden.filas, (f) => f.est.saldo), '', '', ''],
                vacio: 'No hay préstamos en esta lista',
              },
            ],
            firmas: true,
          },
          ajustes,
        )
      : descargarPDF(
          {
            archivo: `${archivo}.pdf`,
            titulo: `Historial de ${nombre}`,
            subtitulo: `Préstamos, pagos y borrados, con fecha, hora y quién los registró · al ${fechaCorta(hoy)}`,
            horizontal: true,
            resumen: [
              { etiqueta: 'Movimientos', valor: String(movimientos.length) },
              { etiqueta: 'Entró (intereses y abonos)', valor: q(sumar(movimientos, (m) => m.entra)) },
              { etiqueta: 'Salió (préstamos)', valor: q(sumar(movimientos, (m) => m.sale)) },
            ],
            bloques: [
              {
                columnas: [
                  { t: 'Fecha', ancho: 20 },
                  { t: 'Hora', ancho: 18 },
                  { t: 'Movimiento', ancho: 30 },
                  { t: 'No', tipo: 'n', ancho: 10 },
                  { t: 'Nombre' },
                  { t: 'Detalle' },
                  { t: 'Entra', tipo: 'q' },
                  { t: 'Sale', tipo: 'q' },
                  { t: 'Registró' },
                ],
                filas: movimientos.map((m) => [fechaCorta(m.fecha), hora(m.momento), m.titulo, m.persona?.libreta ?? '', m.persona?.nombre ?? '', m.detalle, m.entra || '', m.sale || '', m.quien ?? '']),
                vacio: 'Sin movimientos',
              },
            ],
          },
          ajustes,
        )

  const excel = () =>
    exportarExcel(`${archivo}.xlsx`, [
      vista === 'prestamos'
        ? {
            nombre: nombre,
            filas: orden.filas.map((f) => ({
              No: f.p.libreta,
              Nombre: f.persona?.nombre ?? '',
              Número: ordinal(f.numero),
              Fecha: fechaCorta(f.p.fecha),
              Monto: f.p.monto,
              'Interés %': f.p.tasaMensual,
              'Plazo (meses)': f.p.plazoMeses,
              'Intereses pagados': f.est.totalIntereses,
              Abonado: f.est.totalAbonado,
              Debe: f.est.saldo,
              'Próximo pago': f.p.estado === 'activo' ? fechaCorta(f.est.proximaReunion) : '',
              Estado: estadoTexto(f),
              'Registrado por': f.p.registradoPor ?? '',
            })),
          }
        : {
            nombre: `Historial ${nombre}`,
            filas: movimientos.map((m) => ({
              Fecha: fechaCorta(m.fecha),
              Hora: hora(m.momento),
              Movimiento: m.titulo,
              No: m.persona?.libreta ?? null,
              Nombre: m.persona?.nombre ?? '',
              Detalle: m.detalle,
              Entra: m.entra || null,
              Sale: m.sale || null,
              'Registrado por': m.quien ?? '',
            })),
          },
    ])

  return (
    <div className="space-y-6">
      <Encabezado
        titulo={nombre}
        descripcion={`Interés ${tasa}% mensual · plazo ${plazo} meses${caja === 'chica' ? ` · de ${q(ajustes.prestamoMin)} a ${q(ajustes.prestamoMax)}` : ''} · ${
          caja === 'chica' ? 'los intereses se reparten entre todos al cierre' : 'los intereses se le devuelven a quien los pagó'
        }`}
      >
        {/* Cada caja es su propia sección: se cambia con estas dos pestañas */}
        <nav className="flex rounded-md bg-black/15 p-1" aria-label="Elegir caja">
          {(['chica', 'grande'] as Caja[]).map((c) => (
            <Link
              key={c}
              to={`/prestamos/${c}`}
              aria-current={c === caja ? 'page' : undefined}
              className={`inline-flex min-h-10 items-center rounded-sm px-3 py-2 text-[15px] font-semibold whitespace-nowrap ${c === caja ? 'bg-white text-gray-900' : 'hover:bg-white/15'}`}
            >
              {nombreCaja(c)}
            </Link>
          ))}
        </nav>
        <Exportar pdf={pdf} excel={excel} />
        <Boton icono={Plus} onClick={onNuevo}>
          Nuevo préstamo
        </Boton>
      </Encabezado>

      <Cifras
        items={[
          { etiqueta: 'Préstamos activos', valor: activos.length },
          { etiqueta: 'Por cobrar', valor: q(sumar(activos, (f) => f.est.saldo)), detalle: `Prestado: ${q(sumar(activos, (f) => f.p.monto))}` },
          { etiqueta: 'Intereses cobrados', valor: q(interesesCobrados), detalle: caja === 'chica' ? 'Se reparten al cierre' : 'Se devuelven a quien pagó' },
          {
            etiqueta: 'Atrasados',
            valor: atrasados.length,
            color: atrasados.length ? 'text-grana-700' : undefined,
            atencion: atrasados.length > 0,
            detalle: atrasados.length ? 'Pagan interés doble' : 'Todos al día',
          },
        ]}
      />

      {(pagan.length > 0 || atrasados.length > 0) && (
        <Tarjeta titulo={`Pagan interés en la reunión del ${fechaMedia(proximaReunion)}`} icono={CalendarClock} accion={<span className="text-[15px] font-semibold tabular-nums">{q(sumar(pagan, (f) => f.est.interesMes))}</span>}>
          {atrasados.length > 0 && (
            <button
              onClick={() => {
                setVista('prestamos')
                setFiltro('atrasados')
              }}
              className="mb-3 flex w-full items-center gap-2 rounded-md bg-grana-50 px-3 py-2.5 text-left text-[15px] text-grana-800 hover:bg-grana-100 cursor-pointer"
            >
              <AlertTriangle className="size-4 shrink-0" />
              <span className="flex-1">
                {atrasados.length} {atrasados.length === 1 ? 'préstamo tiene' : 'préstamos tienen'} el interés atrasado (se cobra doble)
              </span>
              <ChevronRight className="size-4" />
            </button>
          )}
          {pagan.length === 0 ? (
            <p className="text-[15px] text-gray-600">Nadie más tiene pago de interés en esa reunión.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pagan.map((f) => (
                <button
                  key={f.p.id}
                  onClick={() => onCobrar(f.p)}
                  title="Cobrar el interés"
                  className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white min-h-10 py-1.5 pl-1.5 pr-3 text-[15px] hover:bg-gray-50 cursor-pointer"
                >
                  <span className="grid size-7 place-items-center rounded-sm bg-maiz-400 text-[13px] font-bold tabular-nums text-maiz-900">{f.p.libreta}</span>
                  <span className="text-gray-900">{f.persona?.nombre ?? '¿?'}</span>
                  <span className="tabular-nums text-gray-600">{q(f.est.interesMes)}</span>
                </button>
              ))}
            </div>
          )}
        </Tarjeta>
      )}

      <Tarjeta>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Segmentado
            valor={vista}
            onCambio={setVista}
            opciones={[
              { v: 'prestamos', t: 'Préstamos', n: todas.length },
              { v: 'movimientos', t: 'Historial de la caja', n: movimientos.length },
            ]}
          />
          {vista === 'prestamos' && (
            <Segmentado
              valor={filtro}
              onCambio={setFiltro}
              opciones={[
                { v: 'activos', t: 'Activos', n: activos.length },
                { v: 'atrasados', t: 'Atrasados', n: atrasados.length, alerta: true },
                { v: 'pagados', t: 'Pagados' },
                { v: 'todos', t: 'Todos' },
              ]}
            />
          )}
          <div className="relative ml-auto w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-500" />
            <Entrada value={buscar} onChange={(e) => setBuscar(e.target.value.slice(0, 60))} placeholder="Buscar nombre o libreta" className="!h-11 pl-9 !text-[15px]" />
          </div>
        </div>

        {vista === 'movimientos' ? (
          movimientos.length === 0 ? (
            <Vacio icono texto={`Todavía no hay movimientos en ${nombre}`} detalle="Aquí quedará cada préstamo, pago y borrado, con fecha, hora y quién lo registró." />
          ) : (
            <ul className="-my-1 divide-y divide-gray-100">
              {movimientos.map((m) => (
                <li key={m.clave} className="flex items-start gap-3 py-3">
                  <div className="w-24 shrink-0 text-[13px] tabular-nums text-gray-600">
                    <div className="font-semibold text-gray-900">{fechaCorta(m.fecha)}</div>
                    {hora(m.momento) || <span className="text-gray-500">sin hora</span>}
                  </div>
                  <div className="flex-1 min-w-0 text-[15px]">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Insignia color={m.tipo === 'pago' ? 'verde' : m.tipo === 'borrado' ? 'rojo' : m.tipo === 'reestructura' ? 'amarillo' : 'azul'}>{m.titulo}</Insignia>
                      {m.persona && (
                        <button onClick={() => onIr(m.persona!.libreta)} className="font-semibold text-gray-900 hover:underline cursor-pointer">
                          {m.persona.libreta} · {m.persona.nombre}
                        </button>
                      )}
                    </div>
                    <div className="mt-1 text-gray-700">{m.detalle}</div>
                    <div className="mt-0.5 text-[13px] text-gray-600">{m.quien ? `Registró: ${m.quien}` : 'Sin dato de quién lo registró'}</div>
                  </div>
                  <div className="text-right text-[15px] font-semibold tabular-nums">
                    {m.entra > 0 && <div className="text-jade-700">+ {q(m.entra)}</div>}
                    {m.sale > 0 && <div className="text-grana-700">− {q(m.sale)}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : orden.filas.length === 0 ? (
          <Vacio
            icono
            texto={todas.length === 0 ? `Todavía no hay préstamos en ${nombre}` : 'No hay préstamos en esta lista'}
            detalle={todas.length === 0 ? 'Cuando alguien pida un préstamo de esta caja, aparecerá aquí con su fecha de pago.' : 'Pruebe con otro filtro o búsqueda.'}
          >
            {todas.length === 0 && (
              <Boton icono={Plus} className="mt-4" onClick={onNuevo}>
                Nuevo préstamo
              </Boton>
            )}
          </Vacio>
        ) : (
          <>
            {/* Computadora: tabla ordenable */}
            <div className="hidden md:block -mx-5">
              <table className="tabla">
                <thead>
                  <tr>
                    <ThOrden orden={orden} campo="libreta" className="pl-5 w-14">
                      No
                    </ThOrden>
                    <ThOrden orden={orden} campo="nombre">
                      Nombre
                    </ThOrden>
                    <ThOrden orden={orden} campo="monto" num>
                      Prestado
                    </ThOrden>
                    <ThOrden orden={orden} campo="debe" num>
                      Debe
                    </ThOrden>
                    <ThOrden orden={orden} campo="pago" natural="asc">
                      Próximo pago
                    </ThOrden>
                    <th>Estado</th>
                    <th>Registró</th>
                    <th className="pr-5" aria-label="Cobrar" />
                  </tr>
                </thead>
                <tbody>
                  {orden.filas.map(({ p, est, persona, numero }) => (
                    <tr
                      key={p.id}
                      onClick={() => onIr(p.libreta)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onIr(p.libreta)
                        }
                      }}
                      tabIndex={0}
                      aria-label={`Ver libreta de ${persona?.nombre ?? p.libreta}`}
                      className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-anil-600"
                    >
                      <td className="pl-5 font-semibold tabular-nums text-gray-600">{p.libreta}</td>
                      <td>
                        <span className="font-semibold text-gray-900">{persona?.nombre ?? '¿?'}</span>
                        <span className="ml-1.5 text-[13px] text-gray-600">{ordinal(numero).toLowerCase()} · {fechaCorta(p.fecha)}</span>
                      </td>
                      <td className="num text-gray-700">{q(p.monto)}</td>
                      <td className="num font-semibold text-gray-900">{q(est.saldo)}</td>
                      <td>
                        <ProximoPago p={p} est={est} />
                      </td>
                      <td>
                        <Estado p={p} est={est} />
                      </td>
                      <td className="text-[14px] text-gray-600">{p.registradoPor ?? '—'}</td>
                      <td className="pr-5 text-right">
                        {p.estado === 'activo' && (
                          <Boton
                            variante={est.atrasado || est.proximaReunion <= hoy ? 'primario' : 'secundario'}
                            className="!h-10 !px-3 !text-[14px]"
                            onClick={(e) => {
                              e.stopPropagation()
                              onCobrar(p)
                            }}
                          >
                            Cobrar
                          </Boton>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Celular: renglones */}
            <ul className="md:hidden -mx-1 divide-y divide-gray-100">
              {orden.filas.map(({ p, est, persona, numero }) => (
                <li key={p.id}>
                  <button onClick={() => onIr(p.libreta)} className="flex w-full items-center gap-3 px-1 py-3 text-left cursor-pointer">
                    <span className="grid size-10 shrink-0 place-items-center rounded-sm bg-maiz-400 text-[15px] font-bold tabular-nums text-maiz-900">{p.libreta}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-gray-900">{persona?.nombre ?? '¿?'}</span>
                      <span className="block text-[13px] text-gray-600">
                        {ordinal(numero).toLowerCase()} · debe {q(est.saldo)}
                        {p.registradoPor && ` · ${p.registradoPor}`}
                      </span>
                    </span>
                    <span className="text-right text-[15px]">
                      <ProximoPago p={p} est={est} />
                    </span>
                  </button>
                  {p.estado === 'activo' && (
                    <Boton variante="secundario" className="mb-3 w-full" onClick={() => onCobrar(p)}>
                      Cobrar interés o abono
                    </Boton>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Tarjeta>
      {children}
    </div>
  )
}

function Vacio({ icono, texto, detalle, children }: { icono?: boolean; texto: string; detalle: string; children?: React.ReactNode }) {
  return (
    <div className="py-12 text-center">
      {icono && (
        <div className="mx-auto grid size-12 place-items-center rounded-md bg-maiz-50">
          <HandCoins className="size-6 text-maiz-700" />
        </div>
      )}
      <p className="mt-3 font-semibold text-gray-900">{texto}</p>
      <p className="mt-1 text-[15px] text-gray-600">{detalle}</p>
      {children}
    </div>
  )
}
