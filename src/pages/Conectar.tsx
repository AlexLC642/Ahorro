import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Cloud, CloudOff, KeyRound, Mail, WifiOff } from 'lucide-react'
import { AJUSTES_INICIALES, db } from '../db'
import { CLAVE_SINCRONIZADO, guardarClave } from '../lib/nube'
import { iniciarSincronizacion, useSujeto, yaSincronizoUnaVez } from '../lib/sincronizacion'
import { fechaLarga, hoyISO } from '../lib/formato'
import { Boton, Campo, Entrada } from '../components/ui'
import { MarcoLibreta, vars } from './Acceso'

type Interaccion = NonNullable<typeof db.cloud.userInteraction.value>
type Alerta = Interaccion['alerts'][number]

/** Mensajes de Dexie Cloud en español (si llega uno que no se conoce, se muestra tal cual). */
function traducir(a: Alerta, correo: string): string | null {
  switch (a.messageCode) {
    case 'INVALID_OTP':
      return 'El código no es correcto. Revise que lo escribió igual que en el correo, o pida uno nuevo.'
    case 'INVALID_EMAIL':
      return 'Ese correo no parece válido. Revíselo e intente de nuevo.'
    case 'USER_NOT_REGISTERED':
    case 'USER_NOT_ACCEPTED':
      return 'Ese correo no tiene permiso para entrar a los datos del grupo.'
    case 'USER_DEACTIVATED':
      return 'Esa cuenta está desactivada.'
    case 'NO_SEATS_AVAILABLE':
    case 'LICENSE_LIMIT_REACHED':
      return 'La cuenta de la nube llegó a su límite de usuarios.'
    case 'OTP_SENT':
      return correo ? `Le enviamos un código a ${correo}. Escríbalo aquí.` : 'Le enviamos un código al correo. Escríbalo aquí.'
    default:
      return a.message || null
  }
}

/**
 * Primer filtro de la app: no entra nada de la base hasta que este aparato inicie sesión en la nube
 * y baje los datos del grupo la primera vez. Después (con la base ya sincronizada una vez) abre aunque no haya internet.
 * Esta pantalla NO consulta la base.
 */
