import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, type Caja } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, hoyISO, q, sumar } from '../lib/formato'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from '../components/Exportar'
import { Plus } from 'lucide-react'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Boton, Dato, Encabezado, Insignia, Modal, Selector, Tarjeta, Toast, Vacio } from '../components/ui'
import { FormPrestamo, numeroPrestamo } from '../components/Prestamo'

type Filtro = 'activos' | 'atrasados' | 'pagados' | 'todos'

export default function Prestamos() {
  const { esAdmin, setPidePin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [filtro, setFiltro] = useState<Filtro>('activos')
  const [caja, setCaja] = useState<Caja | ''>('')
  const [nuevo, setNuevo] = useState(false)

  const d = useLiveQuery(async () => {
    const [prestamos, pagos, personas] = await Promise.all([db.prestamos.toArray(), db.pagos.toArray(), db.personas.toArray()])
    return { prestamos, pagos, personas: new Map(personas.map((p) => [p.libreta, p])) }
  })
  if (!d) return null

  const filas = d.prestamos
    .map((p) => ({ p, est: estadoPrestamo(p, d.pagos) }))
    .filter(({ p }) => !caja || p.caja === caja)
    .filter(({ p, est }) => {
      if (filtro === 'activos') return p.estado === 'activo'
      if (filtro === 'atrasados') return p.estado === 'activo' && (est.atrasado || est.plazoVencido)
      if (filtro === 'pagados') return p.estado !== 'activo'
      return true
    })
    .sort((a, b) => a.est.proximoInteres.localeCompare(b.est.proximoInteres))

  const activos = d.prestamos.filter((p) => p.estado === 'activo').map((p) => ({ p, est: estadoPrestamo(p, d.pagos) }))
  const intereses = (c: Caja) =>
    sumar(
      d.pagos.filter((x) => d.prestamos.find((p) => p.id === x.prestamoId)?.caja === c),
      (x) => x.interes,
    )

  const nombreFiltro = `${filtro === 'pagados' ? 'pagados / cerrados' : filtro}${caja ? ` · ${nombreCaja(caja)}` : ''}`
  const estadoTexto = (p: (typeof filas)[number]['p'], est: (typeof filas)[number]['est']) =>
    p.estado === 'activo' ? (est.atrasado ? 'Interés atrasado' : est.plazoVencido ? 'Plazo vencido' : 'Al día') : p.estado === 'pagado' ? 'Pagado' : 'Reestructurado'

  const pdf = () =>
    descargarPDF(
      {
        archivo: `prestamos-${filtro}-${hoyISO()}.pdf`,
        titulo: 'Préstamos',
        subtitulo: `Lista: ${nombreFiltro} · al ${fechaCorta(hoyISO())}`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Préstamos en la lista', valor: String(filas.length) },
          { etiqueta: 'Monto prestado', valor: q(sumar(filas, (f) => f.p.monto)) },
          { etiqueta: 'Por cobrar (saldo)', valor: q(sumar(filas, (f) => f.est.saldo)), destacado: true },
          { etiqueta: 'Intereses cobrados', valor: q(sumar(filas, (f) => f.est.totalIntereses)) },
          { etiqueta: 'Atrasados', valor: String(filas.filter((f) => f.p.estado === 'activo' && f.est.atrasado).length) },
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
              { t: 'Plazo', tipo: 'n', ancho: 16 },
              { t: 'Intereses pagados', tipo: 'q' },
              { t: 'Abonado', tipo: 'q' },
              { t: 'Debe', tipo: 'q' },
              { t: 'Próx. interés', ancho: 20 },
              { t: 'Estado' },
            ],
            filas: filas.map(({ p, est }) => [
              p.libreta,
              d.personas.get(p.libreta)?.nombre ?? '',
              `${nombreCaja(p.caja)} (${ordinal(numeroPrestamo(p, d.prestamos))})`,
              fechaCorta(p.fecha),
              p.monto,
              `${p.tasaMensual}%`,
              `${p.plazoMeses} m`,
              est.totalIntereses,
              est.totalAbonado,
              est.saldo,
              p.estado === 'activo' ? fechaCorta(est.proximoInteres) : '',
              estadoTexto(p, est),
            ]),
            pie: [
              '',
              'TOTAL',
              '',
              '',
              sumar(filas, (f) => f.p.monto),
              '',
              '',
              sumar(filas, (f) => f.est.totalIntereses),
              sumar(filas, (f) => f.est.totalAbonado),
              sumar(filas, (f) => f.est.saldo),
              '',
              '',
            ],
            vacio: 'No hay préstamos en esta lista',
          },
        ],
        firmas: true,
      },
      ajustes,
    )

  const excel = () =>
    exportarExcel(`prestamos-${filtro}-${hoyISO()}.xlsx`, [
      {
        nombre: 'Préstamos',
        filas: filas.map(({ p, est }) => ({
          No: p.libreta,
          Nombre: d.personas.get(p.libreta)?.nombre ?? '',
          Caja: nombreCaja(p.caja),
          Número: ordinal(numeroPrestamo(p, d.prestamos)),
          Fecha: fechaCorta(p.fecha),
          Monto: p.monto,
          'Interés %': p.tasaMensual,
          'Plazo (meses)': p.plazoMeses,
          'Intereses pagados': est.totalIntereses,
          Abonado: est.totalAbonado,
          Debe: est.saldo,
          'Próximo interés': p.estado === 'activo' ? fechaCorta(est.proximoInteres) : '',
          Vence: fechaCorta(est.vencimiento),
          Estado: estadoTexto(p, est),
        })),
      },
    ])

  return (
    <div className="space-y-4">
      <Encabezado titulo="Préstamos" descripcion="Caja Chica y Caja Grande">
        <Exportar pdf={pdf} excel={excel} />
        {/* Siempre visible: si no es administrador, primero pide el PIN o la huella */}
        <Boton icono={Plus} onClick={() => (esAdmin ? setNuevo(true) : setPidePin(true))}>
          Nuevo préstamo
        </Boton>
      </Encabezado>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Dato etiqueta="Préstamos activos" valor={activos.length} fuerte />
        <Dato etiqueta="Por cobrar (saldo)" valor={q(sumar(activos, (x) => x.est.saldo))} fuerte color="text-amber-700" />
        <Dato etiqueta="Intereses cobrados · Caja Chica" valor={q(intereses('chica'))} />
        <Dato etiqueta="Intereses cobrados · Caja Grande" valor={q(intereses('grande'))} />
      </div>

      <Tarjeta>
        <div className="flex flex-wrap gap-2 mb-3">
          {(['activos', 'atrasados', 'pagados', 'todos'] as Filtro[]).map((f) => (
            <button
              key={f}
              onClick={() => setFiltro(f)}
              className={`h-9 rounded-lg px-3.5 text-sm font-medium capitalize cursor-pointer transition-colors ${
                filtro === f ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {f === 'pagados' ? 'Pagados / cerrados' : f}
            </button>
          ))}
          <Selector value={caja} onChange={(e) => setCaja(e.target.value as Caja | '')} className="!w-auto !py-1.5 text-sm ml-auto">
            <option value="">Las dos cajas</option>
            <option value="chica">Caja Chica</option>
            <option value="grande">Caja Grande</option>
          </Selector>
        </div>

        {filas.length === 0 ? (
          <Vacio>No hay préstamos en esta lista.</Vacio>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="tabla">
              <thead>
                <tr>
                  <th className="text-center">Libreta</th>
                  <th>Nombre</th>
                  <th>Caja</th>
                  <th>Fecha</th>
                  <th className="num">Monto</th>
                  <th className="num">Debe</th>
                  <th>Próx. interés</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filas.map(({ p, est }) => (
                  <tr key={p.id} onClick={() => navegar(`/libreta/${p.libreta}`)} className="cursor-pointer">
                    <td className="text-center font-bold">{p.libreta}</td>
                    <td>{d.personas.get(p.libreta)?.nombre ?? '¿?'}</td>
                    <td className="whitespace-nowrap">
                      {nombreCaja(p.caja)} <span className="text-xs text-gray-500">({ordinal(numeroPrestamo(p, d.prestamos))})</span>
                    </td>
                    <td>{fechaCorta(p.fecha)}</td>
                    <td className="num">{q(p.monto)}</td>
                    <td className="num font-semibold">{q(est.saldo)}</td>
                    <td className={est.atrasado ? 'text-red-700 font-semibold' : ''}>{p.estado === 'activo' ? fechaCorta(est.proximoInteres) : '—'}</td>
                    <td>
                      {p.estado === 'activo' ? (
                        est.atrasado ? (
                          <Insignia color="rojo">Atrasado</Insignia>
                        ) : est.plazoVencido ? (
                          <Insignia color="amarillo">Plazo vencido</Insignia>
                        ) : (
                          <Insignia color="azul">Al día</Insignia>
                        )
                      ) : p.estado === 'pagado' ? (
                        <Insignia color="verde">Pagado</Insignia>
                      ) : (
                        <Insignia>Reestructurado</Insignia>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-gray-500 mt-3">Toque un préstamo para ver la libreta completa, registrar pagos o reestructurar.</p>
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
