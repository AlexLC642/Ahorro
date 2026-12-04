import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, ChevronRight, Delete, Fingerprint, ShieldCheck, Upload, WifiOff } from 'lucide-react'
import { anotar, CLAVE_SESION, db, NOMBRE_ROL, type Id, type Sesion, type Usuario } from '../db'
import { useAjustes, useSesion } from '../lib/contexto'
import { crearUsuario, iniciales, pinCorrecto, validarNombreUsuario, validarPin } from '../lib/acceso'
import { contextoSeguro, llaveGuardada } from '../lib/biometria'
import { fechaLarga, hoyISO } from '../lib/formato'
import { cuandoPagar } from '../lib/prestamos'
import { diasEntre, numeroSemana, ordenarSesiones } from '../lib/sesiones'
import { importarRespaldo, PALABRA_REEMPLAZAR } from '../lib/respaldo'
import { Aviso, Avatar, Boton, Campo, Entrada, EntradaDigitos, Esqueleto } from '../components/ui'

/** Variables CSS en línea (--i, --alto, --paso-desde…) */
export const vars = (v: Record<string, string | number>) => v as React.CSSProperties

const sinMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * Pantalla de entrada: la libreta del grupo, abierta sobre la tela.
 * - La banda tejida cruza toda la pantalla; la libreta está forrada con la misma tela grana.
 * - Página izquierda: el grupo, la fecha, la próxima reunión y la semana del ciclo (nada de dinero: aún no se sabe quién entra).
 * - Página derecha: elegir quién entra y escribir el PIN, en renglones como la libreta de papel.
 * - Al abrir, la libreta está cerrada y se abre una sola vez. En el celular se ve solo la página derecha.
 * La app no usa internet para esto: los usuarios viven en este aparato.
 */
export default function Acceso() {
  const ajustes = useAjustes()
  const usuarios = useLiveQuery(() => db.usuarios.toArray())
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [], [] as Sesion[])
  const activos = (usuarios ?? []).filter((u) => u.activo).sort((a, b) => (a.rol === b.rol ? a.nombre.localeCompare(b.nombre) : a.rol === 'admin' ? -1 : 1))
  const [elegido, setElegido] = useState<Id | null>(null)
  // Hacia dónde se mueve el paso: 1 = adelante (elegir → PIN), -1 = atrás
  const [sentido, setSentido] = useState(1)
  const usuario = activos.length === 1 ? activos[0] : activos.find((u) => u.id === elegido)

  const { entrarConBiometria } = useSesion()
  // Tocar un nombre con huella vinculada pide la huella de una vez (el toque cuenta como permiso del navegador)
  const elegir = (u: Usuario) => {
    setSentido(1)
    setElegido(u.id)
    if (llaveGuardada(u.id) && contextoSeguro()) void entrarConBiometria(u)
  }
  const volver = () => {
    setSentido(-1)
    setElegido(null)
  }

  const paso = !usuarios ? 'cargando' : usuarios.length === 0 ? 'primer-uso' : activos.length === 0 ? 'sin-usuarios' : usuario ? `pin-${usuario.id}` : 'elegir'
  const reunion = proximaReunion(sesiones, ajustes)

  return (
    <MarcoLibreta
      nombreGrupo={ajustes.nombreGrupo}
      paso={paso}
      sentido={sentido}
      cabeceraMovil={
        <>
          <p className="revelar mt-2 text-[15px] text-anil-200" style={vars({ '--i': 2 })}>
            {fechaLarga(hoyISO())}
          </p>
          {reunion && (
            <p className="revelar mt-1 text-[15px] font-medium text-white" style={vars({ '--i': 3 })}>
              {reunion.hoy ? `Hoy hay reunión · ${reunion.detalle}` : `Próxima reunión: ${reunion.corta} · ${reunion.cuando}`}
            </p>
          )}
          <p className="revelar mt-1 text-[13px] text-anil-200" style={vars({ '--i': 4 })}>
            <WifiOff className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
            Funciona sin internet
          </p>
        </>
      }
      izquierda={<PaginaIzquierda nombreGrupo={ajustes.nombreGrupo} reunion={reunion} primerUso={usuarios?.length === 0} />}
      tapaPie={`Ciclo ${ajustes.fechaInicio.slice(0, 4)}`}
    >
      {!usuarios ? (
        <div className="space-y-3">
          <Esqueleto className="h-8 w-44" />
          <Esqueleto className="h-16" />
          <Esqueleto className="h-16" />
        </div>
      ) : usuarios.length === 0 ? (
        <PrimerUso />
      ) : activos.length === 0 ? (
        <SinUsuarios />
      ) : usuario ? (
        <PedirPin usuario={usuario} onVolver={activos.length > 1 ? volver : undefined} />
      ) : (
        <ElegirUsuario usuarios={activos} onElegir={elegir} />
      )}
    </MarcoLibreta>
  )
}

