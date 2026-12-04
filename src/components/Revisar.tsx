import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { fechaMedia, q } from '../lib/formato'
import { useToast } from '../lib/hooks'
import { buscarAlertas, devolverCobroDoble, devolverMultas, devolverPagoDoble, hayAlertas, juntarCobroDoble, type CobroDoble } from '../lib/reconciliar'
import { NOMBRE_MULTA } from '../db'
import { Boton, Modal, Tarjeta, Toast } from './ui'

/** Lo que el administrador debe decidir (solo se dibuja si hay algo). Lo que se arregla solo no aparece aquí. */
export default function Revisar() {
  const alertas = useLiveQuery(buscarAlertas)
  const [toast, mostrar] = useToast()
  const [confirmar, setConfirmar] = useState<{ titulo: string; texto: string; boton: string; hacer: () => Promise<string | null> } | null>(null)
  const [trabajando, setTrabajando] = useState(false)

  if (!alertas || !hayAlertas(alertas)) return <Toast mensaje={toast} />

  const total = alertas.cobroDoble.length + alertas.multaFaltaPagada.length + alertas.multaDoblePagada.length + alertas.pagoDeMas.length + alertas.pagoDoble.length + (alertas.cajaNegativa ? 1 : 0)

  const ejecutar = async (hacer: () => Promise<string | null>) => {
    setTrabajando(true)
    try {
      mostrar((await hacer()) ?? 'Ya estaba arreglado')
    } catch (e) {
      console.error(e)
      mostrar('No se pudo hacer el cambio')
    } finally {
      setTrabajando(false)
      setConfirmar(null)
    }
  }

  const cobro = (c: CobroDoble) => c.registros.map((r) => `${r.quien ?? 'sin nombre'} ${q(r.ahorro)}${r.hora ? ` (${r.hora})` : ''}`).join(' · ')

  return (
    <Tarjeta titulo="Revisar" icono={AlertTriangle} accion={<span className="text-[14px] tabular-nums text-gray-600">{total}</span>}>
      <ul className="-my-2 divide-y divide-gray-100">
        {alertas.cobroDoble.map((c) => (
          <Fila key={`c${c.sesionId}${c.libreta}`}>
            <Texto>
              <b>Libreta {c.libreta} · {c.nombre}</b> — ahorro cobrado {c.registros.length} veces el {fechaMedia(c.fecha)}: {cobro(c)}
            </Texto>
            <Boton variante="suave" className="!h-9 !px-3" onClick={() => ejecutar(() => juntarCobroDoble(c))} disabled={trabajando}>
              Juntar como ahorro extra
            </Boton>
            <Boton
              variante="secundario"
              className="!h-9 !px-3"
              onClick={() => {
                const de = c.registros.slice(1).reduce((s, r) => s + r.ahorro + r.semanal, 0)
                setConfirmar({
                  titulo: 'Devolver lo de más',
                  texto: `Se conserva el primer registro (${c.registros[0].quien ?? 'sin nombre'}, ${q(c.registros[0].ahorro)}) y se borran los otros. Hay que devolver ${q(de)} a ${c.nombre}: ese dinero lo tiene quien lo recibió de más.`,
                  boton: `Borrar y devolver ${q(de)}`,
                  hacer: () => devolverCobroDoble(c),
                })
              }}
              disabled={trabajando}
            >
              Devolver lo de más
            </Boton>
          </Fila>
        ))}
        {alertas.multaFaltaPagada.map((m) => (
          <Fila key={`f${m.multaId}`}>
            <Texto>
              <b>Libreta {m.libreta} · {m.nombre}</b> — pagó {q(m.monto)} de multa por faltar el {fechaMedia(m.fecha)} ({NOMBRE_MULTA[m.tipo].toLowerCase()}), pero sí llegó{m.registradoPor ? ` (lo registró ${m.registradoPor})` : ''}.
            </Texto>
            <Boton
              variante="secundario"
              className="!h-9 !px-3"
              disabled={trabajando}
              onClick={() =>
                setConfirmar({
                  titulo: 'Devolver multa',
                  texto: `Se borra esa multa y hay que devolver ${q(m.monto)} a ${m.nombre}.`,
                  boton: `Borrar y devolver ${q(m.monto)}`,
                  hacer: () => devolverMultas([m.multaId], m.libreta, m.nombre, m.fecha, 'pagó multa de falta pero sí llegó'),
                })
              }
            >
              Devolver {q(m.monto)}
            </Boton>
          </Fila>
        ))}
        {alertas.multaDoblePagada.map((m) => (
          <Fila key={`d${m.conservadaId}`}>
            <Texto>
              <b>Libreta {m.libreta} · {m.nombre}</b> — pagó {m.sobrantes.length + 1} veces la misma multa ({NOMBRE_MULTA[m.tipo].toLowerCase()}) del {fechaMedia(m.fecha)}.
            </Texto>
            <Boton
              variante="secundario"
              className="!h-9 !px-3"
              disabled={trabajando}
              onClick={() =>
                setConfirmar({
                  titulo: 'Devolver multa repetida',
                  texto: `Se queda una sola multa y hay que devolver ${q(m.monto)} a ${m.nombre}.`,
                  boton: `Borrar y devolver ${q(m.monto)}`,
                  hacer: () => devolverMultas(m.sobrantes.map((x) => x.id), m.libreta, m.nombre, m.fecha, 'multa pagada dos veces'),
                })
              }
            >
              Devolver {q(m.monto)}
            </Boton>
          </Fila>
        ))}
        {alertas.pagoDeMas.map((p) => (
          <Fila key={`p${p.prestamoId}`}>
            <Texto>
              <b>Libreta {p.libreta} · {p.nombre}</b> — abonó {q(p.monto)} de más a su préstamo de Caja {p.caja === 'chica' ? 'Chica' : 'Grande'}: hay que devolverlo.
            </Texto>
            <Link to={`/prestamos/${p.caja}`} className="shrink-0 text-[15px] font-semibold text-anil-700 underline-offset-4 hover:underline">
              Ver préstamo
            </Link>
          </Fila>
        ))}
        {alertas.pagoDoble.map((p) => {
          const ultimo = p.pagos[p.pagos.length - 1]
          const monto = ultimo.interes + ultimo.abono
          return (
            <Fila key={`pd${p.prestamoId}${p.sesionId ?? p.fecha}`}>
              <Texto>
                <b>Libreta {p.libreta} · {p.nombre}</b> — pago de préstamo de Caja {p.caja === 'chica' ? 'Chica' : 'Grande'} cobrado {p.pagos.length} veces el {fechaMedia(p.fecha)}:{' '}
                {p.pagos.map((x) => `${x.quien ?? 'sin nombre'} ${q(x.interes + x.abono)}`).join(' · ')}.
              </Texto>
              <Boton
                variante="secundario"
                className="!h-9 !px-3"
                disabled={trabajando}
                onClick={() =>
                  setConfirmar({
                    titulo: 'Devolver un pago',
                    texto: `Se borra el pago más reciente (${ultimo.quien ?? 'sin nombre'}, ${q(monto)}) y los saldos del préstamo se recalculan. Hay que devolver ${q(monto)} a ${p.nombre}.`,
                    boton: `Borrar y devolver ${q(monto)}`,
                    hacer: () => devolverPagoDoble(p),
                  })
                }
              >
                Devolver uno
              </Boton>
            </Fila>
          )
        })}
        {alertas.cajaNegativa && (
          <Fila>
            <Texto>
              <b>La caja quedó en negativo</b> {alertas.cajaNegativa.fechas.length === 1 ? 'el' : `${alertas.cajaNegativa.fechas.length} días, el peor el`} {fechaMedia(alertas.cajaNegativa.peor.fecha)} ({q(alertas.cajaNegativa.peor.disponible)}). Revise que no falte un ahorro o sobre una salida.
            </Texto>
            <Link to="/reportes?vista=caja" className="shrink-0 text-[15px] font-semibold text-anil-700 underline-offset-4 hover:underline">
              Ver caja
            </Link>
          </Fila>
        )}
      </ul>

      <Modal abierto={!!confirmar} onCerrar={() => !trabajando && setConfirmar(null)} titulo={confirmar?.titulo ?? ''}>
        <div className="space-y-4">
          <p>{confirmar?.texto}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setConfirmar(null)} disabled={trabajando}>
              Cancelar
            </Boton>
            <Boton variante="peligro" cargando={trabajando} onClick={() => confirmar && ejecutar(confirmar.hacer)}>
              {confirmar?.boton}
            </Boton>
          </div>
        </div>
      </Modal>
      <Toast mensaje={toast} />
    </Tarjeta>
  )
}

function Fila({ children }: { children: React.ReactNode }) {
  return <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">{children}</li>
}

function Texto({ children }: { children: React.ReactNode }) {
  return <p className="min-w-[16rem] flex-1 text-[15px] leading-snug text-gray-800">{children}</p>
}
