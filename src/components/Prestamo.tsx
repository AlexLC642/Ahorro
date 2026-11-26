import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotar, db, type Caja, type PagoPrestamo, type Persona, type Prestamo } from '../db'
import { validarFecha, validarMonto, validarPlazo, validarTasa } from '../lib/validar'
import { disponibleAl, useCaja } from '../lib/caja'
import { ChevronDown, Loader2, Wallet } from 'lucide-react'
import { useAdmin, useAjustes } from '../lib/contexto'
import { fechaCorta, fechaMedia, hoyISO, q, redondear, sumar, sumarMeses } from '../lib/formato'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Aviso, Boton, Campo, Dato, Entrada, EntradaDigitos, EntradaQ, Insignia, Modal } from './ui'

/** Número del préstamo dentro de su caja (Primer, Segundo…), como en la libreta. */
export function numeroPrestamo(p: Prestamo, todos: Prestamo[]): number {
  return (
    todos
      .filter((x) => x.libreta === p.libreta && x.caja === p.caja)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0))
      .findIndex((x) => x.id === p.id) + 1
  )
}

/** Tabla de un préstamo, igual que en la libreta de papel. */
export function TarjetaPrestamo({ prestamo, todos, pagos, persona }: { prestamo: Prestamo; todos: Prestamo[]; pagos: PagoPrestamo[]; persona?: Persona }) {
  const { esAdmin } = useAdmin()
  const [modal, setModal] = useState<'pago' | 'reestructurar' | null>(null)
  const est = estadoPrestamo(prestamo, pagos)
  const mios = pagos.filter((x) => x.prestamoId === prestamo.id).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0))
  const origen = prestamo.origenId ? todos.find((x) => x.id === prestamo.origenId) : undefined

  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden break-inside-avoid">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-gray-100">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-gray-500">{nombreCaja(prestamo.caja)}</div>
          <div className="font-semibold text-gray-900">
            {ordinal(numeroPrestamo(prestamo, todos))} préstamo
            {persona && (
              <span className="font-normal text-gray-600">
                {' '}
                · {persona.libreta} {persona.nombre}
              </span>
            )}
          </div>
        </div>
        {prestamo.estado === 'activo' && est.atrasado && <Insignia color="rojo">Interés atrasado</Insignia>}
        {prestamo.estado === 'activo' && !est.atrasado && est.plazoVencido && <Insignia color="amarillo">Plazo vencido</Insignia>}
        {prestamo.estado === 'activo' && !est.atrasado && !est.plazoVencido && <Insignia color="azul">Activo</Insignia>}
        {prestamo.estado === 'pagado' && <Insignia color="verde">Pagado</Insignia>}
        {prestamo.estado === 'reestructurado' && <Insignia color="gris">Reestructurado</Insignia>}
      </div>

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Dato etiqueta="Fecha del préstamo" valor={fechaCorta(prestamo.fecha)} />
          <Dato etiqueta="Monto" valor={q(prestamo.monto)} />
          <Dato etiqueta="Interés mensual" valor={`${prestamo.tasaMensual}% · ${q(redondear((prestamo.monto * prestamo.tasaMensual) / 100))}`} />
          <Dato etiqueta="Periodo" valor={`${prestamo.plazoMeses} meses (hasta ${fechaCorta(est.vencimiento)})`} />
        </div>
        {origen && <p className="text-sm text-gray-500">Viene de reestructurar el préstamo del {fechaCorta(origen.fecha)} ({q(origen.monto)}).</p>}
        {prestamo.nota && <p className="text-sm text-gray-500">Nota: {prestamo.nota}</p>}

        {/* Calendario de pagos de interés: uno cada mes */}
        {est.cuotas.length > 0 && (
          <div>
            <div className="text-xs font-medium text-gray-500 mb-2">Pagos de interés (uno cada mes)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {est.cuotas.map((c) => (
                <div
                  key={c.numero}
                  className={`rounded-lg border px-3 py-2 ${
                    c.estado === 'pagado'
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : c.estado === 'atrasado'
                        ? 'border-red-200 bg-red-50/60'
                        : c.estado === 'toca'
                          ? 'border-gray-900'
                          : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-500">Mes {c.numero}</span>
                    <span
                      className={
                        c.estado === 'pagado' ? 'text-emerald-700' : c.estado === 'atrasado' ? 'text-red-600 font-medium' : c.estado === 'toca' ? 'text-gray-900 font-medium' : 'text-gray-400'
                      }
                    >
                      {{ pagado: 'Pagado', atrasado: 'Atrasado', toca: 'Próximo', pendiente: 'Pendiente' }[c.estado]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-gray-900">{fechaMedia(c.reunion)}</div>
                  {c.reunion !== c.fecha && <div className="text-[11px] text-gray-400">se cumple el {fechaCorta(c.fecha)}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="num">Intereses</th>
                <th className="num">Abono al préstamo</th>
                <th className="num">Saldo pendiente</th>
                {esAdmin && <th className="no-imprimir"></th>}
              </tr>
            </thead>
            <tbody>
              {mios.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-gray-400 text-center">
                    Sin pagos todavía
                  </td>
                </tr>
              )}
              {mios.map((x) => (
                <tr key={x.id}>
                  <td>
                    {fechaCorta(x.fecha)}
                    {x.interesDoble && <span className="ml-1 text-xs text-red-700">(doble)</span>}
                    {x.interesACajaChica && <span className="ml-1 text-xs text-sky-700">(interés a caja chica)</span>}
                  </td>
                  <td className="num">{q(x.interes)}</td>
                  <td className="num">{q(x.abono)}</td>
                  <td className="num font-semibold">{q(x.saldoDespues)}</td>
                  {esAdmin && (
                    <td className="no-imprimir text-right">
                      <button
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                        onClick={async () => {
                          if (!confirm('¿Borrar este pago? Se recalculará el saldo.')) return
                          await borrarPago(x)
                          await anotar('borrado', `Borró un pago del ${fechaCorta(x.fecha)} (interés ${q(x.interes)}, abono ${q(x.abono)}) del préstamo ${nombreCaja(prestamo.caja)} de ${q(prestamo.monto)}`, {
                            libreta: prestamo.libreta,
                            monto: redondear(x.interes + x.abono),
                          })
                        }}
                      >
                        borrar
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            {mios.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td>Totales</td>
                  <td className="num">{q(est.totalIntereses)}</td>
                  <td className="num">{q(est.totalAbonado)}</td>
                  <td className="num">{q(est.saldo)}</td>
                  {esAdmin && <td className="no-imprimir"></td>}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {prestamo.estado === 'activo' && (
          <div className="no-imprimir flex flex-wrap gap-2 pt-1">
            <Boton variante="suave" onClick={() => setModal('pago')}>
              Registrar pago
            </Boton>
            {esAdmin && (
              <Boton variante="secundario" onClick={() => setModal('reestructurar')}>
                Reestructurar
              </Boton>
            )}
          </div>
        )}
        {esAdmin && (
          <div className="no-imprimir text-right">
            <button
              className="text-xs text-red-600 hover:underline cursor-pointer"
              onClick={async () => {
                if (todos.some((x) => x.origenId === prestamo.id))
                  return alert('Este préstamo fue reestructurado en otro. Elimine primero el préstamo nuevo.')
                if (!confirm(`¿Eliminar este préstamo de ${q(prestamo.monto)} y sus ${mios.length} pagos? No se puede deshacer.`)) return
                await db.transaction('rw', db.prestamos, db.pagos, async () => {
                  await db.pagos.where({ prestamoId: prestamo.id! }).delete()
                  await db.prestamos.delete(prestamo.id!)
                  // Si venía de una reestructuración, el préstamo original vuelve a estar activo
                  if (prestamo.origenId) await db.prestamos.update(prestamo.origenId, { estado: 'activo' })
                })
                await anotar('borrado', `Eliminó el préstamo ${nombreCaja(prestamo.caja)} de ${q(prestamo.monto)} del ${fechaCorta(prestamo.fecha)} con ${mios.length} pagos`, {
                  libreta: prestamo.libreta,
                  monto: prestamo.monto,
                })
              }}
            >
              Eliminar préstamo
            </button>
          </div>
        )}
      </div>

      <Modal abierto={modal === 'pago'} onCerrar={() => setModal(null)} titulo="Registrar pago">
        {modal === 'pago' && <FormPago prestamo={prestamo} pagos={pagos} onListo={() => setModal(null)} />}
      </Modal>
      <Modal abierto={modal === 'reestructurar'} onCerrar={() => setModal(null)} titulo="Reestructurar préstamo">
        {modal === 'reestructurar' && <FormReestructurar prestamo={prestamo} pagos={pagos} onListo={() => setModal(null)} />}
      </Modal>
    </div>
  )
}

/** Borra un pago y recalcula los saldos de los pagos siguientes. */
async function borrarPago(pago: PagoPrestamo) {
  await db.transaction('rw', db.pagos, db.prestamos, async () => {
    await db.pagos.delete(pago.id!)
    const p = await db.prestamos.get(pago.prestamoId)
    if (!p) return
    const resto = (await db.pagos.where({ prestamoId: p.id! }).toArray()).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0))
    let saldo = p.monto
    for (const r of resto) {
      saldo = redondear(saldo - r.abono)
      if (r.saldoDespues !== saldo) await db.pagos.update(r.id!, { saldoDespues: saldo })
    }
    if (p.estado === 'pagado' && saldo > 0) await db.prestamos.update(p.id!, { estado: 'activo' })
  })
}

function FormPago({ prestamo, pagos, onListo }: { prestamo: Prestamo; pagos: PagoPrestamo[]; onListo: () => void }) {
  const [fecha, setFecha] = useState(hoyISO())
  const est = estadoPrestamo(prestamo, pagos, fecha)
  const [interes, setInteres] = useState<number | ''>(est.interesSugerido)
  const [abono, setAbono] = useState<number | ''>('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const err =
          validarFecha(fecha) ??
          (fecha < prestamo.fecha ? 'La fecha del pago no puede ser antes de la fecha del préstamo.' : null) ??
          (fecha > hoyISO() ? 'La fecha del pago no puede ser en el futuro.' : null) ??
          validarMonto(interes, 'el interés', { max: Math.max(est.interesMes * 3, 1) }) ??
          validarMonto(abono, 'el abono')
        if (err) return setError(err)
        const i = Number(interes) || 0
        const a = Number(abono) || 0
        if (!i && !a) return setError('Escriba el interés o el abono.')
        if (a > est.saldo + 0.001) return setError(`El abono es mayor que el saldo (${q(est.saldo)}).`)
        const saldoDespues = redondear(est.saldo - a)
        const sesion = await db.sesiones.where({ fecha }).first()
        await db.transaction('rw', db.pagos, db.prestamos, async () => {
          await db.pagos.add({
            prestamoId: prestamo.id!,
            libreta: prestamo.libreta,
            fecha,
            sesionId: sesion?.id,
            interes: i,
            abono: a,
            saldoDespues,
            interesDoble: est.atrasado && i >= est.interesSugerido && est.interesSugerido > est.interesMes,
            nota: nota.trim() || undefined,
          })
          if (saldoDespues <= 0) await db.prestamos.update(prestamo.id!, { estado: 'pagado' })
        })
        const quien = (await db.personas.get(prestamo.libreta))?.nombre ?? `libreta ${prestamo.libreta}`
        await anotar('pago', `${quien} · ${nombreCaja(prestamo.caja)} ${fechaCorta(fecha)}: interés ${q(i)}, abono ${q(a)}, queda debiendo ${q(saldoDespues)}`, {
          libreta: prestamo.libreta,
          monto: redondear(i + a),
        })
        onListo()
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Dato etiqueta="Debe" valor={q(est.saldo)} color="text-amber-700" />
        <Dato etiqueta={est.atrasado ? 'Debía pagar el' : 'Próximo pago'} valor={fechaCorta(est.proximaReunion)} color={est.atrasado ? 'text-red-700' : ''} />
      </div>
      {est.atrasado && <Aviso tipo="alerta">Interés atrasado: se sugiere el doble ({q(est.interesSugerido)}).</Aviso>}
      <Campo etiqueta="Fecha">
        <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Interés">
          <EntradaQ valor={interes} onCambio={setInteres} />
        </Campo>
        <Campo etiqueta="Abono al préstamo">
          <EntradaQ valor={abono} onCambio={setAbono} placeholder="0.00" />
        </Campo>
      </div>
      <Campo etiqueta="Nota (opcional)">
        <Entrada value={nota} onChange={(e) => setNota(e.target.value)} />
      </Campo>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full">
        Guardar pago · {q((Number(interes) || 0) + (Number(abono) || 0))}
      </Boton>
    </form>
  )
}

/**
 * Reestructurar: se cierra el préstamo actual y se abre uno nuevo por lo que debe
 * (más dinero extra si lo pide). Regla del grupo: el último interés va a caja chica.
 */
function FormReestructurar({ prestamo, pagos, onListo }: { prestamo: Prestamo; pagos: PagoPrestamo[]; onListo: () => void }) {
  const ajustes = useAjustes()
  const [fecha, setFecha] = useState(hoyISO())
  const est = estadoPrestamo(prestamo, pagos, fecha)
  const [interesFinal, setInteresFinal] = useState<number | ''>(est.interesSugerido)
  const [extra, setExtra] = useState<number | ''>('')
  const [tasa, setTasa] = useState<number | ''>(prestamo.tasaMensual)
  const [plazo, setPlazo] = useState<number | ''>(prestamo.caja === 'chica' ? ajustes.plazoChica : ajustes.plazoGrande)
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const nuevoMonto = redondear(est.saldo + (Number(extra) || 0))

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        const err =
          validarFecha(fecha) ??
          (fecha < prestamo.fecha ? 'La fecha no puede ser antes de la fecha del préstamo.' : null) ??
          validarMonto(interesFinal, 'el último interés', { max: Math.max(est.interesMes * 3, 1) }) ??
          validarMonto(extra, 'el dinero extra', { max: ajustes.prestamoMax }) ??
          validarTasa(tasa) ??
          validarPlazo(plazo)
        if (err) return setError(err)
        if (est.saldo <= 0) return setError('Este préstamo ya no tiene saldo; no hay nada que reestructurar.')
        if (prestamo.caja === 'chica' && nuevoMonto > ajustes.prestamoMax)
          return setError(`El nuevo préstamo (${q(nuevoMonto)}) pasa del máximo de caja chica (${q(ajustes.prestamoMax)}).`)
        const sesion = await db.sesiones.where({ fecha }).first()
        await db.transaction('rw', db.pagos, db.prestamos, async () => {
          if (Number(interesFinal) > 0) {
            await db.pagos.add({
              prestamoId: prestamo.id!,
              libreta: prestamo.libreta,
              fecha,
              sesionId: sesion?.id,
              interes: Number(interesFinal),
              abono: 0,
              saldoDespues: est.saldo,
              interesACajaChica: true,
              nota: 'Último interés por reestructuración (va a caja chica)',
            })
          }
          await db.prestamos.update(prestamo.id!, { estado: 'reestructurado' })
          await db.prestamos.add({
            libreta: prestamo.libreta,
            caja: prestamo.caja,
            fecha,
            monto: nuevoMonto,
            tasaMensual: Number(tasa) || 0,
            plazoMeses: Number(plazo) || 1,
            estado: 'activo',
            origenId: prestamo.id,
            nota: nota.trim() || 'Reestructuración',
          })
        })
        const quien = (await db.personas.get(prestamo.libreta))?.nombre ?? `libreta ${prestamo.libreta}`
        await anotar(
          'prestamo',
          `${quien} reestructuró su préstamo de ${nombreCaja(prestamo.caja)}: debía ${q(est.saldo)}${Number(extra) ? ` + ${q(Number(extra))} extra` : ''} → nuevo préstamo ${q(nuevoMonto)} al ${Number(tasa)}% por ${Number(plazo)} meses; último interés ${q(Number(interesFinal) || 0)} a caja chica`,
          { libreta: prestamo.libreta, monto: nuevoMonto },
        )
        onListo()
      }}
    >
      <Aviso tipo="info">
        El préstamo actual se cierra y se abre uno nuevo por lo que debe (<b>{q(est.saldo)}</b>). Según el reglamento, <b>el último interés va para caja chica</b>.
      </Aviso>
      <Campo etiqueta="Fecha de la reestructuración">
        <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Último interés que paga" ayuda="Se anota como interés para caja chica">
          <EntradaQ valor={interesFinal} onCambio={setInteresFinal} />
        </Campo>
        <Campo etiqueta="Dinero extra que se lleva" ayuda="Déjelo vacío si solo reestructura">
          <EntradaQ valor={extra} onCambio={setExtra} placeholder="0.00" />
        </Campo>
        <Campo etiqueta="Interés mensual (%)">
          <Entrada type="number" inputMode="decimal" step="0.1" value={tasa} onChange={(e) => setTasa(e.target.value === '' ? '' : Number(e.target.value))} />
        </Campo>
        <Campo etiqueta="Periodo (meses)">
          <Entrada type="number" inputMode="numeric" value={plazo} onChange={(e) => setPlazo(e.target.value === '' ? '' : Number(e.target.value))} />
        </Campo>
      </div>
      <Campo etiqueta="Nota (opcional)">
        <Entrada value={nota} onChange={(e) => setNota(e.target.value)} />
      </Campo>
      <div className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
        Nuevo préstamo: <b>{q(nuevoMonto)}</b> al {Number(tasa) || 0}% mensual ({q(redondear((nuevoMonto * (Number(tasa) || 0)) / 100))} al mes) por {Number(plazo) || 0} meses.
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full">
        Reestructurar
      </Boton>
    </form>
  )
}

/** Formulario de préstamo nuevo. */
export function FormPrestamo({ libretaInicial, onListo }: { libretaInicial?: number; onListo: () => void }) {
  const ajustes = useAjustes()
  const [libreta, setLibreta] = useState(libretaInicial ? String(libretaInicial) : '')
  const [caja, setCaja] = useState<Caja>('chica')
  const [fecha, setFecha] = useState(hoyISO())
  const [monto, setMonto] = useState<number | ''>('')
  const [tasa, setTasa] = useState<number | ''>(ajustes.tasaChica)
  const [plazo, setPlazo] = useState<number | ''>(ajustes.plazoChica)
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [verCaja, setVerCaja] = useState(false)
  // Dinero disponible en caja (para saber si alcanza para el préstamo)
  const libro = useCaja()

  const n = Number(libreta)
  const info = useLiveQuery(async () => {
    if (!Number.isInteger(n) || n <= 0) return null
    const persona = await db.personas.get(n)
    if (!persona) return { persona: undefined, ahorrado: 0, activos: [] as Prestamo[] }
    const ahorrado = sumar(await db.asistencias.where({ libreta: n }).toArray(), (a) => a.ahorro)
    const activos = (await db.prestamos.where({ libreta: n }).toArray()).filter((p) => p.estado === 'activo')
    return { persona, ahorrado, activos }
  }, [n])

  const m = Number(monto) || 0
  const minimo = caja === 'chica' ? ajustes.prestamoMin : 0
  const interesMes = redondear((m * (Number(tasa) || 0)) / 100)

  // Lo que IMPIDE guardar (se explica junto al campo)
  const errorMonto =
    monto === '' ? null : m <= 0 ? 'Escriba un monto mayor que cero.' : m > ajustes.prestamoMax ? `El máximo es ${q(ajustes.prestamoMax)}.` : m < minimo ? `En Caja Chica el mínimo es ${q(minimo)}.` : null
  const errorPersona = !libreta ? null : !info ? null : !info.persona ? `No existe la libreta ${libreta}.` : !info.persona.activo ? 'Está retirado; no se le puede prestar.' : null

  // Lo que solo hay que tener en cuenta (no impide guardar)
  const avisos: string[] = []
  if (info?.persona && m > info.ahorrado) avisos.push(`Pide más de lo que tiene ahorrado (${q(info.ahorrado)}).`)
  if (info?.activos.length) avisos.push(`Ya tiene ${info.activos.length} préstamo${info.activos.length > 1 ? 's' : ''} activo${info.activos.length > 1 ? 's' : ''}.`)
  if (fecha > hoyISO()) avisos.push(`La fecha (${fechaCorta(fecha)}) todavía no llega.`)
  const disponible = libro ? disponibleAl(libro, fecha) : null
  if (disponible != null && m > disponible) avisos.push(`No alcanza: en caja hay ${q(disponible)} (faltan ${q(redondear(m - disponible))}).`)
  const ultimasReuniones = libro ? libro.dias.filter((r) => r.fecha <= fecha && (r.entra || r.sale)).slice(-6).reverse() : []

  const listo = !!info?.persona && info.persona.activo && m > 0 && !errorMonto

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!info?.persona) return setError('Escriba el número de libreta de quien pide el préstamo.')
    if (errorPersona) return setError(errorPersona)
    const err = validarMonto(monto, 'el monto del préstamo', { requerido: true }) ?? errorMonto ?? validarFecha(fecha, 'la fecha del préstamo') ?? validarTasa(tasa) ?? validarPlazo(plazo)
    if (err) return setError(err)
    setGuardando(true)
    await db.prestamos.add({
      libreta: n,
      caja,
      fecha,
      monto: m,
      tasaMensual: Number(tasa) || 0,
      plazoMeses: Number(plazo) || 1,
      estado: 'activo',
      nota: nota.trim() || undefined,
    })
    await anotar(
      'prestamo',
      `Préstamo a ${info.persona.nombre}: ${nombreCaja(caja)} ${q(m)} al ${Number(tasa)}% mensual por ${Number(plazo)} meses (${fechaCorta(fecha)})${avisos.length ? ` · avisos: ${avisos.join(' ')}` : ''}`,
      { libreta: n, monto: m },
    )
    onListo()
  }

  const Paso = ({ n: num, titulo }: { n: number; titulo: string }) => (
    <div className="flex items-center gap-2 mb-2">
      <span className="grid size-5 place-items-center rounded-full bg-gray-900 text-[11px] font-semibold text-white">{num}</span>
      <span className="text-sm font-medium text-gray-900">{titulo}</span>
    </div>
  )

  return (
    <form className="space-y-6" onSubmit={guardar}>
      {/* 1. Quién */}
      <div>
        <Paso n={1} titulo="¿Quién pide el préstamo?" />
        <div className="flex items-center gap-3">
          <EntradaDigitos valor={libreta} onCambio={setLibreta} max={4} placeholder="No." className="!w-24 text-lg font-semibold text-center" autoFocus={!libretaInicial} aria-label="Número de libreta" />
          <div className="flex-1 min-w-0">
            {info?.persona ? (
              <>
                <div className="font-semibold text-gray-900 truncate">{info.persona.nombre}</div>
                <div className="text-xs text-gray-500">
                  Tiene ahorrado {q(info.ahorrado)}
                  {info.activos.length > 0 && ` · ${info.activos.length} préstamo(s) activo(s)`}
                </div>
              </>
            ) : (
              <div className="text-sm text-gray-400">{errorPersona ?? 'Escriba el número de libreta'}</div>
            )}
          </div>
        </div>
        {errorPersona && info?.persona && <p className="text-xs text-red-600 mt-1.5">{errorPersona}</p>}
      </div>

      {/* 2. Caja */}
      <div>
        <Paso n={2} titulo="¿De qué caja?" />
        <div className="grid grid-cols-2 gap-2">
          {(['chica', 'grande'] as Caja[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCaja(c)
                setTasa(c === 'chica' ? ajustes.tasaChica : ajustes.tasaGrande)
                setPlazo(c === 'chica' ? ajustes.plazoChica : ajustes.plazoGrande)
              }}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                caja === c ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700' : 'border-gray-200 hover:bg-gray-50'
              }`}
            >
              <div className="text-sm font-medium text-gray-900">{nombreCaja(c)}</div>
              <div className="text-xs text-gray-500">
                {c === 'chica'
                  ? `${q(ajustes.prestamoMin)} a ${q(ajustes.prestamoMax)} · ${ajustes.plazoChica} meses`
                  : `Hasta ${q(ajustes.prestamoMax)} · interés es suyo`}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 3. Monto */}
      <div>
        <Paso n={3} titulo="¿Cuánto?" />
        <EntradaQ valor={monto} onCambio={setMonto} grande placeholder="0.00" autoFocus={!!libretaInicial} aria-label="Monto del préstamo" />
        {errorMonto ? (
          <p className="text-xs text-red-600 mt-1.5">{errorMonto}</p>
        ) : (
          <p className="text-xs text-gray-500 mt-1.5">{caja === 'chica' ? `De ${q(ajustes.prestamoMin)} a ${q(ajustes.prestamoMax)}` : `Hasta ${q(ajustes.prestamoMax)}`}</p>
        )}

        {/* Cuánto dinero hay en caja para prestar */}
        <div className="mt-3 rounded-lg border border-gray-200">
          <button type="button" onClick={() => setVerCaja(!verCaja)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left cursor-pointer">
            <Wallet className="size-4 text-gray-400" />
            <span className="flex-1 text-sm text-gray-600">Disponible en caja al {fechaCorta(fecha)}</span>
            {disponible == null ? (
              <Loader2 className="size-4 animate-spin text-gray-400" />
            ) : (
              <span className={`font-semibold tabular-nums ${m > disponible ? 'text-red-600' : 'text-gray-900'}`}>{q(disponible)}</span>
            )}
            <ChevronDown className={`size-4 text-gray-400 transition-transform ${verCaja ? 'rotate-180' : ''}`} />
          </button>
          {verCaja && (
            <div className="animate-entrada border-t border-gray-100 px-3.5 py-2">
              {ultimasReuniones.length === 0 ? (
                <p className="py-1 text-xs text-gray-400">Todavía no ha entrado dinero{libro?.saldoInicial ? ` (saldo inicial ${q(libro.saldoInicial)})` : ''}.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-400">
                      <th className="py-1 text-left font-medium">Fecha</th>
                      <th className="py-1 text-right font-medium">Entró</th>
                      <th className="py-1 text-right font-medium">Salió</th>
                      <th className="py-1 text-right font-medium">Quedó</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {ultimasReuniones.map((r) => (
                      <tr key={r.fecha}>
                        <td className="py-1 text-gray-600">{fechaMedia(r.fecha)}</td>
                        <td className="py-1 text-right text-emerald-700">{r.entra ? q(r.entra) : ''}</td>
                        <td className="py-1 text-right text-red-600">{r.sale ? q(r.sale) : ''}</td>
                        <td className="py-1 text-right font-medium text-gray-900">{q(r.disponible)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 4. Condiciones */}
      <div>
        <Paso n={4} titulo="Condiciones" />
        <div className="grid grid-cols-3 gap-3">
          <Campo etiqueta="Interés al mes">
            <div className="relative">
              <Entrada
                inputMode="decimal"
                value={tasa}
                onChange={(e) => {
                  const t = e.target.value.replace(/[^\d.]/g, '').slice(0, 4)
                  setTasa(t === '' ? '' : Number(t))
                }}
                className="pr-7"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">%</span>
            </div>
          </Campo>
          <Campo etiqueta="Meses">
            <EntradaDigitos valor={plazo === '' ? '' : String(plazo)} onCambio={(v) => setPlazo(v === '' ? '' : Number(v))} max={2} />
          </Campo>
          <Campo etiqueta="Fecha">
            <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="!px-2 text-sm" />
          </Campo>
        </div>
        <div className="mt-3">
          <Entrada value={nota} onChange={(e) => setNota(e.target.value.slice(0, 120))} placeholder="Nota (opcional)" />
        </div>
      </div>

      {/* 5. Resumen */}
      {m > 0 && !errorMonto && (
        <div className="rounded-lg bg-gray-50 p-4 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-500">Interés cada mes</span>
            <span className="font-medium tabular-nums">{q(interesMes)}</span>
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-gray-500">Interés en {Number(plazo) || 0} meses</span>
            <span className="font-medium tabular-nums">{q(redondear(interesMes * (Number(plazo) || 0)))}</span>
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-gray-500">Debe pagarlo a más tardar</span>
            <span className="font-medium">{fechaCorta(sumarMeses(fecha, Number(plazo) || 0))}</span>
          </div>
          <p className="text-xs text-gray-400 mt-2">Si abona antes, el interés baja porque se calcula sobre lo que todavía debe.</p>
        </div>
      )}

      {avisos.length > 0 && listo && (
        <Aviso tipo="alerta">
          {avisos.map((a) => (
            <div key={a}>{a}</div>
          ))}
          <div className="mt-1 text-xs opacity-80">Puede hacer el préstamo de todos modos.</div>
        </Aviso>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <Boton type="submit" grande className="w-full" disabled={!listo} cargando={guardando}>
        {avisos.length && listo ? 'Prestar de todos modos' : 'Guardar préstamo'}
      </Boton>
    </form>
  )
}
