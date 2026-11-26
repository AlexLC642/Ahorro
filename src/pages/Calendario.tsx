import { useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotar, db, type Sesion } from '../db'
import { useToast } from '../lib/hooks'
import { useAjustes } from '../lib/contexto'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from '../components/Exportar'
import { fechaCorta, fechaLarga, hoyISO, NOMBRE_DIA, deISO } from '../lib/formato'
import { esFechaMovida, ordenarSesiones } from '../lib/sesiones'
import { Aviso, Boton, Campo, Encabezado, Entrada, Insignia, Modal, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'

/** incrustado = se muestra dentro de Ajustes (sin título grande) */
export default function Calendario({ incrustado }: { incrustado?: boolean } = {}) {
  const [toast, mostrar] = useToast()
  const ajustes = useAjustes()
  const [editando, setEditando] = useState<Sesion | null>(null)
  const d = useLiveQuery(async () => {
    const [sesiones, asistencias] = await Promise.all([db.sesiones.toArray(), db.asistencias.toArray()])
    const conteo = new Map<number, number>()
    for (const a of asistencias) conteo.set(a.sesionId, (conteo.get(a.sesionId) ?? 0) + 1)
    return { sesiones: ordenarSesiones(sesiones), conteo }
  })
  useCargando(!d)
  if (!d) return <EsqueletoPagina />
  const hoy = hoyISO()
  let n = 0

  const filasExport = (() => {
    let k = 0
    return d.sesiones.map((s) => {
      const cancelada = s.estado === 'cancelada'
      if (!cancelada) k++
      return {
        num: cancelada ? '' : String(k),
        fecha: fechaLarga(s.fecha),
        original: esFechaMovida(s) ? fechaCorta(s.fechaOriginal) : '',
        estado: cancelada ? 'Cancelada' : s.estado === 'cerrada' ? 'Cerrada' : s.fecha < hoy ? 'Sin cerrar' : 'Pendiente',
        nota: s.nota ?? '',
        llegaron: d.conteo.get(s.id!) ?? 0,
      }
    })
  })()

  const pdf = () =>
    descargarPDF(
      {
        archivo: `calendario-${ajustes.fechaInicio.slice(0, 4)}-${ajustes.fechaCierre.slice(0, 4)}.pdf`,
        titulo: 'Calendario de reuniones',
        subtitulo: `Ciclo del ${fechaCorta(ajustes.fechaInicio)} al ${fechaCorta(ajustes.fechaCierre)} · horario ${ajustes.horaInicio} a ${ajustes.horaLimite} sin multa`,
        bloques: [
          {
            columnas: [
              { t: '#', tipo: 'n', ancho: 9 },
              { t: 'Fecha de la reunión' },
              { t: 'En lugar del', ancho: 22 },
              { t: 'Estado', ancho: 20 },
              { t: 'Nota' },
              { t: 'Llegaron', tipo: 'n', ancho: 16 },
            ],
            filas: filasExport.map((f) => [f.num, f.fecha, f.original, f.estado, f.nota, f.llegaron || '']),
          },
        ],
      },
      ajustes,
    )
  const excel = () =>
    exportarExcel('calendario.xlsx', [
      {
        nombre: 'Calendario',
        filas: filasExport.map((f) => ({ '#': f.num, Fecha: f.fecha, 'En lugar del': f.original, Estado: f.estado, Nota: f.nota, Llegaron: f.llegaron })),
      },
    ])

  return (
    <div className="space-y-4">
      {incrustado ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-60 text-sm text-gray-500">
            Reuniones los viernes. Si cae en feriado, toque <b className="font-medium text-gray-700">Cambiar día</b>.
          </p>
          <Exportar pdf={pdf} excel={excel} />
        </div>
      ) : (
        <Encabezado titulo="Calendario" descripcion={<>Reuniones los viernes. Si cae en feriado, toque <b className="font-medium text-gray-700">Cambiar día</b>.</>}>
          <Exportar pdf={pdf} excel={excel} />
        </Encabezado>
      )}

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
          await anotar('reunion', `Movió la reunión del ${fechaCorta(sesion.fechaOriginal)} al ${fechaCorta(fecha)}${nota.trim() ? ` (${nota.trim()})` : ''}`)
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
              await anotar('reunion', `Regresó la reunión a su fecha original ${fechaCorta(sesion.fechaOriginal)}`)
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
              await anotar('reunion', `Volvió a activar la reunión del ${fechaCorta(sesion.fecha)}`)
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
              await anotar('reunion', `Canceló la reunión del ${fechaCorta(sesion.fecha)}`)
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
