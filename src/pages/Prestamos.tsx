import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db, type Caja } from '../db'
import { useAdmin } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, q, sumar } from '../lib/formato'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Boton, Dato, Insignia, Modal, Selector, Tarjeta, Toast, Vacio } from '../components/ui'
import { FormPrestamo, numeroPrestamo } from '../components/Prestamo'

type Filtro = 'activos' | 'atrasados' | 'pagados' | 'todos'

export default function Prestamos() {
  const { esAdmin } = useAdmin()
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold flex-1">Préstamos</h2>
        {esAdmin && <Boton onClick={() => setNuevo(true)}>+ Nuevo préstamo</Boton>}
      </div>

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
              className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize cursor-pointer ${
                filtro === f ? 'bg-emerald-700 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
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
