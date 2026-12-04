import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownLeft, ArrowUpRight, Minus, Trash2, Wallet } from 'lucide-react'
import { anotar, db, idPersona, type Ajustes } from '../db'
import { useAdmin } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, fechaLarga, fechaMedia, hoyISO, q, redondear } from '../lib/formato'
import { calcularCaja, disponibleAl, totalCampo } from '../lib/caja'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { validarFecha, validarMonto } from '../lib/validar'
import type { Datos } from '../lib/reportes'
import Exportar from './Exportar'
import { Aparecer, Aviso, Boton, BotonIcono, Campo, Cifras, Entrada, EntradaDigitos, EntradaQ, Modal, Segmentado, Tarjeta, Toast } from './ui'
import { Desglose, InsigniaCaja, PanelesCaja } from './Cajas'

const MOTIVOS = ['Devolución de ahorro (se retiró)', 'Gasto del grupo', 'Retiro para depositar', 'Otro'] as const

export default function VistaCaja({ d, ajustes }: { d: Datos; ajustes: Ajustes }) {
  const { esAdmin } = useAdmin()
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

  const ultimo = diasConMov[diasConMov.length - 1]?.fecha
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
            grupos: [{ t: '', n: 3 }, { t: 'Caja Grande', n: 2 }, { t: 'Caja Chica', n: 2 }, { t: '' }, { t: 'Préstamos', n: 2 }, { t: '', n: 3 }],
            columnas: [
              { t: 'Fecha', ancho: 20 },
              { t: 'Ahorro', tipo: 'q' },
              { t: 'Multas', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Interés', tipo: 'q' },
              { t: 'Abono', tipo: 'q' },
              { t: 'Entró', tipo: 'q' },
              { t: 'C. Grande', tipo: 'q' },
              { t: 'C. Chica', tipo: 'q' },
              { t: 'Otras salidas', tipo: 'q' },
              { t: 'Salió', tipo: 'q' },
              { t: 'Disponible', tipo: 'q' },
            ],
            filas: libro.dias.map((r) => [
              fechaCorta(r.fecha),
              r.ahorro,
              r.multaTotal,
              r.interesesGrande,
              r.abonosGrande,
              r.interesesChica,
              r.abonosChica,
              r.entra,
              r.prestamosGrande,
              r.prestamosChica,
              r.salidas,
              r.sale,
              r.disponible,
            ]),
            pie: [
              'TOTAL',
              tot('ahorro'),
              tot('multaTotal'),
              tot('interesesGrande'),
              tot('abonosGrande'),
              tot('interesesChica'),
              tot('abonosChica'),
              libro.totalEntra,
              tot('prestamosGrande'),
              tot('prestamosChica'),
              tot('salidas'),
              libro.totalSale,
              libro.disponible,
            ],
            nota: 'Multas = multa semanal + multas cobradas ese día.',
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

  function tot(k: Parameters<typeof totalCampo>[1]) {
    return totalCampo(libro, k)
  }

  const excel = () =>
    exportarExcel(`caja-${hoy}.xlsx`, [
      {
        nombre: 'Caja',
        filas: [
          {
            Fecha: 'Saldo inicial',
            Ahorro: null,
            Multas: null,
            'Interés Caja Grande': null,
            'Abono Caja Grande': null,
            'Interés Caja Chica': null,
            'Abono Caja Chica': null,
            Entró: null,
            'Préstamos Caja Grande': null,
            'Préstamos Caja Chica': null,
            'Otras salidas': null,
            Salió: null,
            Disponible: libro.saldoInicial,
          },
          ...libro.dias.map((r) => ({
            Fecha: fechaCorta(r.fecha),
            Ahorro: r.ahorro,
            Multas: r.multaTotal,
            'Interés Caja Grande': r.interesesGrande,
            'Abono Caja Grande': r.abonosGrande,
            'Interés Caja Chica': r.interesesChica,
            'Abono Caja Chica': r.abonosChica,
            Entró: r.entra,
            'Préstamos Caja Grande': r.prestamosGrande,
            'Préstamos Caja Chica': r.prestamosChica,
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
      <Cifras
        items={[
          {
            etiqueta: 'Disponible en caja',
            valor: q(libro.disponible),
            color: libro.disponible < 0 ? 'text-grana-700' : 'text-anil-700',
            detalle: ultimo ? `Al ${fechaMedia(ultimo)}${ultimo > hoy ? ' (reunión que viene)' : ''}` : 'Sin movimientos',
          },
          { etiqueta: 'Total que entró', valor: q(libro.totalEntra), detalle: `Ahorro ${q(tot('ahorro'))} · multas ${q(tot('multaTotal'))}` },
          { etiqueta: 'Total que salió', valor: q(libro.totalSale), detalle: tot('salidas') ? `Préstamos ${q(tot('prestamos'))} · otras ${q(tot('salidas'))}` : 'En préstamos' },
          { etiqueta: 'Saldo inicial', valor: q(libro.saldoInicial), color: 'text-gray-500', detalle: 'Al empezar el ciclo' },
        ]}
      />
      <PanelesCaja
        grande={[
          { etiqueta: 'Prestado', valor: tot('prestamosGrande'), tono: 'sale' },
          { etiqueta: 'Intereses', valor: tot('interesesGrande') },
          { etiqueta: 'Abonos', valor: tot('abonosGrande') },
        ]}
        chica={[
          { etiqueta: 'Prestado', valor: tot('prestamosChica'), tono: 'sale' },
          { etiqueta: 'Intereses', valor: tot('interesesChica') },
          { etiqueta: 'Abonos', valor: tot('abonosChica') },
        ]}
      />

      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-60 text-[15px] text-gray-500">Toque un día para ver qué entró, qué salió y cuánto quedó para prestar.</p>
        <Exportar pdf={pdf} excel={excel} />
        <div className="flex flex-col items-end gap-1">
          <Boton icono={Minus} variante="secundario" onClick={() => setSalida(true)} disabled={!esAdmin}>
            Registrar salida
          </Boton>
          {!esAdmin && <span className="text-[13px] text-gray-600">Solo el administrador registra salidas</span>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] items-start">
        {/* Libro: un renglón por día */}
        <Tarjeta className="!p-0">
          {libro.dias.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-gray-100">
                <Wallet className="size-6 text-gray-500" />
              </div>
              <p className="mt-3 font-medium text-gray-900">Todavía no ha entrado dinero</p>
              <p className="mt-1 text-[15px] text-gray-500">Cuando se registren llegadas, pagos o préstamos, aquí verá la caja día por día.</p>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <table className="tabla">
                <thead className="sticky top-0 bg-white">
                  <tr>
                    <th className="pl-3 sm:pl-5">Fecha</th>
                    <th className="num">Entró</th>
                    <th className="num">Salió</th>
                    <th className="num pr-3 sm:pr-5">Disponible</th>
                  </tr>
                </thead>
                <tbody>
                  {[...libro.dias].reverse().map((r) => (
                    <tr
                      key={r.fecha}
                      onClick={() => setElegido(r.fecha)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setElegido(r.fecha)
                        }
                      }}
                      tabIndex={0}
                      className={`cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-anil-600 ${r.fecha === elegido ? '[&>td]:!bg-anil-50/70' : ''}`}
                      aria-selected={r.fecha === elegido}
                    >
                      <td className="pl-3 sm:pl-5">
                        {/* En el celular solo "26 nov", para que la tabla quepa */}
                        <span className="whitespace-nowrap font-medium text-gray-900 sm:hidden">{fechaMedia(r.fecha).slice(4)}</span>
                        <span className="hidden whitespace-nowrap font-medium text-gray-900 sm:inline">{fechaMedia(r.fecha)}</span>
                        <span className="ml-1.5 hidden text-[13px] text-gray-500 sm:inline">{r.fecha.slice(0, 4)}</span>
                        {!r.esReunion && <span className="ml-2 text-[11px] text-gray-500">fuera de reunión</span>}
                      </td>
                      <td className="num text-anil-700">{r.entra ? `+ ${q(r.entra)}` : ''}</td>
                      <td className="num text-grana-700">
                        {r.sale ? `− ${q(r.sale)}` : ''}
                        {(r.prestamosGrande > 0 || r.prestamosChica > 0) && (
                          <span className="mt-0.5 flex justify-end gap-1">
                            {r.prestamosGrande > 0 && <InsigniaCaja caja="grande" corta />}
                            {r.prestamosChica > 0 && <InsigniaCaja caja="chica" corta />}
                          </span>
                        )}
                      </td>
                      <td className="num pr-3 sm:pr-5 font-semibold text-gray-900">{q(r.disponible)}</td>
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
                <div className="flex items-center justify-between text-[15px]">
                  <span className="text-gray-500">Había en caja antes</span>
                  <span className="tabular-nums text-gray-900">{q(antes)}</span>
                </div>
                <div className="mt-5 mb-2 flex items-center justify-between text-[13px] font-semibold text-gray-600">
                  <span className="flex items-center gap-1.5">
                    <ArrowDownLeft className="size-3.5 text-anil-600" /> Entró ese día
                  </span>
                  <span className="tabular-nums text-anil-700">+ {q(dia.entra)}</span>
                </div>
                <Desglose
                  grupos={[
                    {
                      lineas: [
                        { t: 'Ahorro', v: dia.ahorro },
                        { t: 'Multas', v: dia.multaTotal },
                      ],
                    },
                    {
                      titulo: 'Caja Grande',
                      caja: 'grande',
                      lineas: [
                        { t: 'Intereses', v: dia.interesesGrande },
                        { t: 'Abonos', v: dia.abonosGrande },
                      ],
                    },
                    {
                      titulo: 'Caja Chica',
                      caja: 'chica',
                      lineas: [
                        { t: 'Intereses', v: dia.interesesChica },
                        { t: 'Abonos', v: dia.abonosChica },
                      ],
                    },
                  ]}
                />
                {dia.detalleSalidas.length > 0 && (
                  <>
                    <div className="mt-5 mb-2 flex items-center justify-between border-t border-gray-100 pt-4 text-[13px] font-semibold text-gray-600">
                      <span className="flex items-center gap-1.5">
                        <ArrowUpRight className="size-3.5 text-grana-600" /> Salió ese día
                      </span>
                      <span className="tabular-nums text-grana-700">− {q(dia.sale)}</span>
                    </div>
                    <ul className="max-h-60 space-y-1.5 overflow-y-auto text-[14px]">
                      {dia.detalleSalidas.map((s, i) => (
                        <li key={i} className="flex justify-between gap-3">
                          <span className="min-w-0 text-gray-600">{s.concepto}</span>
                          <span className="tabular-nums text-grana-700 whitespace-nowrap">− {q(s.monto)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="mt-4 flex items-center justify-between rounded-md bg-anil-900 px-4 py-3 text-white">
                  <span className="text-[15px] text-anil-200">Quedó disponible</span>
                  <span className="angosta text-[26px] font-bold tabular-nums">{q(dia.disponible)}</span>
                </div>
              </Tarjeta>
            </Aparecer>
          ) : (
            <Tarjeta>
              <p className="text-[15px] text-gray-500">Elija un día de la lista.</p>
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
                <span className="w-24 shrink-0 text-[15px] text-gray-500">{fechaCorta(s.fecha)}</span>
                <span className="flex-1 min-w-0 text-[15px] text-gray-900">
                  {s.motivo}
                  {s.libreta && <span className="text-gray-500"> · libreta {s.libreta}</span>}
                </span>
                <span className="text-[15px] font-medium tabular-nums text-grana-700">− {q(s.monto)}</span>
                {esAdmin && (
                  <BotonIcono
                    icono={Trash2}
                    etiqueta="Borrar salida"
                    className="!size-10"
                    onClick={async () => {
                      if (!confirm(`¿Borrar la salida “${s.motivo}” de ${q(s.monto)} del ${fechaCorta(s.fecha)}? El dinero volverá a contarse como disponible en caja. No se puede deshacer.`)) return
                      try {
                        await db.salidas.delete(s.id)
                        await anotar('borrado', `Borró la salida de dinero “${s.motivo}” de ${q(s.monto)} (${fechaCorta(s.fecha)})`, { libreta: s.libreta, monto: s.monto })
                        mostrar('Salida borrada')
                      } catch (err) {
                        mostrar(`No se pudo borrar la salida. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
                      }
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
  const persona = useLiveQuery(async () => (libreta ? ((await db.personas.get(idPersona(Number(libreta)))) ?? null) : null), [libreta])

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
        if (guardando) return
        setGuardando(true)
        try {
          const motivo = tipo === 'Otro' ? detalle.trim() : detalle.trim() ? `${tipo}: ${detalle.trim()}` : tipo
          await db.salidas.add({ fecha, monto: m, motivo, ...(libreta ? { libreta: Number(libreta) } : {}) })
          await anotar('salida', `Salida de dinero ${fechaCorta(fecha)}: ${motivo}${persona ? ` (${persona.nombre})` : ''}`, { libreta: libreta ? Number(libreta) : undefined, monto: m })
          onListo(`Salida registrada: ${q(m)}`)
        } catch (err) {
          setError(`No se pudo guardar la salida. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
          setGuardando(false)
        }
      }}
    >
      <div>
        <span className="block text-[15px] font-medium text-gray-700 mb-1.5">Motivo</span>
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
      <div className="flex items-center justify-between rounded-md bg-gray-50 px-3.5 py-3 text-[15px]">
        <span className="text-gray-500">Disponible en caja al {fechaCorta(fecha)}</span>
        <span className={`font-semibold tabular-nums ${m > disponible ? 'text-grana-700' : 'text-gray-900'}`}>{q(disponible)}</span>
      </div>
      {m > disponible && <Aviso tipo="alerta">La salida es mayor que lo que hay en caja ese día. Revise antes de guardar.</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        Guardar salida
      </Boton>
    </form>
  )
}
