import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { useAdmin } from '../lib/contexto'
import { validarMonto } from '../lib/validar'
import { anotar, db, NOMBRE_MULTA, type Ajustes, type Asistencia, type Multa, type PagoPrestamo, type Persona, type Prestamo, type Sesion, type TipoMulta } from '../db'
import { fechaCorta, fechaMedia, horaActual, hoyISO, q, redondear, sumar, sumarDias } from '../lib/formato'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Aviso, Boton, Casilla, Dato, EntradaQ, Insignia, Tarjeta } from './ui'

/** Multas que se generan en el mismo registro del día (se recalculan al guardar). */
const AUTO: TipoMulta[] = ['tarde', 'sin_libreta', 'perdida_libreta', 'no_ahorro', 'no_asistio']
const esAuto = (m: Multa, sesionId: number) => m.sesionId === sesionId && AUTO.includes(m.tipo)

interface Props {
  persona: Persona
  sesion: Sesion
  ajustes: Ajustes
  onListo: (mensaje?: string) => void
}

export default function PanelPersona(props: Props) {
  const { persona, sesion } = props
  const datos = useLiveQuery(async () => {
    const libreta = persona.libreta
    const [existente, multas, prestamos, pagos, asistencias] = await Promise.all([
      db.asistencias.where('[sesionId+libreta]').equals([sesion.id!, libreta]).first(),
      db.multas.where({ libreta }).toArray(),
      db.prestamos.where({ libreta }).toArray(),
      db.pagos.where({ libreta }).toArray(),
      db.asistencias.where({ libreta }).toArray(),
    ])
    return { existente, multas, prestamos, pagos, asistencias }
  }, [persona.libreta, sesion.id])

  if (!datos) return <Tarjeta>Cargando…</Tarjeta>
  return <Formulario {...props} {...datos} />
}

