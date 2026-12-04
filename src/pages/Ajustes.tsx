import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useCargando } from '../lib/carga'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import Calendario from './Calendario'
import { useInstalar } from '../lib/instalar'
import Usuarios from '../components/Usuarios'
import { VincularAparato } from '../components/Cuenta'
import { AJUSTES_INICIALES, anotar, completarAjustes, db, multaSemanal, type Ajustes as TAjustes } from '../db'
import { validarAjustes } from '../lib/validar'
import { useToast } from '../lib/hooks'
import { fechaCorta, horaMas1, hoyISO, NOMBRE_DIA, q } from '../lib/formato'
import { diasEntre } from '../lib/sesiones'
import { HILO_CAJA, InsigniaCaja } from '../components/Cajas'
import { generarCalendario } from '../lib/sesiones'
import { haceCuanto, CLAVE_SINCRONIZADO, CLAVE_ULTIMA_SINCRONIZACION, guardarClave } from '../lib/nube'
import { useNube } from '../lib/sincronizacion'
import { exportarRespaldo, importarRespaldo, leerInfoRespaldo, PALABRA_REEMPLAZAR, ultimoRespaldo } from '../lib/respaldo'
import { Aparecer, Aviso, Boton, Campo, Encabezado, Entrada, EntradaDigitos, EntradaQ, Insignia, Modal, Segmentado, Selector, Tarjeta, Toast, EsqueletoPagina } from '../components/ui'
import { Cloud, CalendarDays, Check, CheckCircle2, CircleAlert, Download, HandCoins, HardDriveDownload, Smartphone, Upload, Users, Wallet, type LucideIcon } from 'lucide-react'

