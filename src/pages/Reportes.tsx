import { useMemo, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, NOMBRE_HISTORIAL, type Ajustes, type TipoHistorial } from '../db'
import { useAjustes } from '../lib/contexto'
import { fechaCorta, fechaLarga, hoyISO, normalizar, q, redondear, sumar } from '../lib/formato'
import { sesionSugerida } from '../lib/sesiones'
import { exportarExcel } from '../lib/respaldo'
import { calcularCierre } from '../lib/cierre'
import { descargarPDF } from '../lib/pdf'
import { cargarDatos, listadoSemana, periodoActual, periodosDelCiclo, resumenPeriodo, type Datos } from '../lib/reportes'
import { Aparecer, Boton, Dato, Encabezado, Entrada, Segmentado, Selector, Tarjeta, Vacio, EsqueletoPagina } from '../components/ui'
import Exportar from '../components/Exportar'
import { ThOrden, useOrden } from '../components/Orden'
import VistaCaja from '../components/VistaCaja'
import { useSearchParams } from 'react-router-dom'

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
  // La pestaña va en la dirección (?vista=caja) para poder llegar directo desde otras pantallas
  const [params, setParams] = useSearchParams()
  const vista: Vista = VISTAS.some(([v]) => v === params.get('vista')) ? (params.get('vista') as Vista) : 'caja'
  const setVista = (v: Vista) => setParams({ vista: v }, { replace: true })
  const d = useLiveQuery(cargarDatos)
  useCargando(!d)
  if (!d) return <EsqueletoPagina />

  return (
    <div className="space-y-4">
      <Encabezado titulo="Reportes" descripcion="Caja, listados, meses, cierre e historial · todo se descarga en PDF o Excel" />
      <Segmentado className="no-imprimir" valor={vista} onCambio={setVista} opciones={VISTAS.map(([v, t]) => ({ v, t }))} />
      <Aparecer key={vista} className="space-y-4">
        {vista === 'caja' && <VistaCaja d={d} ajustes={ajustes} />}
        {vista === 'semana' && <VistaSemana d={d} ajustes={ajustes} />}
        {vista === 'mes' && <VistaPeriodo d={d} ajustes={ajustes} />}
        {vista === 'cierre' && <VistaCierre d={d} ajustes={ajustes} />}
        {vista === 'historial' && <VistaHistorial ajustes={ajustes} />}
      </Aparecer>
    </div>
  )
}

function Celda({ v, fuerte }: { v: number; fuerte?: boolean }) {
  return <td className={`num ${fuerte ? 'font-semibold' : ''}`}>{v ? q(v) : ''}</td>
}

