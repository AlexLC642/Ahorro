import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { useAdmin } from '../lib/contexto'
import { validarMonto } from '../lib/validar'
import { anotar, db, NOMBRE_MULTA, type Ajustes, type Asistencia, type Id, type Multa, type PagoPrestamo, type Persona, type Prestamo, type Sesion, type TipoMulta, selloCobro } from '../db'
import { fechaCorta, fechaLarga, fechaMedia, horaMas1, hoyISO, porRegistro, q, redondear, sumar } from '../lib/formato'
import { useReloj } from '../lib/hooks'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { Aviso, Boton, BotonIcono, Casilla, Dato, EntradaQ, Insignia, Tarjeta } from './ui'
import { HILO_CAJA, InsigniaCaja, NOMBRE_CAJA } from './Cajas'
import { ArrowUpRight, Check, ChevronDown, CircleAlert, Clock, History, Lock, Phone, PiggyBank, X } from 'lucide-react'

/** Multas que se generan en el mismo registro del día (se recalculan al guardar). */
const AUTO: TipoMulta[] = ['tarde', 'sin_libreta', 'perdida_libreta', 'no_ahorro', 'no_asistio', 'semanal']

/** "viernes 27 de noviembre" */
const diaLargo = (f: string) => {
  const t = fechaLarga(f).replace(/ de \d{4}$/, '')
  return t.charAt(0).toLowerCase() + t.slice(1)
}
const esAuto = (m: Multa, sesionId: Id) => m.sesionId === sesionId && AUTO.includes(m.tipo)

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
    const [existentes, multas, prestamos, pagos, asistencias, sesiones] = await Promise.all([
      db.asistencias.where('[sesionId+libreta]').equals([sesion.id, libreta]).toArray(),
      db.multas.where({ libreta }).toArray(),
      db.prestamos.where({ libreta }).toArray(),
      db.pagos.where({ libreta }).toArray(),
      db.asistencias.where({ libreta }).toArray(),
      db.sesiones.toArray(),
    ])
    // Si por error hay más de un registro (cobro duplicado), se usa el primero que se hizo
    const existente = [...existentes].sort(porRegistro)[0]
    return { existente, registros: existentes.length, multas, prestamos, pagos, asistencias, sesiones }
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
  registros,
  multas,
  prestamos,
  pagos,
  asistencias,
  sesiones,
}: Props & { existente?: Asistencia; registros: number; multas: Multa[]; prestamos: Prestamo[]; pagos: PagoPrestamo[]; asistencias: Asistencia[]; sesiones: Sesion[] }) {
  const { esAdmin } = useAdmin()
  const sid = sesion.id
  const esHoy = sesion.fecha === hoyISO()
  // Hora de llegada: se pone sola con el reloj (y avanza mientras el cobro está abierto) hasta que se cambie a mano.
  // Al guardar queda la hora de ese momento. De ella sale si llegó tarde (desde el minuto siguiente a la hora límite).
  const reloj = useReloj()
  const [horaManual, setHoraManual] = useState<string | null>(existente ? existente.hora : null)
  const hora = horaManual ?? `${String(reloj.getHours()).padStart(2, '0')}:${String(reloj.getMinutes()).padStart(2, '0')}`
  // En una reunión de otra fecha la hora del reloj no dice nada: solo cuenta si se escribe a mano
  const horaCuenta = esHoy || horaManual != null
  const esTarde = (h: string) => !!h && h > ajustes.horaLimite
  const autoTarde = horaCuenta && esTarde(hora)
  // Después de la hora de cierre ya no se admiten más ahorrantes (solo correcciones)
  const fueraDeHorario = !existente && horaCuenta && hora > ajustes.horaCierre

  const multasHoyAuto = multas.filter((m) => esAuto(m, sid))
  const pendientes = multas.filter((m) => !m.pagada && !esAuto(m, sid))
  const pagadasAqui = multas.filter((m) => m.pagada && m.sesionPagoId === sid && !esAuto(m, sid))
  const tiene = (t: TipoMulta) => multasHoyAuto.some((m) => m.tipo === t)

  const activos = prestamos.filter((p) => p.estado === 'activo').sort((a, b) => a.fecha.localeCompare(b.fecha))
  const numeroDe = (p: Prestamo) =>
    prestamos.filter((x) => x.caja === p.caja).sort((a, b) => a.fecha.localeCompare(b.fecha) || porRegistro(a, b)).findIndex((x) => x.id === p.id) + 1

  const anteriores = asistencias.filter((a) => a.sesionId !== sid)
  const totalAhorrado = sumar(anteriores, (a) => a.ahorro)
  const ultimoAhorro = [...anteriores].sort((a, b) => porRegistro(b, a)).find((a) => a.ahorro > 0)?.ahorro

  // ---- Estado del formulario ----
  // `ahorro` es solo el de hoy; lo atrasado se guarda aparte (y se suma al guardar)
  const [ahorro, setAhorro] = useState<number | ''>(existente ? redondear(existente.ahorro - (existente.ahorroAtrasado ?? 0)) : '')
  // Multa semanal (antes "caja chica" + "rifa"): se cobra a todos los que llegan
  // "Llegó tarde" sigue a la hora, salvo que se marque o desmarque a mano
  const [tardeManual, setTardeManual] = useState<boolean | null>(existente ? existente.tarde : null)
  const tarde = tardeManual ?? autoTarde
  const cambiarHora = (h: string) => {
    setHoraManual(h)
    setTardeManual(null)
  }
  const [sinLibreta, setSinLibreta] = useState(tiene('sin_libreta'))
  const [perdida, setPerdida] = useState(tiene('perdida_libreta'))
  // Opcional: viene desmarcada, se marca solo si se decide cobrar
  const [multaNoAhorro, setMultaNoAhorro] = useState(tiene('no_ahorro'))
  const [pagarHoy, setPagarHoy] = useState(
    existente ? multasHoyAuto.filter((m) => m.tipo !== 'no_asistio' && m.tipo !== 'semanal').every((m) => m.pagada) : true,
  )
  // Nada viene marcado: lo atrasado solo se cobra si se decide
  const [cobrarPend, setCobrarPend] = useState<Set<Id>>(new Set())
  const [verOtras, setVerOtras] = useState(tiene('sin_libreta') || tiene('perdida_libreta') || tiene('no_ahorro'))
  // Ahorro atrasado por semana que faltó: sin entrada = no se paga; '' = marcado pero sin monto
  const [atras, setAtras] = useState<Record<Id, number | ''>>(() => {
    const r: Record<Id, number | ''> = {}
    const de = existente?.ahorroAtrasadoDe ?? []
    for (const id of de) r[id] = redondear((existente?.ahorroAtrasado ?? 0) / de.length)
    return r
  })
  const [pagoP, setPagoP] = useState<Record<Id, { interes: number | ''; abono: number | '' }>>(() => {
    const r: Record<Id, { interes: number | ''; abono: number | '' }> = {}
    for (const p of activos) {
      const est = estadoPrestamo(p, pagos, sesion.fecha)
      const yaPagoHoy = pagos.some((x) => x.prestamoId === p.id && x.sesionId === sid && x.interes > 0)
      // Le toca pagar si su reunión de pago es esta (o ya pasó)
      const toca = !yaPagoHoy && est.proximaReunion <= sesion.fecha
      r[p.id] = { interes: toca ? est.interesSugerido : '', abono: '' }
    }
    return r
  })
  const [guardando, setGuardando] = useState(false)
  // Al abrir a una persona, mostrar el panel desde arriba
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])
  const [error, setError] = useState<string | null>(null)

  // ---- Semanas que faltó (multas "semanal" / "no asistió" sin pagar) ----
  const esFalta = (m: Multa) => m.sesionId !== sid && (m.tipo === 'no_asistio' || m.tipo === 'semanal')
  const sesionConAsistencia = new Set(asistencias.map((a) => a.sesionId))
  const yaPuestoAlDia = new Map<Id, string>() // semana -> fecha en que se puso al día (otra llegada)
  for (const a of asistencias) {
    if (a.sesionId === sid) continue
    const f = sesiones.find((x) => x.id === a.sesionId)?.fecha ?? ''
    for (const id of a.ahorroAtrasadoDe ?? []) yaPuestoAlDia.set(id, f)
  }
  const idsFalta = new Set<Id>([...pendientes.filter(esFalta).map((m) => m.sesionId), ...(existente?.ahorroAtrasadoDe ?? [])])
  const fechaSesion = (id: Id) => sesiones.find((x) => x.id === id)?.fecha ?? ''
  const faltas = [...idsFalta]
    .filter((id) => !sesionConAsistencia.has(id))
    .map((id) => ({
      sesionId: id,
      fecha: fechaSesion(id),
      multas: pendientes.filter((m) => esFalta(m) && m.sesionId === id).sort((a, b) => (a.tipo === 'semanal' ? -1 : 1) - (b.tipo === 'semanal' ? -1 : 1)),
      puedeAhorrar: !yaPuestoAlDia.has(id),
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const idsEnFaltas = new Set(faltas.flatMap((f) => f.multas.map((m) => m.id)))
  const otrasPend = pendientes.filter((m) => !idsEnFaltas.has(m.id))
  const nPendItems = faltas.length + otrasPend.length
  const alternarMultas = (ms: Multa[], v: boolean) => {
    const s = new Set(cobrarPend)
    for (const m of ms) {
      if (v) s.add(m.id)
      else s.delete(m.id)
    }
    setCobrarPend(s)
  }
  const sugerido = ultimoAhorro ?? ajustes.ahorroMin
  const atrasadoSel = faltas.filter((f) => f.sesionId in atras)
  const totalAtrasado = redondear(sumar(atrasadoSel, (f) => Number(atras[f.sesionId]) || 0))

  // ---- Cálculos ----
  const ahorroN = Number(ahorro) || 0
  const multasNuevas: { tipo: TipoMulta; monto: number }[] = []
  if (tarde) multasNuevas.push({ tipo: 'tarde', monto: ajustes.multas.tarde })
  if (sinLibreta) multasNuevas.push({ tipo: 'sin_libreta', monto: ajustes.multas.sin_libreta })
  if (perdida) multasNuevas.push({ tipo: 'perdida_libreta', monto: ajustes.multas.perdida_libreta })
  if (ahorroN === 0 && multaNoAhorro) multasNuevas.push({ tipo: 'no_ahorro', monto: ajustes.multas.no_ahorro })
  const totalMultasHoy = sumar(multasNuevas, (m) => m.monto)
  const totalPend = sumar(pendientes.filter((m) => cobrarPend.has(m.id)), (m) => m.monto)
  const totalPrest = sumar(Object.values(pagoP), (v) => (Number(v.interes) || 0) + (Number(v.abono) || 0))
  // La multa semanal la pagan todos los que llegan: no se puede quitar
  const montoCaja = ajustes.cuotaCajaChica
  const montoRifa = ajustes.cuotaRifa
  const montoCuota = redondear(montoCaja + montoRifa)
  const multaHoy = redondear(montoCuota + totalMultasHoy)
  const total = redondear(ahorroN + totalAtrasado + montoCuota + (pagarHoy ? totalMultasHoy : 0) + totalPend + totalPrest)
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
    if (fueraDeHorario && !esAdmin) return fallar(`El cobro terminó a las ${ajustes.horaCierre}. Ya no se admiten más ahorrantes; solo el administrador puede registrar a alguien fuera de horario.`)
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return fallar('Revise la hora de llegada.')
    if (ahorro === '') return fallar('Escriba cuánto ahorra hoy, o toque “No ahorró”.')
    const errAhorro = validarMonto(ahorro, 'el ahorro', { max: 10000 })
    if (errAhorro) return fallar(errAhorro)
    for (const f of atrasadoSel) {
      const v = atras[f.sesionId]
      const errAt = validarMonto(v, `el ahorro atrasado del ${diaLargo(f.fecha)}`, { max: 10000 })
      if (errAt) return fallar(errAt)
      if (!(Number(v) > 0)) return fallar(`Escriba cuánto se pone al día del ${diaLargo(f.fecha)}, o desmarque esa opción.`)
    }
    for (const p of activos) {
      const est = estadoPrestamo(p, pagos, sesion.fecha)
      const v = pagoP[p.id] ?? { interes: '', abono: '' }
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
      fueraDeHorario && `Llegó a las ${hora}, después del cierre del cobro (${ajustes.horaCierre}).`,
    ].filter(Boolean)
    if (dudas.length && !confirm(`${dudas.join('\n')}\n\n¿Desea guardar de todos modos?`)) return

    setGuardando(true)
    try {
      await db.transaction('rw', [db.asistencias, db.multas, db.pagos, db.prestamos], async () => {
        const base: Omit<Asistencia, 'id'> = {
          sesionId: sid,
          libreta: persona.libreta,
          hora,
          // El dinero entra hoy: el ahorro atrasado va dentro de `ahorro` y queda marcado aparte
          ahorro: redondear(ahorroN + totalAtrasado),
          cajaChica: montoCaja,
          rifa: montoRifa,
          tarde,
          ...(totalAtrasado > 0 ? { ahorroAtrasado: totalAtrasado, ahorroAtrasadoDe: atrasadoSel.map((f) => f.sesionId) } : {}),
        }
        if (existente?.id) {
          const nuevo: Asistencia = { ...existente, ...base }
          if (!(totalAtrasado > 0)) {
            delete nuevo.ahorroAtrasado
            delete nuevo.ahorroAtrasadoDe
          }
          await db.asistencias.put(nuevo)
        } else await db.asistencias.add(base)

        // Multas del día: se borran y se vuelven a crear (incluye quitar "No asistió" si ya llegó)
        await db.multas.bulkDelete(multasHoyAuto.map((m) => m.id))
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
          if (cobrarPend.has(m.id)) await db.multas.update(m.id, { pagada: true, sesionPagoId: sid, fechaPago: sesion.fecha, ...selloCobro() })
        }

        // Pagos de préstamos
        for (const p of activos) {
          const v = pagoP[p.id]
          const interes = Number(v?.interes) || 0
          const abono = Number(v?.abono) || 0
          if (!interes && !abono) continue
          const est = estadoPrestamo(p, pagos, sesion.fecha)
          const saldoDespues = redondear(est.saldo - abono)
          await db.pagos.add({
            prestamoId: p.id,
            libreta: persona.libreta,
            fecha: sesion.fecha,
            sesionId: sid,
            interes,
            abono,
            saldoDespues,
            interesDoble: est.atrasado && interes >= est.interesSugerido && est.interesSugerido > est.interesMes,
          })
          if (saldoDespues <= 0) await db.prestamos.update(p.id, { estado: 'pagado' })
        }
      })

      // ---- Historial ----
      const partes = [
        `ahorro ${q(ahorroN)}`,
        totalAtrasado > 0 && `ahorro atrasado ${q(totalAtrasado)} (${atrasadoSel.map((f) => `semana del ${fechaMedia(f.fecha)}${atrasadoSel.length > 1 ? ` ${q(Number(atras[f.sesionId]) || 0)}` : ''}`).join(', ')})`,
        montoCuota && `multa semanal ${q(montoCuota)}`,
        multasNuevas.length && `multas de hoy ${q(totalMultasHoy)}${pagarHoy ? '' : ' (pendientes)'}`,
        totalPend && `multas atrasadas ${q(totalPend)}`,
        ...activos.flatMap((p) => {
          const v = pagoP[p.id]
          const i = Number(v?.interes) || 0
          const a = Number(v?.abono) || 0
          return i || a ? [`${nombreCaja(p.caja)}: interés ${q(i)}, abono ${q(a)}`] : []
        }),
      ].filter(Boolean)
      const antes = existente ? ` (antes: ahorro ${q(existente.ahorro)}${existente.ahorroAtrasado ? ` con ${q(existente.ahorroAtrasado)} atrasado` : ''}, multa semanal ${q(existente.cajaChica + existente.rifa)})` : ''
      await anotar(existente ? 'correccion' : 'llegada', `${persona.nombre} · ${fechaCorta(sesion.fecha)}: ${partes.join(', ')}${antes}`, {
        libreta: persona.libreta,
        monto: total,
      })
      if (pagoP && activos.some((p) => (Number(pagoP[p.id]?.abono) || 0) >= estadoPrestamo(p, pagos, sesion.fecha).saldo - 0.001 && (Number(pagoP[p.id]?.abono) || 0) > 0))
        await anotar('prestamo', `${persona.nombre} terminó de pagar un préstamo`, { libreta: persona.libreta })

      onListo(`${persona.nombre} · recibido ${q(total)}`)
    } catch (err) {
      setError(`No se pudo guardar: ${(err as Error).message}`)
      setGuardando(false)
    }
  }

  const deuda = sumar(activos, (p) => estadoPrestamo(p, pagos, sesion.fecha).saldo)
  // En computadora el cursor va directo al ahorro; en celular no, para que se vea primero quién es
  const conTeclado = typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches
  const multasPendTotal = sumar(pendientes, (m) => m.monto)
  // Atajos bajo los campos de préstamo: botones compactos, fáciles de tocar
  const atajo = (colores: string) =>
    `inline-flex h-9 items-center rounded-md border px-3 text-[14px] font-medium tabular-nums transition-colors cursor-pointer ${colores}`
  const chip = (activo: boolean) =>
    `h-11 min-w-[4.5rem] rounded-md border px-3 text-[15px] font-medium tabular-nums transition-colors cursor-pointer ${
      activo ? 'border-anil-700 bg-anil-700 text-white' : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300 hover:bg-gray-50'
    }`

  return (
    <form onSubmit={guardar} className="space-y-4">
      {/* Quién es */}
      <Tarjeta>
        <div className="flex items-start gap-4">
          <div className="angosta grid h-14 min-w-14 shrink-0 place-items-center rounded-sm bg-grana-700 px-2 text-[30px] font-bold tabular-nums text-white" title="Número de libreta">
            {persona.libreta}
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h2 className="angosta text-[28px] font-bold leading-tight text-gray-900 truncate">{persona.nombre}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-[15px] text-gray-500">
              {persona.telefono && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-3.5" />
                  {persona.telefono}
                </span>
              )}
              {!persona.activo && <Insignia color="rojo">Retirado</Insignia>}
            </div>
          </div>
          <BotonIcono icono={X} etiqueta="Cerrar" onClick={() => onListo()} className="-mr-2 -mt-1" />
        </div>
        <div className="mt-5 grid grid-cols-3 divide-x divide-gray-100 rounded-md bg-gray-50 py-3 text-center">
          <div>
            <div className="text-[13px] text-gray-500">Ahorrado</div>
            <div className="mt-0.5 font-semibold tabular-nums text-gray-900">{q(totalAhorrado)}</div>
          </div>
          <div>
            <div className="text-[13px] text-gray-500">Debe</div>
            <div className={`mt-0.5 font-semibold tabular-nums ${deuda ? 'text-maiz-700' : 'text-gray-500'}`}>{q(deuda)}</div>
          </div>
          <div>
            <div className="text-[13px] text-gray-600">Multas por pagar</div>
            <div className={`mt-0.5 font-semibold tabular-nums ${multasPendTotal ? 'text-grana-700' : 'text-gray-500'}`}>{q(multasPendTotal)}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-2 text-[15px] text-gray-600">
            <Clock className="size-4 text-gray-500" />
            Llegó a las
            <input
              type="time"
              value={hora}
              onChange={(e) => cambiarHora(e.target.value)}
              className="h-11 rounded-md border border-gray-300 bg-white px-2 text-[16px] font-semibold tabular-nums text-gray-900 outline-none focus:border-anil-600 focus:ring-2 focus:ring-anil-600/15"
              aria-label="Hora de llegada"
            />
          </label>
          {!horaCuenta ? (
            <span className="text-[13px] text-gray-600">Reunión de otra fecha: corrija la hora si llegó tarde</span>
          ) : (
            hora &&
            (fueraDeHorario ? (
              <Insignia color="rojo">Después del cierre ({ajustes.horaCierre})</Insignia>
            ) : autoTarde ? (
              <Insignia color="amarillo">Tarde · desde las {horaMas1(ajustes.horaLimite)}</Insignia>
            ) : (
              <Insignia color="azul">A tiempo</Insignia>
            ))
          )}
          <Link to={`/libreta/${persona.libreta}`} className="ml-auto inline-flex items-center gap-1 text-[15px] text-gray-500 hover:text-gray-900">
            Ver libreta <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </Tarjeta>

      {existente && (
        <Aviso tipo="info">
          Ya registrada{existente.registradoPor ? ` por ${existente.registradoPor}` : ''}
          {existente.hora ? ` a las ${existente.hora}` : ''} · ahorro {q(existente.ahorro)}. Puede corregir los datos y guardar de nuevo.
        </Aviso>
      )}
      {registros > 1 && (
        <Aviso tipo="alerta">
          Esta libreta se registró {registros} veces; {esAdmin ? 'revíselo en Inicio, en “Revisar”' : 'el administrador lo revisará'}.
        </Aviso>
      )}
      {fueraDeHorario && (
        <Aviso tipo={esAdmin ? 'alerta' : 'error'}>
          <b>El cobro terminó a las {ajustes.horaCierre}.</b> Ya no se admiten más ahorrantes.
          {esAdmin ? ' Como administrador puede registrarlo de todos modos.' : ' Solo el administrador puede registrarlo fuera de horario.'}
        </Aviso>
      )}

      {/* Primero lo que debe, luego el ahorro, al final las multas de hoy */}
      {/* Semanas anteriores: lo que faltó y lo que quedó pendiente. Nada viene marcado. */}
      {(nPendItems > 0 || pagadasAqui.length > 0) && (
        <Tarjeta titulo="Pendientes de otras semanas" icono={History}>
          <div className="space-y-3">
            {faltas.map((f) => {
              const montoF = sumar(f.multas, (m) => m.monto)
              const marcadasF = f.multas.length > 0 && f.multas.every((m) => cobrarPend.has(m.id))
              const conAhorro = f.sesionId in atras
              return (
                <div key={f.sesionId} className="rounded-md border border-gray-200 bg-gray-50/60 p-3">
                  <p className="text-[16px] text-gray-900">
                    <b>Faltó el {diaLargo(f.fecha)}.</b> ¿Paga hoy lo de esa semana?
                  </p>
                  <div className="mt-2 space-y-2">
                    {f.multas.length > 0 && (
                      <Casilla marcado={marcadasF} onCambio={(v) => alternarMultas(f.multas, v)} detalle={q(montoF)}>
                        Paga la multa de esa semana
                        <span className="block text-[13px] text-gray-500">
                          {f.multas.map((m) => `${m.tipo === 'semanal' ? 'semanal' : 'no vino'} ${q(m.monto)}`).join(' + ')}
                        </span>
                      </Casilla>
                    )}
                    {f.puedeAhorrar ? (
                      <>
                        <Casilla
                          marcado={conAhorro}
                          onCambio={(v) => {
                            const r = { ...atras }
                            if (v) r[f.sesionId] = sugerido
                            else delete r[f.sesionId]
                            setAtras(r)
                          }}
                        >
                          Se pone al día con el ahorro de esa semana
                        </Casilla>
                        {conAhorro && (
                          <div className="pl-1">
                            <div className="mb-2 flex flex-wrap gap-2">
                              {rapidos.map((v) => (
                                <button key={v} type="button" onClick={() => setAtras({ ...atras, [f.sesionId]: v })} className={chip(atras[f.sesionId] === v)}>
                                  Q{v}
                                  {v === ultimoAhorro && <span className="-mt-0.5 block text-[10px] font-normal leading-none opacity-70">última vez</span>}
                                </button>
                              ))}
                            </div>
                            <EntradaQ
                              valor={atras[f.sesionId] ?? ''}
                              onCambio={(x) => setAtras({ ...atras, [f.sesionId]: x })}
                              placeholder="Otra cantidad"
                              className="max-w-xs"
                              aria-label={`Ahorro atrasado del ${diaLargo(f.fecha)}`}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="px-1 text-[14px] text-gray-600">El ahorro de esa semana ya se puso al día el {fechaCorta(yaPuestoAlDia.get(f.sesionId)!)}.</p>
                    )}
                  </div>
                </div>
              )
            })}
            {otrasPend.length > 0 && (
              <div className="space-y-2">
                {faltas.length > 0 && <p className="text-[14px] font-medium text-gray-700">Otras multas pendientes</p>}
                {otrasPend.map((m) => (
                  <Casilla key={m.id} marcado={cobrarPend.has(m.id)} onCambio={(v) => alternarMultas([m], v)} detalle={q(m.monto)}>
                    {m.descripcion}
                  </Casilla>
                ))}
              </div>
            )}
            {nPendItems > 1 && pendientes.length > 0 && (
              <Boton type="button" variante="suave" className="w-full" onClick={() => alternarMultas(pendientes, true)}>
                Cobrar todo lo pendiente ({q(sumar(pendientes, (m) => m.monto))})
              </Boton>
            )}
            {pagadasAqui.map((m) => (
              <div key={m.id} className="flex items-center gap-2 px-1 text-[15px] text-gray-500">
                <Check className="size-4 text-anil-600" />
                <span className="flex-1">{m.descripcion} · pagada hoy</span>
                <span className="tabular-nums">{q(m.monto)}</span>
              </div>
            ))}
          </div>
        </Tarjeta>
      )}

      {/* Préstamos */}
      {activos.map((p) => {
        const est = estadoPrestamo(p, pagos, sesion.fecha)
        const v = pagoP[p.id] ?? { interes: '', abono: '' }
        const set = (k: 'interes' | 'abono', val: number | '') => setPagoP({ ...pagoP, [p.id]: { ...v, [k]: val } })
        const hoyPagos = pagos.filter((x) => x.prestamoId === p.id && x.sesionId === sid)
        return (
          <Tarjeta
            key={p.id}
            className={`border-t-4 ${HILO_CAJA[p.caja].borde}`}
            titulo={
              <span className="flex flex-wrap items-center gap-2">
                Pago de préstamo
                <InsigniaCaja caja={p.caja} />
                <span className="text-[14px] font-normal text-gray-600">{ordinal(numeroDe(p)).toLowerCase()} · interés y abono</span>
              </span>
            }
            accion={est.atrasado ? <Insignia color="rojo">Interés doble</Insignia> : est.plazoVencido ? <Insignia color="amarillo">Plazo vencido</Insignia> : null}
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              <Dato etiqueta="Prestado" valor={q(p.monto)} />
              <Dato etiqueta="Debe" valor={q(est.saldo)} color="text-maiz-700" />
              <Dato etiqueta={`Interés ${p.tasaMensual}% al mes`} valor={q(est.interesMes)} />
              <Dato
                etiqueta={est.atrasado ? 'Debía pagar el' : 'Próximo pago'}
                valor={fechaCorta(est.proximaReunion)}
                color={est.atrasado ? 'text-grana-700' : est.proximaReunion <= sesion.fecha ? 'text-anil-700' : undefined}
              />
            </div>
            {est.atrasado && (
              <div className="mb-4">
                <Aviso tipo="error">
                  <b>Se le pasó la fecha de pago ({fechaCorta(est.proximaReunion)}).</b> Según el reglamento paga interés doble de {NOMBRE_CAJA[p.caja]}: {q(est.interesMes)} × 2 = <b>{q(est.interesSugerido)}</b>.
                </Aviso>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-[15px] font-medium text-gray-700 mb-1.5">Interés {NOMBRE_CAJA[p.caja]}</span>
                <EntradaQ valor={v.interes} onCambio={(x) => set('interes', x)} placeholder="0.00" />
                <div className="flex flex-wrap gap-2 mt-2">
                  <button type="button" onClick={() => set('interes', est.interesMes)} className={atajo('text-anil-800 border-anil-200 bg-anil-50 hover:bg-anil-100')}>
                    Normal {q(est.interesMes)}
                  </button>
                  {est.atrasado && (
                    <button type="button" onClick={() => set('interes', est.interesSugerido)} className={atajo('text-grana-800 border-grana-100 bg-grana-50 hover:bg-grana-100')}>
                      Doble {q(est.interesSugerido)}
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="block text-[15px] font-medium text-gray-700 mb-1.5">Abono a {NOMBRE_CAJA[p.caja]}</span>
                <EntradaQ valor={v.abono} onCambio={(x) => set('abono', x)} placeholder="0.00" />
                <button type="button" onClick={() => set('abono', est.saldo)} className={`${atajo('text-anil-800 border-anil-200 bg-anil-50 hover:bg-anil-100')} mt-2`}>
                  Pagar todo {q(est.saldo)}
                </button>
              </div>
            </div>
            {hoyPagos.length > 0 && (
              <p className="text-[15px] text-gray-500 mt-4">Ya registrado hoy: {hoyPagos.map((x) => `interés ${q(x.interes)}, abono ${q(x.abono)}`).join(' · ')}</p>
            )}
          </Tarjeta>
        )
      })}

      {activos.length === 0 && (
        <div className="flex items-center gap-3 rounded-md border border-dashed border-gray-300 bg-white px-4 py-3 text-[15px] text-gray-600">
          <span className="font-semibold text-gray-800">Préstamos</span>
          <span className="flex-1">No tiene préstamos activos: no paga interés ni abono hoy.</span>
        </div>
      )}

      {/* Ahorro */}
      <Tarjeta titulo="Ahorro de hoy" icono={PiggyBank}>
        <div className="flex flex-wrap gap-2 mb-4">
          {rapidos.map((v) => (
            <button key={v} type="button" onClick={() => setAhorro(v)} className={chip(ahorroN === v && ahorro !== '')}>
              Q{v}
              {v === ultimoAhorro && <span className="block text-[10px] font-normal leading-none opacity-70 -mt-0.5">última vez</span>}
            </button>
          ))}
          <button type="button" onClick={() => setAhorro(0)} className={chip(ahorro === 0)}>
            No ahorró
          </button>
        </div>
        <EntradaQ valor={ahorro} onCambio={setAhorro} placeholder="Otra cantidad" className="max-w-xs" grande autoFocus={conTeclado} />
        {fueraDeRango && (
          <p className="text-[15px] text-maiz-700 mt-2">
            La cuota semanal es de {q(ajustes.ahorroMin)} a {q(ajustes.ahorroMax)}.
          </p>
        )}
      </Tarjeta>

      {/* Multa de hoy: la semanal + las del día (llegar tarde, sin libreta…) */}
      <Tarjeta
        titulo="Multa de hoy"
        icono={CircleAlert}
        accion={
          <span className="angosta text-[24px] font-bold tabular-nums text-gray-900" aria-label={`Multa de hoy ${q(multaHoy)}`}>
            {q(multaHoy)}
          </span>
        }
      >
        {/* Fija: la pagan todos. Lo único que se suma es llegar tarde (y las otras si aplican). */}
        <div className="flex items-center gap-3 rounded-md border border-gray-900 bg-white px-3.5 py-3">
          <Lock className="size-[18px] shrink-0 text-gray-700" aria-hidden />
          <span className="flex-1 text-[16px] text-gray-900">
            Multa semanal <span className="text-[13px] text-gray-600">· la pagan todos</span>
          </span>
          <span className="text-[15px] font-semibold tabular-nums text-gray-900">{q(montoCuota)}</span>
        </div>
        <div className="mt-2">
          <Casilla marcado={tarde} onCambio={setTardeManual} detalle={`+ ${q(ajustes.multas.tarde)}`}>
            Llegó tarde{' '}
            <span className="text-[13px] text-gray-500">
              · desde las {horaMas1(ajustes.horaLimite)}
              {horaCuenta ? (autoTarde ? ` · llegó ${hora}` : ` · llegó ${hora}, a tiempo`) : ' · se marca solo con la hora'}
            </span>
          </Casilla>
        </div>
        <button
          type="button"
          onClick={() => setVerOtras(!verOtras)}
          aria-expanded={verOtras}
          className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-1 text-[15px] font-medium text-anil-800 hover:underline"
        >
          <ChevronDown className={`size-4 transition-transform ${verOtras ? 'rotate-180' : ''}`} aria-hidden />
          Otra multa…
        </button>
        {verOtras && (
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            <Casilla marcado={sinLibreta} onCambio={setSinLibreta} detalle={`+ ${q(ajustes.multas.sin_libreta)}`}>
              No trajo libreta
            </Casilla>
            <Casilla marcado={perdida} onCambio={setPerdida} detalle={`+ ${q(ajustes.multas.perdida_libreta)}`}>
              Perdió o repone libreta
            </Casilla>
            {ahorroN === 0 && (
              <Casilla marcado={multaNoAhorro} onCambio={setMultaNoAhorro} detalle={`+ ${q(ajustes.multas.no_ahorro)}`}>
                No ahorró <span className="text-[13px] text-gray-500">· opcional</span>
              </Casilla>
            )}
          </div>
        )}
        <p className="mt-4 border-t border-gray-100 pt-3 text-[14px] text-gray-700">
          {[`Semanal ${q(montoCuota)}`, ...multasNuevas.map((m) => `${NOMBRE_MULTA[m.tipo].toLowerCase()} ${q(m.monto)}`)].join(' + ')}
          {' = '}
          <b className="font-semibold text-gray-900">{q(multaHoy)}</b>
        </p>
        {multasNuevas.length > 0 && (
          <label className="flex min-h-11 items-center gap-3 mt-3 cursor-pointer text-[15px] text-gray-700">
            <input type="checkbox" checked={pagarHoy} onChange={(e) => setPagarHoy(e.target.checked)} className="size-5 shrink-0 accent-anil-700" />
            Paga hoy las multas extra ({q(totalMultasHoy)}). Si no, quedan pendientes. La semanal se paga siempre.
          </label>
        )}
      </Tarjeta>

      {error && <Aviso tipo="error">{error}</Aviso>}

      {/* Total y guardar */}
      <div className="sticky sobre-nav z-10">
        <div className="flex items-center gap-3 rounded-md bg-anil-900 p-3 pl-5 text-white shadow-[0_10px_30px_-10px_rgba(27,26,65,0.6)]">
          <div className="flex-1 min-w-0">
            <div className="text-[14px] text-anil-200">Total a recibir</div>
            <div className="angosta text-[34px] font-bold leading-none tabular-nums">{q(total)}</div>
            <div className="mt-1 truncate text-[12px] text-anil-200">
              {[
                ahorroN > 0 && `Ahorro ${q(ahorroN)}`,
                totalAtrasado > 0 && `Ahorro atrasado ${q(totalAtrasado)}`,
                montoCuota + (pagarHoy ? totalMultasHoy : 0) + totalPend > 0 && `Multas ${q(montoCuota + (pagarHoy ? totalMultasHoy : 0) + totalPend)}`,
                ...(['grande', 'chica'] as const).map((c) => {
                  const v = sumar(
                    activos.filter((p) => p.caja === c),
                    (p) => (Number(pagoP[p.id]?.interes) || 0) + (Number(pagoP[p.id]?.abono) || 0),
                  )
                  return v > 0 && `${NOMBRE_CAJA[c]} ${q(v)}`
                }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          {/* En el celular solo el ✕ (el texto no cabe junto al total); desde 640px dice "Cancelar" */}
          <button
            type="button"
            onClick={() => onListo()}
            aria-label="Cancelar"
            className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-md text-[15px] font-medium text-anil-200 hover:bg-white/10 hover:text-white sm:w-auto sm:px-4"
          >
            <X className="size-5 sm:hidden" aria-hidden />
            <span className="hidden sm:inline">Cancelar</span>
          </button>
          <Boton type="submit" grande icono={Check} variante="secundario" className="!border-0" cargando={guardando}>
            {existente ? 'Guardar cambios' : 'Guardar'}
          </Boton>
        </div>
      </div>
    </form>
  )
}
