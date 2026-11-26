import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { anotar, db, type Caja, type PagoPrestamo, type Persona, type Prestamo } from '../db'
import { validarFecha, validarMonto, validarPlazo, validarTasa } from '../lib/validar'
import { useAdmin, useAjustes } from '../lib/contexto'
import { fechaCorta, hoyISO, q, redondear, sumar } from '../lib/formato'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Aviso, Boton, Campo, Dato, Entrada, EntradaQ, Insignia, Modal, Selector } from './ui'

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
    <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden break-inside-avoid">
      <div className="flex flex-wrap items-center gap-2 bg-gray-50 px-4 py-3 border-b">
        <div className="flex-1 min-w-0">
          <div className="text-xs font-semibold uppercase text-gray-500">{nombreCaja(prestamo.caja)}</div>
          <div className="font-bold">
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
        {prestamo.nota && <p className="text-sm text-gray-600">📝 {prestamo.nota}</p>}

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
        <Dato etiqueta="Próximo interés" valor={fechaCorta(est.proximoInteres)} color={est.atrasado ? 'text-red-700' : ''} />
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
  const avisos: string[] = []
  if (info?.persona && m > info.ahorrado) avisos.push(`Pide más de lo que tiene ahorrado (${q(info.ahorrado)}). El máximo es según su ahorro.`)
  if (info?.activos.length) avisos.push(`Ya tiene ${info.activos.length} préstamo(s) activo(s).`)

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        if (!info?.persona) return setError('Escriba un número de libreta que exista.')
        if (!info.persona.activo) return setError(`${info.persona.nombre} está retirado; no se le puede prestar.`)
        const err =
          validarMonto(monto, 'el monto del préstamo', { requerido: true }) ??
          validarFecha(fecha, 'la fecha del préstamo') ??
          validarTasa(tasa) ??
          validarPlazo(plazo)
        if (err) return setError(err)
        if (m > ajustes.prestamoMax) return setError(`El monto máximo de préstamo es ${q(ajustes.prestamoMax)}.`)
        if (caja === 'chica' && m < ajustes.prestamoMin) return setError(`En caja chica el préstamo mínimo es ${q(ajustes.prestamoMin)}.`)
        if (fecha > hoyISO() && !confirm(`La fecha del préstamo (${fechaCorta(fecha)}) es en el futuro. ¿Seguro?`)) return
        if (avisos.length && !confirm(`${avisos.join('\n')}\n\n¿Desea hacer el préstamo de todos modos?`)) return
        await anotar(
          'prestamo',
          `Préstamo a ${info.persona.nombre}: ${nombreCaja(caja)} ${q(m)} al ${Number(tasa)}% mensual por ${Number(plazo)} meses (${fechaCorta(fecha)})`,
          { libreta: n, monto: m },
        )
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
        onListo()
      }}
    >
      <div className="grid grid-cols-[120px_1fr] gap-3 items-end">
        <Campo etiqueta="No. de libreta">
          <Entrada value={libreta} onChange={(e) => setLibreta(e.target.value)} inputMode="numeric" className="text-xl font-bold text-center" autoFocus={!libretaInicial} />
        </Campo>
        <div className="pb-2.5 font-semibold text-lg truncate">
          {info?.persona ? info.persona.nombre : libreta ? <span className="text-red-600 text-sm">No existe</span> : ''}
        </div>
      </div>
      {info?.persona && <p className="text-sm text-gray-600 -mt-2">Tiene ahorrado {q(info.ahorrado)}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Caja">
          <Selector
            value={caja}
            onChange={(e) => {
              const c = e.target.value as Caja
              setCaja(c)
              setTasa(c === 'chica' ? ajustes.tasaChica : ajustes.tasaGrande)
              setPlazo(c === 'chica' ? ajustes.plazoChica : ajustes.plazoGrande)
            }}
          >
            <option value="chica">Caja Chica</option>
            <option value="grande">Caja Grande</option>
          </Selector>
        </Campo>
        <Campo etiqueta="Fecha del préstamo">
          <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
        <Campo etiqueta="Monto del préstamo">
          <EntradaQ valor={monto} onCambio={setMonto} autoFocus={!!libretaInicial} />
        </Campo>
        <Campo etiqueta="Interés mensual (%)">
          <Entrada type="number" inputMode="decimal" step="0.1" value={tasa} onChange={(e) => setTasa(e.target.value === '' ? '' : Number(e.target.value))} />
        </Campo>
        <Campo etiqueta="Periodo (meses)">
          <Entrada type="number" inputMode="numeric" value={plazo} onChange={(e) => setPlazo(e.target.value === '' ? '' : Number(e.target.value))} />
        </Campo>
        <Campo etiqueta="Nota (opcional)">
          <Entrada value={nota} onChange={(e) => setNota(e.target.value)} />
        </Campo>
      </div>
      {m > 0 && (
        <div className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
          Interés al mes: <b>{q(redondear((m * (Number(tasa) || 0)) / 100))}</b> · En {Number(plazo) || 0} meses:{' '}
          <b>{q(redondear(((m * (Number(tasa) || 0)) / 100) * (Number(plazo) || 0)))}</b>
          <span className="block text-xs text-emerald-800 mt-0.5">Si abona antes, el interés baja porque se calcula sobre lo que todavía debe.</span>
        </div>
      )}
      {avisos.map((a) => (
        <Aviso key={a} tipo="alerta">
          {a}
        </Aviso>
      ))}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full">
        Guardar préstamo
      </Boton>
    </form>
  )
}
