import { useEffect, useState } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import Calendario from './Calendario'
import { useInstalar } from '../lib/instalar'
import { activarBiometria, biometriaDisponible, llaveGuardada, olvidarBiometria } from '../lib/biometria'
import { AJUSTES_INICIALES, anotar, completarAjustes, db, type Ajustes as TAjustes } from '../db'
import { validarAjustes } from '../lib/validar'
import { useToast } from '../lib/hooks'
import { fechaCorta, NOMBRE_DIA } from '../lib/formato'
import { generarCalendario } from '../lib/sesiones'
import { exportarRespaldo, importarRespaldo, ultimoRespaldo } from '../lib/respaldo'
import { Aparecer, Aviso, Boton, Campo, Encabezado, Entrada, EntradaDigitos, EntradaQ, Segmentado, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { CalendarDays, CheckCircle2, CircleAlert, Download, Fingerprint, HandCoins, HardDriveDownload, Smartphone, Upload, Users, Wallet } from 'lucide-react'

function TarjetaCelular({ nombreGrupo, mostrar }: { nombreGrupo: string; mostrar: (m: string) => void }) {
  const { instalada, puedeInstalar, esIOS, instalar } = useInstalar()
  const [disponible, setDisponible] = useState<boolean | null>(null)
  const [activa, setActiva] = useState(!!llaveGuardada())

  useEffect(() => {
    biometriaDisponible().then(setDisponible)
  }, [])

  return (
    <Tarjeta titulo="Celular" icono={Smartphone}>
      <div className="space-y-4">
        <div>
          <h4 className="font-semibold">Instalar como app</h4>
          {instalada ? (
            <p className="inline-flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="size-4" /> Ya está instalada en este aparato.</p>
          ) : puedeInstalar ? (
            <Boton className="mt-2" icono={Download} onClick={instalar}>
              Instalar app
            </Boton>
          ) : esIOS ? (
            <p className="text-sm text-gray-600">
              En iPhone: abra la página en <b>Safari</b> → botón <b>Compartir</b> → <b>“Agregar a inicio”</b>.
            </p>
          ) : (
            <p className="text-sm text-gray-600">
              En Android: menú <b>⋮</b> de Chrome → <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.
            </p>
          )}
        </div>

        <div className="border-t pt-4">
          <h4 className="font-semibold">Entrar con huella o rostro</h4>
          <p className="text-sm text-gray-600 mb-2">
            Para entrar como administrador sin escribir el PIN, con la huella, Face ID o el bloqueo del celular. Se activa en cada aparato por separado. El
            PIN sigue funcionando.
          </p>
          {disponible === false ? (
            <Aviso tipo="info">Este aparato o navegador no tiene huella/rostro disponible, o la página no está en una dirección segura (https).</Aviso>
          ) : activa ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-sm text-emerald-700 font-medium"><CheckCircle2 className="size-4" /> Activada en este aparato</span>
              <Boton
                variante="fantasma"
                onClick={() => {
                  olvidarBiometria()
                  setActiva(false)
                  mostrar('Huella desactivada en este aparato')
                }}
              >
                Desactivar
              </Boton>
            </div>
          ) : (
            <Boton
              variante="secundario"
              icono={Fingerprint}
              disabled={!disponible}
              onClick={async () => {
                try {
                  await activarBiometria(nombreGrupo)
                  setActiva(true)
                  mostrar('Listo: ya puede entrar con su huella o rostro')
                } catch (e) {
                  mostrar(`No se activó: ${(e as Error).message}`)
                }
              }}
            >
              Activar huella / rostro
            </Boton>
          )}
        </div>
      </div>
    </Tarjeta>
  )
}

export default function Ajustes() {
  // undefined = todavía cargando; null = nunca se han guardado
  const guardados = useLiveQuery(() => db.ajustes.get('ajustes').then((x) => x ?? null))
  useCargando(guardados === undefined)
  if (guardados === undefined) return <EsqueletoPagina />
  return <FormAjustes inicial={guardados ? completarAjustes(guardados) : AJUSTES_INICIALES} />
}

type Seccion = 'general' | 'calendario' | 'datos'

