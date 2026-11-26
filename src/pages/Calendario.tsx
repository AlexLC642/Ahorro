import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Sesion } from '../db'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, hoyISO, NOMBRE_DIA, deISO } from '../lib/formato'
import { esFechaMovida, ordenarSesiones } from '../lib/sesiones'
import { Aviso, Boton, Campo, Entrada, Insignia, Modal, Tarjeta, Toast } from '../components/ui'

export default function Calendario() {
  const [toast, mostrar] = useToast()
  const [editando, setEditando] = useState<Sesion | null>(null)
  const d = useLiveQuery(async () => {
    const [sesiones, asistencias] = await Promise.all([db.sesiones.toArray(), db.asistencias.toArray()])
    const conteo = new Map<number, number>()
    for (const a of asistencias) conteo.set(a.sesionId, (conteo.get(a.sesionId) ?? 0) + 1)
    return { sesiones: ordenarSesiones(sesiones), conteo }
  })
  if (!d) return null
  const hoy = hoyISO()
  let n = 0

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">Calendario de reuniones</h2>
        <p className="text-sm text-gray-500">
          Las reuniones son los viernes. Si un viernes es feriado (Semana Santa, 15 de septiembre, etc.), toque <b>Cambiar día</b> para pasarla a otra fecha.
        </p>
      </div>

      <Tarjeta>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="tabla">
            <thead>
              <tr>
                <th className="text-center">#</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th className="num">Llegaron</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {d.sesiones.map((s) => {
                const cancelada = s.estado === 'cancelada'
                if (!cancelada) n++
                return (
                  <tr key={s.id} className={`${cancelada ? 'opacity-50' : ''} ${s.fecha === hoy ? 'bg-emerald-50' : ''}`}>
                    <td className="text-center text-gray-500">{cancelada ? '—' : n}</td>
                    <td>
                      <span className="font-medium">{fechaLarga(s.fecha)}</span>
                      {esFechaMovida(s) && <span className="block text-xs text-amber-700">En lugar del {fechaCorta(s.fechaOriginal)}</span>}
                      {s.nota && <span className="block text-xs text-sky-700">{s.nota}</span>}
                    </td>
                    <td>
                      {s.fecha === hoy && <Insignia color="verde">Hoy</Insignia>} {cancelada && <Insignia color="rojo">Cancelada</Insignia>}
                      {s.estado === 'cerrada' && <Insignia>Cerrada</Insignia>}
                      {esFechaMovida(s) && <Insignia color="amarillo">Movida</Insignia>}
                    </td>
                    <td className="num">{d.conteo.get(s.id!) ?? ''}</td>
                    <td className="text-right">
                      <Boton variante="fantasma" onClick={() => setEditando(s)}>
                        Cambiar día
                      </Boton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      <Modal abierto={!!editando} onCerrar={() => setEditando(null)} titulo="Cambiar día de reunión">
        {editando && (
          <EditarSesion
            sesion={editando}
            ocupadas={d.sesiones.filter((s) => s.id !== editando.id && s.estado !== 'cancelada').map((s) => s.fecha)}
            tieneDatos={(d.conteo.get(editando.id!) ?? 0) > 0}
            onListo={(m) => {
              setEditando(null)
              mostrar(m)
            }}
          />
        )}
      </Modal>
      <Toast mensaje={toast} />
    </div>
  )
}

function EditarSesion({ sesion, ocupadas, tieneDatos, onListo }: { sesion: Sesion; ocupadas: string[]; tieneDatos: boolean; onListo: (m: string) => void }) {
  const [fecha, setFecha] = useState(sesion.fecha)
  const [nota, setNota] = useState(sesion.nota ?? '')
  const choca = ocupadas.includes(fecha)

  return (
    <div className="space-y-4">
      <p className="text-gray-700">
        Le tocaba: <b>{fechaLarga(sesion.fechaOriginal)}</b>
      </p>
      <Campo etiqueta="Nueva fecha" ayuda={fecha ? `Cae ${NOMBRE_DIA[deISO(fecha).getDay()]}` : undefined}>
        <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      <Campo etiqueta="Motivo (opcional)">
        <Entrada value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Viernes Santo" />
      </Campo>
      {choca && <Aviso tipo="error">Ya hay otra reunión ese día.</Aviso>}
      <Boton
        grande
        className="w-full"
        disabled={!fecha || choca}
        onClick={async () => {
          await db.sesiones.update(sesion.id!, { fecha, nota: nota.trim() || undefined, estado: sesion.estado === 'cancelada' ? 'pendiente' : sesion.estado })
          onListo(`Reunión pasada al ${fechaCorta(fecha)}`)
        }}
      >
        Guardar
      </Boton>
      <div className="flex flex-wrap gap-2 pt-2 border-t">
        {esFechaMovida(sesion) && (
          <Boton
            variante="secundario"
            onClick={async () => {
              await db.sesiones.update(sesion.id!, { fecha: sesion.fechaOriginal, nota: undefined })
              onListo('Regresó a su fecha original')
            }}
          >
            Regresar al viernes original
          </Boton>
        )}
        {sesion.estado === 'cancelada' ? (
          <Boton
            variante="secundario"
            onClick={async () => {
              await db.sesiones.update(sesion.id!, { estado: 'pendiente' })
              onListo('Reunión activada')
            }}
          >
            Volver a activar
          </Boton>
        ) : (
          <Boton
            variante="fantasma"
            className="text-red-600"
            disabled={tieneDatos}
            title={tieneDatos ? 'Ya tiene registros' : ''}
            onClick={async () => {
              if (!confirm('¿Cancelar esta reunión? No habrá reunión esa semana.')) return
              await db.sesiones.update(sesion.id!, { estado: 'cancelada', nota: nota.trim() || 'Sin reunión' })
              onListo('Reunión cancelada')
            }}
          >
            No habrá reunión esa semana
          </Boton>
        )}
      </div>
    </div>
  )
}
