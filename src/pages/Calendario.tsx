import { useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { CalendarClock, ScanLine, Users } from 'lucide-react'
import { anotar, db, type Sesion } from '../db'
import { useToast } from '../lib/hooks'
import { useAdmin, useAjustes } from '../lib/contexto'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import Exportar from '../components/Exportar'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, NOMBRE_DIA, deISO, q, redondear } from '../lib/formato'
import { cuandoPagar } from '../lib/prestamos'
import { diasEntre, esFechaMovida, ordenarSesiones } from '../lib/sesiones'
import { Aviso, Boton, Campo, Cifras, Encabezado, Entrada, Insignia, Modal, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

type Estado = 'hecha' | 'hoy' | 'sin-cerrar' | 'por-venir' | 'cancelada'

interface Reunion {
  s: Sesion
  semana: number | null
  estado: Estado
  llegaron: number
  recibido: number
}

/** Forma de cada estado (el color nunca va solo: lleno, maíz, borde firme, punteado, tachado) */
const FORMA: Record<Estado, string> = {
  hecha: 'bg-grana-700 text-white border-grana-700',
  hoy: 'bg-maiz-400 text-maiz-900 border-maiz-400',
  'sin-cerrar': 'bg-white text-gray-900 border-gray-900 border-2',
  'por-venir': 'bg-white text-gray-900 border-gray-400 border-dashed',
  cancelada: 'bg-gray-100 text-gray-500 border-gray-300 line-through',
}
const NOMBRE_ESTADO: Record<Estado, string> = {
  hecha: 'Reunión hecha',
  hoy: 'Hoy',
  'sin-cerrar': 'Pasó sin cerrar',
  'por-venir': 'Por venir',
  cancelada: 'Cancelada',
}

/**
 * Calendario de reuniones del ciclo, por meses. Cada viernes es un cuadro que se lee por su forma.
 * Lo ven todos; solo el administrador cambia días o cancela reuniones.
 * incrustado = se muestra dentro de Ajustes (sin franja de título).
 */
export default function Calendario({ incrustado }: { incrustado?: boolean } = {}) {
  const [toast, mostrar] = useToast()
  const ajustes = useAjustes()
  const { esAdmin } = useAdmin()
  const [editando, setEditando] = useState<Sesion | null>(null)
  const [elegida, setElegida] = useState<number | null>(null)
  const d = useLiveQuery(async () => {
    const [sesiones, asistencias] = await Promise.all([db.sesiones.toArray(), db.asistencias.toArray()])
    const conteo = new Map<number, { n: number; ahorro: number }>()
    for (const a of asistencias) {
      const x = conteo.get(a.sesionId) ?? { n: 0, ahorro: 0 }
      x.n++
      x.ahorro += a.ahorro + a.cajaChica + a.rifa
      conteo.set(a.sesionId, x)
    }
    return { sesiones: ordenarSesiones(sesiones), conteo }
  })
  useCargando(!d)
  if (!d) return <EsqueletoPagina />
  const hoy = hoyISO()

  // Cada reunión con su número de semana y su estado
  let k = 0
  const reuniones: Reunion[] = d.sesiones.map((s) => {
    const cancelada = s.estado === 'cancelada'
    if (!cancelada) k++
    const c = d.conteo.get(s.id!)
    const estado: Estado = cancelada ? 'cancelada' : s.fecha === hoy ? 'hoy' : s.estado === 'cerrada' || (s.fecha < hoy && c) ? 'hecha' : s.fecha < hoy ? 'sin-cerrar' : 'por-venir'
    return { s, semana: cancelada ? null : k, estado, llegaron: c?.n ?? 0, recibido: redondear(c?.ahorro ?? 0) }
  })
  const activas = reuniones.filter((r) => r.estado !== 'cancelada')
  const proxima = activas.find((r) => r.s.fecha >= hoy)
  const sel = reuniones.find((r) => r.s.id === elegida) ?? proxima ?? reuniones[reuniones.length - 1]

  // Agrupar por mes
  const meses: { clave: string; nombre: string; reuniones: Reunion[] }[] = []
  for (const r of reuniones) {
    const clave = r.s.fecha.slice(0, 7)
    let m = meses[meses.length - 1]
    if (!m || m.clave !== clave) {
      const f = deISO(r.s.fecha)
      m = { clave, nombre: `${MESES[f.getMonth()]} ${f.getFullYear()}`, reuniones: [] }
      meses.push(m)
    }
    m.reuniones.push(r)
  }

  const filasExport = reuniones.map((r) => ({
    num: r.semana ? String(r.semana) : '',
    fecha: fechaLarga(r.s.fecha),
    original: esFechaMovida(r.s) ? fechaCorta(r.s.fechaOriginal) : '',
    estado: NOMBRE_ESTADO[r.estado],
    nota: r.s.nota ?? '',
    llegaron: r.llegaron,
  }))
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
              { t: 'Estado', ancho: 24 },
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

  const hechas = reuniones.filter((r) => r.estado === 'hecha').length
  const feriados = reuniones.filter((r) => r.s.nota && r.estado !== 'cancelada').length
  const descripcion = `Ciclo del ${fechaCorta(ajustes.fechaInicio)} al ${fechaCorta(ajustes.fechaCierre)} · los ${NOMBRE_DIA[ajustes.diaReunion]}, cobro de ${ajustes.horaInicio} a ${ajustes.horaCierre} · después de las ${ajustes.horaLimite} es tarde`

  return (
    <div className="space-y-6">
      {incrustado ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-60 text-[15px] text-gray-600">{descripcion}. Toque una reunión para ver su detalle o cambiarle el día.</p>
          <Exportar pdf={pdf} excel={excel} />
        </div>
      ) : (
        <Encabezado titulo="Calendario" descripcion={descripcion}>
          <Exportar pdf={pdf} excel={excel} />
        </Encabezado>
      )}

      <Cifras
        items={[
          { etiqueta: 'Próxima reunión', valor: proxima ? fechaMedia(proxima.s.fecha) : '—', detalle: proxima ? (proxima.s.fecha === hoy ? 'Es hoy' : cuandoPagar(diasEntre(hoy, proxima.s.fecha))) : 'El ciclo terminó' },
          { etiqueta: 'Reuniones hechas', valor: `${hechas} de ${activas.length}` },
          { etiqueta: 'Feriados y cambios', valor: feriados, detalle: 'Reuniones con nota o movidas' },
          { etiqueta: 'Canceladas', valor: reuniones.length - activas.length },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] items-start">
        <div className="space-y-4 min-w-0">
          {/* Cómo leer los cuadros */}
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-gray-700">
            {(['hecha', 'hoy', 'por-venir', 'sin-cerrar', 'cancelada'] as Estado[]).map((e) => (
              <span key={e} className="inline-flex items-center gap-1.5">
                <span className={`size-4 rounded-sm border ${FORMA[e]}`} />
                {NOMBRE_ESTADO[e]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rotate-45 bg-maiz-500" /> Feriado o movida
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {meses.map((m) => (
              <section key={m.clave} className="rounded-md border border-gray-200 bg-white p-3.5">
                <h3 className="angosta mb-2.5 text-[20px] font-bold text-gray-900">{m.nombre}</h3>
                <div className="grid grid-cols-5 gap-1.5">
                  {m.reuniones.map((r) => {
                    const activo = sel?.s.id === r.s.id
                    const marca = !!r.s.nota || esFechaMovida(r.s)
                    return (
                      <button
                        key={r.s.id}
                        type="button"
                        onClick={() => {
                          setElegida(r.s.id!)
                          // En el celular el detalle está arriba: subir para verlo
                          if (window.innerWidth < 1024) document.getElementById('detalle-reunion')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}
                        aria-pressed={activo}
                        aria-label={`${fechaLarga(r.s.fecha)}: ${NOMBRE_ESTADO[r.estado]}${r.s.nota ? `, ${r.s.nota}` : ''}`}
                        className={`relative flex min-h-16 flex-col items-center justify-center rounded-sm border px-0.5 transition-transform cursor-pointer hover:-translate-y-0.5 ${FORMA[r.estado]} ${
                          activo ? 'ring-2 ring-anil-700 ring-offset-2' : ''
                        }`}
                      >
                        {/* Cancelada: el día tachado (lo que no se hizo va tachado) */}
                        <span className={`angosta text-[26px] font-bold leading-none tabular-nums ${r.estado === 'cancelada' ? 'line-through decoration-2' : ''}`}>
                          {deISO(r.s.fecha).getDate()}
                        </span>
                        {/* Reunión hecha: cuántos llegaron, en corto (el detalle completo está al tocarla) */}
                        {r.estado === 'hecha' && (
                          <span className="mt-1 flex items-center gap-0.5 text-[12px] font-semibold leading-none tabular-nums opacity-90">
                            <Users className="size-3" aria-hidden />
                            {r.llegaron}
                          </span>
                        )}
                        {marca && <span className="absolute -right-1 -top-1 size-2.5 rotate-45 bg-maiz-500 ring-2 ring-white" aria-hidden />}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* Detalle de la reunión elegida */}
        {sel && (
          <div id="detalle-reunion" className="order-first scroll-mt-20 lg:order-none lg:sticky lg:top-8">
          <Tarjeta titulo={fechaLarga(sel.s.fecha)} icono={CalendarClock}>
            <div className="space-y-3 text-[15px]">
              <div className="flex flex-wrap gap-1.5">
                <Insignia color={sel.estado === 'hecha' ? 'verde' : sel.estado === 'hoy' ? 'amarillo' : sel.estado === 'cancelada' ? 'rojo' : sel.estado === 'sin-cerrar' ? 'rojo' : 'gris'}>
                  {NOMBRE_ESTADO[sel.estado]}
                </Insignia>
                {sel.semana && <Insignia color="azul">Semana {sel.semana} de {activas.length}</Insignia>}
              </div>
              {esFechaMovida(sel.s) && <p className="text-gray-700">Se movió: le tocaba el {fechaLarga(sel.s.fechaOriginal)}.</p>}
              {sel.s.nota && <p className="text-gray-700">Nota: {sel.s.nota}</p>}
              {sel.llegaron > 0 ? (
                <dl className="grid grid-cols-2 gap-2">
                  <div className="rounded-md bg-gray-50 px-3 py-2.5">
                    <dt className="text-[13px] text-gray-600">Llegaron</dt>
                    <dd className="angosta text-[24px] font-bold">{sel.llegaron}</dd>
                  </div>
                  <div className="rounded-md bg-gray-50 px-3 py-2.5">
                    <dt className="text-[13px] text-gray-600">Ahorro, caja y rifa</dt>
                    <dd className="angosta text-[24px] font-bold">{q(sel.recibido)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-gray-600">{sel.s.fecha > hoy ? `Faltan ${diasEntre(hoy, sel.s.fecha)} días.` : sel.estado === 'cancelada' ? 'Esa semana no hubo reunión.' : 'No hay registros de esa reunión.'}</p>
              )}
              {sel.estado !== 'cancelada' && (
                <Link
                  to={`/cobro?sesion=${sel.s.id}`}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-anil-700 px-4 text-[15px] font-semibold text-white hover:bg-anil-800"
                >
                  <ScanLine className="size-4" /> {sel.estado === 'hecha' ? 'Ver el cobro de ese día' : 'Abrir el cobro de ese día'}
                </Link>
              )}
              {esAdmin ? (
                <Boton variante="secundario" className="w-full" onClick={() => setEditando(sel.s)}>
                  Cambiar día o cancelar
                </Boton>
              ) : (
                <p className="text-[13px] text-gray-600">Solo el administrador puede cambiar el día de una reunión.</p>
              )}
            </div>
          </Tarjeta>
          </div>
        )}
      </div>

      <Modal abierto={!!editando} onCerrar={() => setEditando(null)} titulo="Cambiar día de reunión">
        {editando && (
          <EditarSesion
            sesion={editando}
            ocupadas={d.sesiones.filter((s) => s.id !== editando.id && s.estado !== 'cancelada').map((s) => s.fecha)}
            tieneDatos={(d.conteo.get(editando.id!)?.n ?? 0) > 0}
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
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Ejecuta una escritura: evita el doble clic y muestra el error en pantalla. */
  const ejecutar = async (accion: () => Promise<void>) => {
    if (ocupado) return
    setOcupado(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message || 'error desconocido'}. Intente de nuevo.`)
      setOcupado(false)
    }
  }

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
      {error && (
        <div role="alert">
          <Aviso tipo="error">{error}</Aviso>
        </div>
      )}
      <Boton
        grande
        className="w-full"
        disabled={!fecha || choca}
        cargando={ocupado}
        onClick={() =>
          ejecutar(async () => {
            await db.sesiones.update(sesion.id!, { fecha, nota: nota.trim() || undefined, estado: sesion.estado === 'cancelada' ? 'pendiente' : sesion.estado })
            await anotar('reunion', `Movió la reunión del ${fechaCorta(sesion.fechaOriginal)} al ${fechaCorta(fecha)}${nota.trim() ? ` (${nota.trim()})` : ''}`)
            onListo(`Reunión pasada al ${fechaCorta(fecha)}`)
          })
        }
      >
        Guardar
      </Boton>
      <div className="flex flex-wrap gap-2 pt-2 border-t">
        {esFechaMovida(sesion) && (
          <Boton
            variante="secundario"
            disabled={ocupado}
            onClick={() =>
              ejecutar(async () => {
                await db.sesiones.update(sesion.id!, { fecha: sesion.fechaOriginal, nota: undefined })
                await anotar('reunion', `Regresó la reunión a su fecha original ${fechaCorta(sesion.fechaOriginal)}`)
                onListo('Regresó a su fecha original')
              })
            }
          >
            Regresar al viernes original
          </Boton>
        )}
        {sesion.estado === 'cancelada' ? (
          <Boton
            variante="secundario"
            disabled={ocupado}
            onClick={() =>
              ejecutar(async () => {
                await db.sesiones.update(sesion.id!, { estado: 'pendiente' })
                await anotar('reunion', `Volvió a activar la reunión del ${fechaCorta(sesion.fecha)}`)
                onListo('Reunión activada')
              })
            }
          >
            Volver a activar
          </Boton>
        ) : (
          <div className="w-full sm:w-auto">
            <Boton
              variante="fantasma"
              className="text-grana-700"
              disabled={tieneDatos || ocupado}
              onClick={() =>
                ejecutar(async () => {
                  if (!confirm('¿Cancelar esta reunión? No habrá reunión esa semana.')) return setOcupado(false)
                  await db.sesiones.update(sesion.id!, { estado: 'cancelada', nota: nota.trim() || 'Sin reunión' })
                  await anotar('reunion', `Canceló la reunión del ${fechaCorta(sesion.fecha)}`)
                  onListo('Reunión cancelada')
                })
              }
            >
              No habrá reunión esa semana
            </Boton>
            {tieneDatos && <p className="px-1 text-[13px] text-gray-600">No se puede cancelar: esta reunión ya tiene registros.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