export function PuertaNube({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<'abriendo' | 'listo' | 'error'>('abriendo')
  const [intento, setIntento] = useState(0)
  const [lento, setLento] = useState(false)
  const interaccion = useSujeto(db.cloud.userInteraction)
  const usuario = useSujeto(db.cloud.currentUser)

  useEffect(() => {
    let vivo = true
    setEstado('abriendo')
    const t = window.setTimeout(() => setLento(true), 500)
    db.open().then(
      () => {
        if (!vivo) return
        guardarClave(CLAVE_SINCRONIZADO, '1')
        iniciarSincronizacion()
        setEstado('listo')
      },
      (e) => {
        console.error(e)
        if (vivo) setEstado('error')
      },
    )
    return () => {
      vivo = false
      window.clearTimeout(t)
    }
  }, [intento])

  if (estado === 'listo') return <>{children}</>
  const reintentar = () => setIntento((n) => n + 1)
  const iniciada = !!usuario.isLoggedIn

  let contenido: ReactNode
  let paso: string
  if (interaccion) {
    paso = interaccion.type
    contenido = <Formulario i={interaccion} />
  } else if (estado === 'error' && !iniciada) {
    paso = 'inicio'
    contenido = (
      <Mensaje icono={Cloud} titulo="Conectar este aparato" texto="Falta conectar este aparato con la cuenta del grupo.">
        <Boton grande className="w-full" onClick={reintentar}>
          Escribir el correo del grupo
        </Boton>
      </Mensaje>
    )
  } else if (estado === 'error') {
    paso = 'sin-internet'
    contenido = (
      <Mensaje icono={CloudOff} titulo="Se necesita internet la primera vez" texto="Para bajar los datos del grupo a este aparato hace falta conexión. Conéctese a internet y vuelva a intentar. Después podrá trabajar sin internet.">
        <Boton grande className="w-full" onClick={reintentar}>
          Reintentar
        </Boton>
      </Mensaje>
    )
  } else if (iniciada && !yaSincronizoUnaVez()) {
    paso = 'bajando'
    contenido = <Mensaje icono={Cloud} titulo="Bajando los datos del grupo…" texto="Esto tarda unos segundos. No cierre la aplicación." cargando />
  } else {
    // Instante entre abrir la app y saber en qué paso está
    paso = 'esperando'
    contenido = lento ? <Mensaje icono={Cloud} titulo="Conectando…" texto="" cargando /> : <div />
  }

  return (
    <MarcoLibreta
      nombreGrupo={AJUSTES_INICIALES.nombreGrupo}
      paso={paso}
      cabeceraMovil={
        <p className="revelar mt-2 text-[15px] text-anil-200" style={vars({ '--i': 2 })}>
          {fechaLarga(hoyISO())}
        </p>
      }
      izquierda={<PaginaConectar />}
      tapaPie="Conectar este aparato"
    >
      {contenido}
    </MarcoLibreta>
  )
}

function PaginaConectar() {
  return (
    <div className="flex h-full flex-col rounded-sm bg-gray-50 px-10 pt-10 pb-8 text-gray-900 muybajo:pt-8 muybajo:pb-6">
      <img src="/icon.svg" alt="" className="size-12 rounded-md" />
      <h1 className="angosta mt-5 max-w-[12ch] text-[56px] font-bold leading-[0.95] tracking-[-0.02em] text-anil-900 [text-wrap:balance] muybajo:text-[48px]">{AJUSTES_INICIALES.nombreGrupo}</h1>
      <p className="mt-3 text-[17px] text-gray-600">{fechaLarga(hoyISO())}</p>
      <div className="mt-auto pt-6">
        <ol className="border-t border-gray-300 pt-2">
          {[
            ['Escriba el correo del grupo', 'Es uno solo para todos los aparatos.'],
            ['Escriba el código', 'Le llega a ese correo, en unos segundos.'],
            ['Listo', 'Los datos del grupo se bajan a este aparato.'],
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
      <p className="mt-6 text-[13px] text-gray-500">
        <WifiOff className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
        Después de esto funciona sin internet
      </p>
    </div>
  )
}

function Mensaje({ icono: Icono, titulo, texto, cargando, children }: { icono: typeof Cloud; titulo: string; texto: string; cargando?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-grana-50 text-grana-700">
            <Icono className="size-6" />
          </span>
          <div>
            <h2 className="angosta text-[28px] font-bold leading-tight text-gray-900">{titulo}</h2>
            {texto && <p className="mt-1 text-[15px] leading-snug text-gray-600 [text-wrap:pretty]">{texto}</p>}
          </div>
        </div>
        {cargando && (
          <div className="h-[3px] overflow-hidden rounded-full bg-maiz-100" role="progressbar" aria-label="Cargando">
            <div className="animate-barra h-full w-2/5 bg-maiz-400" />
          </div>
        )}
        {children}
      </div>
      <div className="renglones mt-6 hidden min-h-16 flex-1 border-t border-gray-100 lg:block" aria-hidden />
    </div>
  )
}

/** Lo que pide Dexie Cloud en cada paso del inicio de sesión: correo, código, avisos. */
function Formulario({ i }: { i: Interaccion }) {
  const [correo, setCorreo] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [otros, setOtros] = useState<Record<string, string>>({})
  const ultimoCorreo = useRef('')
  // Cada vez que Dexie Cloud pide algo de nuevo (por ejemplo, tras un código incorrecto) se puede volver a enviar
  useEffect(() => {
    setEnviado(false)
    setCodigo('')
  }, [i])
  const alertas = i.alerts
    .map((a) => ({ tipo: a.type, texto: traducir(a, ultimoCorreo.current || correo) }))
    .filter((a): a is { tipo: Alerta['type']; texto: string } => !!a.texto)

  const enviar = (e: React.FormEvent) => {
    e.preventDefault()
    if (enviado) return
    if (i.type === 'email') {
      const v = correo.trim()
      if (!v) return
      ultimoCorreo.current = v
      setEnviado(true)
      i.onSubmit({ email: v })
    } else if (i.type === 'otp') {
      const v = codigo.trim().toUpperCase()
      if (!v) return
      setEnviado(true)
      i.onSubmit({ otp: v })
    } else {
      setEnviado(true)
      i.onSubmit({ ...otros })
    }
  }

  const esCorreo = i.type === 'email'
  const esCodigo = i.type === 'otp'
  const titulo = esCorreo ? 'Escriba el correo del grupo' : esCodigo ? 'Escriba el código' : i.title
  const texto = esCorreo
    ? 'Esto se hace una sola vez en cada aparato y necesita internet esa vez.'
    : esCodigo
      ? `Le enviamos un código a ${ultimoCorreo.current || 'su correo'}. Escríbalo aquí.`
      : ''

  return (
    <form onSubmit={enviar} className="flex flex-1 flex-col">
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-grana-50 text-grana-700">{esCodigo ? <KeyRound className="size-6" /> : <Mail className="size-6" />}</span>
          <div>
            <h2 className="angosta text-[28px] font-bold leading-tight text-gray-900">{titulo}</h2>
            {texto && <p className="mt-1 text-[15px] leading-snug text-gray-600 [text-wrap:pretty]">{texto}</p>}
          </div>
        </div>

        {esCorreo && (
          <Campo etiqueta="Correo">
            <Entrada
              type="email"
              autoFocus
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="grupo@correo.com"
              disabled={enviado}
            />
          </Campo>
        )}
        {esCodigo && (
          <Campo etiqueta="Código del correo" ayuda="Revise también la carpeta de correo no deseado.">
            <Entrada
              type="text"
              autoFocus
              autoComplete="one-time-code"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/\s/g, ''))}
              className="text-center font-semibold tracking-[0.3em]"
              disabled={enviado}
            />
          </Campo>
        )}
        {!esCorreo &&
          !esCodigo &&
          Object.entries((i.fields ?? {}) as Record<string, { label?: string; placeholder?: string; type: string }>).map(([nombre, campo]) => (
            <Campo key={nombre} etiqueta={campo.label ?? campo.placeholder ?? nombre}>
              <Entrada type={campo.type === 'password' ? 'password' : 'text'} value={otros[nombre] ?? ''} onChange={(e) => setOtros({ ...otros, [nombre]: e.target.value })} />
            </Campo>
          ))}

        {alertas.map((a, n) => (
          <p key={n} className={`flex items-start gap-2 text-[15px] ${a.tipo === 'error' ? 'text-grana-700' : 'text-gray-700'}`} role={a.tipo === 'error' ? 'alert' : 'status'}>
            <span className={`mt-[7px] size-2 shrink-0 rotate-45 ${a.tipo === 'error' ? 'bg-grana-700' : 'bg-anil-600'}`} aria-hidden />
            {a.texto}
          </p>
        ))}

        <Boton type="submit" grande className="w-full" cargando={enviado}>
          {esCorreo ? 'Enviar código' : esCodigo ? 'Entrar' : 'Continuar'}
        </Boton>
        {esCodigo && i.cancelLabel && (
          <Boton variante="fantasma" className="w-full" onClick={() => i.onCancel()} disabled={enviado}>
            Cambiar el correo
          </Boton>
        )}
      </div>
      <div className="renglones mt-6 hidden min-h-16 flex-1 border-t border-gray-100 lg:block" aria-hidden />
    </form>
  )
}
