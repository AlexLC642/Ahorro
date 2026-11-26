import { useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { anotar, db, NOMBRE_MULTA, type TipoMulta } from '../db'
import { validarFecha, validarMonto } from '../lib/validar'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, hoyISO, normalizar, q, sumar } from '../lib/formato'
import { ordenarSesiones } from '../lib/sesiones'
import { calcularCierre } from '../lib/cierre'
import { descargarPDF } from '../lib/pdf'
import { exportarExcel } from '../lib/respaldo'
import { movimientosPersona, type Datos, type Movimiento } from '../lib/reportes'
import { estadoPrestamo, nombreCaja, ordinal } from '../lib/prestamos'
import { numeroPrestamo } from '../components/Prestamo'
import { ArrowLeft, Check, Clock, FileSpreadsheet, FileText, Phone, Plus, X } from 'lucide-react'
import { Aparecer, Aviso, Boton, Campo, Dato, Entrada, EntradaQ, Insignia, Modal, Segmentado, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import FormPersona from '../components/FormPersona'
import { FormPrestamo, TarjetaPrestamo } from '../components/Prestamo'

export default function Libreta() {
  const { libreta: param } = useParams()
  const libreta = Number(param)
  const { esAdmin, setPidePin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [modal, setModal] = useState<'editar' | 'prestamo' | 'multa' | null>(null)
  const [pestana, setPestana] = useState<'ahorro' | 'prestamos' | 'multas' | 'movimientos' | 'cierre'>('ahorro')

  const d = useLiveQuery(async () => {
    const [persona, sesiones, asistencias, multas, prestamos, pagos, recomendados] = await Promise.all([
      db.personas.get(libreta),
      db.sesiones.toArray(),
      db.asistencias.where({ libreta }).toArray(),
      db.multas.where({ libreta }).toArray(),
      db.prestamos.where({ libreta }).toArray(),
      db.pagos.where({ libreta }).toArray(),
      db.personas.filter((p) => p.recomendadoPor === libreta).toArray(),
    ])
    const recomendo = persona?.recomendadoPor ? await db.personas.get(persona.recomendadoPor) : undefined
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

  let acumulado = 0
  const filasAhorro = sesiones.map((s) => {
    const a = porSesion.get(s.id!)
    acumulado += a?.ahorro ?? 0
    return { s, a, acumulado }
  })

  const totalAhorrado = sumar(asistencias, (a) => a.ahorro)
  const totalCaja = sumar(asistencias, (a) => a.cajaChica)
  const multasPagadas = sumar(
    multas.filter((m) => m.pagada),
    (m) => m.monto,
  )
  const cierre = calcularCierre(d.grupo, ajustes)
  const miCierre = cierre.filas.find((f) => f.persona.libreta === libreta)!
  const datosGrupo: Datos = { ...d.grupo, sesiones: d.sesiones, salidas: [] }
  const movimientos = movimientosPersona(datosGrupo, libreta)

  const exportar = async (cual: 'pdf' | 'excel') => {
    try {
      if (cual === 'pdf') await pdfLibreta()
      else await excelLibreta()
      mostrar(cual === 'pdf' ? 'PDF descargado' : 'Excel descargado')
    } catch (e) {
      mostrar(`No se pudo generar: ${(e as Error).message}`)
    }
  }

  const nombreArchivo = `libreta-${persona.libreta}-${normalizar(persona.nombre).replace(/[^a-z0-9]+/g, '-')}`
  const filasPagos = (p: (typeof prestamos)[number]) =>
    pagos
      .filter((x) => x.prestamoId === p.id)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.id ?? 0) - (b.id ?? 0))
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
          { etiqueta: 'Caja chica aportada', valor: q(totalCaja) },
          { etiqueta: 'Multas canceladas', valor: q(multasPagadas) },
          { etiqueta: 'Reparto estimado', valor: q(miCierre.parteReparto) },
          { etiqueta: 'Total a entregar (hoy)', valor: q(miCierre.totalEntregar), destacado: true },
        ],
        bloques: [
          {
            titulo: 'Ahorro',
            columnas: [{ t: 'Fecha', ancho: 24 }, { t: 'Ahorro', tipo: 'q' }, { t: 'Total ahorrado', tipo: 'q' }, { t: 'Caja chica', tipo: 'q' }, { t: 'Rifa', tipo: 'q' }, { t: 'Asistió' }],
            filas: filasAhorro
              .filter(({ a, s }) => a || s.estado === 'cerrada')
              .map(({ s, a, acumulado }) => [fechaCorta(s.fecha), a?.ahorro ?? 0, acumulado, a?.cajaChica ?? 0, a?.rifa ?? 0, a ? (a.tarde ? `Tarde (${a.hora})` : `Sí${a.hora ? ` (${a.hora})` : ''}`) : 'No']),
            pie: ['TOTAL', totalAhorrado, '', totalCaja, sumar(asistencias, (a) => a.rifa), `${asistencias.length} asistencias`],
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
          .map(({ s, a, acumulado }) => ({ Fecha: fechaCorta(s.fecha), Ahorro: a!.ahorro, 'Total ahorrado': acumulado, 'Caja chica': a!.cajaChica, Rifa: a!.rifa, Hora: a!.hora, Tarde: a!.tarde ? 'Sí' : '' })),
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
    <div className="space-y-4">
      <div className="no-imprimir">
        <button onClick={() => navegar(-1)} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 cursor-pointer">
          <ArrowLeft className="size-4" /> Volver
        </button>
      </div>

      <Tarjeta>
        <div className="flex flex-wrap items-start gap-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-emerald-50 ring-1 ring-emerald-600/15">
            <div className="text-center leading-none">
              <div className="text-[10px] font-medium uppercase tracking-wide text-emerald-700/70">Libreta</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">{persona.libreta}</div>
            </div>
          </div>
          <div className="flex-1 min-w-48">
            <p className="text-xs text-gray-500">Esta libreta pertenece a</p>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{persona.nombre}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500 mt-1">
              {persona.telefono && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="size-3.5" />
                  {persona.telefono}
                </span>
              )}
              <span>Ingresó: {fechaCorta(persona.fechaIngreso)}</span>
              {d.recomendo && <span>Recomendado por: {d.recomendo.libreta} {d.recomendo.nombre}</span>}
            </div>
            {!persona.activo && (
              <div className="mt-2">
                <Insignia color="rojo">Retirado el {fechaCorta(persona.fechaRetiro)}</Insignia>
              </div>
            )}
            {persona.notas && <p className="text-sm text-gray-500 mt-1">Nota: {persona.notas}</p>}
          </div>
          <div className="no-imprimir flex flex-wrap gap-2">
            <Boton variante="secundario" icono={FileText} onClick={() => exportar('pdf')}>
              PDF
            </Boton>
            <Boton variante="secundario" icono={FileSpreadsheet} onClick={() => exportar('excel')}>
              Excel
            </Boton>
            {esAdmin && (
              <>
                <Boton variante="secundario" onClick={() => setModal('editar')}>
                  Editar
                </Boton>
                <Boton
                  variante={persona.activo ? 'fantasma' : 'suave'}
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
                      await db.personas.update(persona.libreta, { activo: false, fechaRetiro: hoy })
                      await anotar('persona', `Retiró a ${persona.nombre}. Ahorrado ${q(totalAhorrado)}, debía ${q(deuda)}`, { libreta: persona.libreta, monto: totalAhorrado })
                    } else {
                      await db.personas.update(persona.libreta, { activo: true, fechaRetiro: undefined })
                      await anotar('persona', `Reactivó a ${persona.nombre}`, { libreta: persona.libreta })
                    }
                  }}
                >
                  {persona.activo ? 'Retirar' : 'Reactivar'}
                </Boton>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          <Dato etiqueta="Total ahorrado" valor={q(totalAhorrado)} fuerte color="text-emerald-700" />
          <Dato etiqueta="Caja chica aportada" valor={q(totalCaja)} />
          <Dato etiqueta="Asistencias" valor={`${asistencias.length} de ${sesiones.filter((s) => s.estado === 'cerrada' || porSesion.has(s.id!)).length}`} />
          <Dato etiqueta="Multas pendientes" valor={q(sumar(multasPend, (m) => m.monto))} color={multasPend.length ? 'text-red-700' : ''} />
        </div>
        {d.recomendados.length > 0 && (
          <p className="text-sm text-gray-600 mt-3">
            Es responsable de: {d.recomendados.map((r) => `${r.libreta} ${r.nombre}`).join(', ')}
          </p>
        )}
      </Tarjeta>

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
                  <th className="num">Total ahorrado</th>
                  <th className="text-center">Asistió</th>
                </tr>
              </thead>
              <tbody>
                {filasAhorro.map(({ s, a, acumulado }) => {
                  // Solo se marca falta si el día ya se cerró; si no, puede que aún no se haya capturado
                  const falto = !a && s.estado === 'cerrada'
                  const pendiente = !a && !falto
                  return (
                    <tr key={s.id} className={pendiente ? 'text-gray-300' : ''}>
                      <td className={s.fecha !== s.fechaOriginal ? 'text-amber-700' : ''}>
                        {fechaCorta(s.fecha)}
                        {s.nota && <span className="ml-1 text-xs">({s.nota})</span>}
                      </td>
                      <td className="num">{a ? q(a.ahorro) : ''}</td>
                      <td className="num font-semibold">{!pendiente ? q(acumulado) : ''}</td>
                      <td className="text-center">
                        {a ? (
                          a.tarde ? (
                            <Clock className="inline size-4 text-amber-600" aria-label="Tarde" />
                          ) : (
                            <Check className="inline size-4 text-emerald-600" aria-label="Asistió" />
                          )
                        ) : falto ? (
                          <X className="inline size-4 text-red-500" aria-label="Faltó" />
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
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
              <Boton variante="suave" icono={Plus} className="no-imprimir" onClick={() => (esAdmin ? setModal('prestamo') : setPidePin(true))}>
                Nuevo préstamo
              </Boton>
            )
          }
        >
          {ordenPrest.length === 0 ? (
            <p className="text-sm text-gray-500">No ha hecho préstamos.</p>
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
            <p className="text-sm text-gray-400">Sin multas.</p>
          ) : (
            <table className="tabla">
              <tbody>
                {[...multas]
                  .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))
                  .map((m) => (
                    <tr key={m.id}>
                      <td>{m.descripcion}</td>
                      <td className="num">{q(m.monto)}</td>
                      <td>{m.pagada ? <Insignia color="verde">Pagada {fechaCorta(m.fechaPago)}</Insignia> : <Insignia color="rojo">Pendiente</Insignia>}</td>
                      {esAdmin && (
                        <td className="no-imprimir text-right whitespace-nowrap space-x-2">
                          {!m.pagada && (
                            <button
                              className="text-xs text-emerald-700 hover:underline cursor-pointer"
                              onClick={async () => {
                                if (!confirm(`¿Cobrar hoy la multa “${m.descripcion}” de ${q(m.monto)}?`)) return
                                const s = await db.sesiones.where({ fecha: hoy }).first()
                                await db.multas.update(m.id!, { pagada: true, fechaPago: hoy, sesionPagoId: s?.id })
                                await anotar('multa', `${persona.nombre} pagó la multa “${m.descripcion}”`, { libreta: persona.libreta, monto: m.monto })
                              }}
                            >
                              cobrar
                            </button>
                          )}
                          <button
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                            onClick={async () => {
                              if (!confirm(`¿Quitar la multa “${m.descripcion}” de ${q(m.monto)}?${m.pagada ? ' Ya estaba pagada: el dinero saldrá de los reportes.' : ''}`)) return
                              await db.multas.delete(m.id!)
                              await anotar('borrado', `Quitó a ${persona.nombre} la multa “${m.descripcion}” (${m.pagada ? 'pagada' : 'pendiente'})`, {
                                libreta: persona.libreta,
                                monto: m.monto,
                              })
                            }}
                          >
                            quitar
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
                  {!miCierre.elegible && persona.activo && <span className="block text-xs text-amber-700">No le toca: no hizo préstamo en caja chica</span>}
                </td>
                <td className="num">{q(miCierre.parteReparto)}</td>
              </tr>
              <tr>
                <td>+ Sus intereses de caja grande</td>
                <td className="num">{q(miCierre.interesesGrande)}</td>
              </tr>
              {miCierre.debePrestamos > 0 && (
                <tr className="text-red-700">
                  <td>− Lo que debe de préstamos</td>
                  <td className="num">{q(miCierre.debePrestamos)}</td>
                </tr>
              )}
              {miCierre.multasPendientes > 0 && (
                <tr className="text-red-700">
                  <td>− Multas pendientes</td>
                  <td className="num">{q(miCierre.multasPendientes)}</td>
                </tr>
              )}
              <tr className="bg-emerald-50 font-bold text-emerald-900">
                <td>Total a entregar</td>
                <td className="num text-lg">{q(miCierre.totalEntregar)}</td>
              </tr>
              <tr className="text-gray-500">
                <td>Total de multas canceladas</td>
                <td className="num">{q(multasPagadas)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-gray-500 mt-2">
            {persona.activo
              ? `Cálculo a la fecha: el reparto de caja chica (${q(cierre.fondo.total)} entre ${cierre.elegibles}) sigue creciendo hasta el cierre.`
              : 'Se retiró: según el reglamento solo se le devuelve lo ahorrado.'}
          </p>
        </Tarjeta>
      )}

      </Aparecer>

      <div className="solo-imprimir mt-16">
        <div className="flex justify-around text-center text-sm">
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
      <Modal abierto={modal === 'prestamo'} onCerrar={() => setModal(null)} titulo="Nuevo préstamo">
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
    <Tarjeta titulo="Historial de movimientos" accion={<span className="text-sm text-gray-500">{movimientos.length} movimientos</span>}>
      {lista.length === 0 ? (
        <p className="text-sm text-gray-500">Todavía no hay movimientos.</p>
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
                      <span className="block sm:hidden text-xs text-gray-500">{m.detalle}</span>
                    </td>
                    <td className="hidden sm:table-cell text-gray-600">{m.detalle}</td>
                    <td className="num">{m.entra ? q(m.entra) : ''}</td>
                    <td className="num text-amber-700">{m.sale ? q(m.sale) : ''}</td>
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

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const err =
          validarMonto(monto, 'el monto de la multa', { requerido: true, max: 1000 }) ??
          validarFecha(fecha) ??
          (tipo === 'otra' && desc.trim().length < 3 ? 'Escriba de qué es la multa.' : null)
        if (err) return setError(err)
        const sesiones = ordenarSesiones(await db.sesiones.toArray())
        const s = sesiones.find((x) => x.fecha === fecha) ?? [...sesiones].reverse().find((x) => x.fecha <= fecha) ?? sesiones[0]
        await db.multas.add({
          libreta,
          sesionId: s?.id ?? 0,
          // Las multas puestas a mano se guardan como "otra" para que el registro del día no las borre al corregirlo
          tipo: 'otra',
          descripcion: `${desc.trim() || NOMBRE_MULTA[tipo]} (${fechaCorta(fecha)})`,
          monto: Number(monto) || 0,
          pagada,
          ...(pagada ? { fechaPago: fecha, sesionPagoId: s?.id } : {}),
        })
        const quien = (await db.personas.get(libreta))?.nombre ?? `libreta ${libreta}`
        await anotar('multa', `Multa a ${quien}: ${desc.trim() || NOMBRE_MULTA[tipo]} ${q(Number(monto))} (${pagada ? 'pagada' : 'pendiente'})`, { libreta, monto: Number(monto) })
        onListo()
      }}
    >
      <Campo etiqueta="Tipo">
        <Selector
          value={tipo}
          onChange={(e) => {
            const t = e.target.value as TipoMulta
            setTipo(t)
            if (t !== 'otra') setMonto(ajustes.multas[t])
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
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={pagada} onChange={(e) => setPagada(e.target.checked)} className="size-5 accent-emerald-700" />
        Ya la pagó
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full">
        Agregar multa
      </Boton>
    </form>
  )
}
