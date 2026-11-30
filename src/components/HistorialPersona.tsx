import { useLiveQuery } from 'dexie-react-hooks'
import { db, NOMBRE_HISTORIAL, type Historial, type Persona } from '../db'
import { useAjustes } from '../lib/contexto'
import { fechaCorta, hoyISO, q } from '../lib/formato'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from './Exportar'
import { Insignia, Tarjeta } from './ui'

const hora = (m: string) => new Date(m).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })

/** Color de la etiqueta según lo que pasó: borrados y correcciones resaltan para el administrador. */
function colorTipo(h: Historial): 'verde' | 'rojo' | 'amarillo' | 'gris' | 'azul' {
  if (h.tipo === 'borrado') return 'rojo'
  if (h.tipo === 'correccion') return 'amarillo'
  if (h.tipo === 'pago' || h.tipo === 'llegada') return 'verde'
  if (h.tipo === 'prestamo') return 'azul'
  return 'gris'
}

/**
 * Expediente de un integrante: todo lo que se hizo con su libreta, con fecha, hora y quién lo hizo
 * (llegadas, correcciones, préstamos, pagos, multas, borrados y cambios de sus datos).
 */
export default function HistorialPersona({ persona }: { persona: Persona }) {
  const ajustes = useAjustes()
  const registros = useLiveQuery(
    async () => (await db.historial.where({ libreta: persona.libreta }).toArray()).sort((a, b) => b.momento.localeCompare(a.momento)),
    [persona.libreta],
    [] as Historial[],
  )

  const pdf = () =>
    descargarPDF(
      {
        archivo: `expediente-${persona.libreta}-${hoyISO()}.pdf`,
        titulo: `Expediente · ${persona.libreta} ${persona.nombre}`,
        subtitulo: `Todo lo que se registró con esta libreta, con fecha, hora y quién lo hizo · al ${fechaCorta(hoyISO())}`,
        bloques: [
          {
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'Hora', ancho: 18 },
              { t: 'Tipo', ancho: 26 },
              { t: 'Qué pasó' },
              { t: 'Monto', tipo: 'q', ancho: 22 },
              { t: 'Hecho por', ancho: 32 },
            ],
            filas: registros.map((h) => [fechaCorta(h.fecha), hora(h.momento), NOMBRE_HISTORIAL[h.tipo], h.descripcion, h.monto ?? '', h.usuario ? `${h.usuario} (${h.admin ? 'admin.' : 'cobrador'})` : '']),
            vacio: 'Sin registros',
          },
        ],
      },
      ajustes,
    )
  const excel = () =>
    exportarExcel(`expediente-${persona.libreta}-${hoyISO()}.xlsx`, [
      {
        nombre: 'Expediente',
        filas: registros.map((h) => ({
          Fecha: fechaCorta(h.fecha),
          Hora: hora(h.momento),
          Tipo: NOMBRE_HISTORIAL[h.tipo],
          'Qué pasó': h.descripcion,
          Monto: h.monto ?? null,
          'Hecho por': h.usuario ?? '',
          Rol: h.usuario ? (h.admin ? 'Administrador' : 'Cobrador') : '',
        })),
      },
    ])

  return (
    <Tarjeta titulo="Historial del integrante" accion={<div className="flex gap-2"><Exportar pdf={pdf} excel={excel} /></div>}>
      <p className="-mt-1 mb-3 text-[15px] text-gray-600">Cada cosa que se hizo con esta libreta, con fecha, hora y quién la hizo. No se puede editar.</p>
      {registros.length === 0 ? (
        <p className="py-6 text-center text-[15px] text-gray-600">Todavía no hay registros para esta libreta.</p>
      ) : (
        <ul className="-my-1 divide-y divide-gray-100">
          {registros.map((h) => (
            <li key={h.id} className="flex items-start gap-3 py-3">
              <div className="w-24 shrink-0 text-[13px] tabular-nums text-gray-600">
                <div className="font-semibold text-gray-900">{fechaCorta(h.fecha)}</div>
                {hora(h.momento)}
              </div>
              <div className="min-w-0 flex-1 text-[15px]">
                <Insignia color={colorTipo(h)}>{NOMBRE_HISTORIAL[h.tipo]}</Insignia>
                <div className="mt-1 text-gray-900">{h.descripcion}</div>
                <div className="mt-0.5 text-[13px] text-gray-600">
                  {h.usuario ? `Hecho por ${h.usuario} · ${h.admin ? 'administrador' : 'cobrador'}` : 'Sin dato de quién lo hizo'}
                </div>
              </div>
              {h.monto != null && <div className="text-[15px] font-semibold tabular-nums text-gray-900">{q(h.monto)}</div>}
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  )
}