// =====================================================================
// LISTADO DE LA SEMANA
// =====================================================================
function VistaSemana({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const activas = d.sesiones.filter((s) => s.estado !== 'cancelada')
  const [sesionId, setSesionId] = useState<number | undefined>(() => sesionSugerida(d.sesiones)?.id)
  const [soloAsistentes, setSoloAsistentes] = useState(false)
  const sesion = activas.find((s) => s.id === sesionId) ?? activas[0]
  const orden = useOrden(
    sesion ? listadoSemana(d, sesion).filter((f) => !soloAsistentes || f.vino || f.intereses || f.abono || f.multa) : [],
    { libreta: (f) => f.persona.libreta, nombre: (f) => f.persona.nombre, ahorro: (f) => f.ahorro, prestamos: (f) => f.prestamos, intereses: (f) => f.intereses, abono: (f) => f.abono, caja: (f) => f.cajaChica, rifa: (f) => f.rifa, multa: (f) => f.multa },
    'libreta',
  )
  if (!sesion) return <Vacio>No hay reuniones en el calendario.</Vacio>
  const filas = orden.filas
  const tot = (k: 'ahorro' | 'prestamos' | 'intereses' | 'abono' | 'cajaChica' | 'rifa' | 'multa') => sumar(filas, (f) => f[k])
  const recibido = redondear(tot('ahorro') + tot('intereses') + tot('abono') + tot('cajaChica') + tot('rifa') + tot('multa'))
  const llegaron = filas.filter((f) => f.vino).length

  const pdf = () =>
    descargarPDF(
      {
        archivo: `listado-${sesion.fecha}.pdf`,
        titulo: 'Listado de ahorradores',
        subtitulo: `Reunión del ${fechaLarga(sesion.fecha)}${sesion.nota ? ` · ${sesion.nota}` : ''}`,
        resumen: [
          { etiqueta: 'Llegaron', valor: `${llegaron} de ${filas.length}` },
          { etiqueta: 'Ahorro', valor: q(tot('ahorro')) },
          { etiqueta: 'Caja chica + rifa', valor: q(tot('cajaChica') + tot('rifa')) },
          { etiqueta: 'Total recibido', valor: q(recibido), destacado: true },
        ],
        bloques: [
          {
            columnas: [
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombres' },
              { t: 'Hora', ancho: 12 },
              { t: 'Ahorro', tipo: 'q' },
              { t: 'Préstamos', tipo: 'q' },
              { t: 'Intereses', tipo: 'q' },
              { t: 'Abono préstamo', tipo: 'q' },
              { t: 'Caja chica', tipo: 'q' },
              { t: 'Rifa', tipo: 'q' },
              { t: 'Multa', tipo: 'q' },
            ],
            filas: filas.map((f) => [f.persona.libreta, f.persona.nombre, f.vino ? f.hora || 'Sí' : '—', f.ahorro, f.prestamos, f.intereses, f.abono, f.cajaChica, f.rifa, f.multa]),
            pie: ['', `TOTAL (${llegaron} llegaron)`, '', tot('ahorro'), tot('prestamos'), tot('intereses'), tot('abono'), tot('cajaChica'), tot('rifa'), tot('multa')],
          },
        ],
        notas: [`Total recibido en la reunión: ${q(recibido)}. Total prestado: ${q(tot('prestamos'))}.`],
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
            Ahorro: f.ahorro || null,
            Prestamos: f.prestamos || null,
            Intereses: f.intereses || null,
            'Abono Prestamo': f.abono || null,
            'Caja Chica': f.cajaChica || null,
            Rifa: f.rifa || null,
            Multa: f.multa || null,
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Hora: null,
            Ahorro: tot('ahorro'),
            Prestamos: tot('prestamos'),
            Intereses: tot('intereses'),
            'Abono Prestamo': tot('abono'),
            'Caja Chica': tot('cajaChica'),
            Rifa: tot('rifa'),
            Multa: tot('multa'),
          },
        ],
      },
    ])

  return (
    <>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <Selector value={sesion.id} onChange={(e) => setSesionId(Number(e.target.value))} className="!w-auto">
          {activas.map((s, i) => (
            <option key={s.id} value={s.id}>
              {String(i + 1).padStart(2, '0')} · {fechaCorta(s.fecha)}
            </option>
          ))}
        </Selector>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloAsistentes} onChange={(e) => setSoloAsistentes(e.target.checked)} className="size-4 accent-emerald-700" />
          Solo los que llegaron
        </label>
        <div className="flex-1" />
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Tarjeta>
        <h3 className="font-bold text-lg mb-3">
          {ajustes.nombreGrupo} · {fechaLarga(sesion.fecha)}
        </h3>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="tabla">
            <thead>
              <tr>
                <ThOrden orden={orden} campo="libreta">No</ThOrden>
                <ThOrden orden={orden} campo="nombre">Nombres</ThOrden>
                <ThOrden orden={orden} campo="ahorro" num>Ahorro</ThOrden>
                <ThOrden orden={orden} campo="prestamos" num>Préstamos</ThOrden>
                <ThOrden orden={orden} campo="intereses" num>Intereses</ThOrden>
                <ThOrden orden={orden} campo="abono" num>Abono préstamo</ThOrden>
                <ThOrden orden={orden} campo="caja" num>Caja chica</ThOrden>
                <ThOrden orden={orden} campo="rifa" num>Rifa</ThOrden>
                <ThOrden orden={orden} campo="multa" num>Multa</ThOrden>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.persona.libreta} className={f.vino ? '' : 'text-gray-400'}>
                  <td className="text-center font-semibold">{f.persona.libreta}</td>
                  <td>{f.persona.nombre}</td>
                  <Celda v={f.ahorro} />
                  <Celda v={f.prestamos} />
                  <Celda v={f.intereses} />
                  <Celda v={f.abono} />
                  <Celda v={f.cajaChica} />
                  <Celda v={f.rifa} />
                  <Celda v={f.multa} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-emerald-50">
                <td></td>
                <td>TOTAL ({llegaron} llegaron)</td>
                <td className="num">{q(tot('ahorro'))}</td>
                <td className="num">{q(tot('prestamos'))}</td>
                <td className="num">{q(tot('intereses'))}</td>
                <td className="num">{q(tot('abono'))}</td>
                <td className="num">{q(tot('cajaChica'))}</td>
                <td className="num">{q(tot('rifa'))}</td>
                <td className="num">{q(tot('multa'))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 text-sm">
          Total recibido: <b>{q(recibido)}</b> · Total prestado: <b>{q(tot('prestamos'))}</b>
        </p>
      </Tarjeta>
    </>
  )
}