/**
 * La libreta abierta sobre la banda tejida, con la página derecha para lo que cambia (elegir usuario, PIN, conectar el aparato…).
 * La reutilizan Acceso y la pantalla de conexión con la nube.
 */
export function MarcoLibreta({
  nombreGrupo,
  paso,
  sentido = 1,
  cabeceraMovil,
  izquierda,
  tapaPie,
  children,
}: {
  nombreGrupo: string
  /** Cambia cuando cambia el paso (para animar la entrada) */
  paso: string
  sentido?: number
  /** Líneas bajo el nombre del grupo, en el celular */
  cabeceraMovil: React.ReactNode
  izquierda: React.ReactNode
  tapaPie: string
  children: React.ReactNode
}) {
  // En el celular la página sigue el alto de su contenido con suavidad (si no, salta al cambiar de paso)
  const contenido = useRef<HTMLDivElement>(null)
  const [alto, setAlto] = useState<number>()
  useLayoutEffect(() => {
    const el = contenido.current
    if (!el) return
    setAlto(el.offsetHeight)
    const ro = new ResizeObserver(() => setAlto(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="acceso urdimbre relative flex min-h-dvh flex-col overflow-hidden bg-anil-900 text-white">
      <main className="relative z-[1] flex flex-1 flex-col items-center justify-center px-5 pt-4 pb-4 sm:px-8 lg:py-10">
        {/* Celular y tableta: la página izquierda se resume arriba; la banda queda entera entre esto y la página */}
        <div className="mb-[122px] flex flex-col items-center text-center lg:hidden">
          <img src="/icon.svg" alt="" className="revelar size-10 rounded-md" style={vars({ '--i': 0 })} />
          <h1 className="revelar angosta mt-3 max-w-[16ch] text-[40px] font-bold leading-[0.95] tracking-[-0.02em] [text-wrap:balance]" style={vars({ '--i': 1 })}>
            {nombreGrupo}
          </h1>
          {cabeceraMovil}
        </div>

        {/* La libreta descansa sobre la banda tejida, que cruza toda la pantalla */}
        <div className="relative w-full max-w-[460px] lg:max-w-[920px] min-[1440px]:max-w-[1000px]">
          <BandaTejida />
          <div className="libreta animate-entrada-tarde relative grid lg:grid-cols-2">
            {/* Hoja izquierda con su mitad del forro: gira sobre el lomo al abrir */}
            <div className="hoja-izq relative hidden lg:block">
              <div className="cara forro h-full rounded-l-md py-3 pl-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)]">{izquierda}</div>
              <div className="tapa forro absolute inset-0 grid place-items-center rounded-r-md p-10" aria-hidden>
                <div className="w-full max-w-[280px] rounded-sm bg-white/95 px-6 py-5 text-center text-gray-900">
                  <img src="/icon.svg" alt="" className="mx-auto size-10 rounded-md" />
                  <div className="angosta mt-3 text-[28px] font-bold leading-none">{nombreGrupo}</div>
                  <div className="mt-2 text-[13px] text-gray-600">{tapaPie}</div>
                </div>
              </div>
            </div>

            {/* Hoja derecha */}
            <div className="forro relative rounded-md p-2 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] lg:rounded-l-none lg:py-3 lg:pr-3 lg:pl-0">
              <div className="pagina-der tarjeta-acceso relative overflow-hidden rounded-sm bg-white text-gray-900 lg:h-full" style={alto === undefined ? undefined : { height: alto }}>
                <div ref={contenido} className="flex flex-col px-6 pt-5 pb-4 sm:px-8 sm:pt-8 lg:h-full lg:min-h-[600px] lg:px-10 lg:pt-10 lg:pb-8 muybajo:lg:min-h-[548px] muybajo:lg:pt-8 muybajo:lg:pb-6">
                  <div key={paso} className="paso flex flex-1 flex-col" style={vars({ '--paso-desde': `${sentido * 8}px` })}>
                    {children}
                  </div>
                </div>
              </div>
            </div>
            {/* Lomo cosido: en el celular, en la orilla izquierda de la página; en computadora, entre las dos páginas */}
            <span className="lomo pointer-events-none absolute top-5 bottom-5 left-[18px] lg:left-1/2 lg:-translate-x-1/2" aria-hidden />
          </div>
        </div>
      </main>
    </div>
  )
}

type Reunion = { hoy: boolean; larga: string; corta: string; cuando: string; detalle: string; semana: number; total: number; hilos: ('pasada' | 'actual' | 'futura')[] }

/** La reunión de hoy o la próxima, y la semana del ciclo. Sin montos: todavía nadie entró. */
function proximaReunion(sesiones: Sesion[], ajustes: { horaInicio: string; horaCierre: string }): Reunion | null {
  const hoy = hoyISO()
  const activas = ordenarSesiones(sesiones.filter((s) => s.estado !== 'cancelada'))
  const s = activas.find((x) => x.fecha === hoy) ?? activas.find((x) => x.fecha > hoy)
  if (!s) return null
  const larga = fechaLarga(s.fecha)
  // La misma cuenta de semanas que el Inicio
  const semana = numeroSemana(sesiones, s)
  const idx = semana - 1
  const ahora = new Date().toTimeString().slice(0, 5)
  const esHoy = s.fecha === hoy
  const detalle = esHoy
    ? s.estado === 'cerrada' || ahora > ajustes.horaCierre
      ? 'el cobro ya cerró'
      : `cobro de ${ajustes.horaInicio} a ${ajustes.horaCierre}`
    : `cobro de ${ajustes.horaInicio} a ${ajustes.horaCierre}`
  return {
    hoy: esHoy,
    larga: larga.charAt(0).toUpperCase() + larga.slice(1),
    corta: larga.replace(/ de \d{4}$/, ''),
    cuando: cuandoPagar(diasEntre(hoy, s.fecha)),
    detalle,
    semana,
    total: activas.length,
    hilos: activas.map((_, i) => (i < idx ? 'pasada' : i === idx ? 'actual' : 'futura')),
  }
}

/** Página izquierda de la libreta: el grupo y su reunión, como la primera hoja del cuaderno. */
function PaginaIzquierda({ nombreGrupo, reunion, primerUso }: { nombreGrupo: string; reunion: Reunion | null; primerUso: boolean }) {
  return (
    <div className="flex h-full flex-col rounded-sm bg-gray-50 px-10 pt-10 pb-8 text-gray-900 muybajo:pt-8 muybajo:pb-6">
      <img src="/icon.svg" alt="" className="size-12 rounded-md" />
      <h1 className="angosta mt-5 max-w-[12ch] text-[56px] font-bold leading-[0.95] tracking-[-0.02em] text-anil-900 [text-wrap:balance] muybajo:text-[48px]">{nombreGrupo}</h1>
      <p className="mt-3 text-[17px] text-gray-600">{fechaLarga(hoyISO())}</p>

      {/* Primera vez: los pasos para dejar la libreta lista, como la primera hoja de instrucciones */}
      {primerUso && (
        <div className="mt-auto pt-6">
        <ol className="border-t border-gray-300 pt-2">
          {[
            ['Cree su usuario', 'Usted será quien administra la app en este aparato.'],
            ['Revise el reglamento', 'En Ajustes: montos, multas, intereses y el nombre del grupo.'],
            ['Arme el calendario', 'Las fechas de las reuniones del ciclo, también en Ajustes.'],
            ['Agregue a quienes cobran', 'Cada cobrador entra con su nombre y su propio PIN.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3.5 border-b border-gray-200 py-3">
              <span className="angosta w-5 shrink-0 text-[22px] font-bold leading-6 tabular-nums text-grana-700">{i + 1}</span>
              <span>
                <span className="block text-[15px] font-semibold text-gray-900">{t}</span>
                <span className="block text-[14px] text-gray-600">{d}</span>
              </span>
            </li>
          ))}
        </ol>
        </div>
      )}

      {reunion && !primerUso && (
        <div className="mt-auto pt-8">
          <div className="border-t border-gray-300 pt-4">
            <div className="text-[14px] text-gray-600">{reunion.hoy ? 'Reunión de hoy' : 'Próxima reunión'}</div>
            <div className="angosta mt-1 text-[28px] font-bold leading-tight tabular-nums">{reunion.hoy ? 'Hoy' : reunion.larga.replace(/ de \d{4}$/, '')}</div>
            <div className="mt-0.5 text-[15px] text-gray-600">{reunion.hoy ? reunion.detalle : `${reunion.cuando} · ${reunion.detalle}`}</div>
          </div>
          {/* La semana del ciclo como hilos de la urdimbre: grana las pasadas, maíz la de ahora */}
          <div className="mt-5 border-t border-gray-200 pt-4">
            <div className="flex items-baseline justify-between text-[14px] text-gray-600">
              <span>Ciclo del grupo</span>
              <span className="tabular-nums">
                Semana <b className="font-semibold text-gray-900">{reunion.semana}</b> de {reunion.total}
              </span>
            </div>
            <div className="mt-2.5 flex h-7 items-end justify-between gap-px" aria-hidden>
              {reunion.hilos.map((h, i) => (
                <span key={i} className={`w-[2px] rounded-[1px] ${h === 'pasada' ? 'h-full bg-grana-700' : h === 'actual' ? 'h-full w-[4px] bg-maiz-500' : 'h-1/2 bg-gray-300'}`} />
              ))}
            </div>
          </div>
        </div>
      )}

      <p className={`${reunion || primerUso ? 'mt-6' : 'mt-auto'} text-[13px] text-gray-500`}>
        <WifiOff className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
        Funciona sin internet · los datos se guardan en este aparato
      </p>
    </div>
  )
}

/**
 * Banda tejida: pasadas de trama en los colores del grupo, cerradas arriba y abajo por la orilla de rombos.
 * Cruza la pantalla de lado a lado y se teje una sola vez al abrir: cada pasada entra por un lado
 * distinto, como la lanzadera que va y viene.
 */
function BandaTejida() {
  const pasadas: { c: string; h: number }[] = [
    { c: 'var(--color-grana-700)', h: 40 },
    { c: 'var(--color-maiz-400)', h: 8 },
    { c: 'var(--color-anil-600)', h: 26 },
    { c: 'var(--color-jade-700)', h: 34 },
    { c: 'var(--color-maiz-400)', h: 8 },
    { c: 'var(--color-mora-700)', h: 26 },
    { c: 'var(--color-grana-700)', h: 18 },
  ]
  const orilla = { '--orilla-a': 'var(--color-maiz-400)', '--orilla-b': 'var(--color-grana-700)' }
  const lado = (i: number) => (i % 2 === 0 ? 'izq' : 'der')
  return (
    <div
      className="pointer-events-none absolute top-0 left-1/2 w-screen -translate-x-1/2 -translate-y-[calc(100%+10px)] lg:top-1/2 lg:-translate-y-1/2"
      aria-hidden
    >
      <div className="orilla pasada" data-lado={lado(0)} style={vars({ ...orilla, '--i': 0 })} />
      {pasadas.map((p, i) => (
        <div key={i} className="trama-banda pasada" data-lado={lado(i + 1)} style={vars({ '--banda': p.c, '--alto': `${p.h}px`, '--i': i + 1 })} />
      ))}
      <div className="orilla pasada" data-lado={lado(pasadas.length + 1)} style={vars({ ...orilla, '--i': pasadas.length + 1 })} />
    </div>
  )
}

function ElegirUsuario({ usuarios, onElegir }: { usuarios: Usuario[]; onElegir: (u: Usuario) => void }) {
  const { entrarConHuella } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const seguro = contextoSeguro()
  const conHuella = seguro && usuarios.some((u) => llaveGuardada(u.id))
  return (
    <div className="flex flex-1 flex-col">
      <h2 className="angosta text-[32px] font-bold leading-tight text-gray-900">¿Quién entra?</h2>
      <p className="mt-1 text-[15px] text-gray-600">Toque su nombre{conHuella ? ' o entre con su huella' : ''}.</p>
      {/* Un renglón por persona, como en la libreta; los renglones siguen hasta el pie de la página */}
      <ul className="mt-5 border-t border-gray-300">
        {usuarios.map((u) => (
          <li key={u.id}>
            <button
              onClick={() => onElegir(u)}
              className="group flex h-16 w-full cursor-pointer items-center gap-3.5 border-b border-gray-100 px-1 text-left transition-colors duration-150 ease-out hover:bg-gray-50 active:bg-anil-50"
            >
              <Avatar texto={iniciales(u.nombre)} rol={u.rol} className="size-11 text-[15px]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold text-gray-900">{u.nombre}</span>
                <span className="block text-[14px] text-gray-600">{NOMBRE_ROL[u.rol]}</span>
              </span>
              {seguro && llaveGuardada(u.id) && (
                <span className="flex items-center gap-1 rounded-sm border border-anil-200 bg-anil-50 px-2 py-0.5 text-[13px] font-semibold text-anil-800" title="Tiene huella o rostro en este aparato">
                  <Fingerprint className="size-3.5" aria-hidden />
                  Huella
                </span>
              )}
              <ChevronRight className="size-5 shrink-0 text-gray-400 transition-[translate,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-gray-900" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <div className="renglones min-h-16 flex-1" aria-hidden />
      {conHuella && (
        <div className="pt-4">
          <Boton
            grande
            variante="secundario"
            icono={Fingerprint}
            className="w-full"
            onClick={async () => {
              setError(null)
              if (!(await entrarConHuella(usuarios))) setError('No se reconoció. Toque su nombre y use su PIN.')
            }}
          >
            Entrar con huella o rostro
          </Boton>
          {error && <p className="mt-2 text-[14px] text-grana-700">{error}</p>}
        </div>
      )}
    </div>
  )
}

/** Hay usuarios, pero ninguno activo: la única salida es cargar un respaldo que tenga usuarios. */
function SinUsuarios() {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [palabra, setPalabra] = useState('')
  const cargar = async () => {
    if (!archivo || palabra.trim().toUpperCase() !== PALABRA_REEMPLAZAR) return
    setCargando(true)
    setError(null)
    try {
      await importarRespaldo(archivo, true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el respaldo.')
      setCargando(false)
    }
  }
  return (
    <div className="space-y-4">
      <h2 className="angosta text-[32px] font-bold leading-tight text-gray-900">No hay quién entre</h2>
      <Aviso tipo="error">Todos los usuarios de este aparato están desactivados. Para entrar, cargue un respaldo que tenga usuarios activos.</Aviso>
      <label className="flex h-12 cursor-pointer items-center gap-2 rounded-md border border-dashed border-gray-300 px-3 text-[15px] text-gray-700 focus-within:outline-2 focus-within:outline-anil-600 hover:bg-gray-50">
        <Upload className="size-4 text-gray-500" aria-hidden />
        <span className="truncate">{archivo ? archivo.name : 'Elegir el archivo del respaldo (.json)'}</span>
        <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => (setArchivo(e.target.files?.[0] ?? null), setError(null))} />
      </label>
      {archivo && (
        <Campo etiqueta={`Esto reemplaza los datos de TODOS los aparatos del grupo. Escriba ${PALABRA_REEMPLAZAR} para continuar`}>
          <Entrada value={palabra} onChange={(e) => setPalabra(e.target.value)} autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
        </Campo>
      )}
      {error && (
        <p className="flex items-center gap-2 text-[15px] text-grana-700" role="alert">
          <span className="size-2 shrink-0 rotate-45 bg-grana-700" aria-hidden />
          {error}
        </p>
      )}
      <Boton grande className="w-full" disabled={!archivo || palabra.trim().toUpperCase() !== PALABRA_REEMPLAZAR} cargando={cargando} onClick={cargar}>
        Cargar respaldo
      </Boton>
    </div>
  )
}

const INTENTOS = 5
const ESPERA_S = 30
/** Cuánto se ve el PIN equivocado (sacudida) antes de borrarse */
const MS_ERROR = 320
/** Cuánto se ve el PIN correcto (rombos en jade) antes de entrar */
const MS_EXITO = 420

/** El bloqueo por intentos se guarda en el aparato: recargar la página no lo quita */
const claveBloqueo = (id: Id) => `acceso-bloqueo-${id}`
function leerBloqueo(id: Id): number {
  try {
    const hasta = Number(localStorage.getItem(claveBloqueo(id)) ?? 0)
    return Math.max(0, Math.ceil((hasta - Date.now()) / 1000))
  } catch {
    return 0
  }
}
function guardarBloqueo(id: Id, segundos: number) {
  try {
    if (segundos > 0) localStorage.setItem(claveBloqueo(id), String(Date.now() + segundos * 1000))
    else localStorage.removeItem(claveBloqueo(id))
  } catch {
    /* sin almacenamiento: el bloqueo queda solo en memoria */
  }
}

type EstadoPin = 'escribiendo' | 'error' | 'exito'

function PedirPin({ usuario, onVolver }: { usuario: Usuario; onVolver?: () => void }) {
  const { entrar, entrarConBiometria } = useSesion()
  const [pin, setPin] = useState('')
  const [estado, setEstado] = useState<EstadoPin>('escribiendo')
  const [error, setError] = useState<string | null>(null)
  const [fallos, setFallos] = useState(0)
  const [bloqueo, setBloqueo] = useState(() => leerBloqueo(usuario.id)) // segundos que faltan
  const [pulsada, setPulsada] = useState<string | null>(null) // tecla física que se acaba de tocar
  const seguro = contextoSeguro()
  const conHuella = seguro && !!llaveGuardada(usuario.id)
  const listo = bloqueo <= 0 && estado === 'escribiendo'

  useEffect(() => {
    if (bloqueo <= 0) {
      guardarBloqueo(usuario.id, 0)
      return
    }
    const t = setTimeout(() => setBloqueo(leerBloqueo(usuario.id)), 1000)
    return () => clearTimeout(t)
  }, [bloqueo, usuario.id])

  useEffect(() => {
    if (!pulsada) return
    const t = setTimeout(() => setPulsada(null), 120)
    return () => clearTimeout(t)
  }, [pulsada])

  const fallar = useCallback(async () => {
    const n = fallos + 1
    setFallos(n)
    // Los rombos quedan marcados en grana mientras se sacuden; después se borran
    setEstado('error')
    setTimeout(
      () => {
        setPin('')
        setEstado('escribiendo')
      },
      sinMovimiento() ? 0 : MS_ERROR,
    )
    if (n >= INTENTOS) {
      guardarBloqueo(usuario.id, ESPERA_S)
      setBloqueo(ESPERA_S)
      setFallos(0)
      setError(`Demasiados intentos. Espere ${ESPERA_S} segundos.`)
      await anotar('acceso', `${INTENTOS} intentos de PIN equivocados para ${usuario.nombre}`)
    } else setError(`PIN incorrecto · le quedan ${INTENTOS - n} intentos`)
  }, [fallos, usuario.id, usuario.nombre])

  const probar = async (valor: string, explicito: boolean) => {
    if (!listo) return
    // Con 4 o más números se prueba solo (sin contar como error), así no hay que tocar "Entrar"
    if (pinCorrecto(usuario, valor)) {
      setEstado('exito')
      await new Promise((r) => setTimeout(r, sinMovimiento() ? 0 : MS_EXITO))
      await entrar(usuario, valor)
      return
    }
    if (explicito || valor.length >= 6) await fallar()
  }

  const tecla = (d: string) => {
    if (!listo) return
    setError(null)
    const v = (pin + d).slice(0, 6)
    setPin(v)
    if (v.length >= 4) void probar(v, false)
  }
  const borrar = () => {
    if (listo) setPin((p) => p.slice(0, -1))
  }

  // Teclado físico (computadora): la tecla de la pantalla se marca igual que si la tocaran
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        setPulsada(e.key)
        tecla(e.key)
      } else if (e.key === 'Backspace') {
        setPulsada('borrar')
        borrar()
      } else if (e.key === 'Enter' && pin.length >= 4) void probar(pin, true)
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })

  const huella = async () => {
    setError(null)
    if (!(await entrarConBiometria(usuario))) setError('No se pudo verificar. Use su PIN.')
  }

  const rombo = (i: number) => {
    const lleno = i < pin.length
    if (lleno && estado === 'exito') return 'border-jade-700 bg-jade-700'
    if (lleno && estado === 'error') return 'border-grana-700 bg-grana-50'
    if (lleno) return 'border-grana-700 bg-grana-700'
    return i < 4 ? 'border-gray-400' : 'border-dashed border-gray-300'
  }

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-gray-300 pb-4">
        {onVolver && (
          <button
            onClick={onVolver}
            className="-ml-2 grid size-11 cursor-pointer place-items-center rounded-md text-gray-600 transition-colors duration-150 hover:bg-gray-100 hover:text-gray-900"
            aria-label="Elegir otro usuario"
          >
            <ArrowLeft className="size-5" />
          </button>
        )}
        <Avatar texto={iniciales(usuario.nombre)} rol={usuario.rol} className="size-11 text-[15px]" />
        <div className="min-w-0">
          <div className="truncate text-[17px] font-semibold text-gray-900">{usuario.nombre}</div>
          <div className="text-[14px] text-gray-600">{NOMBRE_ROL[usuario.rol]}</div>
        </div>
      </div>

      {conHuella && (
        <Boton variante="secundario" icono={Fingerprint} className="mt-5 w-full" onClick={huella}>
          Entrar con huella o rostro
        </Boton>
      )}
      <p
        role="status"
        className={`mt-5 flex items-center justify-center gap-1.5 text-[15px] transition-colors duration-150 muybajo:mt-4 ${estado === 'exito' ? 'font-medium text-jade-800' : 'text-gray-600'}`}
      >
        {estado === 'exito' ? (
          <>
            <Check className="size-4" strokeWidth={2.5} aria-hidden />
            PIN correcto, entrando…
          </>
        ) : conHuella ? (
          'O escriba su PIN'
        ) : (
          'Escriba su PIN'
        )}
      </p>
      {/* Un rombo por número, como el brocado: lleno al escribir, punteado mientras falta */}
      <div role="img" className={`mt-4 flex justify-center gap-4 ${estado === 'error' ? 'sacudir-pin' : ''}`} aria-label={`${pin.length} números escritos`}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className={`rombo-pin size-3.5 rotate-45 rounded-[2px] border-2 ${rombo(i)}`}
            data-lleno={i < pin.length || undefined}
            data-exito={estado === 'exito' || undefined}
            style={vars({ '--i': i })}
          />
        ))}
      </div>
      <p className="mt-3 flex h-5 items-center justify-center gap-2 text-center text-[15px] tabular-nums text-grana-700" role="alert">
        {(bloqueo > 0 || error) && <span className="size-2 shrink-0 rotate-45 bg-grana-700" aria-hidden />}
        {bloqueo > 0 ? `Demasiados intentos · espere ${bloqueo} s` : error}
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <TeclaPin key={d} onClick={() => tecla(d)} disabled={bloqueo > 0} activa={pulsada === d}>
            {d}
          </TeclaPin>
        ))}
        {conHuella ? (
          <TeclaPin onClick={huella} etiqueta="Entrar con huella o rostro" suave>
            <Fingerprint className="size-7 text-anil-700" />
          </TeclaPin>
        ) : (
          <span />
        )}
        <TeclaPin onClick={() => tecla('0')} disabled={bloqueo > 0} activa={pulsada === '0'}>
          0
        </TeclaPin>
        <TeclaPin onClick={borrar} etiqueta="Borrar" suave activa={pulsada === 'borrar'}>
          <Delete className="size-6 text-gray-600" />
        </TeclaPin>
      </div>

      <p className="mt-5 text-center text-[14px] leading-snug text-gray-600 [text-wrap:pretty] muybajo:mt-4">
        ¿Olvidó su PIN? Un administrador se lo puede cambiar en Ajustes&nbsp;→&nbsp;Usuarios.
      </p>
      {!seguro && (
        <p className="mt-2 rounded-md bg-maiz-50 px-3 py-2 text-center text-[13px] leading-snug text-maiz-900 [text-wrap:pretty]">
          La huella o el rostro no funcionan en esta dirección. Funcionan con la app publicada (https) o abierta como <b>localhost</b>.
        </p>
      )}
    </div>
  )
}

