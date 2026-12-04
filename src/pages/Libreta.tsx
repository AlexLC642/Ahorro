import { useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { anotar, db, idPersona, multaSemanal, NOMBRE_MULTA, type Id, type TipoMulta, selloCobro } from '../db'
import { validarFecha, validarMonto } from '../lib/validar'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, hoyISO, normalizar, porRegistro, q, redondear, sumar } from '../lib/formato'
import { ordenarSesiones } from '../lib/sesiones'
import { calcularCierre } from '../lib/cierre'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { movimientosPersona, type Datos, type Movimiento } from '../lib/reportes'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { numeroPrestamo } from '../components/Prestamo'
import { ArrowLeft, Check, Clock, FileSpreadsheet, FileText, Phone, Plus } from 'lucide-react'
import { Aparecer, Aviso, Boton, Campo, Cifras, Encabezado, Entrada, EntradaQ, Insignia, Modal, Segmentado, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import FormPersona from '../components/FormPersona'
import HistorialPersona from '../components/HistorialPersona'
import { FormPrestamo, TarjetaPrestamo } from '../components/Prestamo'

export default function Libreta() {
  const { libreta: param } = useParams()
  const libreta = Number(param)
  const { esAdmin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const ubicacion = useLocation()
  const [toast, mostrar] = useToast()
  const [modal, setModal] = useState<'editar' | 'prestamo' | 'multa' | null>(null)
  // Acción en curso (evita doble toque) y error visible si algo falla
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  const ejecutar = async (clave: string, que: string, fn: () => Promise<void>) => {
    if (ocupado) return
    setOcupado(clave)
    setErrorAccion(null)
    try {
      await fn()
    } catch (e) {
      setErrorAccion(`No se pudo ${que}: ${(e as Error).message || 'error desconocido'}. Intente de nuevo.`)
    } finally {
      setOcupado(null)
    }
  }
  const [pestana, setPestana] = useState<'ahorro' | 'prestamos' | 'multas' | 'movimientos' | 'cierre' | 'historial'>('ahorro')

  const d = useLiveQuery(async () => {
    const [persona, sesiones, asistencias, multas, prestamos, pagos, recomendados] = await Promise.all([
      db.personas.get(idPersona(libreta)),
      db.sesiones.toArray(),
      db.asistencias.where({ libreta }).toArray(),
      db.multas.where({ libreta }).toArray(),
      db.prestamos.where({ libreta }).toArray(),
      db.pagos.where({ libreta }).toArray(),
      db.personas.filter((p) => p.recomendadoPor === libreta).toArray(),
    ])
    const recomendo = persona?.recomendadoPor ? await db.personas.get(idPersona(persona.recomendadoPor)) : undefined
    // Para el cierre hace falta todo el grupo (el reparto de caja chica es entre todos)
    const [tPersonas, tAsistencias, tMultas, tPrestamos, tPagos] = await Promise.all([
      db.personas.toArray(),
      db.asistencias.toArray(),
      db.multas.toArray(),
      db.prestamos.toArray(),
      db.pagos.toArray(),
    ])
    const grupo = { personas: tPersonas, asistencias: tAsistencias, multas: tMultas, prestamos: tPrestamos, pagos: tPagos }
    return { persona, sesiones, asistencias, multas, prestamos, pagos, recomendados, recomendo, grupo }
  }, [libreta])

  useCargando(!d)
  if (!d) return <EsqueletoPagina />
  if (!d.persona)
    return (
      <Aviso tipo="alerta">
        No existe la libreta {param}.{' '}
        <Link to="/ahorradores" className="underline">
          Volver
        </Link>
      </Aviso>
    )

  const { persona, asistencias, multas, prestamos, pagos } = d
  const porSesion = new Map(asistencias.map((a) => [a.sesionId, a]))
  const hoy = hoyISO()
  const sesiones = ordenarSesiones(d.sesiones).filter((s) => s.estado !== 'cancelada')

  // Semanas que faltó y luego se pusieron al día: semana -> en qué reunión y cuánto
  const alDia = new Map<Id, { fecha: string; monto: number }>()
  for (const a of asistencias) {
    const de = a.ahorroAtrasadoDe ?? []
    const f = d.sesiones.find((x) => x.id === a.sesionId)?.fecha ?? ''
    for (const id of de) alDia.set(id, { fecha: f, monto: redondear((a.ahorroAtrasado ?? 0) / de.length) })
  }

  let acumulado = 0
  const filasAhorro = sesiones.map((s) => {
    const a = porSesion.get(s.id)
    acumulado += a?.ahorro ?? 0
    return { s, a, acumulado }
  })

  const totalAhorrado = sumar(asistencias, (a) => a.ahorro)
  // Multa semanal (antes caja chica + rifa)
  const totalCaja = sumar(asistencias, (a) => a.cajaChica + a.rifa)
  const multasPagadas = sumar(
    multas.filter((m) => m.pagada),
    (m) => m.monto,
  )
  const cierre = calcularCierre(d.grupo, ajustes)
  const miCierre = cierre.filas.find((f) => f.persona.libreta === libreta)!
  const datosGrupo: Datos = { ...d.grupo, sesiones: d.sesiones, salidas: [] }
  const movimientos = movimientosPersona(datosGrupo, libreta)

  const exportar = (cual: 'pdf' | 'excel') =>
    ejecutar(cual, `generar el ${cual === 'pdf' ? 'PDF' : 'Excel'}`, async () => {
      if (cual === 'pdf') await pdfLibreta()
      else await excelLibreta()
      mostrar(cual === 'pdf' ? 'PDF descargado' : 'Excel descargado')
    })

  const nombreArchivo = `libreta-${persona.libreta}-${normalizar(persona.nombre).replace(/[^a-z0-9]+/g, '-')}`
  const filasPagos = (p: (typeof prestamos)[number]) =>
    pagos
      .filter((x) => x.prestamoId === p.id)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || porRegistro(a, b))
      .map((x) => [fechaCorta(x.fecha), x.interes, x.abono, x.saldoDespues, [x.interesDoble && 'doble', x.interesACajaChica && 'a caja chica'].filter(Boolean).join(', ')])

  const pdfLibreta = () =>
    descargarPDF(
      {
        archivo: `${nombreArchivo}.pdf`,
        titulo: `Estado de cuenta · Libreta ${persona.libreta}`,
        subtitulo: `${persona.nombre}${persona.telefono ? ` · Tel. ${persona.telefono}` : ''} · Ingresó ${fechaCorta(persona.fechaIngreso)}${persona.activo ? '' : ` · RETIRADO el ${fechaCorta(persona.fechaRetiro)}`}`,
        resumen: [
          { etiqueta: 'Total ahorrado', valor: q(totalAhorrado), destacado: true },
          { etiqueta: 'Asistencias', valor: `${asistencias.length}` },
          { etiqueta: 'Debe de préstamos', valor: q(miCierre.debePrestamos) },
          { etiqueta: 'Multas pendientes', valor: q(miCierre.multasPendientes) },
          { etiqueta: 'Multa semanal pagada', valor: q(totalCaja) },
          { etiqueta: 'Multas canceladas', valor: q(multasPagadas) },
          { etiqueta: 'Reparto estimado', valor: q(miCierre.parteReparto) },
          { etiqueta: 'Total a entregar (hoy)', valor: q(miCierre.totalEntregar), destacado: true },
        ],
        bloques: [
          {
            titulo: 'Ahorro',
            columnas: [{ t: 'Fecha', ancho: 24 }, { t: 'Ahorro', tipo: 'q' }, { t: 'Total ahorrado', tipo: 'q' }, { t: 'Multa semanal', tipo: 'q' }, { t: 'Asistió' }],
            filas: filasAhorro
              .filter(({ a, s }) => a || s.estado === 'cerrada')
              .map(({ s, a, acumulado }) => [fechaCorta(s.fecha), a?.ahorro ?? 0, acumulado, (a?.cajaChica ?? 0) + (a?.rifa ?? 0), a ? (a.tarde ? `Tarde (${a.hora})` : `Sí${a.hora ? ` (${a.hora})` : ''}`) : 'No']),
            pie: ['TOTAL', totalAhorrado, '', totalCaja, `${asistencias.length} asistencias`],
            vacio: 'Todavía no hay ahorros registrados',
          },
          ...ordenPrest.map((p) => {
            const est = estadoPrestamo(p, pagos)
            return {
              titulo: `${nombreCaja(p.caja)} · ${ordinal(numeroPrestamo(p, prestamos))} préstamo — ${fechaCorta(p.fecha)} · ${q(p.monto)} · ${p.tasaMensual}% mensual · ${p.plazoMeses} meses · ${p.estado === 'activo' ? `debe ${q(est.saldo)}` : p.estado}`,
              columnas: [{ t: 'Fecha', ancho: 24 }, { t: 'Intereses', tipo: 'q' as const }, { t: 'Abono al préstamo', tipo: 'q' as const }, { t: 'Saldo pendiente', tipo: 'q' as const }, { t: 'Nota' }],
              filas: filasPagos(p),
              pie: ['TOTAL', est.totalIntereses, est.totalAbonado, est.saldo, ''],
              vacio: 'Sin pagos todavía',
            }
          }),
          {
            titulo: 'Multas',
            columnas: [{ t: 'Descripción' }, { t: 'Monto', tipo: 'q' }, { t: 'Estado' }],
            filas: multas.map((m) => [m.descripcion, m.monto, m.pagada ? `Pagada ${fechaCorta(m.fechaPago)}` : 'Pendiente']),
            pie: ['TOTAL', sumar(multas, (m) => m.monto), ''],
            vacio: 'Sin multas',
          },
          {
            titulo: `Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)} (cálculo al ${fechaCorta(hoy)})`,
            columnas: [{ t: 'Concepto' }, { t: 'Monto', tipo: 'q', ancho: 40 }],
            filas: [
              ['Total ahorrado', miCierre.ahorro],
              ['+ Intereses generados (reparto caja chica)', miCierre.parteReparto],
              ...(miCierre.parteExtras > 0 ? ([['+ Ganancia de los Q2 (tarde y faltas)', miCierre.parteExtras]] as [string, number][]) : []),
              ['+ Sus intereses de caja grande', miCierre.interesesGrande],
              ['- Lo que debe de préstamos', miCierre.debePrestamos],
              ['- Multas pendientes', miCierre.multasPendientes],
            ],
            pie: ['TOTAL A ENTREGAR', miCierre.totalEntregar],
          },
        ],
        notas: persona.activo ? [] : ['Se retiró: según el reglamento solo se le devuelve lo ahorrado.'],
        firmas: true,
      },
      ajustes,
    )

  const excelLibreta = () =>
    exportarExcel(`${nombreArchivo}.xlsx`, [
      {
        nombre: 'Ahorro',
        filas: filasAhorro
          .filter(({ a }) => a)
          .map(({ s, a, acumulado }) => ({ Fecha: fechaCorta(s.fecha), Ahorro: a!.ahorro, 'Total ahorrado': acumulado, 'Multa semanal': a!.cajaChica + a!.rifa, Hora: a!.hora, Tarde: a!.tarde ? 'Sí' : '' })),
      },
      {
        nombre: 'Préstamos',
        filas: ordenPrest.flatMap((p): Record<string, unknown>[] => {
          const filas = filasPagos(p)
          const base = { Caja: nombreCaja(p.caja), 'Fecha préstamo': fechaCorta(p.fecha), Monto: p.monto, 'Interés %': p.tasaMensual, Plazo: p.plazoMeses, Estado: p.estado }
          return filas.length
            ? filas.map((f) => ({ ...base, 'Fecha pago': f[0], Interés: f[1], Abono: f[2], Saldo: f[3], Nota: f[4] }))
            : [{ ...base, 'Fecha pago': '', Interés: null, Abono: null, Saldo: p.monto, Nota: '' }]
        }),
      },
      { nombre: 'Multas', filas: multas.map((m) => ({ Descripción: m.descripcion, Monto: m.monto, Estado: m.pagada ? `Pagada ${fechaCorta(m.fechaPago)}` : 'Pendiente' })) },
      { nombre: 'Movimientos', filas: movimientos.map((m) => ({ Fecha: fechaCorta(m.fecha), Concepto: m.concepto, Detalle: m.detalle, Entregó: m.entra || null, Recibió: m.sale || null })) },
    ])
  const multasPend = multas.filter((m) => !m.pagada)
  const ordenPrest = [...prestamos].sort((a, b) => (a.caja === b.caja ? a.fecha.localeCompare(b.fecha) : a.caja === 'chica' ? -1 : 1))

  return (
    <div className="space-y-6">
      <Encabezado
        titulo={
          <span className="flex items-center gap-3">
            <span className="grid h-12 min-w-12 shrink-0 place-items-center rounded-sm bg-white px-2 text-[28px] text-jade-800 tabular-nums" title="Número de libreta">
              {persona.libreta}
            </span>
            <span className="min-w-0">{persona.nombre}</span>
          </span>
        }
        descripcion={
          <>
            Expediente de la libreta {persona.libreta}
            {persona.telefono && (
              <>
                {' · '}
                <Phone className="inline size-3.5 -mt-0.5" /> {persona.telefono}
              </>
            )}
            {' · '}ingresó el {fechaCorta(persona.fechaIngreso)}
            {d.recomendo && ` · recomendado por ${d.recomendo.libreta} ${d.recomendo.nombre}`}
            {!persona.activo && <b className="font-semibold"> · retirado el {fechaCorta(persona.fechaRetiro)}</b>}
          </>
        }
      >
        <div className="no-imprimir flex flex-wrap gap-2">
          <Boton variante="secundario" icono={ArrowLeft} onClick={() => (ubicacion.key !== 'default' ? navegar(-1) : navegar('/ahorradores'))}>
            Volver
          </Boton>
          <Boton variante="secundario" icono={FileText} cargando={ocupado === 'pdf'} disabled={!!ocupado} onClick={() => exportar('pdf')}>
            PDF
          </Boton>
          <Boton variante="secundario" icono={FileSpreadsheet} cargando={ocupado === 'excel'} disabled={!!ocupado} onClick={() => exportar('excel')}>
            Excel
          </Boton>
          {esAdmin && (
            <>
              <Boton variante="secundario" onClick={() => setModal('editar')}>
                Editar
              </Boton>
              <Boton
                variante="secundario"
                cargando={ocupado === 'retiro'}
                disabled={!!ocupado}
                onClick={async () => {
                  if (persona.activo) {
                    const deuda = miCierre.debePrestamos + miCierre.multasPendientes
                    if (
                      !confirm(
                        `¿Marcar a ${persona.nombre} como retirado?\n\nSegún el reglamento, si se retira a medio año solo se le devuelve lo ahorrado (${q(totalAhorrado)}).` +
                          (deuda > 0 ? `\n\nOJO: todavía debe ${q(deuda)} (préstamos y multas). Se le descontaría: entregar ${q(totalAhorrado - deuda)}.` : ''),
                      )
                    )
                      return
                    await ejecutar('retiro', 'retirar a la persona', async () => {
                      await db.personas.update(persona.id, { activo: false, fechaRetiro: hoy })
                      await anotar('persona', `Retiró a ${persona.nombre}. Ahorrado ${q(totalAhorrado)}, debía ${q(deuda)}`, { libreta: persona.libreta, monto: totalAhorrado })
                    })
                  } else {
                    await ejecutar('retiro', 'reactivar a la persona', async () => {
                      await db.personas.update(persona.id, { activo: true, fechaRetiro: undefined })
                      await anotar('persona', `Reactivó a ${persona.nombre}`, { libreta: persona.libreta })
                    })
                  }
                }}
              >
                {persona.activo ? 'Retirar' : 'Reactivar'}
              </Boton>
            </>
          )}
        </div>
      </Encabezado>

      {errorAccion && <Aviso tipo="error">{errorAccion}</Aviso>}

      <Cifras
        items={[
          { etiqueta: 'Total ahorrado', valor: q(totalAhorrado) },
          { etiqueta: 'Multa semanal pagada', valor: q(totalCaja) },
          { etiqueta: 'Asistencias', valor: `${asistencias.length} de ${sesiones.filter((s) => s.estado === 'cerrada' || porSesion.has(s.id)).length}` },
          {
            etiqueta: 'Multas pendientes',
            valor: q(sumar(multasPend, (m) => m.monto)),
            color: multasPend.length ? 'text-grana-700' : undefined,
            atencion: multasPend.length > 0,
          },
        ]}
      />
      {(persona.notas || d.recomendados.length > 0) && (
        <div className="space-y-1 text-[15px] text-gray-700">
          {persona.notas && <p>Nota: {persona.notas}</p>}
          {d.recomendados.length > 0 && <p>Es responsable de: {d.recomendados.map((r) => `${r.libreta} ${r.nombre}`).join(', ')}</p>}
        </div>
      )}

      <Segmentado
        className="no-imprimir"
        valor={pestana}
        onCambio={setPestana}
        opciones={[
          { v: 'ahorro', t: 'Ahorro', n: asistencias.length },
          { v: 'prestamos', t: 'Préstamos', n: prestamos.filter((p) => p.estado === 'activo').length },
          { v: 'multas', t: 'Multas', n: multasPend.length, alerta: true },
          { v: 'movimientos', t: 'Movimientos' },
          { v: 'cierre', t: 'Cierre' },
          { v: 'historial', t: 'Historial' },
        ]}
      />

      <Aparecer key={pestana}>
      {pestana === 'ahorro' && (
        <Tarjeta titulo="Ahorro">
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="num">Ahorro</th>
                  <th className="num hidden sm:table-cell">Total ahorrado</th>
                  <th className="text-center">Asistió</th>
                </tr>
              </thead>
              <tbody>
                {filasAhorro.filter(({ s, a }) => a || s.fecha <= hoy).map(({ s, a, acumulado }) => {
                  // Solo se marca falta si el día ya se cerró; si no, puede que aún no se haya capturado
                  const falto = !a && s.estado === 'cerrada'
                  const pendiente = !a && !falto
                  return (
                    <tr key={s.id} className={pendiente ? 'text-gray-500' : ''}>
                      <td className={s.fecha !== s.fechaOriginal ? 'text-maiz-700' : ''}>
                        {fechaCorta(s.fecha)}
                        {s.nota && <span className="ml-1 text-[13px]">({s.nota})</span>}
                      </td>
                      <td className="num">
                        {a ? q(a.ahorro) : ''}
                        {a?.ahorroAtrasado ? <span className="block text-[12px] font-normal text-gray-500">incluye {q(a.ahorroAtrasado)} atrasado</span> : null}
                        {!a && alDia.get(s.id) && (
                          <span className="block text-[12px] font-normal text-gray-600">
                            Faltó · se puso al día el {fechaCorta(alDia.get(s.id)!.fecha)} ({q(alDia.get(s.id)!.monto)})
                          </span>
                        )}
                      </td>
                      <td className="num font-semibold hidden sm:table-cell">{!pendiente ? q(acumulado) : ''}</td>
                      <td className="text-center">
                        {/* Forma del hilo: lleno = vino, punteado = falta capturar, tachado = faltó */}
                        {a ? (
                          <span className="inline-flex h-6 items-center gap-1 rounded-sm bg-grana-700 px-2 text-[12px] font-bold text-white">
                            {a.tarde ? <Clock className="size-3.5" /> : <Check className="size-3.5" />}
                            {a.tarde ? 'Tarde' : 'Vino'}
                          </span>
                        ) : falto ? (
                          <span className="inline-flex h-6 items-center rounded-sm border border-gray-400 px-2 text-[12px] font-semibold text-gray-600 line-through">Faltó</span>
                        ) : (
                          <span className="inline-flex h-6 items-center rounded-sm border border-dashed border-gray-400 px-2 text-[12px] text-gray-600">Pendiente</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {(() => {
                  const futuras = filasAhorro.filter(({ s, a }) => !a && s.fecha > hoy).length
                  return futuras > 0 ? (
                    <tr>
                      <td colSpan={4} className="text-[14px] text-gray-600">
                        {futuras} reuniones por venir (hasta el {fechaCorta(filasAhorro[filasAhorro.length - 1].s.fecha)})
                      </td>
                    </tr>
                  ) : null
                })()}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      )}
      {pestana === 'prestamos' && (
        <Tarjeta
          titulo="Préstamos"
          accion={
            persona.activo && (
              <Boton variante="suave" icono={Plus} className="no-imprimir" onClick={() => setModal('prestamo')}>
                Nuevo préstamo
              </Boton>
            )
          }
        >
          {ordenPrest.length === 0 ? (
            <p className="text-[15px] text-gray-500">No ha hecho préstamos.</p>
          ) : (
            <div className="space-y-3">
              {ordenPrest.map((p) => (
                <TarjetaPrestamo key={p.id} prestamo={p} todos={prestamos} pagos={pagos} />
              ))}
            </div>
          )}
        </Tarjeta>
      )}
      {pestana === 'multas' && (
        <Tarjeta
          titulo="Multas"
          accion={
            esAdmin && (
              <Boton variante="suave" icono={Plus} className="no-imprimir" onClick={() => setModal('multa')}>
                Multa
              </Boton>
            )
          }
        >
          {multas.length === 0 ? (
            <p className="text-[15px] text-gray-500">Sin multas.</p>
          ) : (
            <table className="tabla">
              <tbody>
                {[...multas]
                  .sort((a, b) => porRegistro(b, a))
                  .map((m) => (
                    <tr key={m.id}>
                      <td>{m.descripcion}</td>
                      <td className="num">{q(m.monto)}</td>
                      <td>{m.pagada ? <Insignia color="verde">Pagada {fechaCorta(m.fechaPago)}</Insignia> : <Insignia color="rojo">Pendiente</Insignia>}</td>
                      {esAdmin && (
                        <td className="no-imprimir text-right whitespace-nowrap space-x-2">
                          {!m.pagada && (
                            <button
                              type="button"
                              disabled={!!ocupado}
                              className="inline-flex h-9 items-center rounded-md border border-anil-200 bg-anil-50 px-3 text-[14px] font-medium text-anil-800 hover:bg-anil-100 disabled:opacity-40 cursor-pointer"
                              onClick={async () => {
                                if (!confirm(`¿Cobrar hoy la multa “${m.descripcion}” de ${q(m.monto)}?`)) return
                                await ejecutar(`cobrar-${m.id}`, 'cobrar la multa', async () => {
                                  const s = await db.sesiones.where({ fecha: hoy }).first()
                                  await db.multas.update(m.id, { pagada: true, fechaPago: hoy, sesionPagoId: s?.id, ...selloCobro() })
                                  await anotar('multa', `${persona.nombre} pagó la multa “${m.descripcion}”`, { libreta: persona.libreta, monto: m.monto })
                                })
                              }}
                            >
                              Cobrar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!!ocupado}
                            className="inline-flex h-9 items-center rounded-md border border-grana-100 bg-grana-50 px-3 text-[14px] font-medium text-grana-800 hover:bg-grana-100 disabled:opacity-40 cursor-pointer"
                            onClick={async () => {
                              if (!confirm(`¿Quitar la multa “${m.descripcion}” de ${q(m.monto)}?${m.pagada ? ' Ya estaba pagada: el dinero saldrá de los reportes.' : ''}`)) return
                              await ejecutar(`quitar-${m.id}`, 'quitar la multa', async () => {
                                await db.multas.delete(m.id)
                                await anotar('borrado', `Quitó a ${persona.nombre} la multa “${m.descripcion}” (${m.pagada ? 'pagada' : 'pendiente'})`, {
                                  libreta: persona.libreta,
                                  monto: m.monto,
                                })
                              })
                            }}
                          >
                            Quitar
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </Tarjeta>
      )}
      {pestana === 'movimientos' && <MovimientosPersona movimientos={movimientos} />}
      {pestana === 'cierre' && (
        <Tarjeta titulo={`Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)}`}>
          <table className="tabla">
            <tbody>
              <tr>
                <td>Total ahorrado</td>
                <td className="num font-bold">{q(miCierre.ahorro)}</td>
              </tr>
              <tr>
                <td>
                  + Intereses generados (caja chica, reparto)
                  {!miCierre.elegible && persona.activo && <span className="block text-[13px] text-maiz-700">No le toca: no hizo préstamo en caja chica</span>}
                </td>
                <td className="num">{q(miCierre.parteReparto)}</td>
              </tr>
              {miCierre.parteExtras > 0 && (
                <tr>
                  <td>+ Ganancia de los Q2 (tarde y faltas)</td>
                  <td className="num">{q(miCierre.parteExtras)}</td>
                </tr>
              )}
              <tr>
                <td>+ Sus intereses de caja grande</td>
                <td className="num">{q(miCierre.interesesGrande)}</td>
              </tr>
              {miCierre.debePrestamos > 0 && (
                <tr className="text-grana-700">
                  <td>− Lo que debe de préstamos</td>
                  <td className="num">{q(miCierre.debePrestamos)}</td>
                </tr>
              )}
              {miCierre.multasPendientes > 0 && (
                <tr className="text-grana-700">
                  <td>− Multas pendientes</td>
                  <td className="num">{q(miCierre.multasPendientes)}</td>
                </tr>
              )}
              <tr className="bg-anil-50 font-bold text-anil-900">
                <td>Total a entregar</td>
                <td className="num text-lg">{q(miCierre.totalEntregar)}</td>
              </tr>
              <tr className="text-gray-500">
                <td>Total de multas canceladas</td>
                <td className="num">{q(multasPagadas)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-[13px] text-gray-500 mt-2">
            {persona.activo
              ? `Cálculo a la fecha: el reparto de caja chica (${q(cierre.fondo.total)} entre ${cierre.elegibles}) sigue creciendo hasta el cierre.`
              : 'Se retiró: según el reglamento solo se le devuelve lo ahorrado.'}
          </p>
        </Tarjeta>
      )}

      {pestana === 'historial' && <HistorialPersona persona={persona} />}
      </Aparecer>

      <div className="solo-imprimir mt-16">
        <div className="flex justify-around text-center text-[15px]">
          <div className="border-t border-black w-48 pt-1">Presidenta {ajustes.presidenta && `· ${ajustes.presidenta}`}</div>
          <div className="border-t border-black w-48 pt-1">Responsable {ajustes.responsable && `· ${ajustes.responsable}`}</div>
        </div>
      </div>

      <Modal abierto={modal === 'editar'} onCerrar={() => setModal(null)} titulo="Editar ahorrador">
        {modal === 'editar' && (
          <FormPersona
            inicial={persona}
            onGuardado={(p) => {
              setModal(null)
              mostrar('Guardado')
              if (p.libreta !== persona.libreta) navegar(`/libreta/${p.libreta}`, { replace: true })
            }}
          />
        )}
      </Modal>
      <Modal abierto={modal === 'prestamo'} onCerrar={() => setModal(null)} titulo="Nuevo préstamo" ancho="max-w-3xl">
        {modal === 'prestamo' && (
          <FormPrestamo
            libretaInicial={persona.libreta}
            onListo={() => {
              setModal(null)
              mostrar('Préstamo guardado')
            }}
          />
        )}
      </Modal>
      <Modal abierto={modal === 'multa'} onCerrar={() => setModal(null)} titulo="Agregar multa">
        {modal === 'multa' && (
          <FormMulta
            libreta={persona.libreta}
            onListo={() => {
              setModal(null)
              mostrar('Multa agregada')
            }}
          />
        )}
      </Modal>
      <Toast mensaje={toast} />
    </div>
  )
}

/** Todo el dinero que ha movido la persona, en orden de fecha. */
function MovimientosPersona({ movimientos }: { movimientos: Movimiento[] }) {
  const [verTodo, setVerTodo] = useState(false)
  const lista = [...movimientos].reverse()
  const visibles = verTodo ? lista : lista.slice(0, 15)
  return (
    <Tarjeta titulo="Historial de movimientos" accion={<span className="text-[15px] text-gray-500">{movimientos.length} movimientos</span>}>
      {lista.length === 0 ? (
        <p className="text-[15px] text-gray-500">Todavía no hay movimientos.</p>
      ) : (
        <>
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th className="hidden sm:table-cell">Detalle</th>
                  <th className="num">Entregó</th>
                  <th className="num">Recibió</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((m, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap">{fechaCorta(m.fecha)}</td>
                    <td>
                      {m.concepto}
                      <span className="block sm:hidden text-[13px] text-gray-500">{m.detalle}</span>
                    </td>
                    <td className="hidden sm:table-cell text-gray-600">{m.detalle}</td>
                    <td className="num">{m.entra ? q(m.entra) : ''}</td>
                    <td className="num text-maiz-700">{m.sale ? q(m.sale) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lista.length > 15 && (
            <Boton variante="suave" className="w-full mt-3" onClick={() => setVerTodo(!verTodo)}>
              {verTodo ? 'Ver menos' : `Ver los ${lista.length} movimientos`}
            </Boton>
          )}
        </>
      )}
    </Tarjeta>
  )
}

function FormMulta({ libreta, onListo }: { libreta: number; onListo: () => void }) {
  const ajustes = useAjustes()
  const [tipo, setTipo] = useState<TipoMulta>('perdida_libreta')
  const [monto, setMonto] = useState<number | ''>(ajustes.multas.perdida_libreta)
  const [desc, setDesc] = useState('')
  const [pagada, setPagada] = useState(false)
  const [fecha, setFecha] = useState(hoyISO())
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
          validarMonto(monto, 'el monto de la multa', { requerido: true, max: 1000 }) ??
          validarFecha(fecha) ??
          (tipo === 'otra' && desc.trim().length < 3 ? 'Escriba de qué es la multa.' : null)
        if (err) return setError(err)
        setGuardando(true)
        try {
        const sesiones = ordenarSesiones(await db.sesiones.toArray())
        const s = sesiones.find((x) => x.fecha === fecha) ?? [...sesiones].reverse().find((x) => x.fecha <= fecha) ?? sesiones[0]
        await db.multas.add({
          libreta,
          sesionId: s?.id ?? '',
          // Las multas puestas a mano se guardan como "otra" para que el registro del día no las borre al corregirlo
          tipo: 'otra',
          descripcion: `${desc.trim() || NOMBRE_MULTA[tipo]} (${fechaCorta(fecha)})`,
          monto: Number(monto) || 0,
          pagada,
          ...(pagada ? { fechaPago: fecha, sesionPagoId: s?.id } : {}),
        })
        const quien = (await db.personas.get(idPersona(libreta)))?.nombre ?? `libreta ${libreta}`
        await anotar('multa', `Multa a ${quien}: ${desc.trim() || NOMBRE_MULTA[tipo]} ${q(Number(monto))} (${pagada ? 'pagada' : 'pendiente'})`, { libreta, monto: Number(monto) })
        onListo()
        } catch (e2) {
          setError(`No se pudo guardar la multa: ${(e2 as Error).message || 'error desconocido'}. Intente de nuevo.`)
          setGuardando(false)
        }
      }}
    >
      <Campo etiqueta="Tipo">
        <Selector
          value={tipo}
          onChange={(e) => {
            const t = e.target.value as TipoMulta
            setTipo(t)
            if (t !== 'otra') setMonto(t === 'semanal' ? multaSemanal(ajustes) : ajustes.multas[t])
          }}
        >
          {(Object.keys(NOMBRE_MULTA) as TipoMulta[]).map((t) => (
            <option key={t} value={t}>
              {NOMBRE_MULTA[t]}
            </option>
          ))}
        </Selector>
      </Campo>
      {tipo === 'otra' && (
        <Campo etiqueta="Descripción">
          <Entrada value={desc} onChange={(e) => setDesc(e.target.value)} />
        </Campo>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Monto">
          <EntradaQ valor={monto} onCambio={setMonto} />
        </Campo>
        <Campo etiqueta="Fecha">
          <Entrada type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Campo>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2">
        <input type="checkbox" checked={pagada} onChange={(e) => setPagada(e.target.checked)} className="size-5 accent-anil-700" />
        Ya la pagó
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        Agregar multa
      </Boton>
    </form>
  )
}
