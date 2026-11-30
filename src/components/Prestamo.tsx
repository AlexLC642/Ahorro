import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotar, db, type Caja, type PagoPrestamo, type Persona, type Prestamo } from '../db'
import { validarFecha, validarMonto, validarPlazo, validarTasa } from '../lib/validar'
import { disponibleAl, useCaja } from '../lib/caja'
import { Loader2, Wallet } from 'lucide-react'
import { useAdmin, useAjustes } from '../lib/contexto'
import { fechaCorta, fechaMedia, hoyISO, q, redondear, sumar, sumarMeses } from '../lib/formato'
import { estadoPrestamo, nombreCaja, ordinal, reunionParaPagar } from '../lib/prestamos'
import { sesionSugerida } from '../lib/sesiones'
import { HILO_CAJA, InsigniaCaja } from './Cajas'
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
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null)
  const [borrando, setBorrando] = useState(false)
  const est = estadoPrestamo(prestamo, pagos)
  const mios = pagos.filter((x) => x.prestamoId === prestamo.id).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0))
  const origen = prestamo.origenId ? todos.find((x) => x.id === prestamo.origenId) : undefined

  return (
    <div className="rounded-md border border-gray-200 bg-white overflow-hidden break-inside-avoid">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-gray-100">
        <div className="flex-1 min-w-0">
          <div className="text-[13px] text-gray-500">{nombreCaja(prestamo.caja)}</div>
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
        {prestamo.registradoPor && (
          <p className="text-[13px] text-gray-500">
            Registrado por <b className="font-medium text-gray-700">{prestamo.registradoPor}</b>
          </p>
        )}
        {origen && <p className="text-[15px] text-gray-500">Viene de reestructurar el préstamo del {fechaCorta(origen.fecha)} ({q(origen.monto)}).</p>}
        {prestamo.nota && <p className="text-[15px] text-gray-500">Nota: {prestamo.nota}</p>}

        {/* Calendario de pagos de interés: uno cada mes */}
        {est.cuotas.length > 0 && (
          <div>
            <div className="text-[13px] font-medium text-gray-500 mb-2">Pagos de interés (uno cada mes)</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {est.cuotas.map((c) => (
                <div
                  key={c.numero}
                  className={`rounded-md border px-3 py-2 ${
                    c.estado === 'pagado'
                      ? 'border-anil-200 bg-anil-50/50'
                      : c.estado === 'atrasado'
                        ? 'border-grana-200 bg-grana-50/60'
                        : c.estado === 'toca'
                          ? 'border-gray-900'
                          : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-500">Mes {c.numero}</span>
                    <span
                      className={
                        c.estado === 'pagado' ? 'text-anil-700' : c.estado === 'atrasado' ? 'text-grana-700 font-medium' : c.estado === 'toca' ? 'text-gray-900 font-medium' : 'text-gray-500'
                      }
                    >
                      {{ pagado: 'Pagado', atrasado: 'Atrasado', toca: 'Próximo', pendiente: 'Pendiente' }[c.estado]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[15px] font-medium text-gray-900">{fechaMedia(c.reunion)}</div>
                  {c.reunion !== c.fecha && <div className="text-[11px] text-gray-500">se cumple el {fechaCorta(c.fecha)}</div>}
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
                  <td colSpan={5} className="text-gray-500 text-center">
                    Sin pagos todavía
                  </td>
                </tr>
              )}
              {mios.map((x) => (
                <tr key={x.id}>
                  <td>
                    {fechaCorta(x.fecha)}
                    {x.interesDoble && <span className="ml-1 text-[13px] text-grana-700">(doble)</span>}
                    {x.interesACajaChica && <span className="ml-1 text-[13px] text-anil-700">(interés a caja chica)</span>}
                    {x.registradoPor && <span className="block text-[11px] text-gray-500">cobró {x.registradoPor}</span>}
                  </td>
                  <td className="num">{q(x.interes)}</td>
                  <td className="num">{q(x.abono)}</td>
                  <td className="num font-semibold">{q(x.saldoDespues)}</td>
                  {esAdmin && (
                    <td className="no-imprimir text-right">
                      <button
                        type="button"
                        disabled={borrando}
                        className="h-9 rounded-md px-2.5 text-[14px] font-medium text-grana-700 hover:bg-grana-50 hover:underline cursor-pointer disabled:opacity-40"
                        onClick={async () => {
                          if (!confirm(`¿Borrar el pago del ${fechaCorta(x.fecha)} (interés ${q(x.interes)}, abono ${q(x.abono)}) de este préstamo de ${nombreCaja(prestamo.caja)}? Se recalculará el saldo y no se puede deshacer.`)) return
                          setErrorBorrar(null)
                          setBorrando(true)
                          try {
                            await borrarPago(x)
                            await anotar('borrado', `Borró un pago del ${fechaCorta(x.fecha)} (interés ${q(x.interes)}, abono ${q(x.abono)}) del préstamo ${nombreCaja(prestamo.caja)} de ${q(prestamo.monto)}`, {
                              libreta: prestamo.libreta,
                              monto: redondear(x.interes + x.abono),
                            })
                          } catch (err) {
                            setErrorBorrar(`No se pudo borrar el pago. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
                          } finally {
                            setBorrando(false)
                          }
                        }}
                      >
                        Borrar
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
            <Boton variante="secundario" onClick={() => setModal('reestructurar')}>
              Ampliar (reestructurar)
            </Boton>
          </div>
        )}
        {errorBorrar && <Aviso tipo="error">{errorBorrar}</Aviso>}
        {esAdmin && (
          <div className="no-imprimir text-right">
            <button
              type="button"
              disabled={borrando}
              className="h-9 rounded-md px-2.5 text-[14px] font-medium text-grana-700 hover:bg-grana-50 hover:underline cursor-pointer disabled:opacity-40"
              onClick={async () => {
                setErrorBorrar(null)
                if (todos.some((x) => x.origenId === prestamo.id)) {
                  setErrorBorrar('Este préstamo fue reestructurado en otro. Elimine primero el préstamo nuevo.')
                  return
                }
                if (!confirm(`¿Eliminar el préstamo de ${nombreCaja(prestamo.caja)} por ${q(prestamo.monto)} (${fechaCorta(prestamo.fecha)}) junto con sus ${mios.length} ${mios.length === 1 ? 'pago' : 'pagos'}? No se puede deshacer.`)) return
                setBorrando(true)
                try {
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
                } catch (err) {
                  setErrorBorrar(`No se pudo eliminar el préstamo. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
                } finally {
                  setBorrando(false)
                }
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
      <Modal abierto={modal === 'reestructurar'} onCerrar={() => setModal(null)} titulo="Ampliar préstamo (reestructurar)" ancho="max-w-3xl">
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

/** Pago de interés y/o abono a un préstamo (desde la libreta o desde la página de su caja). */
export function FormPago({ prestamo, pagos, onListo }: { prestamo: Prestamo; pagos: PagoPrestamo[]; onListo: () => void }) {
  const [fecha, setFecha] = useState(hoyISO())
  const est = estadoPrestamo(prestamo, pagos, fecha)
  const [interes, setInteres] = useState<number | ''>(est.interesSugerido)
  const [abono, setAbono] = useState<number | ''>('')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (guardando) return
        setError(null)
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
        setGuardando(true)
        try {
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
        } catch (err) {
          setError(`No se pudo guardar el pago. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
          setGuardando(false)
        }
      }}
    >
      <div className={`rounded-md border border-gray-200 border-t-4 ${HILO_CAJA[prestamo.caja].borde} px-4 py-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <InsigniaCaja caja={prestamo.caja} />
          <span className="text-[15px] font-semibold text-gray-900">Debe {q(est.saldo)}</span>
          <span className="text-[14px] text-gray-600">· interés del mes {q(est.interesMes)}</span>
        </div>
        <p className={`mt-1 text-[14px] ${est.atrasado ? 'font-medium text-grana-700' : 'text-gray-600'}`}>
          {est.atrasado
            ? `Se pasó la fecha de pago (${fechaCorta(est.proximaReunion)}): paga interés doble, ${q(est.interesSugerido)}.`
            : `Próximo pago de interés: ${fechaCorta(est.proximaReunion)}.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-[15px] font-medium text-gray-800">Pago de interés</span>
          <EntradaQ valor={interes} onCambio={setInteres} placeholder="0.00" aria-label="Pago de interés" />
          <div className="mt-1 flex flex-wrap gap-x-1 gap-y-0.5 whitespace-nowrap">
            <button type="button" onClick={() => setInteres(est.interesMes)} className="inline-flex h-9 items-center rounded-md px-2.5 text-[15px] font-medium text-anil-700 hover:bg-gray-100 cursor-pointer">
              Normal {q(est.interesMes)}
            </button>
            {est.atrasado && (
              <button type="button" onClick={() => setInteres(est.interesSugerido)} className="inline-flex h-9 items-center rounded-md px-2.5 text-[15px] font-medium text-grana-700 hover:bg-gray-100 cursor-pointer">
                Doble {q(est.interesSugerido)}
              </button>
            )}
            <button type="button" onClick={() => setInteres('')} className="inline-flex h-9 items-center rounded-md px-2.5 text-[15px] text-gray-600 hover:bg-gray-100 cursor-pointer">
              Sin interés
            </button>
          </div>
        </div>
        <div>
          <span className="mb-1.5 block text-[15px] font-medium text-gray-800">Abono al préstamo</span>
          <EntradaQ valor={abono} onCambio={setAbono} placeholder="0.00" aria-label="Abono al préstamo" />
          <button type="button" onClick={() => setAbono(est.saldo)} className="mt-1 inline-flex h-9 items-center rounded-md px-2.5 text-[15px] font-medium text-anil-700 hover:bg-gray-100 cursor-pointer">
            Pagar todo {q(est.saldo)}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Fecha">
          <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="!px-2.5 text-[15px]" />
        </Campo>
        <Campo etiqueta="Nota (opcional)">
          <Entrada value={nota} onChange={(e) => setNota(e.target.value.slice(0, 120))} />
        </Campo>
      </div>
      <dl className="rounded-md bg-gray-50 px-4 py-3 text-[15px]">
        <div className="flex justify-between gap-3">
          <dt className="text-gray-600">Paga hoy</dt>
          <dd className="font-semibold tabular-nums text-gray-900">{q((Number(interes) || 0) + (Number(abono) || 0))}</dd>
        </div>
        <div className="mt-1 flex justify-between gap-3">
          <dt className="text-gray-600">Queda debiendo</dt>
          <dd className="tabular-nums text-gray-900">{q(Math.max(0, redondear(est.saldo - (Number(abono) || 0))))}</dd>
        </div>
      </dl>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        Guardar pago · {q((Number(interes) || 0) + (Number(abono) || 0))}
      </Boton>
    </form>
  )
}

/** Plazo máximo de una reestructuración (ampliación): 3 meses más, en las dos cajas */
const MESES_REESTRUCTURA = 3

/**
 * Reestructurar = ampliar el préstamo: la persona pide más dinero sobre lo que todavía debe.
 * Se cierra el préstamo actual y se abre uno nuevo por (lo que debe + lo que se amplía), a 3 meses como máximo.
 * Regla del grupo: el último interés del préstamo que se cierra va a Caja Chica.
 */
function FormReestructurar({ prestamo, pagos, onListo }: { prestamo: Prestamo; pagos: PagoPrestamo[]; onListo: () => void }) {
  const ajustes = useAjustes()
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [], [])
  const reunion = sesionSugerida(sesiones)
  const [fechaElegida, setFecha] = useState<string | null>(null)
  const fecha = fechaElegida ?? reunion?.fecha ?? hoyISO()
  const est = estadoPrestamo(prestamo, pagos, fecha)
  const [interesFinal, setInteresFinal] = useState<number | ''>(est.interesSugerido)
  const [extra, setExtra] = useState<number | ''>('')
  const [tasa, setTasa] = useState<number | ''>(prestamo.tasaMensual)
  const [plazo, setPlazo] = useState<number>(MESES_REESTRUCTURA)
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const libro = useCaja()

  const masDinero = Number(extra) || 0
  const nuevoMonto = redondear(est.saldo + masDinero)
  const interesMes = redondear((nuevoMonto * (Number(tasa) || 0)) / 100)
  const disponible = libro ? disponibleAl(libro, fecha) : null
  const errorExtra =
    extra === '' ? null : masDinero <= 0 ? 'Escriba cuánto más se lleva.' : nuevoMonto > ajustes.prestamoMax ? `El nuevo préstamo (${q(nuevoMonto)}) pasa del máximo (${q(ajustes.prestamoMax)}).` : null
  const listo = est.saldo > 0 && masDinero > 0 && !errorExtra

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (est.saldo <= 0) return setError('Este préstamo ya no tiene saldo; no hay nada que ampliar.')
    const err =
      validarFecha(fecha) ??
      (fecha < prestamo.fecha ? 'La fecha no puede ser antes de la fecha del préstamo.' : null) ??
      validarMonto(interesFinal, 'el último interés', { max: Math.max(est.interesMes * 3, 1) }) ??
      validarMonto(extra, 'lo que se amplía', { requerido: true, max: ajustes.prestamoMax }) ??
      errorExtra ??
      validarTasa(tasa) ??
      (plazo < 1 || plazo > MESES_REESTRUCTURA ? `La reestructuración es de 1 a ${MESES_REESTRUCTURA} meses.` : null)
    if (err) return setError(err)
    if (disponible != null && masDinero > disponible && !confirm(`En caja hay ${q(disponible)} y se amplía ${q(masDinero)}. ¿Hacerlo de todos modos?`)) return
    if (guardando) return
    setGuardando(true)
    try {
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
            nota: 'Último interés por reestructuración (va a Caja Chica)',
          })
        }
        await db.prestamos.update(prestamo.id!, { estado: 'reestructurado' })
        await db.prestamos.add({
          libreta: prestamo.libreta,
          caja: prestamo.caja,
          fecha,
          monto: nuevoMonto,
          tasaMensual: Number(tasa) || 0,
          plazoMeses: plazo,
          estado: 'activo',
          origenId: prestamo.id,
          nota: nota.trim() || `Ampliación de ${q(masDinero)}`,
        })
      })
      const quien = (await db.personas.get(prestamo.libreta))?.nombre ?? `libreta ${prestamo.libreta}`
      await anotar(
        'prestamo',
        `${quien} amplió su préstamo de ${nombreCaja(prestamo.caja)} (reestructuración): debía ${q(est.saldo)} + ${q(masDinero)} más → nuevo préstamo ${q(nuevoMonto)} al ${Number(tasa)}% por ${plazo} meses; último interés ${q(Number(interesFinal) || 0)} a Caja Chica`,
        { libreta: prestamo.libreta, monto: nuevoMonto },
      )
      onListo()
    } catch (err) {
      setError(`No se pudo ampliar el préstamo. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
      setGuardando(false)
    }
  }

  const etiqueta = 'block text-[15px] font-medium text-gray-800 mb-1.5'

  return (
    <form onSubmit={guardar} className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-5">
        <div className={`rounded-md border border-gray-200 border-t-4 ${HILO_CAJA[prestamo.caja].borde} px-4 py-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <InsigniaCaja caja={prestamo.caja} />
            <span className="text-[15px] font-semibold text-gray-900">Debe {q(est.saldo)}</span>
          </div>
          <p className="mt-1 text-[14px] text-gray-600">
            Se cierra este préstamo y se abre uno nuevo por lo que debe más lo que se amplía, a {MESES_REESTRUCTURA} meses como máximo. El último interés va a Caja Chica.
          </p>
        </div>

        <div>
          <label htmlFor="amplia" className={etiqueta}>
            ¿Cuánto más se lleva?
          </label>
          <EntradaQ id="amplia" valor={extra} onCambio={setExtra} grande placeholder="0.00" autoFocus aria-label="Cuánto más se lleva" />
          <p className={`mt-1.5 text-[13px] ${errorExtra ? 'font-medium text-grana-700' : 'text-gray-500'}`}>{errorExtra ?? `El préstamo nuevo no puede pasar de ${q(ajustes.prestamoMax)}`}</p>
        </div>

        <div>
          <span className={etiqueta}>Plazo nuevo</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Plazo en meses">
            {Array.from({ length: MESES_REESTRUCTURA }, (_, i) => i + 1).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={plazo === m}
                onClick={() => setPlazo(m)}
                className={`h-11 min-w-[5.5rem] rounded-md border px-3 text-[15px] font-medium cursor-pointer transition-colors ${
                  plazo === m ? 'border-anil-700 bg-anil-700 text-white' : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                {m} {m === 1 ? 'mes' : 'meses'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1.35fr)]">
          <Campo etiqueta="Último interés" ayuda="Va a Caja Chica">
            <EntradaQ valor={interesFinal} onCambio={setInteresFinal} />
          </Campo>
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
                aria-label="Interés al mes en porcentaje"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
            </div>
          </Campo>
          <div className="col-span-2 sm:col-span-1">
            <Campo etiqueta="Fecha">
              <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="!px-2.5 text-[15px]" />
            </Campo>
          </div>
        </div>
        <Entrada value={nota} onChange={(e) => setNota(e.target.value.slice(0, 120))} placeholder="Nota (opcional)" aria-label="Nota" />
      </div>

      <aside className="border-t border-gray-200 pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-8" aria-live="polite">
        <h3 className="text-[15px] font-semibold text-gray-900">Préstamo nuevo</h3>
        <dl className="mt-3 space-y-2 text-[15px]">
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Debe ahora</dt>
            <dd className="tabular-nums text-gray-900">{q(est.saldo)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">+ Se amplía</dt>
            <dd className="tabular-nums text-gray-900">{q(masDinero)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t-2 border-gray-900 pt-2">
            <dt className="font-semibold text-gray-900">Nuevo préstamo</dt>
            <dd className="angosta text-[26px] font-bold leading-none tabular-nums text-gray-900">{q(nuevoMonto)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Interés cada mes</dt>
            <dd className="tabular-nums text-gray-900">{q(interesMes)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Primer interés</dt>
            <dd className="text-gray-900">{fechaMedia(reunionParaPagar(sumarMeses(fecha, 1)))}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Paga todo a más tardar</dt>
            <dd className="text-gray-900">{fechaMedia(sumarMeses(fecha, plazo))}</dd>
          </div>
        </dl>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-2.5 text-[14px]">
          <span className="flex items-center gap-1.5 text-gray-600">
            <Wallet className="size-4" /> En caja al {fechaMedia(fecha).slice(4)}
          </span>
          <span className={`font-semibold tabular-nums ${disponible != null && masDinero > disponible ? 'text-grana-700' : 'text-gray-900'}`}>{disponible == null ? '…' : q(disponible)}</span>
        </div>
      </aside>

      <div className="space-y-3 md:col-span-2">
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Boton type="submit" grande className="w-full" disabled={!listo} cargando={guardando}>
          {listo ? `Ampliar a ${q(nuevoMonto)} por ${plazo} ${plazo === 1 ? 'mes' : 'meses'}` : 'Escriba cuánto más se lleva'}
        </Boton>
      </div>
    </form>
  )
}

/**
 * Formulario de préstamo nuevo.
 * Desde Caja Chica o Caja Grande la caja ya viene puesta (no se puede cambiar por error);
 * desde la libreta de una persona se elige. A la derecha, el resumen se arma mientras se escribe.
 */
export function FormPrestamo({ libretaInicial, cajaInicial, onListo }: { libretaInicial?: number; cajaInicial?: Caja; onListo: () => void }) {
  const ajustes = useAjustes()
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [], [])
  // Los préstamos se entregan en la reunión: la fecha empieza en la reunión de hoy o la próxima
  const reunion = sesionSugerida(sesiones)
  const [libreta, setLibreta] = useState(libretaInicial ? String(libretaInicial) : '')
  const [caja, setCaja] = useState<Caja>(cajaInicial ?? 'chica')
  const [fechaElegida, setFecha] = useState<string | null>(null)
  const fecha = fechaElegida ?? reunion?.fecha ?? hoyISO()
  const [monto, setMonto] = useState<number | ''>('')
  const [tasa, setTasa] = useState<number | ''>(cajaInicial === 'grande' ? ajustes.tasaGrande : ajustes.tasaChica)
  const [plazo, setPlazo] = useState<number | ''>(cajaInicial === 'grande' ? ajustes.plazoGrande : ajustes.plazoChica)
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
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

  const elegirCaja = (c: Caja) => {
    setCaja(c)
    setTasa(c === 'chica' ? ajustes.tasaChica : ajustes.tasaGrande)
    setPlazo(c === 'chica' ? ajustes.plazoChica : ajustes.plazoGrande)
  }

  const m = Number(monto) || 0
  const meses = Number(plazo) || 0
  const minimo = caja === 'chica' ? ajustes.prestamoMin : 0
  const interesMes = redondear((m * (Number(tasa) || 0)) / 100)
  const rango = caja === 'chica' ? `De ${q(ajustes.prestamoMin)} a ${q(ajustes.prestamoMax)}` : `Hasta ${q(ajustes.prestamoMax)}`
  const reglas = caja === 'chica' ? `${rango} · los intereses se reparten entre todos al cierre` : `${rango} · los intereses se le devuelven a quien los pagó`

  // Lo que IMPIDE guardar (se explica junto al campo)
  const errorMonto =
    monto === '' ? null : m <= 0 ? 'Escriba un monto mayor que cero.' : m > ajustes.prestamoMax ? `El máximo es ${q(ajustes.prestamoMax)}.` : m < minimo ? `En Caja Chica el mínimo es ${q(minimo)}.` : null
  const errorPersona = !libreta ? null : !info ? null : !info.persona ? `No hay nadie con la libreta ${libreta}.` : !info.persona.activo ? 'Está retirado; no se le puede prestar.' : null

  // Lo que solo hay que tener en cuenta (no impide guardar)
  const disponible = libro ? disponibleAl(libro, fecha) : null
  const avisos: string[] = []
  if (info?.persona && m > info.ahorrado) avisos.push(`Pide más de lo que tiene ahorrado (${q(info.ahorrado)}).`)
  if (info?.activos.length) avisos.push(`Ya tiene ${info.activos.length} préstamo${info.activos.length > 1 ? 's' : ''} activo${info.activos.length > 1 ? 's' : ''}.`)
  if (disponible != null && m > disponible) avisos.push(`No alcanza: en caja hay ${q(disponible)} (faltan ${q(redondear(m - disponible))}).`)

  const listo = !!info?.persona && info.persona.activo && m > 0 && !errorMonto
  const rapidos = caja === 'chica' ? [1000, 2000, 3000, 5000] : [500, 1000, 2000, 5000]
  const esReunion = sesiones.some((s) => s.fecha === fecha && s.estado !== 'cancelada')

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!info?.persona) return setError('Escriba el número de libreta de quien pide el préstamo.')
    if (errorPersona) return setError(errorPersona)
    const err = validarMonto(monto, 'el monto del préstamo', { requerido: true }) ?? errorMonto ?? validarFecha(fecha, 'la fecha del préstamo') ?? validarTasa(tasa) ?? validarPlazo(plazo)
    if (err) return setError(err)
    if (guardando) return
    setGuardando(true)
    try {
      await db.prestamos.add({
        libreta: n,
        caja,
        fecha,
        monto: m,
        tasaMensual: Number(tasa) || 0,
        plazoMeses: meses || 1,
        estado: 'activo',
        nota: nota.trim() || undefined,
      })
      await anotar(
        'prestamo',
        `Préstamo para ${info.persona.nombre} (libreta ${n}): ${nombreCaja(caja)} ${q(m)} al ${Number(tasa)}% mensual por ${meses} meses (${fechaCorta(fecha)})${avisos.length ? ` · avisos: ${avisos.join(' ')}` : ''}`,
        { libreta: n, monto: m },
      )
      onListo()
    } catch (err) {
      setError(`No se pudo guardar el préstamo. ${err instanceof Error ? err.message : 'Intente de nuevo.'}`)
      setGuardando(false)
    }
  }

  const etiqueta = 'block text-[15px] font-medium text-gray-800 mb-1.5'

  return (
    <form onSubmit={guardar} className="grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="min-w-0 space-y-5">
        {/* Caja: fija si se viene de su sección; si no, se elige */}
        {cajaInicial ? (
          <div className={`rounded-md border border-gray-200 border-t-4 ${HILO_CAJA[caja].borde} px-4 py-3`}>
            <div className="flex flex-wrap items-center gap-2">
              <InsigniaCaja caja={caja} />
              <span className="text-[15px] font-semibold text-gray-900">
                {Number(tasa) || 0}% al mes · {meses} {meses === 1 ? 'mes' : 'meses'}
              </span>
            </div>
            <p className="mt-1 text-[14px] text-gray-600">{reglas}</p>
          </div>
        ) : (
          <div>
            <span className={etiqueta}>Caja</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Caja del préstamo">
              {(['chica', 'grande'] as Caja[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={caja === c}
                  onClick={() => elegirCaja(c)}
                  className={`rounded-md border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                    caja === c ? 'border-gray-900 bg-white ring-1 ring-gray-900' : 'border-dashed border-gray-300 bg-white hover:bg-gray-50'
                  }`}
                >
                  <InsigniaCaja caja={c} />
                  <span className="mt-1.5 block text-[13px] leading-snug text-gray-600">{c === 'chica' ? 'Los intereses se reparten' : 'Los intereses vuelven a quien paga'}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Quién */}
        <div>
          <label htmlFor="prestamo-libreta" className={etiqueta}>
            ¿Quién lo pide?
          </label>
          <div className="flex items-center gap-3">
            <EntradaDigitos
              id="prestamo-libreta"
              valor={libreta}
              onCambio={setLibreta}
              max={4}
              placeholder="No."
              className="angosta !h-14 !w-24 text-center !text-[26px] font-bold"
              autoFocus={!libretaInicial}
              aria-label="Número de libreta"
            />
            <div className="min-w-0 flex-1">
              {info?.persona ? (
                <>
                  <div className="truncate text-[17px] font-semibold text-gray-900">{info.persona.nombre}</div>
                  <div className="text-[14px] text-gray-600">
                    Ahorrado {q(info.ahorrado)}
                    {info.activos.length > 0 && ` · ${info.activos.length} préstamo${info.activos.length > 1 ? 's' : ''} activo${info.activos.length > 1 ? 's' : ''}`}
                  </div>
                </>
              ) : (
                <div className={`text-[15px] ${errorPersona ? 'text-grana-700' : 'text-gray-500'}`}>{errorPersona ?? 'Escriba el número de libreta'}</div>
              )}
            </div>
          </div>
          {errorPersona && info?.persona && <p className="mt-1.5 text-[14px] text-grana-700">{errorPersona}</p>}
        </div>

        {/* Cuánto */}
        <div>
          <label htmlFor="prestamo-monto" className={etiqueta}>
            ¿Cuánto?
          </label>
          <EntradaQ id="prestamo-monto" valor={monto} onCambio={setMonto} grande placeholder="0.00" autoFocus={!!libretaInicial} aria-label="Monto del préstamo" />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {rapidos.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setMonto(v)}
                className={`h-10 rounded-md border px-3 text-[14px] font-medium tabular-nums cursor-pointer transition-colors ${
                  m === v ? 'border-anil-700 bg-anil-700 text-white' : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                {q(v).replace('.00', '')}
              </button>
            ))}
            <span className={`ml-auto text-[13px] ${errorMonto ? 'font-medium text-grana-700' : 'text-gray-500'}`}>{errorMonto ?? rango}</span>
          </div>
        </div>

        {/* Condiciones */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[6.5rem_6.5rem_minmax(0,1fr)]">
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
                aria-label="Interés al mes en porcentaje"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
            </div>
          </Campo>
          <Campo etiqueta="Meses">
            <EntradaDigitos valor={plazo === '' ? '' : String(plazo)} onCambio={(v) => setPlazo(v === '' ? '' : Number(v))} max={2} aria-label="Plazo en meses" />
          </Campo>
          <div className="col-span-2 sm:col-span-1">
            <Campo etiqueta="Fecha de entrega" ayuda={esReunion ? 'Día de reunión' : <span className="text-maiz-700">No es día de reunión</span>}>
              <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="!px-2.5 text-[15px]" />
            </Campo>
          </div>
        </div>
        <Entrada value={nota} onChange={(e) => setNota(e.target.value.slice(0, 120))} placeholder="Nota (opcional)" aria-label="Nota" />
      </div>

      {/* Resumen que se arma mientras se escribe */}
      <aside className="border-t border-gray-200 pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-8" aria-live="polite">
        <h3 className="text-[15px] font-semibold text-gray-900">Resumen</h3>
        <dl className="mt-3 space-y-2 text-[15px]">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-gray-600">Se presta</dt>
            <dd className="angosta text-[26px] font-bold leading-none tabular-nums text-gray-900">{q(m)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Interés cada mes</dt>
            <dd className="tabular-nums text-gray-900">{q(interesMes)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">
              Interés en {meses} {meses === 1 ? 'mes' : 'meses'}
            </dt>
            <dd className="tabular-nums text-gray-900">{q(redondear(interesMes * meses))}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Primer interés</dt>
            <dd className="text-gray-900">{fechaMedia(reunionParaPagar(sumarMeses(fecha, 1)))}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-gray-600">Paga todo a más tardar</dt>
            <dd className="text-gray-900">{fechaMedia(sumarMeses(fecha, meses))}</dd>
          </div>
        </dl>
        <div className="mt-4 border-t-2 border-gray-900 pt-3 text-[15px]">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-gray-600">
              <Wallet className="size-4" /> En caja al {fechaMedia(fecha).slice(4)}
            </span>
            <span className="tabular-nums text-gray-900">{disponible == null ? <Loader2 className="size-4 animate-spin" /> : q(disponible)}</span>
          </div>
          {disponible != null && m > 0 && (
            <div className="mt-1 flex justify-between gap-3">
              <span className="text-gray-600">Queda después</span>
              <span className={`font-semibold tabular-nums ${disponible - m < 0 ? 'text-grana-700' : 'text-gray-900'}`}>{q(redondear(disponible - m))}</span>
            </div>
          )}
        </div>
        <p className="mt-3 text-[13px] leading-snug text-gray-500">Si abona antes, el interés baja porque se calcula sobre lo que todavía debe. Si se pasa la fecha de pago, paga interés doble.</p>
      </aside>

      <div className="space-y-3 md:col-span-2">
        {avisos.length > 0 && listo && (
          <Aviso tipo="alerta">
            {avisos.map((a) => (
              <div key={a}>{a}</div>
            ))}
            <div className="mt-1 text-[13px] opacity-80">Puede hacer el préstamo de todos modos.</div>
          </Aviso>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Boton type="submit" grande className="w-full" disabled={!listo} cargando={guardando}>
          {!listo ? 'Escriba la libreta y el monto' : avisos.length ? `Prestar ${q(m)} de todos modos` : `Prestar ${q(m)} de ${nombreCaja(caja)}`}
        </Boton>
      </div>
    </form>
  )
}