function TeclaPin({
  children,
  onClick,
  disabled,
  etiqueta,
  suave,
  activa,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  etiqueta?: string
  suave?: boolean
  activa?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      className={`angosta grid h-14 lg:h-15 cursor-pointer select-none place-items-center rounded-md text-[28px] font-semibold tabular-nums text-gray-900 transition-[background-color,scale] duration-150 ease-out active:scale-[0.96] disabled:cursor-default disabled:opacity-40 muybajo:h-13 ${
        activa ? 'scale-[0.96] bg-anil-100' : suave ? 'hover:bg-gray-100 active:bg-gray-200' : 'bg-gray-100 hover:bg-gray-200 active:bg-anil-100'
      }`}
    >
      {children}
    </button>
  )
}

/** Primera vez que se abre la app: se crea el administrador. */
function PrimerUso() {
  const { entrar } = useSesion()
  const [nombre, setNombre] = useState('')
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    const err = validarNombreUsuario(nombre, []) ?? validarPin(pin) ?? (pin !== pin2 ? 'Los dos PIN no son iguales.' : null)
    if (err) return setError(err)
    setGuardando(true)
    try {
      sessionStorage.removeItem(CLAVE_SESION)
    } catch {
      /* ignorar */
    }
    try {
      const u = await crearUsuario({ nombre, rol: 'admin', pin })
      await entrar(u, pin)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el usuario. Intente de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col">
    <form onSubmit={guardar} className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-md bg-grana-50 text-grana-700">
          <ShieldCheck className="size-6" />
        </span>
        <div>
          <h2 className="angosta text-[28px] font-bold leading-tight text-gray-900">Bienvenido</h2>
          <p className="mt-1 text-[15px] leading-snug text-gray-600 [text-wrap:pretty]">Usted será el administrador. Después podrá agregar a quienes cobran en Ajustes&nbsp;→&nbsp;Usuarios.</p>
        </div>
      </div>
      <Campo etiqueta="Su nombre">
        <Entrada autoFocus value={nombre} onChange={(e) => (setNombre(e.target.value.slice(0, 40)), setError(null))} placeholder="Ej. María López" />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="PIN (4 a 6 números)">
          <EntradaDigitos type="password" max={6} valor={pin} onCambio={(v) => (setPin(v), setError(null))} className="text-center tracking-[0.3em]" />
        </Campo>
        <Campo etiqueta="Repita el PIN">
          <EntradaDigitos type="password" max={6} valor={pin2} onCambio={(v) => (setPin2(v), setError(null))} className="text-center tracking-[0.3em]" />
        </Campo>
      </div>
      {error && (
        <p className="flex items-center gap-2 text-[15px] text-grana-700" role="alert">
          <span className="size-2 shrink-0 rotate-45 bg-grana-700" aria-hidden />
          {error}
        </p>
      )}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        Crear y entrar
      </Boton>
    </form>
    {/* El resto de la hoja sigue rayada, como en la lista de usuarios */}
    <div className="renglones mt-6 hidden min-h-16 flex-1 border-t border-gray-100 lg:block" aria-hidden />
    </div>
  )
}