function FormAjustes({ inicial }: { inicial: TAjustes }) {
  const [a, setA] = useState<TAjustes>(inicial)
  const [toast, mostrar] = useToast()
  // La pestaña se guarda en la dirección (?seccion=calendario) para poder volver directo
  const [params, setParams] = useSearchParams()
  const seccion = (['general', 'calendario', 'datos'].includes(params.get('seccion') ?? '') ? params.get('seccion') : 'general') as Seccion
  const cambiarSeccion = (v: Seccion) => setParams(v === 'general' ? {} : { seccion: v }, { replace: true })

  const set = <K extends keyof TAjustes>(k: K, v: TAjustes[K]) => setA({ ...a, [k]: v })
  const setMulta = (k: keyof TAjustes['multas'], v: number | '') => setA({ ...a, multas: { ...a.multas, [k]: Number(v) || 0 } })
  const num = (v: number | '') => Number(v) || 0

  const [error, setError] = useState<string | null>(null)

  const guardar = async () => {
    setError(null)
    const err = validarAjustes(a)
    if (err) {
      setError(err)
      return mostrar('Revise los datos marcados abajo')
    }
    const cicloCambio = a.fechaInicio !== inicial.fechaInicio || a.fechaCierre !== inicial.fechaCierre || a.diaReunion !== inicial.diaReunion
    if (cicloCambio && (await db.asistencias.count()) > 0) {
      if (!confirm('Va a cambiar las fechas del ciclo y ya hay registros. Las reuniones que ya tienen datos se conservan; las vacías fuera del ciclo se quitan. ¿Continuar?'))
        return
    }
    // Anotar qué cambió
    const etiquetas: Partial<Record<keyof TAjustes, string>> = {
      nombreGrupo: 'nombre',
      fechaInicio: 'inicio',
      fechaCierre: 'cierre',
      diaReunion: 'día',
      horaInicio: 'hora inicio',
      horaLimite: 'hora tarde',
      horaCierre: 'hora cierre',
      ahorroMin: 'ahorro mín.',
      ahorroMax: 'ahorro máx.',
      cuotaCajaChica: 'caja chica',
      cuotaRifa: 'rifa',
      saldoInicial: 'saldo inicial de caja',
      tasaChica: 'interés c. chica',
      tasaGrande: 'interés c. grande',
      plazoChica: 'plazo c. chica',
      plazoGrande: 'plazo c. grande',
      prestamoMin: 'préstamo mín.',
      prestamoMax: 'préstamo máx.',
    }
    const cambios = (Object.keys(etiquetas) as (keyof TAjustes)[])
      .filter((k) => a[k] !== inicial[k])
      .map((k) => `${etiquetas[k]}: ${String(inicial[k])} → ${String(a[k])}`)
    if (JSON.stringify(a.multas) !== JSON.stringify(inicial.multas)) cambios.push('montos de multas')
    if (a.pinAdmin !== inicial.pinAdmin) cambios.push('PIN')

    await db.ajustes.put({ ...a, id: 'ajustes' })
    const nuevas = await generarCalendario()
    if (cambios.length) await anotar('ajustes', `Cambió ajustes: ${cambios.join('; ')}`)
    mostrar(nuevas ? `Guardado. Se agregaron ${nuevas} reuniones al calendario.` : 'Guardado')
  }

  const ultimo = ultimoRespaldo()

  return (
    <div className="space-y-5">
      <Encabezado titulo="Ajustes" descripcion="Reglamento, calendario de reuniones, respaldos y celular" />
      <Segmentado
        valor={seccion}
        onCambio={cambiarSeccion}
        opciones={[
          { v: 'general', t: 'Reglamento y montos' },
          { v: 'calendario', t: 'Calendario' },
          { v: 'datos', t: 'Respaldo y celular' },
        ]}
      />

      <Aparecer key={seccion}>
      {seccion === 'calendario' && <Calendario incrustado />}

      {seccion === 'datos' && (
        <div className="space-y-4 max-w-3xl">
          {/* Respaldos primero: es lo más importante */}
          <Tarjeta titulo="Respaldo de datos" icono={HardDriveDownload}>
            <p className="text-sm text-gray-600 mb-3">
              Los datos se guardan <b>solo en este aparato</b>. Descargue un respaldo cada semana y guárdelo en una USB, en Drive o mándelo por WhatsApp. Si el
              aparato se pierde o se daña, con ese archivo recupera todo.
            </p>
            {ultimo ? <p className="text-sm mb-3">Último respaldo: <b>{fechaCorta(ultimo)}</b></p> : <Aviso tipo="alerta">Todavía no ha hecho ningún respaldo en este aparato.</Aviso>}
            <div className="flex flex-wrap gap-2 mt-3">
              <Boton
                icono={Download}
                onClick={async () => {
                  await exportarRespaldo()
                  mostrar('Respaldo descargado')
                }}
              >
                Descargar respaldo
              </Boton>
              <label className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium bg-white text-gray-800 border border-gray-200 hover:bg-gray-50 cursor-pointer">
                <Upload className="size-4" /> Cargar respaldo
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    if (!confirm('Esto REEMPLAZA todos los datos de este aparato con los del archivo. ¿Continuar?')) return
                    try {
                      await importarRespaldo(f)
                      alert('Respaldo cargado correctamente.')
                      window.location.reload()
                    } catch (err) {
                      alert((err as Error).message)
                    }
                  }}
                />
              </label>
            </div>
          </Tarjeta>

          <TarjetaCelular nombreGrupo={a.nombreGrupo} mostrar={mostrar} />

        </div>
      )}

      {seccion === 'general' && (
        <div className="space-y-4 max-w-3xl">
          <Tarjeta titulo="Grupo" icono={Users}>
            <div className="grid sm:grid-cols-2 gap-3">
              <Campo etiqueta="Nombre del grupo">
                <Entrada value={a.nombreGrupo} onChange={(e) => set('nombreGrupo', e.target.value)} />
              </Campo>
              <Campo etiqueta="PIN de administrador" ayuda="Para entrar al modo administrador">
                <EntradaDigitos valor={a.pinAdmin} onCambio={(v) => set('pinAdmin', v)} max={8} type="password" />
              </Campo>
              <Campo etiqueta="Presidenta">
                <Entrada value={a.presidenta ?? ''} onChange={(e) => set('presidenta', e.target.value)} />
              </Campo>
              <Campo etiqueta="Responsable">
                <Entrada value={a.responsable ?? ''} onChange={(e) => set('responsable', e.target.value)} />
              </Campo>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Ciclo y horario" icono={CalendarDays}>
            <div className="grid sm:grid-cols-3 gap-3">
              <Campo etiqueta="Inicio del ciclo">
                <Entrada type="date" value={a.fechaInicio} onChange={(e) => set('fechaInicio', e.target.value)} />
              </Campo>
              <Campo etiqueta="Cierre de cuenta">
                <Entrada type="date" value={a.fechaCierre} onChange={(e) => set('fechaCierre', e.target.value)} />
              </Campo>
              <Campo etiqueta="Día de reunión">
                <Selector value={a.diaReunion} onChange={(e) => set('diaReunion', Number(e.target.value))}>
                  {NOMBRE_DIA.map((d, i) => (
                    <option key={d} value={i} className="capitalize">
                      {d}
                    </option>
                  ))}
                </Selector>
              </Campo>
              <Campo etiqueta="Hora de inicio">
                <Entrada type="time" value={a.horaInicio} onChange={(e) => set('horaInicio', e.target.value)} />
              </Campo>
              <Campo etiqueta="Después de esta hora es tarde">
                <Entrada type="time" value={a.horaLimite} onChange={(e) => set('horaLimite', e.target.value)} />
              </Campo>
              <Campo etiqueta="Ya no se aceptan ahorros">
                <Entrada type="time" value={a.horaCierre} onChange={(e) => set('horaCierre', e.target.value)} />
              </Campo>
            </div>
            <p className="text-xs text-gray-500 mt-2">Al guardar, se agregan las reuniones que falten en el calendario. Las que ya existen (y las movidas por feriado) no se tocan.</p>
          </Tarjeta>

          <Tarjeta titulo="Cuotas semanales" icono={Wallet}>
            <div className="grid sm:grid-cols-4 gap-3">
              <Campo etiqueta="Ahorro mínimo">
                <EntradaQ valor={a.ahorroMin} onCambio={(v) => set('ahorroMin', num(v))} />
              </Campo>
              <Campo etiqueta="Ahorro máximo">
                <EntradaQ valor={a.ahorroMax} onCambio={(v) => set('ahorroMax', num(v))} />
              </Campo>
              <Campo etiqueta="Caja chica">
                <EntradaQ valor={a.cuotaCajaChica} onCambio={(v) => set('cuotaCajaChica', num(v))} />
              </Campo>
              <Campo etiqueta="Rifa">
                <EntradaQ valor={a.cuotaRifa} onCambio={(v) => set('cuotaRifa', num(v))} />
              </Campo>
            </div>
            <div className="mt-4 max-w-xs">
              <Campo etiqueta="Dinero en caja al empezar el ciclo" ayuda="Si ya había dinero guardado, escríbalo para que la caja cuadre">
                <EntradaQ valor={a.saldoInicial} onCambio={(v) => set('saldoInicial', num(v))} />
              </Campo>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Multas" icono={CircleAlert}>
            <div className="grid sm:grid-cols-3 gap-3">
              <Campo etiqueta="Llegar tarde">
                <EntradaQ valor={a.multas.tarde} onCambio={(v) => setMulta('tarde', v)} />
              </Campo>
              <Campo etiqueta="No asistir">
                <EntradaQ valor={a.multas.no_asistio} onCambio={(v) => setMulta('no_asistio', v)} />
              </Campo>
              <Campo etiqueta="No ahorrar">
                <EntradaQ valor={a.multas.no_ahorro} onCambio={(v) => setMulta('no_ahorro', v)} />
              </Campo>
              <Campo etiqueta="No traer libreta">
                <EntradaQ valor={a.multas.sin_libreta} onCambio={(v) => setMulta('sin_libreta', v)} />
              </Campo>
              <Campo etiqueta="Reposición / pérdida de libreta">
                <EntradaQ valor={a.multas.perdida_libreta} onCambio={(v) => setMulta('perdida_libreta', v)} />
              </Campo>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Préstamos" icono={HandCoins}>
            <div className="grid sm:grid-cols-3 gap-3">
              <Campo etiqueta="Interés mensual Caja Chica (%)">
                <Entrada type="number" step="0.1" value={a.tasaChica} onChange={(e) => set('tasaChica', Number(e.target.value) || 0)} />
              </Campo>
              <Campo etiqueta="Plazo Caja Chica (meses)">
                <Entrada type="number" value={a.plazoChica} onChange={(e) => set('plazoChica', Number(e.target.value) || 1)} />
              </Campo>
              <div />
              <Campo etiqueta="Interés mensual Caja Grande (%)">
                <Entrada type="number" step="0.1" value={a.tasaGrande} onChange={(e) => set('tasaGrande', Number(e.target.value) || 0)} />
              </Campo>
              <Campo etiqueta="Plazo Caja Grande (meses)">
                <Entrada type="number" value={a.plazoGrande} onChange={(e) => set('plazoGrande', Number(e.target.value) || 1)} />
              </Campo>
              <div />
              <Campo etiqueta="Préstamo mínimo (caja chica)">
                <EntradaQ valor={a.prestamoMin} onCambio={(v) => set('prestamoMin', num(v))} />
              </Campo>
              <Campo etiqueta="Préstamo máximo">
                <EntradaQ valor={a.prestamoMax} onCambio={(v) => set('prestamoMax', num(v))} />
              </Campo>
            </div>
          </Tarjeta>

          <div className="sticky sobre-nav space-y-2">
            {error && <Aviso tipo="error">{error}</Aviso>}
            <Boton grande className="w-full shadow-lg" onClick={guardar}>
              Guardar ajustes
            </Boton>
          </div>
        </div>
      )}
      </Aparecer>
      <Toast mensaje={toast} />
    </div>
  )
}
