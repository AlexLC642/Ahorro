import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { db, NOMBRE_MULTA, type TipoMulta } from '../db'
import { useAdmin, useAjustes } from '../lib/contexto'
import { useToast } from '../lib/hooks'
import { fechaCorta, hoyISO, q, sumar } from '../lib/formato'
import { ordenarSesiones } from '../lib/sesiones'
import { calcularCierre } from '../lib/cierre'
import { Aviso, Boton, Campo, Dato, Entrada, EntradaQ, Insignia, Modal, Selector, Tarjeta, Toast } from '../components/ui'
import FormPersona from '../components/FormPersona'
import { FormPrestamo, TarjetaPrestamo } from '../components/Prestamo'

export default function Libreta() {
  const { libreta: param } = useParams()
  const libreta = Number(param)
  const { esAdmin } = useAdmin()
  const ajustes = useAjustes()
  const navegar = useNavigate()
  const [toast, mostrar] = useToast()
  const [modal, setModal] = useState<'editar' | 'prestamo' | 'multa' | null>(null)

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

  if (!d) return null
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
  const multasPend = multas.filter((m) => !m.pagada)
  const ordenPrest = [...prestamos].sort((a, b) => (a.caja === b.caja ? a.fecha.localeCompare(b.fecha) : a.caja === 'chica' ? -1 : 1))

  return (
    <div className="space-y-4">
      <div className="no-imprimir">
        <button onClick={() => navegar(-1)} className="text-sm text-emerald-700 hover:underline cursor-pointer">
          ← Volver
        </button>
      </div>

      <Tarjeta>
        <div className="flex flex-wrap items-start gap-4">
          <div className="rounded-2xl bg-emerald-700 text-white px-5 py-3 text-center">
            <div className="text-xs opacity-80">Libreta</div>
            <div className="text-4xl font-bold leading-none tabular-nums">{persona.libreta}</div>
          </div>
          <div className="flex-1 min-w-48">
            <p className="text-xs uppercase text-gray-500 font-semibold">Esta libreta pertenece a</p>
            <h2 className="text-2xl font-bold">{persona.nombre}</h2>
            <div className="text-sm text-gray-600 mt-1 space-x-3">
              {persona.telefono && <span>📞 {persona.telefono}</span>}
              <span>Ingresó: {fechaCorta(persona.fechaIngreso)}</span>
              {d.recomendo && <span>Recomendado por: {d.recomendo.libreta} {d.recomendo.nombre}</span>}
            </div>
            {!persona.activo && (
              <div className="mt-2">
                <Insignia color="rojo">Retirado el {fechaCorta(persona.fechaRetiro)}</Insignia>
              </div>
            )}
            {persona.notas && <p className="text-sm text-gray-600 mt-1">📝 {persona.notas}</p>}
          </div>
          <div className="no-imprimir flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => window.print()}>
              🖨️ Imprimir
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
                      if (!confirm(`¿Marcar a ${persona.nombre} como retirado? Según el reglamento, si se retira a medio año solo se le devuelve lo ahorrado (${q(totalAhorrado)}).`)) return
                      await db.personas.update(persona.libreta, { activo: false, fechaRetiro: hoy })
                    } else {
                      await db.personas.update(persona.libreta, { activo: true, fechaRetiro: undefined })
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

      <div className="grid gap-4 lg:grid-cols-2">
        {/* AHORRO */}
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
                      <td className="text-center">{a ? (a.tarde ? '⏰' : '✓') : falto ? <span className="text-red-500">✗</span> : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>

        <div className="space-y-4">
          {/* PRÉSTAMOS */}
          <Tarjeta
            titulo="Préstamos"
            accion={
              esAdmin && (
                <Boton variante="suave" className="no-imprimir" onClick={() => setModal('prestamo')}>
                  + Nuevo préstamo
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

          {/* MULTAS */}
          <Tarjeta
            titulo="Multas"
            accion={
              esAdmin && (
                <Boton variante="suave" className="no-imprimir" onClick={() => setModal('multa')}>
                  + Multa
                </Boton>
              )
            }
          >
            {multas.length === 0 ? (
              <p className="text-sm text-gray-500">Sin multas. 👏</p>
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
                                  const s = await db.sesiones.where({ fecha: hoy }).first()
                                  await db.multas.update(m.id!, { pagada: true, fechaPago: hoy, sesionPagoId: s?.id })
                                }}
                              >
                                cobrar
                              </button>
                            )}
                            <button
                              className="text-xs text-red-600 hover:underline cursor-pointer"
                              onClick={async () => {
                                if (confirm('¿Quitar esta multa?')) await db.multas.delete(m.id!)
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

          {/* CIERRE */}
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
        </div>
      </div>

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

function FormMulta({ libreta, onListo }: { libreta: number; onListo: () => void }) {
  const ajustes = useAjustes()
  const [tipo, setTipo] = useState<TipoMulta>('perdida_libreta')
  const [monto, setMonto] = useState<number | ''>(ajustes.multas.perdida_libreta)
  const [desc, setDesc] = useState('')
  const [pagada, setPagada] = useState(false)
  const [fecha, setFecha] = useState(hoyISO())

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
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
      <Boton type="submit" grande className="w-full">
        Agregar multa
      </Boton>
    </form>
  )
}