/** Cuenta de la nube de este aparato y cómo desconectarlo. */
function TarjetaNube() {
  const nube = useNube()
  const [confirmar, setConfirmar] = useState(false)
  const [saliendo, setSaliendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const desconectar = async () => {
    setSaliendo(true)
    setError(null)
    try {
      await db.cloud.logout()
      guardarClave(CLAVE_SINCRONIZADO, null)
      guardarClave(CLAVE_ULTIMA_SINCRONIZACION, null)
      try {
        sessionStorage.clear()
      } catch {
        /* sin almacenamiento */
      }
      window.location.reload()
    } catch (e) {
      setError((e as Error).message?.includes('cancelled') ? null : `No se pudo desconectar: ${(e as Error).message}`)
      setSaliendo(false)
      setConfirmar(false)
    }
  }
  const estado = {
    'al-dia': `Sincronizado ${haceCuanto(nube.ultima)}`.trim(),
    sincronizando: 'Sincronizando…',
    'sin-internet': nube.ultima ? `Sin internet · última vez ${haceCuanto(nube.ultima)}` : 'Sin internet',
    error: 'No se pudo sincronizar',
    vencida: 'La cuenta de la nube venció: los datos siguen aquí pero no se comparten',
  }[nube.estado]
  return (
    <Tarjeta titulo="Nube del grupo" icono={Cloud}>
      <div className="space-y-3">
        <p className="text-[15px] text-gray-700">
          Cuenta de la nube: <b className="font-semibold text-gray-900">{nube.correo ?? 'sin conectar'}</b> · {estado}
        </p>
        <p className="text-[14px] text-gray-600">Todos los aparatos del grupo comparten los mismos datos con esta cuenta. Funciona sin internet y sube solo al volver la conexión.</p>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Boton variante="secundario" onClick={() => setConfirmar(true)}>
          Desconectar este aparato
        </Boton>
      </div>
      <Modal abierto={confirmar} onCerrar={() => !saliendo && setConfirmar(false)} titulo="Desconectar este aparato">
        <div className="space-y-4">
          <Aviso tipo="alerta">
            Los datos de este aparato se borran (siguen en la nube y en los demás aparatos). {nube.alDia ? 'Todo lo de este aparato ya está subido.' : 'Este aparato no está al día: se perderán los cambios que no se hayan subido.'} Para volver a usarlo tendrá que conectarlo otra vez, con internet.
          </Aviso>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Boton variante="peligro" cargando={saliendo} onClick={desconectar}>
              Desconectar
            </Boton>
            <Boton variante="fantasma" onClick={() => setConfirmar(false)} disabled={saliendo}>
              Cancelar
            </Boton>
          </div>
        </div>
      </Modal>
    </Tarjeta>
  )
}

function TarjetaCelular() {
  const { instalada, puedeInstalar, esIOS, instalar } = useInstalar()

  return (
    <Tarjeta titulo="Celular y este aparato" icono={Smartphone}>
      <div className="space-y-4">
        <div>
          <h4 className="text-[15px] font-semibold text-gray-900">Instalar como app</h4>
          {instalada ? (
            <p className="inline-flex items-center gap-1.5 text-[15px] text-anil-700"><CheckCircle2 className="size-4" /> Ya está instalada en este aparato.</p>
          ) : puedeInstalar ? (
            <Boton className="mt-2" icono={Download} onClick={instalar}>
              Instalar app
            </Boton>
          ) : esIOS ? (
            <p className="text-[15px] text-gray-600">
              En iPhone: abra la página en <b>Safari</b> → botón <b>Compartir</b> → <b>“Agregar a inicio”</b>.
            </p>
          ) : (
            <p className="text-[15px] text-gray-600">
              En Android: menú <b>⋮</b> de Chrome → <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.
            </p>
          )}
        </div>

        <div className="border-t pt-4">
          <VincularAparato />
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

type Seccion = 'general' | 'usuarios' | 'calendario' | 'datos'

function FormAjustes({ inicial }: { inicial: TAjustes }) {
  const [a, setA] = useState<TAjustes>(inicial)
  const [toast, mostrar] = useToast()
  // La pestaña se guarda en la dirección (?seccion=calendario) para poder volver directo
  const [params, setParams] = useSearchParams()
  const seccion = (['general', 'usuarios', 'calendario', 'datos'].includes(params.get('seccion') ?? '') ? params.get('seccion') : 'general') as Seccion
  const cambiarSeccion = (v: Seccion) => setParams(v === 'general' ? {} : { seccion: v }, { replace: true })

  const set = <K extends keyof TAjustes>(k: K, v: TAjustes[K]) => setA({ ...a, [k]: v })
  const setMulta = (k: keyof TAjustes['multas'], v: number | '') => setA({ ...a, multas: { ...a.multas, [k]: Number(v) || 0 } })
  const num = (v: number | '') => Number(v) || 0

  const [error, setError] = useState<string | null>(null)

  const [guardando, setGuardando] = useState(false)
  const avisoError = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (error) avisoError.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [error])

  const guardar = async () => {
    if (guardando) return
    setError(null)
    const err = validarAjustes(a)
    if (err) {
      setError(err)
      return mostrar(err)
    }
    setGuardando(true)
    try {
      await guardarAjustes()
    } catch (e) {
      setError(`No se pudo guardar: ${(e as Error).message || 'error desconocido'}. Intente de nuevo.`)
    } finally {
      setGuardando(false)
    }
  }

  const guardarAjustes = async () => {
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
      cuotaCajaChica: 'multa semanal (caja chica)',
      cuotaRifa: 'multa semanal (rifa)',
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

    await db.ajustes.put({ ...a, id: 'ajustes' })
    const nuevas = await generarCalendario()
    if (cambios.length) await anotar('ajustes', `Cambió ajustes: ${cambios.join('; ')}`)
    mostrar(nuevas ? `Guardado. Se agregaron ${nuevas} reuniones al calendario.` : 'Ajustes guardados')
  }

  // Cargar un respaldo: confirmación dentro de la app
  const selectorArchivo = useRef<HTMLInputElement>(null)
  const [archivoRestaurar, setArchivoRestaurar] = useState<File | null>(null)
  const [infoRestaurar, setInfoRestaurar] = useState<{ fecha: string | null; ahorradores: number | null } | null>(null)
  const [errRestaurar, setErrRestaurar] = useState<string | null>(null)
  const [restaurando, setRestaurando] = useState(false)
  const [descargandoActual, setDescargandoActual] = useState(false)
  const [restaurado, setRestaurado] = useState(false)
  const [palabra, setPalabra] = useState('')
  const cerrarRestaurar = () => {
    if (restaurando || restaurado) return
    setArchivoRestaurar(null)
    setPalabra('')
    setErrRestaurar(null)
  }
  const descargarActual = async () => {
    setDescargandoActual(true)
    setErrRestaurar(null)
    try {
      await exportarRespaldo()
      mostrar('Respaldo actual descargado')
    } catch (e) {
      setErrRestaurar(`No se pudo descargar el respaldo actual: ${(e as Error).message}`)
    } finally {
      setDescargandoActual(false)
    }
  }
  const reemplazarDatos = async () => {
    if (!archivoRestaurar || restaurando || palabra.trim().toUpperCase() !== PALABRA_REEMPLAZAR) return
    setRestaurando(true)
    setErrRestaurar(null)
    try {
      await importarRespaldo(archivoRestaurar, true)
      setRestaurado(true)
      setTimeout(() => window.location.reload(), 1800)
    } catch (e) {
      setErrRestaurar((e as Error).message || 'No se pudo cargar el respaldo.')
    } finally {
      setRestaurando(false)
    }
  }

  const ultimo = ultimoRespaldo()
  const diasRespaldo = ultimo ? diasEntre(ultimo, hoyISO()) : null
  const respaldoAlDia = diasRespaldo != null && diasRespaldo <= 7
  const hayCambios = JSON.stringify(a) !== JSON.stringify(inicial)

  return (
    <div className="space-y-5">
      <Encabezado titulo="Ajustes y usuarios" descripcion="Reglamento del grupo, quién usa la app, calendario de reuniones, respaldos y celular · solo el administrador" />
      <Segmentado
        valor={seccion}
        onCambio={cambiarSeccion}
        opciones={[
          { v: 'general', t: 'Reglamento' },
          { v: 'usuarios', t: 'Usuarios' },
          { v: 'calendario', t: 'Calendario' },
          { v: 'datos', t: 'Respaldo y celular' },
        ]}
      />

      <Aparecer key={seccion}>
      {seccion === 'calendario' && <Calendario incrustado />}
      {seccion === 'usuarios' && <Usuarios mostrar={mostrar} />}

      {seccion === 'datos' && (
        <div className="max-w-4xl space-y-5">
          {/* Respaldos primero: es lo más importante */}
          <section className="rounded-md border border-gray-200 bg-white" aria-label="Respaldo de datos">
            <div className="flex flex-wrap items-start gap-4 p-4 sm:p-5">
              <span className={`grid size-11 shrink-0 place-items-center rounded-md ${respaldoAlDia ? 'bg-jade-50 text-jade-700' : 'bg-maiz-50 text-maiz-700'}`}>
                <HardDriveDownload className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-semibold text-gray-900">Respaldo de datos</h2>
                <p className="mt-0.5 text-[15px] text-gray-700">
                  {ultimo ? (
                    <>
                      Último respaldo: <b className="font-semibold">{fechaCorta(ultimo)}</b> ({diasRespaldo === 0 ? 'hoy' : `hace ${diasRespaldo} ${diasRespaldo === 1 ? 'día' : 'días'}`})
                    </>
                  ) : (
                    'Todavía no ha hecho ningún respaldo en este aparato.'
                  )}
                </p>
                <div className="mt-2">
                  {respaldoAlDia ? <Insignia color="verde">Al día</Insignia> : <Insignia color="amarillo">Haga un respaldo esta semana</Insignia>}
                </div>
              </div>
            </div>
            <p className="border-t border-gray-100 px-4 py-3 text-[14px] text-gray-600 sm:px-5">
              Los datos se guardan en este aparato y se comparten con los demás por la nube. Aun así, descargue un respaldo cada semana y guárdelo en una USB, en Drive o mándelo por WhatsApp: es su copia propia por si algo sale mal.
            </p>
            <div className="flex flex-wrap gap-2 border-t border-gray-100 px-4 py-4 sm:px-5">
              <Boton
                icono={Download}
                onClick={async () => {
                  await exportarRespaldo()
                  mostrar('Respaldo descargado')
                }}
              >
                Descargar respaldo
              </Boton>
              <Boton variante="secundario" icono={Upload} onClick={() => selectorArchivo.current?.click()}>
                Cargar un respaldo
              </Boton>
              <input
                ref={selectorArchivo}
                type="file"
                accept=".json,application/json"
                className="hidden"
                tabIndex={-1}
                aria-hidden="true"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  setErrRestaurar(null)
                  setRestaurado(false)
                  setInfoRestaurar(await leerInfoRespaldo(f))
                  setArchivoRestaurar(f)
                }}
              />
            </div>
          </section>

          <TarjetaNube />
          <TarjetaCelular />
        </div>
      )}

      {seccion === 'general' && (
        <div className="max-w-4xl space-y-5 pb-28">
          {/* Las reglas vigentes, dichas en palabras */}
          <section className="rounded-md border border-gray-200 bg-white p-4 sm:p-5" aria-label="Reglas vigentes">
            <h2 className="text-[17px] font-semibold text-gray-900">Así funciona el grupo hoy</h2>
            <ul className="mt-3 grid gap-x-6 gap-y-2 text-[15px] text-gray-700 sm:grid-cols-2">
              <Regla>
                Reunión los <b>{NOMBRE_DIA[a.diaReunion]}</b> de {a.horaInicio} a {a.horaCierre}
              </Regla>
              <Regla>
                Tarde desde las <b>{horaMas1(a.horaLimite)}</b>: +{q(a.multas.tarde)}
              </Regla>
              <Regla>
                Multa semanal <b>{q(multaSemanal(a))}</b> para todos (con tarde, {q(multaSemanal(a) + a.multas.tarde)})
              </Regla>
              <Regla>
                Ahorro de {q(a.ahorroMin)} a {q(a.ahorroMax)} por semana
              </Regla>
              <Regla>
                Caja Chica: {a.tasaChica}% al mes, {a.plazoChica} meses, de {q(a.prestamoMin)} a {q(a.prestamoMax)}
              </Regla>
              <Regla>
                Caja Grande: {a.tasaGrande}% al mes, {a.plazoGrande} meses, hasta {q(a.prestamoMax)}
              </Regla>
              <Regla>Interés doble si se pasa la fecha de pago · ampliar: 3 meses como máximo</Regla>
              <Regla>
                Ciclo del {fechaCorta(a.fechaInicio)} al {fechaCorta(a.fechaCierre)}
              </Regla>
            </ul>
          </section>

          <Grupo titulo="El grupo" icono={Users}>
            <Fila titulo="Nombre del grupo" ayuda="Sale en la pantalla de entrada y en todos los PDF.">
              <Entrada value={a.nombreGrupo} onChange={(e) => set('nombreGrupo', e.target.value.slice(0, 50))} aria-label="Nombre del grupo" />
            </Fila>
            <Fila titulo="Presidenta" ayuda="Firma los reportes.">
              <Entrada value={a.presidenta ?? ''} onChange={(e) => set('presidenta', e.target.value.slice(0, 50))} placeholder="Nombre" aria-label="Presidenta" />
            </Fila>
            <Fila titulo="Responsable" ayuda="Firma los reportes junto a la presidenta.">
              <Entrada value={a.responsable ?? ''} onChange={(e) => set('responsable', e.target.value.slice(0, 50))} placeholder="Nombre" aria-label="Responsable" />
            </Fila>
          </Grupo>

          <Grupo titulo="Ciclo y horario" icono={CalendarDays}>
            <Fila ancha titulo="Ciclo" ayuda="Del primer al último día de reunión. Al guardar se agregan las reuniones que falten.">
              <div className="grid grid-cols-2 gap-2">
                <Entrada type="date" value={a.fechaInicio} onChange={(e) => set('fechaInicio', e.target.value)} aria-label="Inicio del ciclo" className="!px-2.5 text-[15px]" />
                <Entrada type="date" value={a.fechaCierre} onChange={(e) => set('fechaCierre', e.target.value)} aria-label="Cierre de cuenta" className="!px-2.5 text-[15px]" />
              </div>
            </Fila>
            <Fila titulo="Día de reunión">
              <Selector value={a.diaReunion} onChange={(e) => set('diaReunion', Number(e.target.value))} aria-label="Día de reunión" className="capitalize">
                {NOMBRE_DIA.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </Selector>
            </Fila>
            <Fila ancha titulo="Horario del cobro" ayuda="Empieza, hasta cuándo es a tiempo, y cuándo ya no se admiten más ahorrantes.">
              <div className="grid grid-cols-3 gap-2">
                <HoraCampo etiqueta="Empieza" valor={a.horaInicio} onCambio={(v) => set('horaInicio', v)} />
                <HoraCampo etiqueta="A tiempo hasta" valor={a.horaLimite} onCambio={(v) => set('horaLimite', v)} />
                <HoraCampo etiqueta="Cierra" valor={a.horaCierre} onCambio={(v) => set('horaCierre', v)} />
              </div>
            </Fila>
            {/* Línea de tiempo del cobro */}
            <div className="px-4 pb-5 sm:px-5" aria-hidden>
              <div className="flex h-3 overflow-hidden rounded-sm">
                <span className="trama basis-2/3" />
                <span className="trama-hoy basis-1/3" />
              </div>
              <div className="mt-1.5 grid grid-cols-3 text-[13px] text-gray-600">
                <span>{a.horaInicio} · empieza</span>
                <span className="text-center">
                  desde {horaMas1(a.horaLimite)} · tarde (+{q(a.multas.tarde)})
                </span>
                <span className="text-right">{a.horaCierre} · cierra</span>
              </div>
            </div>
          </Grupo>

          <Grupo titulo="Ahorro y multa semanal" icono={Wallet}>
            <Fila titulo="Ahorro por semana" ayuda="Si alguien da menos o más, el cobro pide confirmar.">
              <div className="grid grid-cols-2 gap-2">
                <MontoCampo etiqueta="Mínimo" valor={a.ahorroMin} onCambio={(v) => set('ahorroMin', num(v))} />
                <MontoCampo etiqueta="Máximo" valor={a.ahorroMax} onCambio={(v) => set('ahorroMax', num(v))} />
              </div>
            </Fila>
            <Fila titulo={`Multa semanal · ${q(multaSemanal(a))}`} ayuda="La pagan todos los que llegan. Se guarda en dos partes (caja chica y rifa) que al cierre se reparten.">
              <div className="grid grid-cols-2 gap-2">
                <MontoCampo etiqueta="Caja chica" valor={a.cuotaCajaChica} onCambio={(v) => set('cuotaCajaChica', num(v))} />
                <MontoCampo etiqueta="Rifa" valor={a.cuotaRifa} onCambio={(v) => set('cuotaRifa', num(v))} />
              </div>
            </Fila>
            <Fila titulo="Dinero en caja al empezar" ayuda="Si ya había dinero guardado al empezar el ciclo, para que la caja cuadre.">
              <EntradaQ valor={a.saldoInicial} onCambio={(v) => set('saldoInicial', num(v))} aria-label="Dinero en caja al empezar" />
            </Fila>
          </Grupo>

          <Grupo titulo="Multas" icono={CircleAlert}>
            <Fila titulo="Llegar tarde" ayuda={`Se marca sola desde las ${horaMas1(a.horaLimite)}. Se suma a la multa semanal.`}>
              <EntradaQ valor={a.multas.tarde} onCambio={(v) => setMulta('tarde', v)} aria-label="Multa por llegar tarde" />
            </Fila>
            <Fila titulo="No asistir" ayuda="Se pone al cerrar el día a quienes no llegaron.">
              <EntradaQ valor={a.multas.no_asistio} onCambio={(v) => setMulta('no_asistio', v)} aria-label="Multa por no asistir" />
            </Fila>
            <Fila titulo="No ahorrar" ayuda="Opcional: el cobro la ofrece si no ahorra.">
              <EntradaQ valor={a.multas.no_ahorro} onCambio={(v) => setMulta('no_ahorro', v)} aria-label="Multa por no ahorrar" />
            </Fila>
            <Fila titulo="No traer libreta">
              <EntradaQ valor={a.multas.sin_libreta} onCambio={(v) => setMulta('sin_libreta', v)} aria-label="Multa por no traer libreta" />
            </Fila>
            <Fila titulo="Perder o reponer la libreta">
              <EntradaQ valor={a.multas.perdida_libreta} onCambio={(v) => setMulta('perdida_libreta', v)} aria-label="Multa por perder la libreta" />
            </Fila>
          </Grupo>

          <Grupo titulo="Préstamos" icono={HandCoins}>
            <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
              {(['chica', 'grande'] as const).map((c) => (
                <div key={c} className={`rounded-md border border-gray-200 border-t-4 ${HILO_CAJA[c].borde} p-4`}>
                  <InsigniaCaja caja={c} />
                  <p className="mt-1.5 text-[13px] text-gray-600">{c === 'chica' ? 'Los intereses se reparten entre todos.' : 'Los intereses se le devuelven a quien los pagó.'}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Campo etiqueta="Interés al mes">
                      <div className="relative">
                        <Entrada
                          inputMode="decimal"
                          value={c === 'chica' ? a.tasaChica : a.tasaGrande}
                          onChange={(e) => set(c === 'chica' ? 'tasaChica' : 'tasaGrande', Number(e.target.value.replace(/[^\d.]/g, '').slice(0, 4)) || 0)}
                          className="pr-7"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
                      </div>
                    </Campo>
                    <Campo etiqueta="Plazo (meses)">
                      <EntradaDigitos
                        max={2}
                        valor={String(c === 'chica' ? a.plazoChica : a.plazoGrande)}
                        onCambio={(v) => set(c === 'chica' ? 'plazoChica' : 'plazoGrande', Number(v) || 1)}
                      />
                    </Campo>
                  </div>
                  {c === 'chica' && (
                    <div className="mt-2">
                      <Campo etiqueta="Préstamo mínimo">
                        <EntradaQ valor={a.prestamoMin} onCambio={(v) => set('prestamoMin', num(v))} />
                      </Campo>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <Fila titulo="Préstamo máximo" ayuda="Para las dos cajas, también al ampliar (reestructurar). Ampliar da 3 meses como máximo.">
              <EntradaQ valor={a.prestamoMax} onCambio={(v) => set('prestamoMax', num(v))} aria-label="Préstamo máximo" />
            </Fila>
          </Grupo>

          {/* Barra de guardar: aparece solo cuando hay cambios */}
          {(hayCambios || error) && (
            <div className="sticky sobre-nav z-10">
              {error && (
                <div className="mb-2" ref={avisoError} role="alert">
                  <Aviso tipo="error">{error}</Aviso>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 rounded-md bg-anil-900 p-3 pl-5 text-white shadow-[0_10px_30px_-10px_rgba(27,26,65,0.6)]">
                <span className="flex-1 text-[15px] text-anil-100">Tiene cambios sin guardar</span>
                <button type="button" onClick={() => (setA(inicial), setError(null))} className="h-11 rounded-md px-4 text-[15px] font-medium text-anil-200 hover:bg-white/10 hover:text-white cursor-pointer">
                  Descartar
                </button>
                <Boton variante="secundario" className="!border-0" icono={Check} onClick={guardar} cargando={guardando}>
                  Guardar ajustes
                </Boton>
              </div>
            </div>
          )}
        </div>
      )}
      </Aparecer>
      <Modal abierto={!!archivoRestaurar} onCerrar={cerrarRestaurar} titulo="¿Reemplazar todos los datos?">
        {archivoRestaurar && (
          <div className="space-y-4">
            <div className="rounded-md bg-gray-50 px-3.5 py-3 text-[15px] text-gray-800">
              <div className="text-[13px] text-gray-600">Archivo elegido</div>
              <div className="font-semibold break-all">{archivoRestaurar.name}</div>
              {infoRestaurar?.fecha && (
                <div className="mt-1">
                  Respaldo hecho el <b className="font-semibold">{infoRestaurar.fecha}</b>
                </div>
              )}
              {infoRestaurar?.ahorradores != null && <div>Contiene {infoRestaurar.ahorradores} ahorradores</div>}
            </div>
            <Aviso tipo="alerta">
              <b className="font-semibold">Esto reemplaza los datos de TODOS los aparatos del grupo</b> por los de este archivo. Lo que se haya registrado después de esa fecha se perderá en todos. Si tiene dudas, descargue primero un respaldo de lo que hay ahora.
            </Aviso>
            {!restaurado && (
              <Campo etiqueta={`Escriba ${PALABRA_REEMPLAZAR} para continuar`}>
                <Entrada value={palabra} onChange={(e) => setPalabra(e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
              </Campo>
            )}
            {errRestaurar && (
              <div role="alert">
                <Aviso tipo="error">{errRestaurar}</Aviso>
              </div>
            )}
            {restaurado && (
              <div role="status">
                <Aviso tipo="ok">Respaldo cargado correctamente. La aplicación se reiniciará en un momento…</Aviso>
              </div>
            )}
            {!restaurado && (
              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <Boton variante="peligro" onClick={reemplazarDatos} cargando={restaurando} disabled={descargandoActual || palabra.trim().toUpperCase() !== PALABRA_REEMPLAZAR}>
                  Reemplazar datos
                </Boton>
                <Boton variante="secundario" icono={Download} onClick={descargarActual} cargando={descargandoActual} disabled={restaurando}>
                  Descargar respaldo actual primero
                </Boton>
                <Boton variante="fantasma" onClick={cerrarRestaurar} disabled={restaurando}>
                  Cancelar
                </Boton>
              </div>
            )}
          </div>
        )}
      </Modal>
      <Toast mensaje={toast} />
    </div>
  )
}

/** Un grupo de ajustes: título y renglones separados por líneas finas */
function Grupo({ titulo, icono: Icono, children }: { titulo: string; icono: LucideIcon; children: ReactNode }) {
  return (
    <section className="rounded-md border border-gray-200 bg-white" aria-label={titulo}>
      <h2 className="flex items-center gap-2 border-b border-gray-200 px-4 py-3.5 text-[17px] font-semibold text-gray-900 sm:px-5">
        <Icono className="size-[18px] text-gray-400" />
        {titulo}
      </h2>
      <div className="divide-y divide-gray-100">{children}</div>
    </section>
  )
}

/** Un ajuste: qué es (y para qué sirve) a la izquierda, el campo a la derecha */
function Fila({ titulo, ayuda, ancha, children }: { titulo: ReactNode; ayuda?: ReactNode; ancha?: boolean; children: ReactNode }) {
  return (
    <div className={`grid gap-2 px-4 py-4 sm:items-center sm:gap-6 sm:px-5 ${ancha ? 'md:grid-cols-[minmax(0,1fr)_26rem]' : 'sm:grid-cols-[minmax(0,1fr)_18rem]'}`}>
      <div>
        <div className="text-[15px] font-medium text-gray-900">{titulo}</div>
        {ayuda && <p className="mt-0.5 text-[14px] leading-snug text-gray-600">{ayuda}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function HoraCampo({ etiqueta, valor, onCambio }: { etiqueta: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] text-gray-600">{etiqueta}</span>
      <Entrada type="time" value={valor} onChange={(e) => onCambio(e.target.value)} className="!px-2 text-[15px]" />
    </label>
  )
}

function MontoCampo({ etiqueta, valor, onCambio }: { etiqueta: string; valor: number; onCambio: (v: number | '') => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] text-gray-600">{etiqueta}</span>
      <EntradaQ valor={valor} onCambio={onCambio} aria-label={etiqueta} />
    </label>
  )
}

function Regla({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-[9px] size-1.5 shrink-0 rotate-45 bg-maiz-500" aria-hidden />
      <span>{children}</span>
    </li>
  )
}
