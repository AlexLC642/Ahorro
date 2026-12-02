import { useMemo, useState, type ReactNode } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Search } from 'lucide-react'
import { db, multaSemanal, type Ajustes, type Persona } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, fechaMedia, horaMas1, hoyISO, normalizar, q, redondear, sumar } from '../lib/formato'
import { sesionSugerida } from '../lib/sesiones'
import { exportarExcel } from '../lib/respaldo'
import { calcularCierre } from '../lib/cierre'
import { descargarPDF } from '../lib/pdf'
import { cargarDatos, listadoSemana, periodoActual, periodosDelCiclo, resumenPeriodo, type Datos } from '../lib/reportes'
import { Aparecer, Cifras, Encabezado, Entrada, Modal, Segmentado, Selector, Tarjeta, Toast, Vacio, EsqueletoPagina } from '../components/ui'
import { InsigniaCaja, PanelesCaja } from '../components/Cajas'
import Exportar from '../components/Exportar'
import { ThOrden, useOrden, type Direccion } from '../components/Orden'
import VistaCaja from '../components/VistaCaja'
import VistaHistorial from '../components/VistaHistorial'


type Vista = 'caja' | 'semana' | 'mes' | 'cierre' | 'historial'
const VISTAS: [Vista, string][] = [
  ['caja', 'Caja'],
  ['semana', 'Listado de la semana'],
  ['mes', 'Por mes / ciclo'],
  ['cierre', 'Cierre y reparto'],
  ['historial', 'Historial'],
]

export default function Reportes() {
  const ajustes = useAjustes()
  const { esAdmin } = useAdmin()
  // La pestaña va en la dirección (?vista=caja) para poder llegar directo desde otras pantallas
  const [params, setParams] = useSearchParams()
  const vista: Vista = VISTAS.some(([v]) => v === params.get('vista')) ? (params.get('vista') as Vista) : 'caja'
  const setVista = (v: Vista) => setParams({ vista: v }, { replace: true })
  const d = useLiveQuery(cargarDatos)
  useCargando(!d)
  if (!d) return <EsqueletoPagina />

  return (
    <div className="space-y-5">
      <Encabezado
        titulo="Reportes"
        descripcion={esAdmin ? 'Caja, listados, meses, cierre e historial · todo se descarga en PDF o Excel' : 'Para consultar y descargar en PDF o Excel · los cambios los hace el administrador'}
      />
      <Segmentado className="no-imprimir" valor={vista} onCambio={setVista} opciones={VISTAS.map(([v, t]) => ({ v, t }))} />
      <Aparecer key={vista} className="space-y-5">
        {vista === 'caja' && <VistaCaja d={d} ajustes={ajustes} />}
        {vista === 'semana' && <VistaSemana d={d} ajustes={ajustes} />}
        {vista === 'mes' && <VistaPeriodo d={d} ajustes={ajustes} />}
        {vista === 'cierre' && <VistaCierre d={d} ajustes={ajustes} />}
        {vista === 'historial' && <VistaHistorial ajustes={ajustes} />}
      </Aparecer>
    </div>
  )
}

// ---------------------------------------------------------------------
// Piezas comunes de las tablas
// ---------------------------------------------------------------------

function Celda({ v, fuerte, className = '' }: { v: number; fuerte?: boolean; className?: string }) {
  return <td className={`num ${fuerte ? 'font-semibold text-gray-900' : ''} ${className}`}>{v ? q(v) : ''}</td>
}

/** Primera columna: número de libreta y nombre (se queda fija al desplazar la tabla de lado). */
function CeldaQuien({ p, nota }: { p: Persona; nota?: ReactNode }) {
  return (
    <td className="min-w-[9rem] max-w-[11rem] sm:min-w-[12rem] sm:max-w-[18rem]">
      <div className="flex items-center gap-2.5">
        <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-sm bg-gray-100 px-1 text-[13px] font-semibold tabular-nums text-gray-700">{p.libreta}</span>
        <span className="min-w-0 flex-1 truncate text-gray-900" title={p.nombre}>
          {p.nombre}
        </span>
        {nota && <span className="hidden sm:contents">{nota}</span>}
      </div>
    </td>
  )
}

type OrdenQuien = { campo: string; dir: Direccion; tocar: (c: 'libreta' | 'nombre', natural?: Direccion) => void }

/** Encabezado de la columna de quién es: se puede ordenar por número o por nombre. */
function ThQuien({ orden, rowSpan }: { orden: OrdenQuien; rowSpan?: number }) {
  const b = (campo: 'libreta' | 'nombre', t: string) => {
    const activo = orden.campo === campo
    const I = !activo ? ChevronsUpDown : orden.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <button type="button" onClick={() => orden.tocar(campo)} className={`inline-flex items-center gap-1 cursor-pointer hover:text-gray-900 ${activo ? 'text-gray-900' : ''}`}>
        {t}
        <I className={`size-3.5 ${activo ? 'text-anil-700' : 'text-gray-500'}`} />
      </button>
    )
  }
  return (
    <th rowSpan={rowSpan} className="align-bottom" aria-sort={orden.campo === 'libreta' || orden.campo === 'nombre' ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <span className="inline-flex items-center gap-4">
        {b('libreta', 'No')}
        {b('nombre', 'Nombre')}
      </span>
    </th>
  )
}

/** Buscador corto para filtrar tablas largas por número o nombre */
function Buscador({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="relative w-full sm:w-56">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" />
      <Entrada value={valor} onChange={(e) => onCambio(e.target.value.slice(0, 40))} placeholder="Buscar no. o nombre" className="!h-10 pl-9 !text-[15px]" aria-label="Buscar ahorrador" />
    </div>
  )
}

const coincide = (p: Persona, t: string) => !t || String(p.libreta) === t || normalizar(p.nombre).includes(t)

/** Aviso cuando la búsqueda no deja a nadie */
function SinResultados({ columnas, texto = 'Nadie coincide con la búsqueda.' }: { columnas: number; texto?: string }) {
  return (
    <tr>
      <td colSpan={columnas} className="py-8 text-center text-[15px] text-gray-500">
        {texto}
      </td>
    </tr>
  )
}

