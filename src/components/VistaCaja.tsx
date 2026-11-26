import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowUpRight, Minus, Trash2, Wallet } from 'lucide-react'
import { anotar, db, type Ajustes } from '../db'
import { useAdmin } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, q, redondear } from '../lib/formato'
import { calcularCaja, disponibleAl, type DiaCaja } from '../lib/caja'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { validarFecha, validarMonto } from '../lib/validar'
import type { Datos } from '../lib/reportes'
import Exportar from './Exportar'
import { Aparecer, Aviso, Boton, BotonIcono, Campo, Entrada, EntradaDigitos, EntradaQ, Modal, Resumen, Segmentado, Tarjeta, Toast } from './ui'

const MOTIVOS = ['Devolución de ahorro (se retiró)', 'Gasto del grupo', 'Retiro para depositar', 'Otro'] as const

export default function VistaCaja({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const { esAdmin, setPidePin } = useAdmin()
  const [toast, mostrar] = useToast()
  const libro = useMemo(() => calcularCaja(d, ajustes), [d, ajustes])
  const hoy = hoyISO()
  const [salida, setSalida] = useState(false)

  // Día elegido: por defecto el último con movimiento hasta hoy
  const diasConMov = libro.dias
  const porDefecto = [...diasConMov].reverse().find((r) => r.fecha <= hoy)?.fecha ?? diasConMov[0]?.fecha ?? hoy
  const [elegido, setElegido] = useState(porDefecto)
  useEffect(() => {
    if (!diasConMov.some((r) => r.fecha === elegido) && diasConMov.length) setElegido(porDefecto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diasConMov.length])
  const dia = diasConMov.find((r) => r.fecha === elegido)
  const antes = dia ? redondear(dia.disponible - dia.entra + dia.sale) : disponibleAl(libro, elegido)

  const salidas = useLiveQuery(() => db.salidas.orderBy('fecha').reverse().toArray(), [], [])

  const pdf = () =>
    descargarPDF(
      {
        archivo: `caja-${hoy}.pdf`,
        titulo: 'Libro de caja',
        subtitulo: `Entradas y salidas de dinero, día por día · al ${fechaCorta(hoy)}`,
        horizontal: true,
        resumen: [
          { etiqueta: 'Saldo inicial', valor: q(libro.saldoInicial) },
          { etiqueta: 'Total que entró', valor: q(libro.totalEntra) },
          { etiqueta: 'Total que salió', valor: q(libro.totalSale) },
          { etiqueta: 'Disponible en caja', valor: q(libro.disponible), destacado: true },
        ],
        bloques: [
          {
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'Ahorro', tipo: 'q' },
              { t: 'Caja chica + rifa', tipo: 'q' },
              { t: 'Multas', tipo: 'q' },
              { t: 'Intereses', tipo: 'q' },
              { t: 'Abonos', tipo: 'q' },
              { t: 'Entró', tipo: 'q' },
              { t: 'Préstamos', tipo: 'q' },
              { t: 'Otras salidas', tipo: 'q' },
              { t: 'Salió', tipo: 'q' },
              { t: 'Disponible', tipo: 'q' },
            ],
            filas: libro.dias.map((r) => [fechaCorta(r.fecha), r.ahorro, r.cajaChica + r.rifa, r.multas, r.intereses, r.abonos, r.entra, r.prestamos, r.salidas, r.sale, r.disponible]),
            pie: ['TOTAL', sum('ahorro'), sum('cajaChica') + sum('rifa'), sum('multas'), sum('intereses'), sum('abonos'), libro.totalEntra, sum('prestamos'), sum('salidas'), libro.totalSale, libro.disponible],
            vacio: 'Todavía no hay movimientos de dinero',
          },
          {
            titulo: 'Detalle de salidas',
            columnas: [{ t: 'Fecha', ancho: 20 }, { t: 'Concepto' }, { t: 'Monto', tipo: 'q', ancho: 30 }],
            filas: libro.dias.flatMap((r) => r.detalleSalidas.map((s) => [fechaCorta(r.fecha), s.concepto, s.monto])),
            pie: ['', 'TOTAL', libro.totalSale],
            vacio: 'No ha salido dinero',
          },
        ],
        firmas: true,
      },
      ajustes,
    )

  function sum(k: keyof Pick<DiaCaja, 'ahorro' | 'cajaChica' | 'rifa' | 'multas' | 'intereses' | 'abonos' | 'prestamos' | 'salidas'>) {
    return redondear(libro.dias.reduce((s, r) => s + r[k], 0))
  }

  const excel = () =>
    exportarExcel(`caja-${hoy}.xlsx`, [
      {
        nombre: 'Caja',
        filas: [
          { Fecha: 'Saldo inicial', Ahorro: null, 'Caja chica': null, Rifa: null, Multas: null, Intereses: null, Abonos: null, Entró: null, Préstamos: null, 'Otras salidas': null, Salió: null, Disponible: libro.saldoInicial },
          ...libro.dias.map((r) => ({
            Fecha: fechaCorta(r.fecha),
            Ahorro: r.ahorro,
            'Caja chica': r.cajaChica,
            Rifa: r.rifa,
            Multas: r.multas,
            Intereses: r.intereses,
            Abonos: r.abonos,
            Entró: r.entra,
            Préstamos: r.prestamos,
            'Otras salidas': r.salidas,
            Salió: r.sale,
            Disponible: r.disponible,
          })),
        ],
      },
      { nombre: 'Salidas', filas: libro.dias.flatMap((r) => r.detalleSalidas.map((s) => ({ Fecha: fechaCorta(r.fecha), Concepto: s.concepto, Monto: s.monto }))) },
    ])

  return (
    <div className="space-y-5">
      <Resumen
        items={[
          { etiqueta: 'Disponible en caja hoy', valor: q(disponibleAl(libro, hoy)), color: disponibleAl(libro, hoy) < 0 ? 'text-red-600' : 'text-emerald-700' },
          { etiqueta: 'Total que entró', valor: q(libro.totalEntra) },
          { etiqueta: 'Total que salió', valor: q(libro.totalSale) },
          { etiqueta: 'Saldo inicial', valor: q(libro.saldoInicial), color: 'text-gray-500' },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-60 text-sm text-gray-500">Elija un día para ver cuánto entró y cuánto había para prestar.</p>
        <Exportar pdf={pdf} excel={excel} />
        <Boton icono={Minus} variante="secundario" onClick={() => (esAdmin ? setSalida(true) : setPidePin(true))}>
          Registrar salida
        </Boton>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] items-start">
        {/* Libro: un renglón por día */}
        <Tarjeta className="!p-0">
          {libro.dias.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-gray-100">
                <Wallet className="size-6 text-gray-400" />
              </div>
              <p className="mt-3 font-medium text-gray-900">Todavía no ha entrado dinero</p>
              <p className="mt-1 text-sm text-gray-500">Cuando se registren llegadas, pagos o préstamos, aquí verá la caja día por día.</p>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <table className="tabla">
                <thead className="sticky top-0 bg-white">
                  <tr>
                    <th className="pl-5">Fecha</th>
                    <th className="num">Entró</th>
                    <th className="num">Salió</th>
                    <th className="num pr-5">Disponible</th>
                  </tr>
                </thead>
                <tbody>
                  {[...libro.dias].reverse().map((r) => (
                    <tr
                      key={r.fecha}
                      onClick={() => setElegido(r.fecha)}
                      className={`cursor-pointer ${r.fecha === elegido ? '[&>td]:!bg-emerald-50/70' : ''}`}
                      aria-selected={r.fecha === elegido}
                    >
                      <td className="pl-5">
                        <span className="font-medium text-gray-900">{fechaMedia(r.fecha)}</span>
                        <span className="ml-1.5 text-xs text-gray-400">{r.fecha.slice(0, 4)}</span>
                        {!r.esReunion && <span className="ml-2 text-[11px] text-gray-400">fuera de reunión</span>}
                      </td>
                      <td className="num text-emerald-700">{r.entra ? `+ ${q(r.entra)}` : ''}</td>
                      <td className="num text-red-600">{r.sale ? `− ${q(r.sale)}` : ''}</td>
                      <td className="num pr-5 font-semibold text-gray-900">{q(r.disponible)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>

        {/* Detalle del día elegido */}
        <div className="lg:sticky lg:top-8">
          {dia ? (
            <Aparecer key={dia.fecha}>
              <Tarjeta titulo={fechaLarga(dia.fecha)}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">Había en caja antes</span>
                  <span className="tabular-nums text-gray-900">{q(antes)}</span>
                </div>
                <div className="mt-4 text-xs font-medium text-gray-500 flex items-center gap-1.5">
                  <ArrowDownLeft className="size-3.5 text-emerald-600" /> Entró ese día
                </div>
                <dl className="mt-2 space-y-1.5 text-sm">
                  {(
                    [
                      ['Ahorro', dia.ahorro],
                      ['Caja chica', dia.cajaChica],
                      ['Rifa', dia.rifa],
                      ['Multas', dia.multas],
                      ['Intereses', dia.intereses],
                      ['Abonos a préstamos', dia.abonos],
                    ] as [string, number][]
                  )
                    .filter(([, v]) => v)
                    .map(([t, v]) => (
                      <div key={t} className="flex justify-between">
                        <dt className="text-gray-500">{t}</dt>
                        <dd className="tabular-nums">{q(v)}</dd>
                      </div>
                    ))}
                  <div className="flex justify-between border-t border-gray-100 pt-1.5 font-medium">
                    <dt>Total que entró</dt>
                    <dd className="tabular-nums text-emerald-700">{q(dia.entra)}</dd>
                  </div>
                </dl>
                {dia.detalleSalidas.length > 0 && (
                  <>
                    <div className="mt-4 text-xs font-medium text-gray-500 flex items-center gap-1.5">
                      <ArrowUpRight className="size-3.5 text-red-500" /> Salió ese día
                    </div>
                    <ul className="mt-2 space-y-1.5 text-sm">
                      {dia.detalleSalidas.map((s, i) => (
                        <li key={i} className="flex justify-between gap-3">
                          <span className="text-gray-600">{s.concepto}</span>
                          <span className="tabular-nums text-red-600 whitespace-nowrap">− {q(s.monto)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="mt-4 flex items-center justify-between rounded-lg bg-gray-900 px-4 py-3 text-white">
                  <span className="text-sm text-gray-300">Quedó disponible</span>
                  <span className="text-lg font-semibold tabular-nums">{q(dia.disponible)}</span>
                </div>
              </Tarjeta>
            </Aparecer>
          ) : (
            <Tarjeta>
              <p className="text-sm text-gray-500">Elija un día de la lista.</p>
            </Tarjeta>
          )}
        </div>
      </div>

      {/* Salidas registradas a mano */}
      {salidas.length > 0 && (
        <Tarjeta titulo="Salidas registradas" icono={Minus}>
          <ul className="divide-y divide-gray-100">
            {salidas.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5">
                <span className="w-24 shrink-0 text-sm text-gray-500">{fechaCorta(s.fecha)}</span>
                <span className="flex-1 min-w-0 text-sm text-gray-900">
                  {s.motivo}
                  {s.libreta && <span className="text-gray-500"> · libreta {s.libreta}</span>}
                </span>
                <span className="text-sm font-medium tabular-nums text-red-600">− {q(s.monto)}</span>
                {esAdmin && (
                  <BotonIcono
                    icono={Trash2}
                    etiqueta="Borrar salida"
                    className="!size-8"
                    onClick={async () => {
                      if (!confirm(`¿Borrar la salida “${s.motivo}” de ${q(s.monto)}?`)) return
                      await db.salidas.delete(s.id!)
                      await anotar('borrado', `Borró la salida de dinero “${s.motivo}” de ${q(s.monto)} (${fechaCorta(s.fecha)})`, { libreta: s.libreta, monto: s.monto })
                      mostrar('Salida borrada')
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <Modal abierto={salida} onCerrar={() => setSalida(false)} titulo="Registrar salida de dinero">
        {salida && (
          <FormSalida
            disponibleEn={(f) => disponibleAl(libro, f)}
            onListo={(m) => {
              setSalida(false)
              mostrar(m)
            }}
          />
        )}
      </Modal>
      <Toast mensaje={toast} />
    </div>
  )
}

function FormSalida({ disponibleEn, onListo }: { disponibleEn: (f: string) => number; onListo: (m: string) => void }) {
  const [fecha, setFecha] = useState(hoyISO())
  const [monto, setMonto] = useState<number | ''>('')
  const [tipo, setTipo] = useState<(typeof MOTIVOS)[number]>(MOTIVOS[0])
  const [detalle, setDetalle] = useState('')
  const [libreta, setLibreta] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const disponible = disponibleEn(fecha)
  const m = Number(monto) || 0
  const persona = useLiveQuery(async () => (libreta ? ((await db.personas.get(Number(libreta))) ?? null) : null), [libreta])

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        const err =
          validarFecha(fecha) ??
          validarMonto(monto, 'el monto', { requerido: true }) ??
          (tipo === 'Otro' && detalle.trim().length < 3 ? 'Escriba el motivo de la salida.' : null) ??
          (libreta && !persona ? `No existe la libreta ${libreta}.` : null)
        if (err) return setError(err)
        setGuardando(true)
        const motivo = tipo === 'Otro' ? detalle.trim() : detalle.trim() ? `${tipo}: ${detalle.trim()}` : tipo
        await db.salidas.add({ fecha, monto: m, motivo, ...(libreta ? { libreta: Number(libreta) } : {}) })
        await anotar('salida', `Salida de dinero ${fechaCorta(fecha)}: ${motivo}${persona ? ` (${persona.nombre})` : ''}`, { libreta: libreta ? Number(libreta) : undefined, monto: m })
        onListo(`Salida registrada: ${q(m)}`)
      }}
    >
      <div>
        <span className="block text-sm font-medium text-gray-700 mb-1.5">Motivo</span>
        <Segmentado
          valor={tipo}
          onCambio={setTipo}
          className="flex-wrap"
          opciones={MOTIVOS.map((v) => ({ v, t: v === 'Devolución de ahorro (se retiró)' ? 'Devolución de ahorro' : v }))}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Fecha" ayuda="Puede ser una fecha anterior">
          <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo etiqueta="Monto">
          <EntradaQ valor={monto} onCambio={setMonto} placeholder="0.00" />
        </Campo>
      </div>
      <Campo etiqueta={tipo === 'Otro' ? 'Describa la salida' : 'Detalle (opcional)'}>
        <Entrada value={detalle} onChange={(e) => setDetalle(e.target.value.slice(0, 120))} />
      </Campo>
      <Campo etiqueta="Libreta (opcional)" ayuda={persona ? persona.nombre : 'Si el dinero es para una persona'}>
        <EntradaDigitos valor={libreta} onCambio={setLibreta} max={4} placeholder="No." className="!w-28" />
      </Campo>
      <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3.5 py-3 text-sm">
        <span className="text-gray-500">Disponible en caja al {fechaCorta(fecha)}</span>
        <span className={`font-semibold tabular-nums ${m > disponible ? 'text-red-600' : 'text-gray-900'}`}>{q(disponible)}</span>
      </div>
      {m > disponible && <Aviso tipo="alerta">La salida es mayor que lo que hay en caja ese día. Revise antes de guardar.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        Guardar salida
      </Boton>
    </form>
  )
}
