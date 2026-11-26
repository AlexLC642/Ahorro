import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Ajustes } from '../db'
import { useAjustes } from '../lib/contexto'
import { fechaCorta, fechaLarga, q, redondear, sumar } from '../lib/formato'
import { estadoPrestamo } from '../lib/prestamos'
import { ordenarSesiones, sesionSugerida } from '../lib/sesiones'
import { exportarExcel } from '../lib/respaldo'
import { calcularCierre, type DatosCierre } from '../lib/cierre'
import { Boton, Dato, Selector, Tarjeta } from '../components/ui'

type Vista = 'semana' | 'anual' | 'cierre'

export default function Reportes() {
  const ajustes = useAjustes()
  const [vista, setVista] = useState<Vista>('semana')
  const [sesionId, setSesionId] = useState<number | null>(null)
  const [soloAsistentes, setSoloAsistentes] = useState(false)

  const d = useLiveQuery(async () => {
    const [personas, sesiones, asistencias, multas, prestamos, pagos] = await Promise.all([
      db.personas.toArray(),
      db.sesiones.toArray(),
      db.asistencias.toArray(),
      db.multas.toArray(),
      db.prestamos.toArray(),
      db.pagos.toArray(),
    ])
    return { personas: personas.sort((a, b) => a.libreta - b.libreta), sesiones: ordenarSesiones(sesiones), asistencias, multas, prestamos, pagos }
  })

  useEffect(() => {
    if (d && sesionId == null) setSesionId(sesionSugerida(d.sesiones)?.id ?? null)
  }, [d, sesionId])

  if (!d) return null
  const sesion = d.sesiones.find((s) => s.id === sesionId)

  // ---------- Listado semanal (como la hoja de Excel) ----------
  const filasSemana = sesion
    ? d.personas
        .map((p) => {
          const a = d.asistencias.find((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
          const pg = d.pagos.filter((x) => x.sesionId === sesion.id && x.libreta === p.libreta)
          const prest = d.prestamos.filter((x) => x.libreta === p.libreta && x.fecha === sesion.fecha && !x.origenId)
          const mul = d.multas.filter((x) => x.sesionPagoId === sesion.id && x.libreta === p.libreta)
          return {
            p,
            vino: !!a,
            ahorro: a?.ahorro ?? 0,
            prestamos: sumar(prest, (x) => x.monto),
            intereses: sumar(pg, (x) => x.interes),
            abono: sumar(pg, (x) => x.abono),
            cajaChica: a?.cajaChica ?? 0,
            rifa: a?.rifa ?? 0,
            multa: sumar(mul, (x) => x.monto),
          }
        })
        .filter((f) => f.p.activo || f.vino)
        .filter((f) => !soloAsistentes || f.vino || f.intereses || f.abono || f.multa)
    : []

  const tot = (k: 'ahorro' | 'prestamos' | 'intereses' | 'abono' | 'cajaChica' | 'rifa' | 'multa') => sumar(filasSemana, (f) => f[k])

  // ---------- Resumen anual ----------
  const filasAnual = d.personas.map((p) => {
    const as = d.asistencias.filter((x) => x.libreta === p.libreta)
    const pr = d.prestamos.filter((x) => x.libreta === p.libreta)
    const pg = d.pagos.filter((x) => x.libreta === p.libreta)
    const mu = d.multas.filter((x) => x.libreta === p.libreta)
    return {
      p,
      asistencias: as.length,
      ahorro: sumar(as, (x) => x.ahorro),
      cajaChica: sumar(as, (x) => x.cajaChica),
      rifa: sumar(as, (x) => x.rifa),
      intereses: sumar(pg, (x) => x.interes),
      multasPagadas: sumar(
        mu.filter((m) => m.pagada),
        (m) => m.monto,
      ),
      multasPend: sumar(
        mu.filter((m) => !m.pagada),
        (m) => m.monto,
      ),
      debe: sumar(
        pr.filter((x) => x.estado === 'activo'),
        (x) => estadoPrestamo(x, d.pagos).saldo,
      ),
    }
  })

  const g = {
    ahorro: sumar(d.asistencias, (x) => x.ahorro),
    cajaChica: sumar(d.asistencias, (x) => x.cajaChica),
    rifa: sumar(d.asistencias, (x) => x.rifa),
    multas: sumar(
      d.multas.filter((m) => m.pagada),
      (m) => m.monto,
    ),
    intChica: sumar(
      d.pagos.filter((x) => d.prestamos.find((p) => p.id === x.prestamoId)?.caja === 'chica'),
      (x) => x.interes,
    ),
    intGrande: sumar(
      d.pagos.filter((x) => d.prestamos.find((p) => p.id === x.prestamoId)?.caja === 'grande'),
      (x) => x.interes,
    ),
    porCobrar: sumar(
      d.prestamos.filter((p) => p.estado === 'activo'),
      (p) => estadoPrestamo(p, d.pagos).saldo,
    ),
  }

  const excelSemana = () =>
    sesion &&
    exportarExcel(`listado-${sesion.fecha}.xlsx`, [
      {
        nombre: fechaCorta(sesion.fecha).replace(/\//g, '-'),
        filas: [
          ...filasSemana.map((f) => ({
            No: f.p.libreta,
            Nombres: f.p.nombre,
            Ahorro: f.ahorro || null,
            Prestamos: f.prestamos || null,
            Intereses: f.intereses || null,
            'Abono Prestamo': f.abono || null,
            'Caja Chica': f.cajaChica || null,
            Rifa: f.rifa || null,
            Multa: f.multa || null,
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Ahorro: tot('ahorro'),
            Prestamos: tot('prestamos'),
            Intereses: tot('intereses'),
            'Abono Prestamo': tot('abono'),
            'Caja Chica': tot('cajaChica'),
            Rifa: tot('rifa'),
            Multa: tot('multa'),
          },
        ],
      },
    ])

  const excelAnual = () =>
    exportarExcel(`resumen-anual.xlsx`, [
      {
        nombre: 'Resumen',
        filas: filasAnual.map((f) => ({
          No: f.p.libreta,
          Nombres: f.p.nombre,
          Estado: f.p.activo ? 'Activo' : 'Retirado',
          Asistencias: f.asistencias,
          'Total ahorrado': f.ahorro,
          'Caja chica': f.cajaChica,
          Rifa: f.rifa,
          'Intereses pagados': f.intereses,
          'Multas pagadas': f.multasPagadas,
          'Multas pendientes': f.multasPend,
          'Debe préstamos': f.debe,
        })),
      },
    ])

  return (
    <div className="space-y-4">
      <div className="no-imprimir flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-bold flex-1">Reportes</h2>
        <div className="flex rounded-xl bg-gray-100 p-1">
          {(['semana', 'anual', 'cierre'] as Vista[]).map((v) => (
            <button
              key={v}
              onClick={() => setVista(v)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${vista === v ? 'bg-white shadow text-emerald-800' : 'text-gray-600'}`}
            >
              {v === 'semana' ? 'Listado de la semana' : v === 'anual' ? 'Resumen del año' : 'Cierre y reparto'}
            </button>
          ))}
        </div>
      </div>

      {vista === 'semana' ? (
        <>
          <div className="no-imprimir flex flex-wrap items-center gap-3">
            <Selector value={sesionId ?? ''} onChange={(e) => setSesionId(Number(e.target.value))} className="!w-auto">
              {d.sesiones
                .filter((s) => s.estado !== 'cancelada')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {fechaCorta(s.fecha)}
                  </option>
                ))}
            </Selector>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={soloAsistentes} onChange={(e) => setSoloAsistentes(e.target.checked)} className="size-4 accent-emerald-700" />
              Solo los que llegaron
            </label>
            <div className="flex-1" />
            <Boton variante="secundario" onClick={excelSemana}>
              📗 Excel
            </Boton>
            <Boton variante="secundario" onClick={() => window.print()}>
              🖨️ Imprimir
            </Boton>
          </div>

          <Tarjeta>
            <h3 className="font-bold text-lg mb-3">
              {ajustes.nombreGrupo} · {sesion && fechaLarga(sesion.fecha)}
            </h3>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="tabla">
                <thead>
                  <tr>
                    <th className="text-center">No</th>
                    <th>Nombres</th>
                    <th className="num">Ahorro</th>
                    <th className="num">Préstamos</th>
                    <th className="num">Intereses</th>
                    <th className="num">Abono préstamo</th>
                    <th className="num">Caja chica</th>
                    <th className="num">Rifa</th>
                    <th className="num">Multa</th>
                  </tr>
                </thead>
                <tbody>
                  {filasSemana.map((f) => (
                    <tr key={f.p.libreta} className={f.vino ? '' : 'text-gray-400'}>
                      <td className="text-center font-semibold">{f.p.libreta}</td>
                      <td>{f.p.nombre}</td>
                      <Celda v={f.ahorro} />
                      <Celda v={f.prestamos} />
                      <Celda v={f.intereses} />
                      <Celda v={f.abono} />
                      <Celda v={f.cajaChica} />
                      <Celda v={f.rifa} />
                      <Celda v={f.multa} />
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-bold bg-emerald-50">
                    <td></td>
                    <td>TOTAL ({filasSemana.filter((f) => f.vino).length} llegaron)</td>
                    <td className="num">{q(tot('ahorro'))}</td>
                    <td className="num">{q(tot('prestamos'))}</td>
                    <td className="num">{q(tot('intereses'))}</td>
                    <td className="num">{q(tot('abono'))}</td>
                    <td className="num">{q(tot('cajaChica'))}</td>
                    <td className="num">{q(tot('rifa'))}</td>
                    <td className="num">{q(tot('multa'))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-3 text-sm">
              Total recibido:{' '}
              <b>{q(redondear(tot('ahorro') + tot('intereses') + tot('abono') + tot('cajaChica') + tot('rifa') + tot('multa')))}</b> · Total prestado:{' '}
              <b>{q(tot('prestamos'))}</b>
            </p>
          </Tarjeta>
        </>
      ) : vista === 'anual' ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Dato etiqueta="Total ahorrado" valor={q(g.ahorro)} fuerte color="text-emerald-700" />
            <Dato etiqueta="Caja chica (cuotas)" valor={q(g.cajaChica)} fuerte />
            <Dato etiqueta="Rifa" valor={q(g.rifa)} fuerte />
            <Dato etiqueta="Multas cobradas" valor={q(g.multas)} fuerte />
            <Dato etiqueta="Intereses Caja Chica" valor={q(g.intChica)} />
            <Dato etiqueta="Intereses Caja Grande" valor={q(g.intGrande)} />
            <Dato etiqueta="Préstamos por cobrar" valor={q(g.porCobrar)} color="text-amber-700" />
            <Dato etiqueta="Ahorradores" valor={d.personas.filter((p) => p.activo).length} />
          </div>
          <div className="no-imprimir flex justify-end gap-2">
            <Boton variante="secundario" onClick={excelAnual}>
              📗 Excel
            </Boton>
            <Boton variante="secundario" onClick={() => window.print()}>
              🖨️ Imprimir
            </Boton>
          </div>
          <Tarjeta>
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="tabla">
                <thead>
                  <tr>
                    <th className="text-center">No</th>
                    <th>Nombres</th>
                    <th className="num">Asist.</th>
                    <th className="num">Ahorrado</th>
                    <th className="num">Caja chica</th>
                    <th className="num">Intereses</th>
                    <th className="num">Multas pagadas</th>
                    <th className="num">Multas pend.</th>
                    <th className="num">Debe</th>
                  </tr>
                </thead>
                <tbody>
                  {filasAnual.map((f) => (
                    <tr key={f.p.libreta} className={f.p.activo ? '' : 'text-gray-400'}>
                      <td className="text-center font-semibold">{f.p.libreta}</td>
                      <td>{f.p.nombre}</td>
                      <td className="num">{f.asistencias}</td>
                      <Celda v={f.ahorro} />
                      <Celda v={f.cajaChica} />
                      <Celda v={f.intereses} />
                      <Celda v={f.multasPagadas} />
                      <Celda v={f.multasPend} />
                      <Celda v={f.debe} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
        </>
      ) : (
        <VistaCierre datos={d} />
      )}
    </div>
  )
}

function Celda({ v }: { v: number }) {
  return <td className="num">{v ? q(v) : ''}</td>
}

function VistaCierre({ datos }: { datos: DatosCierre }) {
  const ajustes = useAjustes()
  const r = calcularCierre(datos, ajustes)
  const filas = r.filas.filter((f) => f.persona.activo || f.ahorro > 0)
  const cambiar = (k: keyof Ajustes['reparto'], v: boolean) => db.ajustes.put({ ...ajustes, reparto: { ...ajustes.reparto, [k]: v } })

  const excel = () =>
    exportarExcel(`cierre-${ajustes.fechaCierre}.xlsx`, [
      {
        nombre: 'Cierre',
        filas: [
          ...filas.map((f) => ({
            No: f.persona.libreta,
            Nombres: f.persona.nombre,
            Estado: f.persona.activo ? 'Activo' : 'Retirado',
            'Total ahorrado': f.ahorro,
            'Intereses caja chica (reparto)': f.parteReparto,
            'Intereses caja grande (propios)': f.interesesGrande,
            'Debe préstamos': -f.debePrestamos,
            'Multas pendientes': -f.multasPendientes,
            'TOTAL A ENTREGAR': f.totalEntregar,
          })),
          {
            No: null,
            Nombres: 'TOTAL',
            Estado: null,
            'Total ahorrado': sumar(filas, (f) => f.ahorro),
            'Intereses caja chica (reparto)': sumar(filas, (f) => f.parteReparto),
            'Intereses caja grande (propios)': sumar(filas, (f) => f.interesesGrande),
            'Debe préstamos': -sumar(filas, (f) => f.debePrestamos),
            'Multas pendientes': -sumar(filas, (f) => f.multasPendientes),
            'TOTAL A ENTREGAR': sumar(filas, (f) => f.totalEntregar),
          },
        ],
      },
    ])

  return (
    <>
      <Tarjeta titulo={`Cierre de cuenta · ${fechaCorta(ajustes.fechaCierre)}`}>
        <div className="grid sm:grid-cols-2 gap-6">
          <div>
            <h4 className="font-semibold mb-2">Lo que se reparte entre todos</h4>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-gray-600">Intereses de caja chica</dt>
              <dd className="num">{q(r.fondo.intereses)}</dd>
              {ajustes.reparto.incluirCuotasCaja && (
                <>
                  <dt className="text-gray-600">Cuotas de caja chica</dt>
                  <dd className="num">{q(r.fondo.cuotas)}</dd>
                </>
              )}
              {ajustes.reparto.incluirMultas && (
                <>
                  <dt className="text-gray-600">Multas cobradas</dt>
                  <dd className="num">{q(r.fondo.multas)}</dd>
                </>
              )}
              {ajustes.reparto.incluirRifa && (
                <>
                  <dt className="text-gray-600">Rifa</dt>
                  <dd className="num">{q(r.fondo.rifa)}</dd>
                </>
              )}
              <dt className="font-bold border-t pt-1">Total a repartir</dt>
              <dd className="num font-bold border-t pt-1">{q(r.fondo.total)}</dd>
              <dt className="text-gray-600">Entre</dt>
              <dd className="num">{r.elegibles} integrantes</dd>
              <dt className="font-bold text-emerald-700">Le toca a cada uno</dt>
              <dd className="num font-bold text-emerald-700 text-lg">{q(r.parte)}</dd>
            </dl>
            {r.sobrante > 0 && <p className="text-xs text-gray-500 mt-1">Sobran {q(r.sobrante)} por redondeo (quedan en caja).</p>}
          </div>
          <div className="no-imprimir space-y-2 text-sm">
            <h4 className="font-semibold">¿Qué entra al reparto?</h4>
            <p className="text-gray-600">Los intereses de caja chica siempre se reparten. Los de caja grande se le devuelven a quien los pagó.</p>
            {(
              [
                ['incluirCuotasCaja', `Repartir las cuotas de caja chica (${q(ajustes.cuotaCajaChica)} semanal)`],
                ['incluirMultas', 'Repartir las multas cobradas'],
                ['incluirRifa', 'Repartir lo de la rifa'],
                ['soloConPrestamoChica', 'Solo reciben quienes hicieron préstamo en caja chica (regla 7 de la libreta)'],
              ] as [keyof Ajustes['reparto'], string][]
            ).map(([k, t]) => (
              <label key={k} className="flex items-start gap-2">
                <input type="checkbox" checked={ajustes.reparto[k]} onChange={(e) => cambiar(k, e.target.checked)} className="size-4 mt-0.5 accent-emerald-700" />
                {t}
              </label>
            ))}
          </div>
        </div>
      </Tarjeta>

      <div className="no-imprimir flex justify-end gap-2">
        <Boton variante="secundario" onClick={excel}>
          📗 Excel
        </Boton>
        <Boton variante="secundario" onClick={() => window.print()}>
          🖨️ Imprimir
        </Boton>
      </div>

      <Tarjeta>
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="tabla">
            <thead>
              <tr>
                <th className="text-center">No</th>
                <th>Nombres</th>
                <th className="num">Ahorrado</th>
                <th className="num">+ Reparto caja chica</th>
                <th className="num">+ Intereses caja grande</th>
                <th className="num">− Debe préstamos</th>
                <th className="num">− Multas pend.</th>
                <th className="num">Total a entregar</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.persona.libreta} className={f.persona.activo ? '' : 'text-gray-400'}>
                  <td className="text-center font-semibold">{f.persona.libreta}</td>
                  <td>
                    {f.persona.nombre}
                    {!f.persona.activo && <span className="text-xs"> (retirado: solo su ahorro)</span>}
                  </td>
                  <Celda v={f.ahorro} />
                  <Celda v={f.parteReparto} />
                  <Celda v={f.interesesGrande} />
                  <td className="num text-red-700">{f.debePrestamos ? `− ${q(f.debePrestamos)}` : ''}</td>
                  <td className="num text-red-700">{f.multasPendientes ? `− ${q(f.multasPendientes)}` : ''}</td>
                  <td className={`num font-bold ${f.totalEntregar < 0 ? 'text-red-700' : 'text-emerald-800'}`}>{q(f.totalEntregar)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-emerald-50">
                <td></td>
                <td>TOTAL</td>
                <td className="num">{q(sumar(filas, (f) => f.ahorro))}</td>
                <td className="num">{q(sumar(filas, (f) => f.parteReparto))}</td>
                <td className="num">{q(sumar(filas, (f) => f.interesesGrande))}</td>
                <td className="num">{q(sumar(filas, (f) => f.debePrestamos))}</td>
                <td className="num">{q(sumar(filas, (f) => f.multasPendientes))}</td>
                <td className="num">{q(sumar(filas, (f) => f.totalEntregar))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Tarjeta>
    </>
  )
}