// =====================================================================
// POR MES / CICLO COMPLETO
// =====================================================================
function VistaPeriodo({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const navegar = useNavigate()
  const periodos = useMemo(() => periodosDelCiclo(ajustes), [ajustes])
  const [clave, setClave] = useState(() => periodoActual(periodos, hoyISO()).clave)
  const [buscar, setBuscar] = useState('')
  const periodo = periodos.find((p) => p.clave === clave) ?? periodos[0]
  const r = useMemo(() => resumenPeriodo(d, periodo), [d, periodo])
  const t = normalizar(buscar)
  const orden = useOrden(
    r.filas.filter((f) => !t || String(f.persona.libreta) === t || normalizar(f.persona.nombre).includes(t)),
    {
      libreta: (f) => f.persona.libreta,
      nombre: (f) => f.persona.nombre,
      asistencias: (f) => f.asistencias,
      ahorro: (f) => f.ahorro,
      acumulado: (f) => f.ahorroAcumulado,
      caja: (f) => f.cajaChica,
      multas: (f) => f.multasPagadas,
      pendientes: (f) => f.multasPendientes,
      intereses: (f) => f.intereses,
      abonos: (f) => f.abonos,
      prestado: (f) => f.prestado,
      debe: (f) => f.debe,
    },
    'libreta',
  )
  const filas = orden.filas
  const sumaF = (k: 'ahorro' | 'ahorroAcumulado' | 'cajaChica' | 'rifa' | 'multasPagadas' | 'multasPendientes' | 'intereses' | 'abonos' | 'prestado' | 'debe') =>
    sumar(r.filas, (f) => f[k])
  const esCiclo = periodo.clave === 'ciclo'
  const al = fechaCorta(periodo.hasta)

  const pdf = () =>
    descargarPDF(
      {
        archivo: `reporte-${periodo.clave}.pdf`,
        titulo: esCiclo ? 'Reporte del ciclo completo' : `Reporte del mes: ${periodo.nombre}`,
        subtitulo: `Del ${fechaCorta(periodo.desde)} al ${fechaCorta(periodo.hasta)} · ${r.reuniones.length} reuniones (${r.reuniones.map((s) => fechaCorta(s.fecha).slice(0, 5)).join(', ')})`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Ahorro del periodo', valor: q(r.totales.ahorro) },
          { etiqueta: 'Caja chica + rifa', valor: q(r.totales.cajaChica + r.totales.rifa) },
          { etiqueta: 'Multas cobradas', valor: q(r.totales.multasPagadas) },
          { etiqueta: 'Intereses (chica / grande)', valor: `${q(r.totales.interesesChica)} / ${q(r.totales.interesesGrande)}` },
          { etiqueta: 'Total recibido', valor: q(r.totales.recibido), destacado: true },
          { etiqueta: `Ahorro acumulado al ${al}`, valor: q(r.acumulado.ahorro), destacado: true },
          { etiqueta: `Caja chica + rifa acumulada`, valor: q(r.acumulado.cajaChica + r.acumulado.rifa) },
          { etiqueta: 'Multas acumuladas', valor: q(r.acumulado.multas) },
          { etiqueta: 'Intereses acumulados', valor: q(r.acumulado.interesesChica + r.acumulado.interesesGrande) },
          { etiqueta: `Préstamos por cobrar al ${al}`, valor: q(r.acumulado.porCobrar) },
        ],
        bloques: [
          {
            titulo: 'Detalle por ahorrador',
            columnas: [
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombres' },
              { t: 'Asist.', tipo: 'n', ancho: 12 },
              { t: 'Ahorro', tipo: 'q' },
              { t: `Acumulado al ${al}`, tipo: 'q' },
              { t: 'Caja chica', tipo: 'q' },
              { t: 'Rifa', tipo: 'q' },
              { t: 'Multas pagadas', tipo: 'q' },
              { t: 'Multas pend.', tipo: 'q' },
              { t: 'Intereses', tipo: 'q' },
              { t: 'Abonos', tipo: 'q' },
              { t: 'Prestado', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
            ],
            filas: filas.map((f) => [
              f.persona.libreta,
              f.persona.nombre + (f.persona.activo ? '' : ' (retirado)'),
              f.asistencias,
              f.ahorro,
              f.ahorroAcumulado,
              f.cajaChica,
              f.rifa,
              f.multasPagadas,
              f.multasPendientes,
              f.intereses,
              f.abonos,
              f.prestado,
              f.debe,
            ]),
            pie: [
              '',
              'TOTAL',
              sumar(r.filas, (f) => f.asistencias),
              sumaF('ahorro'),
              sumaF('ahorroAcumulado'),
              sumaF('cajaChica'),
              sumaF('rifa'),
              sumaF('multasPagadas'),
              sumaF('multasPendientes'),
              sumaF('intereses'),
              sumaF('abonos'),
              sumaF('prestado'),
              sumaF('debe'),
            ],
          },
          {
            titulo: 'Préstamos entregados',
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre' },
              { t: 'Caja' },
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
              { t: 'Caja' },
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
          { Concepto: 'Caja chica del periodo', Monto: r.totales.cajaChica },
          { Concepto: 'Rifa del periodo', Monto: r.totales.rifa },
          { Concepto: 'Multas cobradas', Monto: r.totales.multasPagadas },
          { Concepto: 'Intereses caja chica', Monto: r.totales.interesesChica },
          { Concepto: 'Intereses caja grande', Monto: r.totales.interesesGrande },
          { Concepto: 'Abonos a préstamos', Monto: r.totales.abonos },
          { Concepto: 'TOTAL RECIBIDO', Monto: r.totales.recibido },
          { Concepto: 'Préstamos entregados', Monto: r.totales.prestado },
          { Concepto: `Ahorro acumulado al ${al}`, Monto: r.acumulado.ahorro },
          { Concepto: 'Caja chica acumulada', Monto: r.acumulado.cajaChica },
          { Concepto: 'Rifa acumulada', Monto: r.acumulado.rifa },
          { Concepto: 'Multas acumuladas', Monto: r.acumulado.multas },
          { Concepto: 'Intereses caja chica acumulados', Monto: r.acumulado.interesesChica },
          { Concepto: 'Intereses caja grande acumulados', Monto: r.acumulado.interesesGrande },
          { Concepto: `Préstamos por cobrar al ${al}`, Monto: r.acumulado.porCobrar },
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
          'Caja chica': f.cajaChica,
          Rifa: f.rifa,
          'Multas pagadas': f.multasPagadas,
          'Multas pendientes': f.multasPendientes,
          Intereses: f.intereses,
          Abonos: f.abonos,
          Prestado: f.prestado,
          Debe: f.debe,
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

  return (
    <>
      <div className="no-imprimir flex flex-wrap items-center gap-3">
        <Selector value={clave} onChange={(e) => setClave(e.target.value)} className="!w-auto">
          {periodos.map((p) => (
            <option key={p.clave} value={p.clave}>
              {p.nombre}
            </option>
          ))}
        </Selector>
        <div className="flex-1" />
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Tarjeta titulo={`${esCiclo ? 'Ciclo completo' : periodo.nombre} · lo que entró`}>
        <p className="text-sm text-gray-500 -mt-2 mb-3">
          Del {fechaCorta(periodo.desde)} al {fechaCorta(periodo.hasta)} · {r.reuniones.length} reuniones
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <Dato etiqueta="Ahorro" valor={q(r.totales.ahorro)} fuerte />
          <Dato etiqueta="Caja chica" valor={q(r.totales.cajaChica)} />
          <Dato etiqueta="Rifa" valor={q(r.totales.rifa)} />
          <Dato etiqueta="Multas cobradas" valor={q(r.totales.multasPagadas)} />
          <Dato etiqueta="Abonos a préstamos" valor={q(r.totales.abonos)} />
          <Dato etiqueta="Intereses caja chica" valor={q(r.totales.interesesChica)} />
          <Dato etiqueta="Intereses caja grande" valor={q(r.totales.interesesGrande)} />
          <Dato etiqueta="Préstamos entregados" valor={q(r.totales.prestado)} color="text-amber-700" />
          <Dato etiqueta="Multas pendientes" valor={q(r.totales.multasPendientes)} color="text-red-700" />
          <Dato etiqueta="Total recibido" valor={q(r.totales.recibido)} fuerte color="text-emerald-700" />
        </div>
      </Tarjeta>

      <Tarjeta titulo={`Acumulado al ${al}`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Dato etiqueta="Ahorro acumulado" valor={q(r.acumulado.ahorro)} fuerte color="text-emerald-700" />
          <Dato etiqueta="Caja chica + rifa" valor={q(r.acumulado.cajaChica + r.acumulado.rifa)} fuerte />
          <Dato etiqueta="Multas" valor={q(r.acumulado.multas)} fuerte />
          <Dato etiqueta="Intereses (chica + grande)" valor={q(r.acumulado.interesesChica + r.acumulado.interesesGrande)} fuerte />
          <Dato etiqueta="Préstamos por cobrar" valor={q(r.acumulado.porCobrar)} color="text-amber-700" />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Detalle por ahorrador" accion={<Entrada value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar…" className="!w-44 !py-1.5" />}>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="tabla">
            <thead>
              <tr>
                <ThOrden orden={orden} campo="libreta">No</ThOrden>
                <ThOrden orden={orden} campo="nombre">Nombres</ThOrden>
                <ThOrden orden={orden} campo="asistencias" num>Asist.</ThOrden>
                <ThOrden orden={orden} campo="ahorro" num>Ahorro</ThOrden>
                <ThOrden orden={orden} campo="acumulado" num>Acumulado</ThOrden>
                <ThOrden orden={orden} campo="caja" num>Caja chica</ThOrden>
                <ThOrden orden={orden} campo="multas" num>Multas</ThOrden>
                <ThOrden orden={orden} campo="pendientes" num>Mult. pend.</ThOrden>
                <ThOrden orden={orden} campo="intereses" num>Intereses</ThOrden>
                <ThOrden orden={orden} campo="abonos" num>Abonos</ThOrden>
                <ThOrden orden={orden} campo="prestado" num>Prestado</ThOrden>
                <ThOrden orden={orden} campo="debe" num>Debe</ThOrden>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.persona.libreta} onClick={() => navegar(`/libreta/${f.persona.libreta}`)} className={`cursor-pointer ${f.persona.activo ? '' : 'text-gray-400'}`}>
                  <td className="text-center font-semibold">{f.persona.libreta}</td>
                  <td className="whitespace-nowrap">{f.persona.nombre}</td>
                  <td className="num">{f.asistencias || ''}</td>
                  <Celda v={f.ahorro} />
                  <Celda v={f.ahorroAcumulado} fuerte />
                  <Celda v={f.cajaChica} />
                  <Celda v={f.multasPagadas} />
                  <td className="num text-red-700">{f.multasPendientes ? q(f.multasPendientes) : ''}</td>
                  <Celda v={f.intereses} />
                  <Celda v={f.abonos} />
                  <Celda v={f.prestado} />
                  <td className="num text-amber-700">{f.debe ? q(f.debe) : ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-emerald-50">
                <td></td>
                <td>TOTAL</td>
                <td className="num">{sumar(r.filas, (f) => f.asistencias)}</td>
                <td className="num">{q(sumaF('ahorro'))}</td>
                <td className="num">{q(sumaF('ahorroAcumulado'))}</td>
                <td className="num">{q(sumaF('cajaChica'))}</td>
                <td className="num">{q(sumaF('multasPagadas'))}</td>
                <td className="num">{q(sumaF('multasPendientes'))}</td>
                <td className="num">{q(sumaF('intereses'))}</td>
                <td className="num">{q(sumaF('abonos'))}</td>
                <td className="num">{q(sumaF('prestado'))}</td>
                <td className="num">{q(sumaF('debe'))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Tarjeta>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Préstamos entregados">
          {r.detallePrestamos.length === 0 ? (
            <p className="text-sm text-gray-500">Ninguno en este periodo.</p>
          ) : (
            <table className="tabla">
              <tbody>
                {r.detallePrestamos.map((p, i) => (
                  <tr key={i}>
                    <td>{fechaCorta(p.fecha)}</td>
                    <td>
                      <b>{p.libreta}</b> {p.nombre}
                      <span className="block text-xs text-gray-500">
                        {p.caja} · {p.tasa}% · {p.plazo} meses {p.nota && `· ${p.nota}`}
                      </span>
                    </td>
                    <td className="num font-semibold">{q(p.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Tarjeta>
        <Tarjeta titulo="Multas">
          {r.detalleMultas.length === 0 ? (
            <p className="text-sm text-gray-500">Sin multas en este periodo.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              <table className="tabla">
                <tbody>
                  {r.detalleMultas.map((m, i) => (
                    <tr key={i}>
                      <td>{fechaCorta(m.fecha)}</td>
                      <td>
                        <b>{m.libreta}</b> {m.nombre}
                        <span className="block text-xs text-gray-500">
                          {m.descripcion} · {m.estado}
                        </span>
                      </td>
                      <td className="num">{q(m.monto)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </div>

      <Tarjeta titulo="Pagos de préstamos">
        {r.detallePagos.length === 0 ? (
          <p className="text-sm text-gray-500">Sin pagos en este periodo.</p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Ahorrador</th>
                  <th>Caja</th>
                  <th className="num">Interés</th>
                  <th className="num">Abono</th>
                  <th className="num">Queda debiendo</th>
                </tr>
              </thead>
              <tbody>
                {r.detallePagos.map((p, i) => (
                  <tr key={i}>
                    <td>{fechaCorta(p.fecha)}</td>
                    <td>
                      <b>{p.libreta}</b> {p.nombre} {p.nota && <span className="text-xs text-gray-500">({p.nota})</span>}
                    </td>
                    <td>{p.caja}</td>
                    <Celda v={p.interes} />
                    <Celda v={p.abono} />
                    <td className="num">{q(p.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </>
  )
}

// =====================================================================
// CIERRE Y REPARTO
// =====================================================================
function VistaCierre({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const r = calcularCierre(d, ajustes)
  const orden = useOrden(
    r.filas.filter((f) => f.persona.activo || f.ahorro > 0),
    {
      libreta: (f) => f.persona.libreta,
      nombre: (f) => f.persona.nombre,
      ahorro: (f) => f.ahorro,
      reparto: (f) => f.parteReparto,
      grande: (f) => f.interesesGrande,
      debe: (f) => f.debePrestamos,
      multas: (f) => f.multasPendientes,
      total: (f) => f.totalEntregar,
    },
    'libreta',
  )
  const filas = orden.filas
  const cambiar = (k: keyof Ajustes['reparto'], v: boolean) => db.ajustes.put({ ...ajustes, reparto: { ...ajustes.reparto, [k]: v } })
  const s = (k: 'ahorro' | 'parteReparto' | 'interesesGrande' | 'debePrestamos' | 'multasPendientes' | 'totalEntregar') => sumar(filas, (f) => f[k])
  const multasPagadas = (l: number) =>
    sumar(
      d.multas.filter((m) => m.libreta === l && m.pagada),
      (m) => m.monto,
    )

  const pdf = () =>
    descargarPDF(
      {
        archivo: `cierre-${ajustes.fechaCierre}.pdf`,
        titulo: `Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)}`,
        subtitulo: `Ciclo del ${fechaCorta(ajustes.fechaInicio)} al ${fechaCorta(ajustes.fechaCierre)} · calculado el ${fechaCorta(hoyISO())}`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Intereses caja chica', valor: q(r.fondo.intereses) },
          ...(ajustes.reparto.incluirCuotasCaja ? [{ etiqueta: 'Caja chica (Q4 semanal)', valor: q(r.fondo.cuotas) }] : []),
          ...(ajustes.reparto.incluirRifa ? [{ etiqueta: 'Rifa', valor: q(r.fondo.rifa) }] : []),
          ...(ajustes.reparto.incluirMultas ? [{ etiqueta: 'Multas cobradas', valor: q(r.fondo.multas) }] : []),
          { etiqueta: 'Total a repartir', valor: q(r.fondo.total), destacado: true },
          { etiqueta: 'Entre', valor: `${r.elegibles} integrantes` },
          { etiqueta: 'Le toca a cada uno', valor: q(r.parte), destacado: true },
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
              { t: '+ Intereses c. grande', tipo: 'q' },
              { t: '- Debe préstamos', tipo: 'q' },
              { t: '- Multas pend.', tipo: 'q' },
              { t: 'TOTAL A ENTREGAR', tipo: 'q' },
              { t: 'Multas canceladas', tipo: 'q' },
              { t: 'Firma de recibido', ancho: 38 },
            ],
            filas: filas.map((f) => [
              f.persona.libreta,
              f.persona.nombre + (f.persona.activo ? '' : ' (retirado)'),
              f.ahorro,
              f.parteReparto,
              f.interesesGrande,
              f.debePrestamos,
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
              s('interesesGrande'),
              s('debePrestamos'),
              s('multasPendientes'),
              s('totalEntregar'),
              sumar(filas, (f) => multasPagadas(f.persona.libreta)),
              '',
            ],
          },
        ],
        notas: [
          'Reglas: los intereses de caja chica se reparten en partes iguales entre los integrantes; los intereses de caja grande se devuelven a quien los pagó; quien se retira a medio año recibe solo lo ahorrado; a lo que se entrega se le descuenta lo que se deba.',
          r.sobrante > 0 ? `Sobran ${q(r.sobrante)} por redondeo de centavos (quedan en caja).` : '',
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
            'Reparto caja chica': f.parteReparto,
            'Intereses caja grande (propios)': f.interesesGrande,
            'Debe préstamos': -f.debePrestamos,
            'Multas pendientes': -f.multasPendientes,
            'TOTAL A ENTREGAR': f.totalEntregar,
            'Multas canceladas': multasPagadas(f.persona.libreta),
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Estado: null,
            'Total ahorrado': s('ahorro'),
            'Reparto caja chica': s('parteReparto'),
            'Intereses caja grande (propios)': s('interesesGrande'),
            'Debe préstamos': -s('debePrestamos'),
            'Multas pendientes': -s('multasPendientes'),
            'TOTAL A ENTREGAR': s('totalEntregar'),
            'Multas canceladas': sumar(filas, (f) => multasPagadas(f.persona.libreta)),
          },
        ],
      },
      {
        nombre: 'Fondo de reparto',
        filas: [
          { Concepto: 'Intereses caja chica', Monto: r.fondo.intereses },
          { Concepto: 'Cuotas de caja chica', Monto: r.fondo.cuotas },
          { Concepto: 'Rifa', Monto: r.fondo.rifa },
          { Concepto: 'Multas', Monto: r.fondo.multas },
          { Concepto: 'TOTAL A REPARTIR', Monto: r.fondo.total },
          { Concepto: 'Integrantes', Monto: r.elegibles },
          { Concepto: 'A cada uno', Monto: r.parte },
          { Concepto: 'Sobrante por redondeo', Monto: r.sobrante },
        ],
      },
    ])

  return (
    <>
      <Tarjeta titulo={`Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)}`}>
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <h4 className="font-semibold mb-2">Lo que se reparte entre todos</h4>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-gray-600">Intereses de caja chica</dt>
              <dd className="num">{q(r.fondo.intereses)}</dd>
              {ajustes.reparto.incluirCuotasCaja && (
                <>
                  <dt className="text-gray-600">Caja chica (Q{ajustes.cuotaCajaChica} semanal)</dt>
                  <dd className="num">{q(r.fondo.cuotas)}</dd>
                </>
              )}
              {ajustes.reparto.incluirRifa && (
                <>
                  <dt className="text-gray-600">Rifa (Q{ajustes.cuotaRifa} semanal)</dt>
                  <dd className="num">{q(r.fondo.rifa)}</dd>
                </>
              )}
              {ajustes.reparto.incluirMultas && (
                <>
                  <dt className="text-gray-600">Multas cobradas</dt>
                  <dd className="num">{q(r.fondo.multas)}</dd>
                </>
              )}
              <dt className="font-bold border-t pt-1">Total a repartir</dt>
              <dd className="num font-bold border-t pt-1">{q(r.fondo.total)}</dd>
              <dt className="text-gray-600">Entre</dt>
              <dd className="num">{r.elegibles} integrantes</dd>
              <dt className="font-bold text-emerald-700">Le toca a cada uno</dt>
              <dd className="num font-bold text-emerald-700 text-lg">{q(r.parte)}</dd>
            </dl>
            {r.sobrante > 0 && <p className="text-xs text-gray-500 mt-1">Sobran {q(r.sobrante)} por redondeo (quedan en caja).</p>}
          </div>
          <div className="no-imprimir space-y-2 text-sm">
            <h4 className="font-semibold">¿Qué entra al reparto?</h4>
            <p className="text-gray-600">Los intereses de caja chica siempre se reparten. Los de caja grande se le devuelven a quien los pagó.</p>
            {(
              [
                ['incluirCuotasCaja', `Repartir la caja chica (${q(ajustes.cuotaCajaChica)} semanal)`],
                ['incluirRifa', `Repartir la rifa (${q(ajustes.cuotaRifa)} semanal)`],
                ['incluirMultas', 'Repartir las multas cobradas'],
                ['soloConPrestamoChica', 'Solo reciben quienes hicieron préstamo en caja chica (regla 7 de la libreta)'],
              ] as [keyof Ajustes['reparto'], string][]
            ).map(([k, t]) => (
              <label key={k} className="flex items-start gap-2">
                <input type="checkbox" checked={ajustes.reparto[k]} onChange={(e) => cambiar(k, e.target.checked)} className="size-4 mt-0.5 accent-emerald-700" />
                {t}
              </label>
            ))}
          </div>
        </div>
      </Tarjeta>

      <div className="no-imprimir flex justify-end gap-2">
        <Exportar pdf={pdf} excel={excel} />
      </div>

      <Tarjeta>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="tabla">
            <thead>
              <tr>
                <ThOrden orden={orden} campo="libreta">No</ThOrden>
                <ThOrden orden={orden} campo="nombre">Nombres</ThOrden>
                <ThOrden orden={orden} campo="ahorro" num>Ahorrado</ThOrden>
                <ThOrden orden={orden} campo="reparto" num>+ Reparto</ThOrden>
                <ThOrden orden={orden} campo="grande" num>+ Intereses c. grande</ThOrden>
                <ThOrden orden={orden} campo="debe" num>− Debe préstamos</ThOrden>
                <ThOrden orden={orden} campo="multas" num>− Multas pend.</ThOrden>
                <ThOrden orden={orden} campo="total" num>Total a entregar</ThOrden>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.persona.libreta} className={f.persona.activo ? '' : 'text-gray-400'}>
                  <td className="text-center font-semibold">{f.persona.libreta}</td>
                  <td>
                    {f.persona.nombre}
                    {!f.persona.activo && <span className="text-xs"> (retirado: solo su ahorro)</span>}
                  </td>
                  <Celda v={f.ahorro} />
                  <Celda v={f.parteReparto} />
                  <Celda v={f.interesesGrande} />
                  <td className="num text-red-700">{f.debePrestamos ? `− ${q(f.debePrestamos)}` : ''}</td>
                  <td className="num text-red-700">{f.multasPendientes ? `− ${q(f.multasPendientes)}` : ''}</td>
                  <td className={`num font-bold ${f.totalEntregar < 0 ? 'text-red-700' : 'text-emerald-800'}`}>{q(f.totalEntregar)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-emerald-50">
                <td></td>
                <td>TOTAL</td>
                <td className="num">{q(s('ahorro'))}</td>
                <td className="num">{q(s('parteReparto'))}</td>
                <td className="num">{q(s('interesesGrande'))}</td>
                <td className="num">{q(s('debePrestamos'))}</td>
                <td className="num">{q(s('multasPendientes'))}</td>
                <td className="num">{q(s('totalEntregar'))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Tarjeta>
    </>
  )
}

// =====================================================================
// HISTORIAL (bitácora de todo lo que se hizo)
// =====================================================================
function VistaHistorial({ ajustes }: { ajustes: Ajustes }) {
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<TipoHistorial | ''>('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [limite, setLimite] = useState(200)
  const todos = useLiveQuery(() => db.historial.orderBy('id').reverse().toArray(), [], [])

  const t = normalizar(texto)
  const filtrados = todos.filter(
    (h) =>
      (!tipo || h.tipo === tipo) &&
      (!desde || h.fecha >= desde) &&
      (!hasta || h.fecha <= hasta) &&
      (!t || String(h.libreta ?? '') === t || normalizar(h.descripcion).includes(t)),
  )
  const hora = (m: string) => new Date(m).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })
  const titulo = [
    tipo && NOMBRE_HISTORIAL[tipo],
    texto && `“${texto}”`,
    desde && `desde ${fechaCorta(desde)}`,
    hasta && `hasta ${fechaCorta(hasta)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  const pdf = () =>
    descargarPDF(
      {
        archivo: `historial-${hoyISO()}.pdf`,
        titulo: 'Historial de movimientos',
        subtitulo: `${filtrados.length} registros${titulo ? ` · ${titulo}` : ''}`,
        bloques: [
          {
            columnas: [
              { t: 'Fecha', ancho: 18 },
              { t: 'Hora', ancho: 19 },
              { t: 'Tipo', ancho: 24 },
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Descripción' },
              { t: 'Monto', tipo: 'q', ancho: 22 },
            ],
            filas: filtrados.map((h) => [fechaCorta(h.fecha), hora(h.momento), NOMBRE_HISTORIAL[h.tipo] + (h.admin ? '' : ' *'), h.libreta ?? '', h.descripcion, h.monto ?? '']),
          },
        ],
        notas: ['* = hecho en modo cobro (sin administrador).'],
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`historial-${hoyISO()}.xlsx`, [
      {
        nombre: 'Historial',
        filas: filtrados.map((h) => ({
          Fecha: fechaCorta(h.fecha),
          Hora: hora(h.momento),
          Tipo: NOMBRE_HISTORIAL[h.tipo],
          Libreta: h.libreta ?? null,
          Descripción: h.descripcion,
          Monto: h.monto ?? null,
          Modo: h.admin ? 'Administrador' : 'Cobro',
        })),
      },
    ])

  return (
    <>
      <Tarjeta>
        <p className="text-sm text-gray-600 mb-3">
          Aquí queda anotado <b>todo lo que se hace</b> en la app: llegadas, correcciones, préstamos, pagos, multas, cambios de fecha, borrados y ajustes. No se
          puede editar.
        </p>
        <div className="grid sm:grid-cols-4 gap-3">
          <Entrada value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar nombre, libreta o texto…" />
          <Selector value={tipo} onChange={(e) => setTipo(e.target.value as TipoHistorial | '')}>
            <option value="">Todos los tipos</option>
            {(Object.keys(NOMBRE_HISTORIAL) as TipoHistorial[]).map((k) => (
              <option key={k} value={k}>
                {NOMBRE_HISTORIAL[k]}
              </option>
            ))}
          </Selector>
          <Entrada type="date" value={desde} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" />
          <Entrada type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} aria-label="Hasta" />
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span className="text-sm text-gray-500 flex-1">{filtrados.length} registros</span>
          <Exportar pdf={pdf} excel={excel} />
        </div>
      </Tarjeta>

      <Tarjeta>
        {filtrados.length === 0 ? (
          <Vacio>No hay registros con esos filtros.</Vacio>
        ) : (
          <ul className="divide-y">
            {filtrados.slice(0, limite).map((h) => (
              <li key={h.id} className="py-2.5 flex gap-3">
                <div className="w-20 shrink-0 text-xs text-gray-500 tabular-nums">
                  {fechaCorta(h.fecha)}
                  <br />
                  {hora(h.momento)}
                </div>
                <div className="flex-1 min-w-0">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold mr-2 ${
                      h.tipo === 'borrado' ? 'bg-red-100 text-red-800' : h.tipo === 'correccion' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {NOMBRE_HISTORIAL[h.tipo]}
                  </span>
                  {!h.admin && <span className="text-[11px] text-gray-400 mr-2">modo cobro</span>}
                  <span className="text-sm">{h.descripcion}</span>
                </div>
                {h.monto != null && <div className="text-sm font-semibold tabular-nums whitespace-nowrap">{q(h.monto)}</div>}
              </li>
            ))}
          </ul>
        )}
        {filtrados.length > limite && (
          <Boton variante="suave" className="w-full mt-3" onClick={() => setLimite(limite + 200)}>
            Ver más ({filtrados.length - limite} restantes)
          </Boton>
        )}
      </Tarjeta>
    </>
  )
}