function Formulario({
  persona,
  sesion,
  ajustes,
  onListo,
  existente,
  multas,
  prestamos,
  pagos,
  asistencias,
}: Props & { existente?: Asistencia; multas: Multa[]; prestamos: Prestamo[]; pagos: PagoPrestamo[]; asistencias: Asistencia[] }) {
  const { esAdmin } = useAdmin()
  const sid = sesion.id!
  const esHoy = sesion.fecha === hoyISO()
  const hora = existente?.hora ?? (esHoy ? horaActual() : '')
  const autoTarde = esHoy && hora > ajustes.horaLimite
  const fueraDeHorario = esHoy && !existente && hora > ajustes.horaCierre

  const multasHoyAuto = multas.filter((m) => esAuto(m, sid))
  const pendientes = multas.filter((m) => !m.pagada && !esAuto(m, sid))
  const pagadasAqui = multas.filter((m) => m.pagada && m.sesionPagoId === sid && !esAuto(m, sid))
  const tiene = (t: TipoMulta) => multasHoyAuto.some((m) => m.tipo === t)

  const activos = prestamos.filter((p) => p.estado === 'activo').sort((a, b) => a.fecha.localeCompare(b.fecha))
  const numeroDe = (p: Prestamo) =>
    prestamos.filter((x) => x.caja === p.caja).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0)).findIndex((x) => x.id === p.id) + 1

  const anteriores = asistencias.filter((a) => a.sesionId !== sid)
  const totalAhorrado = sumar(anteriores, (a) => a.ahorro)
  const ultimoAhorro = [...anteriores].sort((a, b) => (b.id ?? 0) - (a.id ?? 0)).find((a) => a.ahorro > 0)?.ahorro

  // ---- Estado del formulario ----
  const [ahorro, setAhorro] = useState<number | ''>(existente?.ahorro ?? '')
  const [caja, setCaja] = useState(existente ? existente.cajaChica > 0 : true)
  const [rifa, setRifa] = useState(existente ? existente.rifa > 0 : true)
  const [tarde, setTarde] = useState(existente?.tarde ?? autoTarde)
  const [sinLibreta, setSinLibreta] = useState(tiene('sin_libreta'))
  const [perdida, setPerdida] = useState(tiene('perdida_libreta'))
  // Opcional: viene desmarcada, se marca solo si se decide cobrar
  const [multaNoAhorro, setMultaNoAhorro] = useState(tiene('no_ahorro'))
  const [pagarHoy, setPagarHoy] = useState(
    existente ? multasHoyAuto.filter((m) => m.tipo !== 'no_asistio').every((m) => m.pagada) : true,
  )
  const [cobrarPend, setCobrarPend] = useState<Set<number>>(new Set(pendientes.map((m) => m.id!)))
  const [pagoP, setPagoP] = useState<Record<number, { interes: number | ''; abono: number | '' }>>(() => {
    const r: Record<number, { interes: number | ''; abono: number | '' }> = {}
    for (const p of activos) {
      const est = estadoPrestamo(p, pagos, sesion.fecha)
      const yaPagoHoy = pagos.some((x) => x.prestamoId === p.id && x.sesionId === sid && x.interes > 0)
      const toca = !yaPagoHoy && est.proximoInteres <= sumarDias(sesion.fecha, 6)
      r[p.id!] = { interes: toca ? est.interesSugerido : '', abono: '' }
    }
    return r
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ---- Cálculos ----
  const ahorroN = Number(ahorro) || 0
  const multasNuevas: { tipo: TipoMulta; monto: number }[] = []
  if (tarde) multasNuevas.push({ tipo: 'tarde', monto: ajustes.multas.tarde })
  if (sinLibreta) multasNuevas.push({ tipo: 'sin_libreta', monto: ajustes.multas.sin_libreta })
  if (perdida) multasNuevas.push({ tipo: 'perdida_libreta', monto: ajustes.multas.perdida_libreta })
  if (ahorroN === 0 && multaNoAhorro) multasNuevas.push({ tipo: 'no_ahorro', monto: ajustes.multas.no_ahorro })
  const totalMultasHoy = sumar(multasNuevas, (m) => m.monto)
  const totalPend = sumar(pendientes.filter((m) => cobrarPend.has(m.id!)), (m) => m.monto)
  const totalPrest = sumar(Object.values(pagoP), (v) => (Number(v.interes) || 0) + (Number(v.abono) || 0))
  const montoCaja = caja ? ajustes.cuotaCajaChica : 0
  const montoRifa = rifa ? ajustes.cuotaRifa : 0
  const total = redondear(ahorroN + montoCaja + montoRifa + (pagarHoy ? totalMultasHoy : 0) + totalPend + totalPrest)
  const fueraDeRango = ahorroN > 0 && (ahorroN < ajustes.ahorroMin || ahorroN > ajustes.ahorroMax)

  const rapidos = [...new Set([ultimoAhorro, 30, 50, 75, 100, 150, 200].filter((x): x is number => !!x))]

  const guardar = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setError(null)
    const fallar = (m: string) => {
      setError(m)
      return
    }

    // ---- Validaciones ----
    if (sesion.estado === 'cerrada' && !esAdmin) return fallar('Este día ya se cerró. Solo el administrador puede hacer cambios.')
    if (ahorro === '') return fallar('Escriba cuánto ahorra hoy, o toque “No ahorró”.')
    const errAhorro = validarMonto(ahorro, 'el ahorro', { max: 10000 })
    if (errAhorro) return fallar(errAhorro)
    for (const p of activos) {
      const est = estadoPrestamo(p, pagos, sesion.fecha)
      const v = pagoP[p.id!] ?? { interes: '', abono: '' }
      const errI = validarMonto(v.interes, 'el interés', { max: Math.max(est.interesMes * 3, 1) })
      if (errI) return fallar(`${errI} (el interés del mes es ${q(est.interesMes)})`)
      const errA = validarMonto(v.abono, 'el abono')
      if (errA) return fallar(errA)
      if ((Number(v.abono) || 0) > est.saldo + 0.001) return fallar(`El abono (${q(Number(v.abono))}) es mayor que lo que debe del préstamo (${q(est.saldo)}).`)
    }
    // Confirmaciones de situaciones raras (para evitar errores de dedo)
    const dudas = [
      !persona.activo && `${persona.nombre} está marcado como RETIRADO.`,
      sesion.fecha > hoyISO() && `Esta reunión es del ${fechaCorta(sesion.fecha)} y todavía no ha llegado.`,
      fueraDeRango && `El ahorro (${q(ahorroN)}) está fuera de la cuota de ${q(ajustes.ahorroMin)} a ${q(ajustes.ahorroMax)}.`,
      fueraDeHorario && `Ya pasó la hora de cierre (${ajustes.horaCierre}).`,
    ].filter(Boolean)
    if (dudas.length && !confirm(`${dudas.join('\n')}\n\n¿Desea guardar de todos modos?`)) return

    setGuardando(true)
    try {
      await db.transaction('rw', [db.asistencias, db.multas, db.pagos, db.prestamos], async () => {
        const base: Asistencia = {
          sesionId: sid,
          libreta: persona.libreta,
          hora,
          ahorro: ahorroN,
          cajaChica: montoCaja,
          rifa: montoRifa,
          tarde,
        }
        if (existente?.id) await db.asistencias.update(existente.id, base)
        else await db.asistencias.add(base)

        // Multas del día: se borran y se vuelven a crear (incluye quitar "No asistió" si ya llegó)
        await db.multas.bulkDelete(multasHoyAuto.map((m) => m.id!))
        await db.multas.bulkAdd(
          multasNuevas.map((m) => ({
            libreta: persona.libreta,
            sesionId: sid,
            tipo: m.tipo,
            descripcion: `${NOMBRE_MULTA[m.tipo]} (${fechaMedia(sesion.fecha)})`,
            monto: m.monto,
            pagada: pagarHoy,
            ...(pagarHoy ? { sesionPagoId: sid, fechaPago: sesion.fecha } : {}),
          })),
        )

        // Multas pendientes que paga hoy
        for (const m of pendientes) {
          if (cobrarPend.has(m.id!)) await db.multas.update(m.id!, { pagada: true, sesionPagoId: sid, fechaPago: sesion.fecha })
        }

        // Pagos de préstamos
        for (const p of activos) {
          const v = pagoP[p.id!]
          const interes = Number(v?.interes) || 0
          const abono = Number(v?.abono) || 0
          if (!interes && !abono) continue
          const est = estadoPrestamo(p, pagos, sesion.fecha)
          const saldoDespues = redondear(est.saldo - abono)
          await db.pagos.add({
            prestamoId: p.id!,
            libreta: persona.libreta,
            fecha: sesion.fecha,
            sesionId: sid,
            interes,
            abono,
            saldoDespues,
            interesDoble: est.atrasado && interes >= est.interesSugerido && est.interesSugerido > est.interesMes,
          })
          if (saldoDespues <= 0) await db.prestamos.update(p.id!, { estado: 'pagado' })
        }
      })

      // ---- Historial ----
      const partes = [
        `ahorro ${q(ahorroN)}`,
        montoCaja && `caja chica ${q(montoCaja)}`,
        montoRifa && `rifa ${q(montoRifa)}`,
        multasNuevas.length && `multas de hoy ${q(totalMultasHoy)}${pagarHoy ? '' : ' (pendientes)'}`,
        totalPend && `multas atrasadas ${q(totalPend)}`,
        ...activos.flatMap((p) => {
          const v = pagoP[p.id!]
          const i = Number(v?.interes) || 0
          const a = Number(v?.abono) || 0
          return i || a ? [`préstamo ${nombreCaja(p.caja)}: interés ${q(i)}, abono ${q(a)}`] : []
        }),
      ].filter(Boolean)
      const antes = existente ? ` (antes: ahorro ${q(existente.ahorro)}, caja ${q(existente.cajaChica)}, rifa ${q(existente.rifa)})` : ''
      await anotar(existente ? 'correccion' : 'llegada', `${persona.nombre} · ${fechaCorta(sesion.fecha)}: ${partes.join(', ')}${antes}`, {
        libreta: persona.libreta,
        monto: total,
      })
      if (pagoP && activos.some((p) => (Number(pagoP[p.id!]?.abono) || 0) >= estadoPrestamo(p, pagos, sesion.fecha).saldo - 0.001 && (Number(pagoP[p.id!]?.abono) || 0) > 0))
        await anotar('prestamo', `${persona.nombre} terminó de pagar un préstamo`, { libreta: persona.libreta })

      onListo(`✓ ${persona.nombre} · recibido ${q(total)}`)
    } catch (err) {
      setError(`No se pudo guardar: ${(err as Error).message}`)
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <Tarjeta>
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-emerald-700 text-white px-4 py-3 text-center">
            <div className="text-xs opacity-80">Libreta</div>
            <div className="text-3xl font-bold leading-none tabular-nums">{persona.libreta}</div>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl font-bold leading-tight">{persona.nombre}</h2>
            <div className="flex flex-wrap gap-2 mt-1 text-sm text-gray-600">
              {persona.telefono && <span>📞 {persona.telefono}</span>}
              {hora && <span>🕑 Llegó {hora}</span>}
              {!persona.activo && <Insignia color="rojo">Retirado</Insignia>}
            </div>
          </div>
          <Boton variante="fantasma" onClick={() => onListo()} aria-label="Cerrar">
            ✕
          </Boton>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4">
          <Dato etiqueta="Lleva ahorrado" valor={q(totalAhorrado)} />
          <Dato
            etiqueta="Debe en préstamos"
            valor={q(sumar(activos, (p) => estadoPrestamo(p, pagos, sesion.fecha).saldo))}
            color={activos.length ? 'text-amber-700' : ''}
          />
          <Dato etiqueta="Multas pendientes" valor={q(sumar(pendientes, (m) => m.monto))} color={pendientes.length ? 'text-red-700' : ''} />
        </div>
        <Link to={`/libreta/${persona.libreta}`} className="inline-block mt-3 text-sm text-emerald-700 underline">
          Ver libreta completa →
        </Link>
      </Tarjeta>

      {existente && <Aviso tipo="info">Ya se registró hoy{existente.hora ? ` a las ${existente.hora}` : ''}. Puede corregir los datos y guardar de nuevo.</Aviso>}
      {fueraDeHorario && (
        <Aviso tipo="alerta">
          Ya pasó la hora de cierre ({ajustes.horaCierre}). Según el reglamento no se aceptan ahorros fuera de horario.
        </Aviso>
      )}

      {/* Ahorro */}
      <Tarjeta titulo="💰 Ahorro de hoy">
        <div className="flex flex-wrap gap-2 mb-3">
          {rapidos.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setAhorro(v)}
              className={`rounded-xl px-4 py-2.5 font-semibold border transition cursor-pointer ${
                ahorroN === v ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white border-gray-300 hover:border-emerald-500'
              }`}
            >
              Q{v}
              {v === ultimoAhorro && <span className="block text-[10px] font-normal opacity-75 -mt-0.5">la última vez</span>}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAhorro(0)}
            className={`rounded-xl px-4 py-2.5 font-semibold border transition cursor-pointer ${
              ahorro === 0 ? 'bg-gray-700 text-white border-gray-700' : 'bg-white border-gray-300 hover:border-gray-500'
            }`}
          >
            No ahorró
          </button>
        </div>
        <EntradaQ valor={ahorro} onCambio={setAhorro} placeholder="Otra cantidad" className="max-w-xs text-2xl" autoFocus />
        {fueraDeRango && (
          <p className="text-sm text-amber-700 mt-2">
            Ojo: la cuota semanal es de {q(ajustes.ahorroMin)} a {q(ajustes.ahorroMax)}.
          </p>
        )}
        <div className="grid sm:grid-cols-2 gap-2 mt-4">
          <Casilla marcado={caja} onCambio={setCaja} detalle={q(ajustes.cuotaCajaChica)}>
            Caja chica
          </Casilla>
          <Casilla marcado={rifa} onCambio={setRifa} detalle={q(ajustes.cuotaRifa)}>
            Rifa
          </Casilla>
        </div>
      </Tarjeta>

      {/* Multas de hoy */}
      <Tarjeta titulo="⚠️ Multas de hoy">
        <div className="grid sm:grid-cols-2 gap-2">
          <Casilla marcado={tarde} onCambio={setTarde} detalle={q(ajustes.multas.tarde)}>
            Llegó tarde {autoTarde && <span className="text-xs text-amber-700">(después de {ajustes.horaLimite})</span>}
          </Casilla>
          <Casilla marcado={sinLibreta} onCambio={setSinLibreta} detalle={q(ajustes.multas.sin_libreta)}>
            No trajo libreta
          </Casilla>
          {ahorroN === 0 && (
            <Casilla marcado={multaNoAhorro} onCambio={setMultaNoAhorro} detalle={q(ajustes.multas.no_ahorro)}>
              No ahorró <span className="text-xs text-gray-500">(opcional)</span>
            </Casilla>
          )}
          <Casilla marcado={perdida} onCambio={setPerdida} detalle={q(ajustes.multas.perdida_libreta)}>
            Perdió / repone libreta
          </Casilla>
        </div>
        {multasNuevas.length > 0 && (
          <label className="flex items-center gap-2 mt-3 text-sm">
            <input type="checkbox" checked={pagarHoy} onChange={(e) => setPagarHoy(e.target.checked)} className="size-4 accent-emerald-700" />
            Las paga hoy ({q(totalMultasHoy)}). Si no, quedan pendientes.
          </label>
        )}
      </Tarjeta>

      {/* Multas pendientes */}
      {(pendientes.length > 0 || pagadasAqui.length > 0) && (
        <Tarjeta titulo="📌 Multas pendientes de otras semanas">
          <div className="space-y-2">
            {pendientes.map((m) => (
              <Casilla
                key={m.id}
                marcado={cobrarPend.has(m.id!)}
                onCambio={(v) => {
                  const s = new Set(cobrarPend)
                  if (v) s.add(m.id!)
                  else s.delete(m.id!)
                  setCobrarPend(s)
                }}
                detalle={q(m.monto)}
              >
                {m.descripcion}
              </Casilla>
            ))}
            {pagadasAqui.map((m) => (
              <div key={m.id} className="flex justify-between text-sm text-gray-500 px-3">
                <span>✓ {m.descripcion} (pagada hoy)</span>
                <span>{q(m.monto)}</span>
              </div>
            ))}
          </div>
        </Tarjeta>
      )}

      {/* Préstamos */}
      {activos.map((p) => {
        const est = estadoPrestamo(p, pagos, sesion.fecha)
        const v = pagoP[p.id!] ?? { interes: '', abono: '' }
        const set = (k: 'interes' | 'abono', val: number | '') => setPagoP({ ...pagoP, [p.id!]: { ...v, [k]: val } })
        const hoyPagos = pagos.filter((x) => x.prestamoId === p.id && x.sesionId === sid)
        return (
          <Tarjeta
            key={p.id}
            titulo={
              <span>
                💵 {nombreCaja(p.caja)} · {ordinal(numeroDe(p))} préstamo
              </span>
            }
            accion={est.atrasado ? <Insignia color="rojo">Interés atrasado</Insignia> : est.plazoVencido ? <Insignia color="amarillo">Plazo vencido</Insignia> : null}
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              <Dato etiqueta="Prestado" valor={q(p.monto)} />
              <Dato etiqueta="Debe" valor={q(est.saldo)} color="text-amber-700" />
              <Dato etiqueta={`Interés (${p.tasaMensual}% mes)`} valor={q(est.interesMes)} />
              <Dato etiqueta="Próximo interés" valor={fechaCorta(est.proximoInteres)} color={est.atrasado ? 'text-red-700' : ''} />
            </div>
            {est.atrasado && (
              <p className="text-sm text-red-700 mb-3">
                No pagó el interés a tiempo: según el reglamento se cobra doble ({q(est.interesSugerido)}).
              </p>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-sm font-medium text-gray-700 mb-1">Interés que paga hoy</span>
                <EntradaQ valor={v.interes} onCambio={(x) => set('interes', x)} placeholder="0.00" />
                <div className="flex gap-2 mt-1">
                  <button type="button" onClick={() => set('interes', est.interesMes)} className="text-xs text-emerald-700 underline cursor-pointer">
                    Normal {q(est.interesMes)}
                  </button>
                  {est.atrasado && (
                    <button type="button" onClick={() => set('interes', est.interesSugerido)} className="text-xs text-red-700 underline cursor-pointer">
                      Doble {q(est.interesSugerido)}
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="block text-sm font-medium text-gray-700 mb-1">Abono al préstamo</span>
                <EntradaQ valor={v.abono} onCambio={(x) => set('abono', x)} placeholder="0.00" />
                <button type="button" onClick={() => set('abono', est.saldo)} className="text-xs text-emerald-700 underline mt-1 cursor-pointer">
                  Pagar todo {q(est.saldo)}
                </button>
              </div>
            </div>
            {hoyPagos.length > 0 && (
              <p className="text-sm text-gray-500 mt-3">
                Ya registrado hoy: {hoyPagos.map((x) => `interés ${q(x.interes)}, abono ${q(x.abono)}`).join(' · ')}
              </p>
            )}
          </Tarjeta>
        )
      })}

      {error && <Aviso tipo="error">{error}</Aviso>}

      {/* Total y guardar */}
      <div className="sticky sobre-nav z-10">
        <div className="rounded-2xl bg-emerald-900 text-white p-4 shadow-lg flex flex-wrap items-center gap-4">
          <div className="flex-1">
            <div className="text-sm text-emerald-200">Total a recibir</div>
            <div className="text-3xl font-bold tabular-nums">{q(total)}</div>
          </div>
          {/* En celular se cancela con la ✕ de arriba; aquí solo en pantallas grandes */}
          <button type="button" onClick={() => onListo()} className="hidden sm:block rounded-xl px-4 py-2.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-800 cursor-pointer">
            Cancelar
          </button>
          <Boton type="submit" grande variante="secundario" className="border-0" disabled={guardando}>
            {existente ? 'Guardar cambios' : 'Guardar ✓'}
          </Boton>
        </div>
      </div>
    </form>
  )
}
