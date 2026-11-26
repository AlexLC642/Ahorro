import { useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarClock, ChevronRight, HandCoins, Plus, Search } from 'lucide-react'
import { db, type Caja } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaMedia, hoyISO, normalizar, q, sumar } from '../lib/formato'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { cuandoPagar, estadoPrestamo, nombreCaja, ordinal, reunionParaPagar, type EstadoPrestamo } from '../lib/prestamos'
import Exportar from '../components/Exportar'
import { useCaja } from '../lib/caja'
import { Boton, Encabezado, Entrada, Insignia, Modal, Resumen, Segmentado, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { FormPrestamo, numeroPrestamo } from '../components/Prestamo'
import { ThOrden, useOrden } from '../components/Orden'
import type { Persona, Prestamo } from '../db'

type Filtro = 'activos' | 'atrasados' | 'pagados' | 'todos'
type FiltroCaja = 'todas' | Caja

interface Fila {
  p: Prestamo
  est: EstadoPrestamo
  persona?: Persona
  numero: number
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
  if (p.estado !== 'activo') return <span className="text-gray-300">—</span>
  return (
    <span className="whitespace-nowrap">
      <span className={`font-medium ${est.atrasado ? 'text-red-600' : est.diasParaPagar <= 7 ? 'text-emerald-700' : 'text-gray-900'}`}>{fechaMedia(est.proximaReunion)}</span>
      <span className="block text-xs text-gray-400">{cuandoPagar(est.diasParaPagar)}</span>
    </span>
  )
}

export default function Prestamos() {
  const { esAdmin, setPidePin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [filtro, setFiltro] = useState<Filtro>('activos')
  const [caja, setCaja] = useState<FiltroCaja>('todas')
  const [buscar, setBuscar] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const libro = useCaja()

  const d = useLiveQuery(async () => {
    const [prestamos, pagos, personas] = await Promise.all([db.prestamos.toArray(), db.pagos.toArray(), db.personas.toArray()])
    return { prestamos, pagos, personas: new Map(personas.map((p) => [p.libreta, p])) }
  })

  const todas: Fila[] = d ? d.prestamos.map((p) => ({ p, est: estadoPrestamo(p, d.pagos), persona: d.personas.get(p.libreta), numero: numeroPrestamo(p, d.prestamos) })) : []

  const hoy = hoyISO()
  const proximaReunion = reunionParaPagar(hoy)
  const activos = todas.filter((f) => f.p.estado === 'activo')
  const atrasados = activos.filter((f) => f.est.atrasado)
  const pagan = activos.filter((f) => !f.est.atrasado && f.est.proximaReunion <= proximaReunion).sort((a, b) => a.p.libreta - b.p.libreta)

  const t = normalizar(buscar)
  const visibles = todas
    .filter((f) => caja === 'todas' || f.p.caja === caja)
    .filter((f) => {
      if (filtro === 'activos') return f.p.estado === 'activo'
      if (filtro === 'atrasados') return f.p.estado === 'activo' && (f.est.atrasado || f.est.plazoVencido)
      if (filtro === 'pagados') return f.p.estado !== 'activo'
      return true
    })
    .filter((f) => !t || String(f.p.libreta) === t || normalizar(f.persona?.nombre ?? '').includes(t))

  const orden = useOrden(
    visibles,
    {
      pago: (f) => (f.p.estado === 'activo' ? f.est.proximaReunion : null),
      libreta: (f) => f.p.libreta,
      nombre: (f) => f.persona?.nombre ?? '',
      caja: (f) => f.p.caja,
      monto: (f) => f.p.monto,
      debe: (f) => f.est.saldo,
      fecha: (f) => f.p.fecha,
    },
    'pago',
  )

  useCargando(!d)
  if (!d) return <EsqueletoPagina />

  const nuevoPrestamo = () => (esAdmin ? setNuevo(true) : setPidePin(true))
  const estadoTexto = ({ p, est }: Fila) =>
    p.estado === 'activo' ? (est.atrasado ? 'Atrasado' : est.plazoVencido ? 'Plazo vencido' : 'Al día') : p.estado === 'pagado' ? 'Pagado' : 'Reestructurado'
  const nombreFiltro = `${{ activos: 'activos', atrasados: 'atrasados', pagados: 'pagados / cerrados', todos: 'todos' }[filtro]}${caja !== 'todas' ? ` · ${nombreCaja(caja)}` : ''}`

  const pdf = () =>
    descargarPDF(
      {
        archivo: `prestamos-${filtro}-${hoy}.pdf`,
        titulo: 'Préstamos',
        subtitulo: `Lista: ${nombreFiltro} · al ${fechaCorta(hoy)} · ordenado por ${orden.campo === 'pago' ? 'próximo pago' : orden.campo}`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Préstamos en la lista', valor: String(orden.filas.length) },
          { etiqueta: 'Monto prestado', valor: q(sumar(orden.filas, (f) => f.p.monto)) },
          { etiqueta: 'Por cobrar (saldo)', valor: q(sumar(orden.filas, (f) => f.est.saldo)), destacado: true },
          { etiqueta: 'Intereses cobrados', valor: q(sumar(orden.filas, (f) => f.est.totalIntereses)) },
          { etiqueta: 'Atrasados', valor: String(orden.filas.filter((f) => f.p.estado === 'activo' && f.est.atrasado).length) },
        ],
        bloques: [
          {
            columnas: [
              { t: 'No', tipo: 'n', ancho: 10 },
              { t: 'Nombre' },
              { t: 'Caja' },
              { t: 'Fecha', ancho: 20 },
              { t: 'Monto', tipo: 'q' },
              { t: 'Interés', tipo: 'n', ancho: 14 },
              { t: 'Plazo', tipo: 'n', ancho: 14 },
              { t: 'Intereses pagados', tipo: 'q' },
              { t: 'Abonado', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
              { t: 'Próximo pago', ancho: 22 },
              { t: 'Estado' },
            ],
            filas: orden.filas.map((f) => [
              f.p.libreta,
              f.persona?.nombre ?? '',
              `${nombreCaja(f.p.caja)} (${ordinal(f.numero)})`,
              fechaCorta(f.p.fecha),
              f.p.monto,
              `${f.p.tasaMensual}%`,
              `${f.p.plazoMeses} m`,
              f.est.totalIntereses,
              f.est.totalAbonado,
              f.est.saldo,
              f.p.estado === 'activo' ? fechaCorta(f.est.proximaReunion) : '',
              estadoTexto(f),
            ]),
            pie: ['', 'TOTAL', '', '', sumar(orden.filas, (f) => f.p.monto), '', '', sumar(orden.filas, (f) => f.est.totalIntereses), sumar(orden.filas, (f) => f.est.totalAbonado), sumar(orden.filas, (f) => f.est.saldo), '', ''],
            vacio: 'No hay préstamos en esta lista',
          },
        ],
        firmas: true,
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`prestamos-${filtro}-${hoy}.xlsx`, [
      {
        nombre: 'Préstamos',
        filas: orden.filas.map((f) => ({
          No: f.p.libreta,
          Nombre: f.persona?.nombre ?? '',
          Caja: nombreCaja(f.p.caja),
          Número: ordinal(f.numero),
          Fecha: fechaCorta(f.p.fecha),
          Monto: f.p.monto,
          'Interés %': f.p.tasaMensual,
          'Plazo (meses)': f.p.plazoMeses,
          'Intereses pagados': f.est.totalIntereses,
          Abonado: f.est.totalAbonado,
          Debe: f.est.saldo,
          'Próximo pago': f.p.estado === 'activo' ? fechaCorta(f.est.proximaReunion) : '',
          Vence: fechaCorta(f.est.vencimiento),
          Estado: estadoTexto(f),
        })),
      },
    ])

  return (
    <div className="space-y-5">
      <Encabezado titulo="Préstamos" descripcion="Caja Chica y Caja Grande · cada préstamo paga interés una vez al mes">
        <Exportar pdf={pdf} excel={excel} />
        <Boton icono={Plus} onClick={nuevoPrestamo}>
          Nuevo préstamo
        </Boton>
      </Encabezado>

      <Resumen
        items={[
          { etiqueta: 'Préstamos activos', valor: activos.length },
          { etiqueta: 'Por cobrar', valor: q(sumar(activos, (f) => f.est.saldo)), color: activos.length ? 'text-amber-700' : 'text-gray-300' },
          { etiqueta: 'Disponible en caja', valor: libro ? q(libro.disponible) : '…', color: libro && libro.disponible < 0 ? 'text-red-600' : 'text-emerald-700' },
          { etiqueta: 'Atrasados', valor: atrasados.length, color: atrasados.length ? 'text-red-600' : 'text-gray-300' },
        ]}
      />

      {/* Quién paga en la próxima reunión */}
      {(pagan.length > 0 || atrasados.length > 0) && (
        <Tarjeta titulo={`Pagan interés en la reunión del ${fechaMedia(proximaReunion)}`} icono={CalendarClock} accion={<span className="text-sm text-gray-500 tabular-nums">{q(sumar(pagan, (f) => f.est.interesMes))}</span>}>
          {atrasados.length > 0 && (
            <button onClick={() => setFiltro('atrasados')} className="mb-3 flex w-full items-center gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-left text-sm text-red-800 hover:bg-red-100 cursor-pointer">
              <AlertTriangle className="size-4 shrink-0" />
              <span className="flex-1">
                {atrasados.length} {atrasados.length === 1 ? 'préstamo tiene' : 'préstamos tienen'} el interés atrasado (se cobra doble)
              </span>
              <ChevronRight className="size-4" />
            </button>
          )}
          {pagan.length === 0 ? (
            <p className="text-sm text-gray-400">Nadie más tiene pago de interés en esa reunión.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {pagan.map((f) => (
                <button
                  key={f.p.id}
                  onClick={() => navegar(`/libreta/${f.p.libreta}`)}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white py-1.5 pl-1.5 pr-3 text-sm hover:bg-gray-50 cursor-pointer"
                >
                  <span className="grid size-7 place-items-center rounded-md bg-gray-100 text-xs font-semibold tabular-nums text-gray-700">{f.p.libreta}</span>
                  <span className="text-gray-900">{f.persona?.nombre ?? '¿?'}</span>
                  <span className="tabular-nums text-gray-500">{q(f.est.interesMes)}</span>
                </button>
              ))}
            </div>
          )}
        </Tarjeta>
      )}

      <Tarjeta>
        <div className="flex flex-wrap items-center gap-2 mb-4">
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
          <Segmentado
            valor={caja}
            onCambio={setCaja}
            opciones={[
              { v: 'todas', t: 'Las dos cajas' },
              { v: 'chica', t: 'Chica' },
              { v: 'grande', t: 'Grande' },
            ]}
          />
          <div className="relative ml-auto w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
            <Entrada value={buscar} onChange={(e) => setBuscar(e.target.value.slice(0, 60))} placeholder="Buscar" className="!h-10 pl-9 text-sm" />
          </div>
        </div>

        {orden.filas.length === 0 ? (
          <div className="py-12 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-gray-100">
              <HandCoins className="size-6 text-gray-400" />
            </div>
            <p className="mt-3 font-medium text-gray-900">{todas.length === 0 ? 'Todavía no hay préstamos' : 'No hay préstamos en esta lista'}</p>
            <p className="mt-1 text-sm text-gray-500">
              {todas.length === 0 ? 'Cuando alguien pida un préstamo, aparecerá aquí con su fecha de pago.' : 'Pruebe con otro filtro o búsqueda.'}
            </p>
            {todas.length === 0 && (
              <Boton icono={Plus} className="mt-4" onClick={nuevoPrestamo}>
                Nuevo préstamo
              </Boton>
            )}
          </div>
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
                    <ThOrden orden={orden} campo="caja">
                      Caja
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
                    <th className="pr-5">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {orden.filas.map(({ p, est, persona, numero }) => (
                    <tr key={p.id} onClick={() => navegar(`/libreta/${p.libreta}`)} className="cursor-pointer">
                      <td className="pl-5 font-medium tabular-nums text-gray-500">{p.libreta}</td>
                      <td className="font-medium text-gray-900">{persona?.nombre ?? '¿?'}</td>
                      <td className="text-gray-600">
                        {nombreCaja(p.caja)} <span className="text-xs text-gray-400">· {ordinal(numero).toLowerCase()}</span>
                      </td>
                      <td className="num text-gray-600">{q(p.monto)}</td>
                      <td className="num font-medium text-gray-900">{q(est.saldo)}</td>
                      <td>
                        <ProximoPago p={p} est={est} />
                      </td>
                      <td className="pr-5">
                        <Estado p={p} est={est} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Celular: tarjetas */}
            <ul className="md:hidden -mx-1 divide-y divide-gray-100">
              {orden.filas.map(({ p, est, persona, numero }) => (
                <li key={p.id}>
                  <button onClick={() => navegar(`/libreta/${p.libreta}`)} className="flex w-full items-center gap-3 px-1 py-3 text-left cursor-pointer">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-gray-100 text-sm font-semibold tabular-nums text-gray-700">{p.libreta}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-gray-900">{persona?.nombre ?? '¿?'}</span>
                      <span className="block text-xs text-gray-500">
                        {nombreCaja(p.caja)} · {ordinal(numero).toLowerCase()} · debe {q(est.saldo)}
                      </span>
                    </span>
                    <span className="text-right text-sm">
                      <ProximoPago p={p} est={est} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Tarjeta>

      <Modal abierto={nuevo} onCerrar={() => setNuevo(false)} titulo="Nuevo préstamo">
        {nuevo && (
          <FormPrestamo
            onListo={() => {
              setNuevo(false)
              mostrar('Préstamo guardado')
            }}
          />
        )}
      </Modal>
      <Toast mensaje={toast} />
    </div>
  )
}