// =====================================================================
// LISTADO DE LA SEMANA
// =====================================================================
function VistaSemana({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const activas = d.sesiones.filter((s) => s.estado !== 'cancelada')
  const [sesionId, setSesionId] = useState<number | undefined>(() => sesionSugerida(d.sesiones)?.id)
  const [soloAsistentes, setSoloAsistentes] = useState(false)
  const [buscar, setBuscar] = useState('')
  const sesion = activas.find((s) => s.id === sesionId) ?? activas[0]
  const todas = useMemo(() => (sesion ? listadoSemana(d, sesion) : []), [d, sesion])
  const t = normalizar(buscar)
  const orden = useOrden(
    todas.filter((f) => (!soloAsistentes || f.vino || f.total > 0 || f.prestamo.grande > 0 || f.prestamo.chica > 0) && coincide(f.persona, t)),
    {
      libreta: (f) => f.persona.libreta,
      nombre: (f) => f.persona.nombre,
      ahorro: (f) => f.ahorro,
      multa: (f) => f.multa,
      pg: (f) => f.prestamo.grande,
      ig: (f) => f.interes.grande,
      ag: (f) => f.abono.grande,
      pc: (f) => f.prestamo.chica,
      ic: (f) => f.interes.chica,
      ac: (f) => f.abono.chica,
      total: (f) => f.total,
    },
    'libreta',
  )
  if (!sesion) return <Vacio>No hay reuniones en el calendario.</Vacio>
  const filas = orden.filas

  // Los totales son siempre de toda la reunión (la búsqueda solo filtra lo que se ve)
  const T = {
    ahorro: sumar(todas, (f) => f.ahorro),
    multa: sumar(todas, (f) => f.multa),
    cuota: sumar(todas, (f) => f.cuota),
    multas: sumar(todas, (f) => f.multas),
    pg: sumar(todas, (f) => f.prestamo.grande),
    ig: sumar(todas, (f) => f.interes.grande),
    ag: sumar(todas, (f) => f.abono.grande),
    pc: sumar(todas, (f) => f.prestamo.chica),
    ic: sumar(todas, (f) => f.interes.chica),
    ac: sumar(todas, (f) => f.abono.chica),
    total: sumar(todas, (f) => f.total),
  }
  const llegaron = todas.filter((f) => f.vino).length
  const integrantes = todas.filter((f) => f.persona.activo).length
  const tardes = todas.filter((f) => f.tarde).length

  const pdf = () =>
    descargarPDF(
      {
        archivo: `listado-${sesion.fecha}.pdf`,
        titulo: 'Listado de ahorradores',
        subtitulo: `Reunión del ${fechaLarga(sesion.fecha)}${sesion.nota ? ` · ${sesion.nota}` : ''}`,
        horizontal: true,
        resumen: [
          [
            { etiqueta: 'Llegaron', valor: `${llegaron} de ${integrantes}${tardes ? ` · ${tardes} tarde` : ''}` },
            { etiqueta: 'Ahorro', valor: q(T.ahorro) },
            { etiqueta: 'Multas (semanal + del día)', valor: q(T.multa) },
            { etiqueta: 'Total recibido', valor: q(T.total), destacado: true },
          ],
          [
            { etiqueta: 'Caja Grande · intereses y abonos', valor: q(T.ig + T.ag) },
            { etiqueta: 'Caja Grande · prestado', valor: q(T.pg) },
            { etiqueta: 'Caja Chica · intereses y abonos', valor: q(T.ic + T.ac) },
            { etiqueta: 'Caja Chica · prestado', valor: q(T.pc) },
          ],
        ],
        bloques: [
          {
            grupos: [{ t: '', n: 5 }, { t: 'Caja Grande', n: 3 }, { t: 'Caja Chica', n: 3 }, { t: '' }],
            columnas: [
              { t: 'No', tipo: 'n', ancho: 9 },
              { t: 'Nombres' },
              { t: 'Llegó', ancho: 20 },
              { t: 'Ahorro', tipo: 'q' },
              { t: 'Multa', tipo: 'q' },
              { t: 'Préstamo', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Préstamo', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Total', tipo: 'q' },
            ],
            filas: filas.map((f) => [
              f.persona.libreta,
              f.persona.nombre,
              f.vino ? [f.hora, f.tarde && 'Tarde'].filter(Boolean).join(' · ') || 'Sí' : 'No llegó',
              f.ahorro,
              f.multa,
              f.prestamo.grande,
              f.interes.grande,
              f.abono.grande,
              f.prestamo.chica,
              f.interes.chica,
              f.abono.chica,
              f.total,
            ]),
            pie: ['', `TOTAL (${llegaron} llegaron)`, '', T.ahorro, T.multa, T.pg, T.ig, T.ag, T.pc, T.ic, T.ac, T.total],
            nota: `Multa = multa semanal (${q(multaSemanal(ajustes))}) + multas del día (tarde desde las ${horaMas1(ajustes.horaLimite)}: ${q(ajustes.multas.tarde)}). Total = todo lo que entregó (sin contar préstamos recibidos).`,
          },
        ],
        notas: [`Total recibido en la reunión: ${q(T.total)}. Prestado: Caja Grande ${q(T.pg)} · Caja Chica ${q(T.pc)}.`],
        firmas: true,
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`listado-${sesion.fecha}.xlsx`, [
      {
        nombre: fechaCorta(sesion.fecha).replace(/\//g, '-'),
        filas: [
          ...filas.map((f) => ({
            No: f.persona.libreta,
            Nombres: f.persona.nombre,
            Hora: f.hora || null,
            Tarde: f.tarde ? 'Sí' : null,
            Ahorro: f.ahorro || null,
            Multa: f.multa || null,
            'Préstamo Caja Grande': f.prestamo.grande || null,
            'Interés Caja Grande': f.interes.grande || null,
            'Abono Caja Grande': f.abono.grande || null,
            'Préstamo Caja Chica': f.prestamo.chica || null,
            'Interés Caja Chica': f.interes.chica || null,
            'Abono Caja Chica': f.abono.chica || null,
            Total: f.total || null,
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Hora: null,
            Tarde: null,
            Ahorro: T.ahorro,
            Multa: T.multa,
            'Préstamo Caja Grande': T.pg,
            'Interés Caja Grande': T.ig,
            'Abono Caja Grande': T.ag,
            'Préstamo Caja Chica': T.pc,
            'Interés Caja Chica': T.ic,
            'Abono Caja Chica': T.ac,
            Total: T.total,
          },
        ],
      },
    ])

  return (
    <>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <Selector value={sesion.id} onChange={(e) => setSesionId(Number(e.target.value))} className="!w-auto" aria-label="Reunión">
          {activas.map((s, i) => (
            <option key={s.id} value={s.id}>
              {String(i + 1).padStart(2, '0')} · {fechaCorta(s.fecha)}
            </option>
          ))}
        </Selector>
        <label className="flex items-center gap-2 text-[15px]">
          <input type="checkbox" checked={soloAsistentes} onChange={(e) => setSoloAsistentes(e.target.checked)} className="size-4 accent-anil-700" />
          Solo los que llegaron
        </label>
        <div className="flex-1" />
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Cifras
        items={[
          { etiqueta: 'Llegaron', valor: `${llegaron} de ${integrantes}`, detalle: tardes ? `${tardes} tarde` : 'Nadie tarde' },
          { etiqueta: 'Ahorro', valor: q(T.ahorro) },
          { etiqueta: 'Multas', valor: q(T.multa), detalle: `Semanal ${q(T.cuota)} · otras ${q(T.multas)}` },
          { etiqueta: 'Total recibido', valor: q(T.total), color: 'text-anil-700' },
        ]}
      />
      <PanelesCaja
        grande={[
          { etiqueta: 'Prestado', valor: T.pg, tono: 'sale' },
          { etiqueta: 'Intereses', valor: T.ig },
          { etiqueta: 'Abonos', valor: T.ag },
        ]}
        chica={[
          { etiqueta: 'Prestado', valor: T.pc, tono: 'sale' },
          { etiqueta: 'Intereses', valor: T.ic },
          { etiqueta: 'Abonos', valor: T.ac },
        ]}
      />

      <Tarjeta className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
          <h3 className="flex-1 min-w-52 text-[17px] font-semibold text-gray-900">
            {ajustes.nombreGrupo} · {fechaLarga(sesion.fecha)}
          </h3>
          <Buscador valor={buscar} onCambio={setBuscar} />
        </div>
        <div className="overflow-x-auto">
          <table className="tabla tabla-fija">
            <thead>
              <tr>
                <ThQuien orden={orden} rowSpan={2} />
                <ThOrden orden={orden} campo="ahorro" num rowSpan={2} className="align-bottom">
                  Ahorro
                </ThOrden>
                <ThOrden orden={orden} campo="multa" num rowSpan={2} className="align-bottom">
                  Multa
                </ThOrden>
                <th colSpan={3} className="grupo sep border-maiz-700">
                  Caja Grande
                </th>
                <th colSpan={3} className="grupo sep border-maiz-400">
                  Caja Chica
                </th>
                <ThOrden orden={orden} campo="total" num rowSpan={2} className="sep align-bottom pr-4 sm:pr-5">
                  Total
                </ThOrden>
              </tr>
              <tr>
                <ThOrden orden={orden} campo="pg" num className="sep">
                  Préstamo
                </ThOrden>
                <ThOrden orden={orden} campo="ig" num>
                  Interés
                </ThOrden>
                <ThOrden orden={orden} campo="ag" num>
                  Abono
                </ThOrden>
                <ThOrden orden={orden} campo="pc" num className="sep">
                  Préstamo
                </ThOrden>
                <ThOrden orden={orden} campo="ic" num>
                  Interés
                </ThOrden>
                <ThOrden orden={orden} campo="ac" num>
                  Abono
                </ThOrden>
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 && <SinResultados columnas={10} texto={todas.length ? undefined : 'Nadie inscrito todavía.'} />}
              {filas.map((f) => (
                <tr key={f.persona.libreta} className={f.vino ? '' : 'text-gray-500'}>
                  <CeldaQuien
                    p={f.persona}
                    nota={
                      f.vino ? (
                        <span className={`shrink-0 text-[12px] tabular-nums ${f.tarde ? 'font-semibold text-maiz-700' : 'text-gray-500'}`}>{f.tarde ? `tarde ${f.hora}`.trim() : f.hora}</span>
                      ) : (
                        <span className="shrink-0 text-[12px] text-gray-500">no llegó</span>
                      )
                    }
                  />
                  <Celda v={f.ahorro} />
                  <td className="num" title={f.multa ? `Multa semanal ${q(f.cuota)} + otras ${q(f.multas)}` : undefined}>
                    {f.multa ? q(f.multa) : ''}
                  </td>
                  <Celda v={f.prestamo.grande} className="sep text-grana-700" />
                  <Celda v={f.interes.grande} />
                  <Celda v={f.abono.grande} />
                  <Celda v={f.prestamo.chica} className="sep text-grana-700" />
                  <Celda v={f.interes.chica} />
                  <Celda v={f.abono.chica} />
                  <Celda v={f.total} fuerte className="sep pr-4 sm:pr-5" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td>TOTAL · {llegaron} llegaron</td>
                <td className="num">{q(T.ahorro)}</td>
                <td className="num">{q(T.multa)}</td>
                <td className="num sep">{q(T.pg)}</td>
                <td className="num">{q(T.ig)}</td>
                <td className="num">{q(T.ag)}</td>
                <td className="num sep">{q(T.pc)}</td>
                <td className="num">{q(T.ic)}</td>
                <td className="num">{q(T.ac)}</td>
                <td className="num sep pr-4 sm:pr-5">{q(T.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="border-t border-gray-100 px-4 py-3 text-[13px] text-gray-600 sm:px-5">
          <b className="font-semibold text-gray-800">Multa</b> = multa semanal ({q(multaSemanal(ajustes))}) + multas del día (llegar tarde desde las {horaMas1(ajustes.horaLimite)}: +{q(ajustes.multas.tarde)}). Los préstamos en rojo son dinero que salió; no
          suman al total.
        </p>
      </Tarjeta>

      <CobradoPorCobrador d={d} sesionId={sesion.id!} fecha={sesion.fecha} ajustes={ajustes} />
    </>
  )
}

/**
 * Lo que recibió cada cobrador en una reunión: llegadas (ahorro y multa semanal),
 * pagos de préstamos por caja y multas cobradas. Sirve para cuadrar el dinero de cada quien.
 */
function CobradoPorCobrador({ d, sesionId, fecha, ajustes }: { d: Datos; sesionId: number; fecha: string; ajustes: Ajustes }) {
  const { esAdmin, usuario } = useAdmin()
  const cajaDe = new Map(d.prestamos.map((p) => [p.id!, p.caja]))
  const porQuien = new Map<string, { llegadas: number; ahorro: number; multas: number; grande: number; chica: number }>()
  const de = (n?: string) => {
    const k = n || 'Sin dato'
    let x = porQuien.get(k)
    if (!x) porQuien.set(k, (x = { llegadas: 0, ahorro: 0, multas: 0, grande: 0, chica: 0 }))
    return x
  }
  for (const a of d.asistencias.filter((x) => x.sesionId === sesionId)) {
    const x = de(a.registradoPor)
    x.llegadas++
    x.ahorro += a.ahorro
    x.multas += a.cajaChica + a.rifa
  }
  for (const p of d.pagos.filter((x) => x.sesionId === sesionId || (!x.sesionId && x.fecha === fecha))) {
    const x = de(p.registradoPor)
    const caja = cajaDe.get(p.prestamoId) ?? 'chica'
    x[p.interesACajaChica || caja === 'chica' ? 'chica' : 'grande'] += p.interes
    x[caja] += p.abono
  }
  for (const m of d.multas.filter((x) => x.pagada && x.sesionPagoId === sesionId)) de(m.cobradoPor).multas += m.monto
  const filas = [...porQuien.entries()]
    .map(([quien, x]) => ({ quien, ...x, total: redondear(x.ahorro + x.multas + x.grande + x.chica) }))
    .filter((f) => esAdmin || f.quien === usuario?.nombre)
    .sort((a, b) => b.total - a.total)

  const pdf = () =>
    descargarPDF(
      {
        archivo: `cobrado-por-cobrador-${fecha}.pdf`,
        titulo: 'Cobrado por cada cobrador',
        subtitulo: `Reunión del ${fechaLarga(fecha)}`,
        bloques: [
          {
            columnas: [
              { t: 'Cobrador' },
              { t: 'Llegadas', tipo: 'n', ancho: 18 },
              { t: 'Ahorro', tipo: 'q' },
              { t: 'Multas', tipo: 'q' },
              { t: 'Caja Grande', tipo: 'q' },
              { t: 'Caja Chica', tipo: 'q' },
              { t: 'Total', tipo: 'q' },
            ],
            filas: filas.map((f) => [f.quien, f.llegadas, f.ahorro, f.multas, f.grande, f.chica, f.total]),
            pie: [
              'TOTAL',
              sumar(filas, (f) => f.llegadas),
              sumar(filas, (f) => f.ahorro),
              sumar(filas, (f) => f.multas),
              sumar(filas, (f) => f.grande),
              sumar(filas, (f) => f.chica),
              sumar(filas, (f) => f.total),
            ],
            nota: 'Caja Grande y Caja Chica = intereses + abonos a préstamos de cada caja.',
            vacio: 'Nadie ha cobrado en esta reunión',
          },
        ],
        firmas: true,
      },
      ajustes,
    )

  return (
    <Tarjeta titulo={esAdmin ? 'Cobrado por cada cobrador' : 'Lo que usted cobró en esta reunión'} accion={<Exportar pdf={pdf} />}>
      {filas.length === 0 ? (
        <p className="text-[15px] text-gray-600">{esAdmin ? 'Nadie ha cobrado en esta reunión.' : 'Usted no ha cobrado nada en esta reunión.'}</p>
      ) : (
        <div className="overflow-x-auto -mx-4 sm:-mx-5">
          <table className="tabla tabla-fija">
            <thead>
              <tr>
                <th className="pl-4 sm:pl-5">Cobrador</th>
                <th className="num">Llegadas</th>
                <th className="num">Ahorro</th>
                <th className="num">Multas</th>
                <th className="num">
                  <InsigniaCaja caja="grande" />
                </th>
                <th className="num">
                  <InsigniaCaja caja="chica" />
                </th>
                <th className="num pr-4 sm:pr-5">Total</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.quien}>
                  <td className="pl-4 sm:pl-5 font-semibold">{f.quien}</td>
                  <td className="num">{f.llegadas}</td>
                  <td className="num">{q(f.ahorro)}</td>
                  <td className="num">{q(f.multas)}</td>
                  <td className="num">{q(f.grande)}</td>
                  <td className="num">{q(f.chica)}</td>
                  <td className="num pr-4 sm:pr-5 font-bold">{q(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  )
}

// =====================================================================
// POR MES / CICLO COMPLETO
// =====================================================================
type TablaPeriodo = 'ahorro' | 'grande' | 'chica'
type Movs = 'prestamos' | 'pagos' | 'multas'

function VistaPeriodo({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const navegar = useNavigate()
  const periodos = useMemo(() => periodosDelCiclo(ajustes), [ajustes])
  const [clave, setClave] = useState(() => periodoActual(periodos, hoyISO()).clave)
  const [buscar, setBuscar] = useState('')
  const [tabla, setTabla] = useState<TablaPeriodo>('ahorro')
  const [movs, setMovs] = useState<Movs>('prestamos')
  const periodo = periodos.find((p) => p.clave === clave) ?? periodos[0]
  const r = useMemo(() => resumenPeriodo(d, periodo), [d, periodo])
  const t = normalizar(buscar)
  const caja = tabla === 'chica' ? 'chica' : 'grande'
  const tieneCaja = (f: (typeof r.filas)[number], c: 'grande' | 'chica') => f.prestadoCaja[c] > 0 || f.interes[c] > 0 || f.abono[c] > 0 || f.debeCaja[c] > 0
  const orden = useOrden(
    r.filas.filter((f) => coincide(f.persona, t) && (tabla === 'ahorro' || tieneCaja(f, caja))),
    {
      libreta: (f) => f.persona.libreta,
      nombre: (f) => f.persona.nombre,
      asistencias: (f) => f.asistencias,
      ahorro: (f) => f.ahorro,
      acumulado: (f) => f.ahorroAcumulado,
      cuota: (f) => f.cuota,
      multas: (f) => f.multasPagadas,
      pendientes: (f) => f.multasPendientes,
      prestado: (f) => f.prestadoCaja[caja],
      interes: (f) => f.interes[caja],
      abono: (f) => f.abono[caja],
      debe: (f) => f.debeCaja[caja],
    },
    'libreta',
  )
  const filas = orden.filas
  const S = (f: (x: (typeof r.filas)[number]) => number) => sumar(r.filas, f)
  const esCiclo = periodo.clave === 'ciclo'
  const al = fechaCorta(periodo.hasta)
  const cuotas = redondear(r.totales.cajaChica + r.totales.rifa)
  const multasCobradas = redondear(cuotas + r.totales.multasPagadas)
  const conCaja = { grande: r.filas.filter((f) => tieneCaja(f, 'grande')).length, chica: r.filas.filter((f) => tieneCaja(f, 'chica')).length }

  const pdf = () =>
    descargarPDF(
      {
        archivo: `reporte-${periodo.clave}.pdf`,
        titulo: esCiclo ? 'Reporte del ciclo completo' : `Reporte del mes: ${periodo.nombre}`,
        subtitulo: `Del ${fechaCorta(periodo.desde)} al ${fechaCorta(periodo.hasta)} · ${r.reuniones.length} reuniones (${r.reuniones.map((s) => fechaCorta(s.fecha).slice(0, 5)).join(', ')})`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Ahorro del periodo', valor: q(r.totales.ahorro) },
          { etiqueta: 'Multas cobradas (incluye semanal)', valor: q(multasCobradas) },
          { etiqueta: 'Caja Grande: interés / abono', valor: `${q(r.totales.interesesGrande)} / ${q(r.totales.abonosGrande)}` },
          { etiqueta: 'Caja Chica: interés / abono', valor: `${q(r.totales.interesesChica)} / ${q(r.totales.abonosChica)}` },
          { etiqueta: 'Total recibido', valor: q(r.totales.recibido), destacado: true },
          { etiqueta: `Ahorro acumulado al ${al}`, valor: q(r.acumulado.ahorro), destacado: true },
          { etiqueta: 'Prestado Caja Grande', valor: q(r.totales.prestadoGrande) },
          { etiqueta: 'Prestado Caja Chica', valor: q(r.totales.prestadoChica) },
          { etiqueta: `Por cobrar Caja Grande al ${al}`, valor: q(r.acumulado.porCobrarGrande) },
          { etiqueta: `Por cobrar Caja Chica al ${al}`, valor: q(r.acumulado.porCobrarChica) },
        ],
        bloques: [
          {
            titulo: 'Detalle por ahorrador',
            grupos: [{ t: '', n: 8 }, { t: 'Caja Grande', n: 3 }, { t: 'Caja Chica', n: 3 }],
            columnas: [
              { t: 'No', tipo: 'n', ancho: 9 },
              { t: 'Nombres' },
              { t: 'Asist.', tipo: 'n', ancho: 11 },
              { t: 'Ahorro', tipo: 'q' },
              { t: `Acum. al ${al}`, tipo: 'q' },
              { t: 'Multa sem.', tipo: 'q' },
              { t: 'Multas', tipo: 'q' },
              { t: 'Mult. pend.', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
            ],
            filas: r.filas.map((f) => [
              f.persona.libreta,
              f.persona.nombre + (f.persona.activo ? '' : ' (retirado)'),
              f.asistencias,
              f.ahorro,
              f.ahorroAcumulado,
              f.cuota,
              f.multasPagadas,
              f.multasPendientes,
              f.interes.grande,
              f.abono.grande,
              f.debeCaja.grande,
              f.interes.chica,
              f.abono.chica,
              f.debeCaja.chica,
            ]),
            pie: [
              '',
              'TOTAL',
              S((f) => f.asistencias),
              S((f) => f.ahorro),
              S((f) => f.ahorroAcumulado),
              S((f) => f.cuota),
              S((f) => f.multasPagadas),
              S((f) => f.multasPendientes),
              S((f) => f.interes.grande),
              S((f) => f.abono.grande),
              S((f) => f.debeCaja.grande),
              S((f) => f.interes.chica),
              S((f) => f.abono.chica),
              S((f) => f.debeCaja.chica),
            ],
          },
          {
            titulo: 'Préstamos entregados',
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre' },
              { t: 'Caja', ancho: 24 },
              { t: 'Monto', tipo: 'q' },
              { t: 'Interés', tipo: 'n' },
              { t: 'Plazo', tipo: 'n' },
              { t: 'Nota' },
            ],
            filas: r.detallePrestamos.map((p) => [fechaCorta(p.fecha), p.libreta, p.nombre, p.caja, p.monto, `${p.tasa}%`, `${p.plazo} meses`, p.nota]),
            pie: ['', '', 'TOTAL', '', sumar(r.detallePrestamos, (p) => p.monto), '', '', ''],
            vacio: 'No se entregaron préstamos en este periodo',
          },
          {
            titulo: 'Pagos de préstamos (intereses y abonos)',
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre' },
              { t: 'Caja', ancho: 24 },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Queda debiendo', tipo: 'q' },
              { t: 'Nota' },
            ],
            filas: r.detallePagos.map((p) => [fechaCorta(p.fecha), p.libreta, p.nombre, p.caja, p.interes, p.abono, p.saldo, p.nota]),
            pie: ['', '', 'TOTAL', '', sumar(r.detallePagos, (p) => p.interes), sumar(r.detallePagos, (p) => p.abono), '', ''],
            vacio: 'No hubo pagos de préstamos en este periodo',
          },
          {
            titulo: 'Multas',
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre' },
              { t: 'Motivo' },
              { t: 'Monto', tipo: 'q' },
              { t: 'Estado' },
            ],
            filas: r.detalleMultas.map((m) => [fechaCorta(m.fecha), m.libreta, m.nombre, m.descripcion, m.monto, m.estado]),
            pie: ['', '', 'TOTAL', '', sumar(r.detalleMultas, (m) => m.monto), ''],
            nota: `Sin contar la multa semanal (${q(cuotas)} en el periodo), que va en el detalle por ahorrador.`,
            vacio: 'Sin multas en este periodo',
          },
        ],
        firmas: true,
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`reporte-${periodo.clave}.xlsx`, [
      {
        nombre: 'Resumen',
        filas: [
          { Concepto: 'Periodo', Monto: periodo.nombre },
          { Concepto: 'Reuniones', Monto: r.reuniones.length },
          { Concepto: 'Ahorro del periodo', Monto: r.totales.ahorro },
          { Concepto: 'Multa semanal del periodo', Monto: cuotas },
          { Concepto: 'Otras multas cobradas', Monto: r.totales.multasPagadas },
          { Concepto: 'Intereses Caja Grande', Monto: r.totales.interesesGrande },
          { Concepto: 'Abonos Caja Grande', Monto: r.totales.abonosGrande },
          { Concepto: 'Intereses Caja Chica', Monto: r.totales.interesesChica },
          { Concepto: 'Abonos Caja Chica', Monto: r.totales.abonosChica },
          { Concepto: 'TOTAL RECIBIDO', Monto: r.totales.recibido },
          { Concepto: 'Prestado Caja Grande', Monto: r.totales.prestadoGrande },
          { Concepto: 'Prestado Caja Chica', Monto: r.totales.prestadoChica },
          { Concepto: `Ahorro acumulado al ${al}`, Monto: r.acumulado.ahorro },
          { Concepto: 'Multa semanal acumulada', Monto: redondear(r.acumulado.cajaChica + r.acumulado.rifa) },
          { Concepto: 'Otras multas acumuladas', Monto: r.acumulado.multas },
          { Concepto: 'Intereses Caja Grande acumulados', Monto: r.acumulado.interesesGrande },
          { Concepto: 'Intereses Caja Chica acumulados', Monto: r.acumulado.interesesChica },
          { Concepto: `Por cobrar Caja Grande al ${al}`, Monto: r.acumulado.porCobrarGrande },
          { Concepto: `Por cobrar Caja Chica al ${al}`, Monto: r.acumulado.porCobrarChica },
        ],
      },
      {
        nombre: 'Por ahorrador',
        filas: r.filas.map((f) => ({
          No: f.persona.libreta,
          Nombres: f.persona.nombre,
          Estado: f.persona.activo ? 'Activo' : 'Retirado',
          Asistencias: f.asistencias,
          Ahorro: f.ahorro,
          [`Acumulado al ${al}`]: f.ahorroAcumulado,
          'Multa semanal': f.cuota,
          'Multas pagadas': f.multasPagadas,
          'Multas pendientes': f.multasPendientes,
          'Prestado Caja Grande': f.prestadoCaja.grande,
          'Interés Caja Grande': f.interes.grande,
          'Abono Caja Grande': f.abono.grande,
          'Debe Caja Grande': f.debeCaja.grande,
          'Prestado Caja Chica': f.prestadoCaja.chica,
          'Interés Caja Chica': f.interes.chica,
          'Abono Caja Chica': f.abono.chica,
          'Debe Caja Chica': f.debeCaja.chica,
        })),
      },
      {
        nombre: 'Préstamos',
        filas: r.detallePrestamos.map((p) => ({ Fecha: fechaCorta(p.fecha), No: p.libreta, Nombre: p.nombre, Caja: p.caja, Monto: p.monto, 'Interés %': p.tasa, 'Plazo (meses)': p.plazo, Nota: p.nota })),
      },
      {
        nombre: 'Pagos',
        filas: r.detallePagos.map((p) => ({ Fecha: fechaCorta(p.fecha), No: p.libreta, Nombre: p.nombre, Caja: p.caja, Interés: p.interes, Abono: p.abono, 'Queda debiendo': p.saldo, Nota: p.nota })),
      },
      {
        nombre: 'Multas',
        filas: r.detalleMultas.map((m) => ({ Fecha: fechaCorta(m.fecha), No: m.libreta, Nombre: m.nombre, Motivo: m.descripcion, Monto: m.monto, Estado: m.estado })),
      },
    ])

  const cajaDeTexto = (c: string) => (c === 'Caja Grande' ? 'grande' : 'chica') as 'grande' | 'chica'

  return (
    <>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <Selector value={clave} onChange={(e) => setClave(e.target.value)} className="!w-auto" aria-label="Periodo">
          {periodos.map((p) => (
            <option key={p.clave} value={p.clave}>
              {p.nombre}
            </option>
          ))}
        </Selector>
        <span className="text-[15px] text-gray-600">
          Del {fechaCorta(periodo.desde)} al {fechaCorta(periodo.hasta)} · {r.reuniones.length} reuniones
        </span>
        <div className="flex-1" />
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Cifras
        items={[
          { etiqueta: esCiclo ? 'Ahorro del ciclo' : 'Ahorro del mes', valor: q(r.totales.ahorro) },
          {
            etiqueta: 'Multas cobradas',
            valor: q(multasCobradas),
            detalle: r.totales.multasPendientes ? <span className="text-grana-700">{q(r.totales.multasPendientes)} sin pagar</span> : `Semanal ${q(cuotas)} · otras ${q(r.totales.multasPagadas)}`,
          },
          { etiqueta: 'Total recibido', valor: q(r.totales.recibido), color: 'text-anil-700' },
          { etiqueta: `Ahorro acumulado al ${al}`, valor: q(r.acumulado.ahorro) },
        ]}
      />
      <PanelesCaja
        grande={[
          { etiqueta: 'Prestado', valor: r.totales.prestadoGrande, tono: 'sale' },
          { etiqueta: 'Intereses', valor: r.totales.interesesGrande },
          { etiqueta: 'Abonos', valor: r.totales.abonosGrande },
          { etiqueta: "Por cobrar", valor: r.acumulado.porCobrarGrande, tono: "debe", detalle: `al ${al}` },
        ]}
        chica={[
          { etiqueta: 'Prestado', valor: r.totales.prestadoChica, tono: 'sale' },
          { etiqueta: 'Intereses', valor: r.totales.interesesChica },
          { etiqueta: 'Abonos', valor: r.totales.abonosChica },
          { etiqueta: "Por cobrar", valor: r.acumulado.porCobrarChica, tono: "debe", detalle: `al ${al}` },
        ]}
      />

      <Tarjeta className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
          <h3 className="mr-auto text-[17px] font-semibold text-gray-900">Detalle por ahorrador</h3>
          <Segmentado
            valor={tabla}
            onCambio={setTabla}
            opciones={[
              { v: 'ahorro', t: 'Ahorro y multas' },
              { v: 'grande', t: 'Caja Grande', n: conCaja.grande },
              { v: 'chica', t: 'Caja Chica', n: conCaja.chica },
            ]}
          />
          <Buscador valor={buscar} onCambio={setBuscar} />
        </div>
        <div className="overflow-x-auto">
          {tabla === 'ahorro' ? (
            <table className="tabla tabla-fija">
              <thead>
                <tr>
                  <ThQuien orden={orden} />
                  <ThOrden orden={orden} campo="asistencias" num>
                    Asistió
                  </ThOrden>
                  <ThOrden orden={orden} campo="ahorro" num>
                    Ahorro
                  </ThOrden>
                  <ThOrden orden={orden} campo="acumulado" num>
                    Acumulado
                  </ThOrden>
                  <ThOrden orden={orden} campo="cuota" num className="sep">
                    Multa semanal
                  </ThOrden>
                  <ThOrden orden={orden} campo="multas" num>
                    Otras multas
                  </ThOrden>
                  <ThOrden orden={orden} campo="pendientes" num className="pr-4 sm:pr-5">
                    Sin pagar
                  </ThOrden>
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 && <SinResultados columnas={8} />}
                {filas.map((f) => (
                  <tr key={f.persona.libreta} onClick={() => navegar(`/libreta/${f.persona.libreta}`)} className={`cursor-pointer ${f.persona.activo ? '' : 'text-gray-500'}`}>
                    <CeldaQuien p={f.persona} nota={!f.persona.activo && <span className="shrink-0 text-[12px]">retirado</span>} />
                    <td className="num">{f.asistencias || ''}</td>
                    <Celda v={f.ahorro} />
                    <Celda v={f.ahorroAcumulado} fuerte />
                    <Celda v={f.cuota} className="sep" />
                    <Celda v={f.multasPagadas} />
                    <td className="num pr-4 sm:pr-5 text-grana-700">{f.multasPendientes ? q(f.multasPendientes) : ''}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td>TOTAL</td>
                  <td className="num">{S((f) => f.asistencias)}</td>
                  <td className="num">{q(S((f) => f.ahorro))}</td>
                  <td className="num">{q(S((f) => f.ahorroAcumulado))}</td>
                  <td className="num sep">{q(S((f) => f.cuota))}</td>
                  <td className="num">{q(S((f) => f.multasPagadas))}</td>
                  <td className="num pr-4 sm:pr-5">{q(S((f) => f.multasPendientes))}</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className="tabla tabla-fija">
              <thead>
                <tr>
                  <ThQuien orden={orden} />
                  <ThOrden orden={orden} campo="prestado" num>
                    Prestado
                  </ThOrden>
                  <ThOrden orden={orden} campo="interes" num>
                    Intereses
                  </ThOrden>
                  <ThOrden orden={orden} campo="abono" num>
                    Abonos
                  </ThOrden>
                  <ThOrden orden={orden} campo="debe" num className="pr-4 sm:pr-5">
                    Debe al {al}
                  </ThOrden>
                </tr>
              </thead>
              <tbody>
                {filas.length === 0 && <SinResultados columnas={5} texto={t ? undefined : `Nadie tiene movimientos en ${caja === 'grande' ? 'Caja Grande' : 'Caja Chica'} en este periodo.`} />}
                {filas.map((f) => (
                  <tr key={f.persona.libreta} onClick={() => navegar(`/libreta/${f.persona.libreta}`)} className={`cursor-pointer ${f.persona.activo ? '' : 'text-gray-500'}`}>
                    <CeldaQuien p={f.persona} />
                    <Celda v={f.prestadoCaja[caja]} className="text-grana-700" />
                    <Celda v={f.interes[caja]} />
                    <Celda v={f.abono[caja]} />
                    <td className="num pr-4 sm:pr-5 font-semibold text-maiz-700">{f.debeCaja[caja] ? q(f.debeCaja[caja]) : ''}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-bold">
                  <td>
                    <span className="inline-flex items-center gap-2">
                      TOTAL <InsigniaCaja caja={caja} />
                    </span>
                  </td>
                  <td className="num">{q(S((f) => f.prestadoCaja[caja]))}</td>
                  <td className="num">{q(S((f) => f.interes[caja]))}</td>
                  <td className="num">{q(S((f) => f.abono[caja]))}</td>
                  <td className="num pr-4 sm:pr-5">{q(S((f) => f.debeCaja[caja]))}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </Tarjeta>

      {/* Movimientos del periodo: uno a la vez para no saturar */}
      <Tarjeta className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
          <h3 className="mr-auto text-[17px] font-semibold text-gray-900">Movimientos del periodo</h3>
          <Segmentado
            valor={movs}
            onCambio={setMovs}
            opciones={[
              { v: 'prestamos', t: 'Préstamos', n: r.detallePrestamos.length },
              { v: 'pagos', t: 'Pagos', n: r.detallePagos.length },
              { v: 'multas', t: 'Multas', n: r.detalleMultas.length },
            ]}
          />
        </div>
        <div className="max-h-[30rem] overflow-y-auto border-t border-gray-100">
          {movs === 'prestamos' &&
            (r.detallePrestamos.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-gray-500">No se entregaron préstamos en este periodo.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {r.detallePrestamos.map((p, i) => (
                  <Movimiento key={i} fecha={p.fecha} libreta={p.libreta} nombre={p.nombre} caja={cajaDeTexto(p.caja)} detalle={`${p.tasa}% mensual · ${p.plazo} meses${p.nota ? ` · ${p.nota}` : ''}`} valor={<span className="text-grana-700">− {q(p.monto)}</span>} />
                ))}
              </ul>
            ))}
          {movs === 'pagos' &&
            (r.detallePagos.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-gray-500">Sin pagos de préstamos en este periodo.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {r.detallePagos.map((p, i) => (
                  <Movimiento
                    key={i}
                    fecha={p.fecha}
                    libreta={p.libreta}
                    nombre={p.nombre}
                    caja={cajaDeTexto(p.caja)}
                    detalle={
                      <>
                        {p.interes > 0 && (
                          <span className={p.doble ? 'font-semibold text-grana-700' : ''}>
                            Interés {q(p.interes)}
                            {p.doble ? ' (doble)' : ''}
                          </span>
                        )}
                        {p.interes > 0 && p.abono > 0 && ' · '}
                        {p.abono > 0 && <span>Abono {q(p.abono)}</span>}
                        <span className="text-gray-500"> · queda {q(p.saldo)}</span>
                      </>
                    }
                    valor={`+ ${q(p.interes + p.abono)}`}
                  />
                ))}
              </ul>
            ))}
          {movs === 'multas' &&
            (r.detalleMultas.length === 0 ? (
              <p className="px-5 py-8 text-center text-[15px] text-gray-500">Sin multas en este periodo.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {r.detalleMultas.map((m, i) => (
                  <Movimiento
                    key={i}
                    fecha={m.fecha}
                    libreta={m.libreta}
                    nombre={m.nombre}
                    detalle={
                      <>
                        {m.descripcion} · <span className={m.estado === 'Pendiente' ? 'font-semibold text-grana-700' : ''}>{m.estado}</span>
                      </>
                    }
                    valor={q(m.monto)}
                  />
                ))}
              </ul>
            ))}
        </div>
      </Tarjeta>
    </>
  )
}

/** Un renglón de movimiento: fecha, quién, de qué caja y cuánto */
function Movimiento({ fecha, libreta, nombre, caja, detalle, valor }: { fecha: string; libreta: number; nombre: string; caja?: 'grande' | 'chica'; detalle: ReactNode; valor: ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <span className="w-14 shrink-0 text-[13px] leading-tight text-gray-500">{fechaMedia(fecha).slice(4)}</span>
      <span className="grid h-7 min-w-7 shrink-0 place-items-center rounded-sm bg-gray-100 px-1 text-[13px] font-semibold tabular-nums text-gray-700">{libreta}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] text-gray-900">{nombre}</span>
          {caja && <InsigniaCaja caja={caja} corta />}
        </span>
        <span className="block truncate text-[13px] text-gray-600">{detalle}</span>
      </span>
      <span className="shrink-0 text-[15px] font-semibold tabular-nums text-gray-900">{valor}</span>
    </li>
  )
}

// =====================================================================
// CIERRE Y REPARTO
// =====================================================================
function VistaCierre({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const r = calcularCierre(d, ajustes)
  const [buscar, setBuscar] = useState('')
  const [detalle, setDetalle] = useState<{ titulo: string; cuerpo: ReactNode } | null>(null)
  const t = normalizar(buscar)
  const lista = r.filas.filter((f) => f.persona.activo || f.ahorro > 0)
  const orden = useOrden(
    lista.filter((f) => coincide(f.persona, t)),
    {
      libreta: (f) => f.persona.libreta,
      nombre: (f) => f.persona.nombre,
      ahorro: (f) => f.ahorro,
      reparto: (f) => f.parteReparto,
      extras: (f) => f.parteExtras,
      grande: (f) => f.interesesGrande,
      descuentos: (f) => f.debePrestamos + f.multasPendientes,
      total: (f) => f.totalEntregar,
    },
    'libreta',
  )
  const filas = orden.filas
  const { esAdmin } = useAdmin()
  const [toast, mostrar] = useToast()
  const cambiar = async (ks: (keyof Ajustes['reparto'])[], v: boolean) => {
    if (!esAdmin) return
    try {
      await db.ajustes.put({ ...ajustes, reparto: { ...ajustes.reparto, ...Object.fromEntries(ks.map((k) => [k, v])) } })
      mostrar('Reparto actualizado')
    } catch (e) {
      mostrar(`No se pudo guardar el cambio: ${(e as Error).message || 'error desconocido'}`)
    }
  }
  const s = (k: 'ahorro' | 'parteReparto' | 'parteExtras' | 'interesesGrande' | 'debePrestamos' | 'debeGrande' | 'debeChica' | 'multasPendientes' | 'totalEntregar') => sumar(lista, (f) => f[k])
  const multasPagadas = (l: number) =>
    sumar(
      d.multas.filter((m) => m.libreta === l && m.pagada),
      (m) => m.monto,
    )
  const semanalEnReparto = ajustes.reparto.incluirCuotasCaja || ajustes.reparto.incluirRifa
  const fondoSemanal = redondear(r.fondo.cuotas + r.fondo.rifa)
  const q2Aparte = !r.extrasAlGeneral // los Q2 forman su propio fondo
  const totalRepartir = redondear(r.fondo.total + (q2Aparte ? r.fondo.extras : 0))
  const esQ2 = (m: (typeof d.multas)[number]) => m.tipo === 'tarde' || m.tipo === 'no_asistio'
  const mostrarQ2 = r.fondo.extras > 0 || q2Aparte
  const textoQ2 = 'Ganancia de los Q2 (tarde y faltas)'

  const pdf = () =>
    descargarPDF(
      {
        archivo: `cierre-${ajustes.fechaCierre}.pdf`,
        titulo: `Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)}`,
        subtitulo: `Ciclo del ${fechaCorta(ajustes.fechaInicio)} al ${fechaCorta(ajustes.fechaCierre)} · calculado el ${fechaCorta(hoyISO())}`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Intereses Caja Chica', valor: q(r.fondo.intereses) },
          ...(semanalEnReparto ? [{ etiqueta: `Multa semanal (${q(multaSemanal(ajustes))})`, valor: q(fondoSemanal) }] : []),
          ...(ajustes.reparto.incluirMultas ? [{ etiqueta: 'Otras multas cobradas', valor: q(r.fondo.multas) }] : []),
          ...(r.extrasAlGeneral && r.fondo.extras > 0 ? [{ etiqueta: textoQ2, valor: q(r.fondo.extras) }] : []),
          { etiqueta: 'Total a repartir entre todos', valor: q(r.fondo.total), destacado: true },
          { etiqueta: 'Entre', valor: `${r.elegibles} integrantes` },
          { etiqueta: 'Le toca a cada uno', valor: q(r.parte), destacado: true },
          ...(r.sobrante > 0 ? [{ etiqueta: 'Sobrante por redondeo (queda en caja)', valor: q(r.sobrante) }] : []),
          ...(q2Aparte
            ? [
                { etiqueta: `${textoQ2} · solo quienes prestaron de Caja Chica`, valor: q(r.fondo.extras), destacado: true },
                { etiqueta: 'Entre', valor: `${r.elegiblesExtras} personas` },
                { etiqueta: 'Le toca a cada una (Q2)', valor: q(r.parteExtras), destacado: true },
                ...(r.sobranteExtras > 0 ? [{ etiqueta: 'Sobrante por redondeo de los Q2 (queda en caja)', valor: q(r.sobranteExtras) }] : []),
              ]
            : []),
          { etiqueta: 'Total ahorrado', valor: q(s('ahorro')) },
          { etiqueta: 'TOTAL A ENTREGAR', valor: q(s('totalEntregar')), destacado: true },
        ],
        bloques: [
          {
            columnas: [
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombres' },
              { t: 'Total ahorrado', tipo: 'q' },
              { t: '+ Reparto', tipo: 'q' },
              { t: '+ Ganancia Q2', tipo: 'q' },
              { t: '+ Intereses C. Grande', tipo: 'q' },
              { t: '- Debe C. Grande', tipo: 'q' },
              { t: '- Debe C. Chica', tipo: 'q' },
              { t: '- Multas pend.', tipo: 'q' },
              { t: 'TOTAL A ENTREGAR', tipo: 'q' },
              { t: 'Multas canceladas', tipo: 'q' },
              { t: 'Firma de recibido', ancho: 34 },
            ],
            filas: filas.map((f) => [
              f.persona.libreta,
              f.persona.nombre + (f.persona.activo ? '' : ' (retirado)'),
              f.ahorro,
              f.parteReparto,
              f.parteExtras,
              f.interesesGrande,
              f.debeGrande,
              f.debeChica,
              f.multasPendientes,
              f.totalEntregar,
              multasPagadas(f.persona.libreta),
              '',
            ]),
            pie: [
              '',
              'TOTAL',
              s('ahorro'),
              s('parteReparto'),
              s('parteExtras'),
              s('interesesGrande'),
              s('debeGrande'),
              s('debeChica'),
              s('multasPendientes'),
              s('totalEntregar'),
              sumar(lista, (f) => multasPagadas(f.persona.libreta)),
              '',
            ],
          },
        ],
        notas: [
          'Reglas: los intereses de Caja Chica se reparten en partes iguales entre los integrantes; los intereses de Caja Grande se devuelven a quien los pagó; quien se retira a medio año recibe solo lo ahorrado; a lo que se entrega se le descuenta lo que se deba en cada caja.',
          q2Aparte
            ? `Los Q2 cobrados por llegar tarde y por faltar (${q(r.fondo.extras)}) se reparten solo entre las ${r.elegiblesExtras} personas que prestaron de Caja Chica.`
            : '',
          r.sobrante > 0 ? `Sobran ${q(r.sobrante)} por redondeo de centavos (quedan en caja).` : '',
          r.sobranteExtras > 0 ? `Sobran ${q(r.sobranteExtras)} por redondeo en la ganancia de los Q2 (quedan en caja).` : '',
        ].filter(Boolean),
        firmas: true,
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`cierre-${ajustes.fechaCierre}.xlsx`, [
      {
        nombre: 'Cierre',
        filas: [
          ...filas.map((f) => ({
            No: f.persona.libreta,
            Nombres: f.persona.nombre,
            Estado: f.persona.activo ? 'Activo' : 'Retirado',
            'Total ahorrado': f.ahorro,
            'Reparto Caja Chica': f.parteReparto,
            'Ganancia Q2': f.parteExtras,
            'Intereses Caja Grande (propios)': f.interesesGrande,
            'Debe Caja Grande': -f.debeGrande,
            'Debe Caja Chica': -f.debeChica,
            'Multas pendientes': -f.multasPendientes,
            'TOTAL A ENTREGAR': f.totalEntregar,
            'Multas canceladas': multasPagadas(f.persona.libreta),
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Estado: null,
            'Total ahorrado': s('ahorro'),
            'Reparto Caja Chica': s('parteReparto'),
            'Ganancia Q2': s('parteExtras'),
            'Intereses Caja Grande (propios)': s('interesesGrande'),
            'Debe Caja Grande': -s('debeGrande'),
            'Debe Caja Chica': -s('debeChica'),
            'Multas pendientes': -s('multasPendientes'),
            'TOTAL A ENTREGAR': s('totalEntregar'),
            'Multas canceladas': sumar(lista, (f) => multasPagadas(f.persona.libreta)),
          },
        ],
      },
      {
        nombre: 'Fondo de reparto',
        filas: [
          { Concepto: 'Intereses Caja Chica', Monto: r.fondo.intereses },
          { Concepto: 'Multa semanal', Monto: fondoSemanal },
          { Concepto: 'Otras multas', Monto: r.fondo.multas },
          ...(r.extrasAlGeneral ? [{ Concepto: textoQ2, Monto: r.fondo.extras }] : []),
          { Concepto: 'TOTAL A REPARTIR ENTRE TODOS', Monto: r.fondo.total },
          { Concepto: 'Integrantes', Monto: r.elegibles },
          { Concepto: 'A cada uno', Monto: r.parte },
          { Concepto: 'Sobrante por redondeo', Monto: r.sobrante },
          ...(q2Aparte
            ? [
                { Concepto: `${textoQ2} (solo quienes prestaron de Caja Chica)`, Monto: r.fondo.extras },
                { Concepto: 'Personas que la reciben', Monto: r.elegiblesExtras },
                { Concepto: 'A cada una (Q2)', Monto: r.parteExtras },
                { Concepto: 'Sobrante por redondeo (Q2)', Monto: r.sobranteExtras },
              ]
            : []),
        ],
      },
    ])

  // ---------- Detalle al tocar un valor ----------
  const nombreDe = (l: number) => d.personas.find((p) => p.libreta === l)?.nombre ?? `Libreta ${l}`
  const fechaSesion = new Map(d.sesiones.map((x) => [x.id!, x.fecha]))
  const cajaDe = new Map(d.prestamos.map((p) => [p.id!, p.caja]))
  const alFondo = (x: (typeof d.pagos)[number]) => !!x.interesACajaChica || cajaDe.get(x.prestamoId) === 'chica'

  const verIntereses = () =>
    setDetalle({
      titulo: 'Intereses de Caja Chica',
      cuerpo: (
        <TablaDetalle
          vacio="Todavía no se han cobrado intereses de Caja Chica."
          columnas={['Fecha', 'Ahorrador', 'De dónde', 'Interés']}
          filas={d.pagos
            .filter((x) => alFondo(x) && x.interes > 0)
            .sort((a, b) => a.fecha.localeCompare(b.fecha))
            .map((x) => [
              fechaCorta(x.fecha),
              <Quien key="q" l={x.libreta} n={nombreDe(x.libreta)} />,
              x.interesACajaChica && cajaDe.get(x.prestamoId) === 'grande' ? 'Último interés de reestructuración' : `Préstamo Caja Chica${x.interesDoble ? ' · doble' : ''}`,
              q(x.interes),
            ])}
          total={q(r.fondo.intereses)}
        />
      ),
    })

  const verSemanal = () => {
    const porPersona = new Map<number, { semanas: number; total: number }>()
    for (const a of d.asistencias) {
      const v = a.cajaChica + a.rifa
      if (!v) continue
      const x = porPersona.get(a.libreta) ?? { semanas: 0, total: 0 }
      x.semanas++
      x.total += v
      porPersona.set(a.libreta, x)
    }
    setDetalle({
      titulo: `Multa semanal (${q(multaSemanal(ajustes))} por semana)`,
      cuerpo: (
        <TablaDetalle
          vacio="Todavía no se ha cobrado la multa semanal."
          columnas={['Ahorrador', 'Semanas', 'Pagó']}
          filas={[...porPersona.entries()].sort((a, b) => a[0] - b[0]).map(([l, x]) => [<Quien key="q" l={l} n={nombreDe(l)} />, String(x.semanas), q(x.total)])}
          total={q(fondoSemanal)}
        />
      ),
    })
  }

  const verMultas = () =>
    setDetalle({
      titulo: 'Otras multas cobradas',
      cuerpo: (
        <TablaDetalle
          vacio="Todavía no se han cobrado multas."
          columnas={['Pagada', 'Ahorrador', 'Motivo', 'Monto']}
          filas={d.multas
            .filter((m) => m.pagada && !esQ2(m))
            .sort((a, b) => (a.fechaPago ?? '').localeCompare(b.fechaPago ?? ''))
            .map((m) => [fechaCorta(m.fechaPago), <Quien key="q" l={m.libreta} n={nombreDe(m.libreta)} />, m.descripcion, q(m.monto)])}
          total={q(r.fondo.multas)}
        />
      ),
    })

  const verExtras = () =>
    setDetalle({
      titulo: 'Los Q2 de llegar tarde y de faltar',
      cuerpo: (
        <TablaDetalle
          vacio="Todavía no se han cobrado multas de llegar tarde ni de faltar."
          columnas={['Pagada', 'Ahorrador', 'Motivo', 'Monto']}
          filas={d.multas
            .filter((m) => m.pagada && esQ2(m))
            .sort((a, b) => (a.fechaPago ?? '').localeCompare(b.fechaPago ?? ''))
            .map((m) => [fechaCorta(m.fechaPago), <Quien key="q" l={m.libreta} n={nombreDe(m.libreta)} />, m.descripcion, q(m.monto)])}
          total={q(r.fondo.extras)}
        />
      ),
    })

  const verParte = () =>
    setDetalle({
      titulo: 'Cómo se calcula la parte de cada uno',
      cuerpo: (
        <div className="space-y-4 text-[15px]">
          <div className="rounded-md bg-gray-50 p-4">
            <p className="angosta text-[28px] font-bold tabular-nums text-gray-900">
              {q(r.fondo.total)} ÷ {r.elegibles} = {q(r.parte)}
            </p>
            <p className="mt-1 text-gray-600">Total a repartir entre los integrantes que reciben reparto.</p>
          </div>
          <p className="text-gray-700">
            Reciben reparto: los ahorradores activos{ajustes.reparto.soloConPrestamoChica ? ' que hicieron préstamo en Caja Chica' : ''}. Quien se retiró solo recibe lo ahorrado.
          </p>
          {r.sobrante > 0 && <p className="text-gray-700">Sobran {q(r.sobrante)} por los centavos que no se pueden dividir parejo; quedan en caja.</p>}
          {q2Aparte && (
            <>
              <div className="rounded-md bg-gray-50 p-4">
                <p className="angosta text-[28px] font-bold tabular-nums text-gray-900">
                  {q(r.fondo.extras)} ÷ {r.elegiblesExtras} = {q(r.parteExtras)}
                </p>
                <p className="mt-1 text-gray-600">Ganancia de los Q2 (llegar tarde y faltar), solo para quienes prestaron de Caja Chica.</p>
              </div>
              {r.sobranteExtras > 0 && <p className="text-gray-700">Sobran {q(r.sobranteExtras)} de los Q2 por los centavos; quedan en caja.</p>}
            </>
          )}
        </div>
      ),
    })

  const verPersona = (f: (typeof filas)[number]) => {
    const l = f.persona.libreta
    const semanas = d.asistencias
      .filter((a) => a.libreta === l && a.ahorro > 0)
      .map((a) => ({ fecha: fechaSesion.get(a.sesionId) ?? '', ahorro: a.ahorro }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
    const interesesG = d.pagos.filter((x) => x.libreta === l && !alFondo(x) && x.interes > 0).sort((a, b) => a.fecha.localeCompare(b.fecha))
    const prestamos = d.prestamos.filter((p) => p.libreta === l && p.estado === 'activo')
    const multas = d.multas.filter((m) => m.libreta === l && !m.pagada)
    setDetalle({
      titulo: `${f.persona.libreta} · ${f.persona.nombre}`,
      cuerpo: (
        <div className="space-y-5">
          <dl className="space-y-1.5 rounded-md bg-gray-50 p-4 text-[15px]">
            <FilaCuenta t={`Ahorrado (${semanas.length} ${semanas.length === 1 ? 'semana' : 'semanas'})`} v={f.ahorro} />
            <FilaCuenta t={f.elegible ? `+ Su parte del reparto (${q(r.fondo.total)} ÷ ${r.elegibles})` : '+ Reparto (no le toca: retirado o sin préstamo en Caja Chica)'} v={f.parteReparto} />
            {q2Aparte && (
              <FilaCuenta t={f.parteExtras > 0 ? `+ Ganancia de los Q2 (${q(r.fondo.extras)} ÷ ${r.elegiblesExtras})` : '+ Ganancia de los Q2 (solo para quienes prestaron de Caja Chica)'} v={f.parteExtras} />
            )}
            <FilaCuenta t="+ Intereses de Caja Grande que pagó (se le devuelven)" v={f.interesesGrande} />
            <FilaCuenta t="− Lo que debe en Caja Grande" v={-f.debeGrande} />
            <FilaCuenta t="− Lo que debe en Caja Chica" v={-f.debeChica} />
            <FilaCuenta t="− Multas sin pagar" v={-f.multasPendientes} />
            <div className="flex items-baseline justify-between gap-3 border-t-2 border-gray-900 pt-2">
              <dt className="font-semibold text-gray-900">Total a entregar</dt>
              <dd className={`angosta text-[26px] font-bold tabular-nums ${f.totalEntregar < 0 ? 'text-grana-700' : 'text-gray-900'}`}>{f.totalEntregar < 0 ? `− ${q(-f.totalEntregar)}` : q(f.totalEntregar)}</dd>
            </div>
          </dl>
          <SeccionDetalle titulo="Ahorro por semana">
            <TablaDetalle vacio="No ha ahorrado." columnas={['Reunión', 'Ahorro']} filas={semanas.map((x) => [fechaCorta(x.fecha), q(x.ahorro)])} total={q(f.ahorro)} />
          </SeccionDetalle>
          {interesesG.length > 0 && (
            <SeccionDetalle titulo="Intereses de Caja Grande que se le devuelven">
              <TablaDetalle columnas={['Fecha', 'Interés']} filas={interesesG.map((x) => [fechaCorta(x.fecha), q(x.interes)])} total={q(f.interesesGrande)} />
            </SeccionDetalle>
          )}
          {prestamos.length > 0 && (
            <SeccionDetalle titulo="Préstamos que todavía debe">
              <TablaDetalle
                columnas={['Caja', 'Desde', 'Prestado', 'Debe']}
                filas={prestamos.map((p) => [<InsigniaCaja key="c" caja={p.caja} corta />, fechaCorta(p.fecha), q(p.monto), q(p.caja === 'grande' ? f.debeGrande : f.debeChica)])}
              />
            </SeccionDetalle>
          )}
          {multas.length > 0 && (
            <SeccionDetalle titulo="Multas sin pagar">
              <TablaDetalle columnas={['Motivo', 'Monto']} filas={multas.map((m) => [m.descripcion, q(m.monto)])} total={q(f.multasPendientes)} />
            </SeccionDetalle>
          )}
        </div>
      ),
    })
  }

  const lineaFondo = (t: string, v: number, abrir: () => void) => (
    <button type="button" onClick={abrir} className="group flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-2 -mx-2 text-left hover:bg-gray-50 cursor-pointer">
      <span className="text-[15px] text-gray-700 underline decoration-gray-300 decoration-dotted underline-offset-4 group-hover:decoration-gray-700">{t}</span>
      <span className="flex items-center gap-1.5 tabular-nums text-gray-900">
        {q(v)}
        <ChevronRight className="size-4 text-gray-400 group-hover:text-gray-700" />
      </span>
    </button>
  )

  return (
    <>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <p className="flex-1 min-w-60 text-[15px] text-gray-600">
          Cierre de cuenta del <b className="font-semibold text-gray-900">{fechaLarga(ajustes.fechaCierre)}</b>. Toque cualquier valor o persona para ver de dónde sale.
        </p>
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Cifras
        columnas={q2Aparte && r.elegiblesExtras > 0 ? 5 : 4}
        items={[
          { etiqueta: 'Total a repartir', valor: q(totalRepartir), detalle: q2Aparte ? `Entre todos ${q(r.fondo.total)} + Q2 ${q(r.fondo.extras)}` : 'Intereses de Caja Chica y multas', onClick: verParte },
          { etiqueta: 'Le toca a cada uno', valor: q(r.parte), color: 'text-anil-700', detalle: `Entre ${r.elegibles} integrantes · ver cálculo`, onClick: verParte },
          ...(q2Aparte && r.elegiblesExtras > 0 ? [{ etiqueta: 'Ganancia de los Q2', valor: q(r.parteExtras), color: 'text-anil-700', detalle: `A cada uno de ${r.elegiblesExtras} que prestaron de Caja Chica`, onClick: verParte }] : []),
          { etiqueta: 'Total ahorrado', valor: q(s('ahorro')), detalle: `${lista.length} ahorradores` },
          { etiqueta: 'Total a entregar', valor: q(s('totalEntregar')), color: 'text-anil-700', detalle: 'Ahorro + reparto − deudas' },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Lo que se reparte entre todos">
          <div className="space-y-0.5">
            {lineaFondo('Intereses de Caja Chica', r.fondo.intereses, verIntereses)}
            {semanalEnReparto && lineaFondo(`Multa semanal (${q(multaSemanal(ajustes))} por semana)`, fondoSemanal, verSemanal)}
            {ajustes.reparto.incluirMultas && lineaFondo('Otras multas cobradas (multa semanal de quien faltó, sin libreta…)', r.fondo.multas, verMultas)}
            {r.extrasAlGeneral && r.fondo.extras > 0 && lineaFondo(textoQ2, r.fondo.extras, verExtras)}
          </div>
          <button type="button" onClick={verParte} className="mt-3 flex w-full items-baseline justify-between border-t-2 border-gray-900 pt-3 text-left cursor-pointer">
            <span className="font-semibold text-gray-900">Total a repartir entre todos</span>
            <span className="angosta text-[24px] font-bold tabular-nums">{q(r.fondo.total)}</span>
          </button>
          <p className="mt-3 text-[13px] text-gray-600">
            Los intereses de <b className="font-semibold">Caja Grande</b> no se reparten: se le devuelven a quien los pagó.
          </p>
          {r.sobrante > 0 && (
            <p className="mt-2 rounded-md bg-gray-50 px-3 py-2 text-[14px] text-gray-800">
              {q(r.fondo.total)} entre {r.elegibles} da {q(r.parte)} a cada uno (se redondea hacia abajo al centavo). <b className="font-semibold">Sobrante por redondeo: {q(r.sobrante)}</b> · no se reparte a nadie y queda en caja.
            </p>
          )}
        </Tarjeta>
        {mostrarQ2 && (
          <Tarjeta titulo={textoQ2}>
            {q2Aparte ? (
              <>
                <p className="text-[15px] text-gray-700">
                  Lo que se cobró por llegar tarde y por faltar · <b className="font-semibold text-gray-900">solo quienes prestaron de Caja Chica ({r.elegiblesExtras} {r.elegiblesExtras === 1 ? 'persona' : 'personas'})</b>
                </p>
                <button type="button" onClick={verExtras} className="mt-3 flex w-full items-baseline justify-between border-t-2 border-gray-900 pt-3 text-left cursor-pointer">
                  <span className="font-semibold text-gray-900">
                    {q(r.fondo.extras)} → {q(r.parteExtras)} a cada uno
                  </span>
                  <span className="angosta text-[24px] font-bold tabular-nums">{q(r.fondo.extras)}</span>
                </button>
                {r.sobranteExtras > 0 && (
                  <p className="mt-2 rounded-md bg-gray-50 px-3 py-2 text-[14px] text-gray-800">
                    {q(r.fondo.extras)} entre {r.elegiblesExtras} da {q(r.parteExtras)} a cada uno (se redondea hacia abajo al centavo). <b className="font-semibold">Sobrante por redondeo: {q(r.sobranteExtras)}</b> · no se reparte a nadie y queda en caja.
                  </p>
                )}
              </>
            ) : (
              <p className="text-[15px] text-gray-700">
                {r.extrasSinElegibles
                  ? 'Nadie ha prestado de Caja Chica todavía, así que estos Q2 se reparten con todos los demás.'
                  : 'Los Q2 de llegar tarde y de faltar se reparten con todos los demás.'}
              </p>
            )}
          </Tarjeta>
        )}
        <Tarjeta titulo="¿Qué entra al reparto?" className="no-imprimir">
          {!esAdmin && <p className="mb-2 text-[15px] text-gray-600">Solo el administrador puede cambiar estas opciones.</p>}
          <div className="space-y-2.5 text-[15px]">
            {(
              [
                [['incluirCuotasCaja', 'incluirRifa'], `Repartir la multa semanal (${q(multaSemanal(ajustes))})`, semanalEnReparto],
                [['incluirMultas'], 'Repartir las otras multas cobradas (sin libreta, perdió libreta, no ahorró, multa semanal de quien faltó)', ajustes.reparto.incluirMultas],
                [['extrasSoloCajaChica'], 'Los Q2 de llegar tarde y de faltar son la ganancia: solo para quienes prestaron de Caja Chica', ajustes.reparto.extrasSoloCajaChica],
                [['soloConPrestamoChica'], 'Solo reciben quienes hicieron préstamo en Caja Chica (regla 7 de la libreta)', ajustes.reparto.soloConPrestamoChica],
              ] as [(keyof Ajustes['reparto'])[], string, boolean][]
            ).map(([ks, texto, v]) => (
              <label key={ks.join()} className="flex items-start gap-2.5">
                <input type="checkbox" checked={v} disabled={!esAdmin} onChange={(e) => cambiar(ks, e.target.checked)} className="size-4 mt-1 accent-anil-700 disabled:opacity-60" />
                {texto}
              </label>
            ))}
          </div>
        </Tarjeta>
      </div>

      <Tarjeta className="!p-0 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 sm:px-5">
          <h3 className="mr-auto text-[17px] font-semibold text-gray-900">Lo que recibe cada uno</h3>
          <Buscador valor={buscar} onCambio={setBuscar} />
        </div>
        <div className="overflow-x-auto">
          <table className="tabla tabla-fija">
            <thead>
              <tr>
                <ThQuien orden={orden} />
                <ThOrden orden={orden} campo="ahorro" num>
                  Ahorrado
                </ThOrden>
                <ThOrden orden={orden} campo="reparto" num>
                  + Reparto
                </ThOrden>
                <ThOrden orden={orden} campo="extras" num>
                  + Ganancia Q2
                </ThOrden>
                <ThOrden orden={orden} campo="grande" num>
                  + Int. C. Grande
                </ThOrden>
                <ThOrden orden={orden} campo="descuentos" num>
                  − Deudas
                </ThOrden>
                <ThOrden orden={orden} campo="total" num className="sep">
                  A entregar
                </ThOrden>
                <th className="w-10 pr-4 sm:pr-5" aria-label="Ver detalle" />
              </tr>
            </thead>
            <tbody>
              {filas.length === 0 && <SinResultados columnas={7} />}
              {filas.map((f) => {
                const deudas = redondear(f.debePrestamos + f.multasPendientes)
                return (
                  <tr key={f.persona.libreta} onClick={() => verPersona(f)} className={`cursor-pointer ${f.persona.activo ? '' : 'text-gray-500'}`}>
                    <CeldaQuien p={f.persona} nota={!f.persona.activo && <span className="shrink-0 text-[12px]">retirado</span>} />
                    <Celda v={f.ahorro} />
                    <Celda v={f.parteReparto} />
                    <Celda v={f.parteExtras} />
                    <Celda v={f.interesesGrande} />
                    <td className="num text-grana-700" title={deudas ? `Caja Grande ${q(f.debeGrande)} · Caja Chica ${q(f.debeChica)} · multas ${q(f.multasPendientes)}` : undefined}>
                      {deudas ? `− ${q(deudas)}` : ''}
                    </td>
                    <td className={`num sep font-bold ${f.totalEntregar < 0 ? 'text-grana-700' : 'text-anil-800'}`}>{f.totalEntregar < 0 ? `− ${q(-f.totalEntregar)}` : q(f.totalEntregar)}</td>
                    <td className="pr-4 text-gray-400 sm:pr-5">
                      <ChevronRight className="size-4" />
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td>TOTAL</td>
                <td className="num">{q(s('ahorro'))}</td>
                <td className="num">{q(s('parteReparto'))}</td>
                <td className="num">{q(s('parteExtras'))}</td>
                <td className="num">{q(s('interesesGrande'))}</td>
                <td className="num">{q(redondear(s('debePrestamos') + s('multasPendientes')))}</td>
                <td className="num sep">{q(s('totalEntregar'))}</td>
                <td className="pr-4 sm:pr-5" />
              </tr>
            </tfoot>
          </table>
        </div>
        {r.sobrante > 0 && (
          <p className="border-t border-gray-200 px-4 py-3 text-[14px] text-gray-800 sm:px-5">
            La columna “+ Reparto” suma {q(s('parteReparto'))}, que es {q(r.sobrante)} menos que el total a repartir ({q(r.fondo.total)}). <b className="font-semibold">Sobrante por redondeo: {q(r.sobrante)}</b> · queda en caja.
          </p>
        )}
        {r.sobranteExtras > 0 && (
          <p className="border-t border-gray-200 px-4 py-3 text-[14px] text-gray-800 sm:px-5">
            La columna “+ Ganancia Q2” suma {q(s('parteExtras'))}, que es {q(r.sobranteExtras)} menos que la ganancia de los Q2 ({q(r.fondo.extras)}). <b className="font-semibold">Sobrante por redondeo: {q(r.sobranteExtras)}</b> · queda en caja.
          </p>
        )}
      </Tarjeta>

      <Modal abierto={!!detalle} onCerrar={() => setDetalle(null)} titulo={detalle?.titulo ?? ''} ancho="max-w-2xl">
        {detalle?.cuerpo}
      </Modal>
      <Toast mensaje={toast} />
    </>
  )
}

/** Número de libreta y nombre, en las tablas de detalle */
function Quien({ l, n }: { l: number; n: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2">
      <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-sm bg-gray-100 px-1 text-[12px] font-semibold tabular-nums text-gray-700">{l}</span>
      <span className="truncate">{n}</span>
    </span>
  )
}

function FilaCuenta({ t, v }: { t: string; v: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-gray-700">{t}</dt>
      <dd className={`tabular-nums whitespace-nowrap ${v < 0 ? 'text-grana-700' : v ? 'text-gray-900' : 'text-gray-400'}`}>{v < 0 ? `− ${q(-v)}` : q(Math.abs(v))}</dd>
    </div>
  )
}

function SeccionDetalle({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[15px] font-semibold text-gray-900">{titulo}</h3>
      {children}
    </section>
  )
}

/** Tabla corta para las ventanas de detalle: la última columna es el monto */
function TablaDetalle({ columnas, filas, total, vacio = 'Sin datos.' }: { columnas: string[]; filas: ReactNode[][]; total?: string; vacio?: string }) {
  if (filas.length === 0) return <p className="rounded-md bg-gray-50 px-4 py-3 text-[15px] text-gray-600">{vacio}</p>
  return (
    <div className="max-h-[50vh] overflow-y-auto rounded-md border border-gray-200">
      <table className="tabla">
        <thead className="sticky top-0 bg-white">
          <tr>
            {columnas.map((c, i) => (
              <th key={c} className={i === columnas.length - 1 ? 'num' : ''}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={i}>
              {f.map((c, j) => (
                <td key={j} className={j === f.length - 1 ? 'num font-medium text-gray-900' : 'text-gray-700'}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot className="sticky bottom-0">
            <tr className="font-semibold">
              <td colSpan={columnas.length - 1}>Total</td>
              <td className="num">{total}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
