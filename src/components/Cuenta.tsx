import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, CheckCircle2, Fingerprint, KeyRound, LogOut, Settings } from 'lucide-react'
import { anotar, NOMBRE_ROL, type Usuario } from '../db'
import { useAjustes, useSesion } from '../lib/contexto'
import { cambiarPin, iniciales, pinCorrecto, validarPin } from '../lib/acceso'
import { activarBiometria, biometriaDisponible, llaveGuardada, olvidarBiometria } from '../lib/biometria'
import { Avatar, Boton, Campo, EntradaDigitos, Modal } from './ui'

/**
 * Vincular este aparato: la huella, el rostro o el bloqueo del celular de quien entró.
 * Se muestra en Ajustes → Respaldo y celular (y también en Mi cuenta).
 */
export function VincularAparato() {
  const { usuario } = useSesion()
  const ajustes = useAjustes()
  const [disponible, setDisponible] = useState<boolean | null>(null)
  const [activa, setActiva] = useState(() => (usuario ? !!llaveGuardada(usuario.id!) : false))
  const [mensaje, setMensaje] = useState<{ ok: boolean; t: string } | null>(null)
  useEffect(() => {
    biometriaDisponible().then(setDisponible)
  }, [])
  if (!usuario) return null
  return (
    <div>
      <h4 className="font-semibold text-gray-900">Vincular este aparato (huella o rostro)</h4>
      <p className="mt-1 text-[15px] text-gray-600">
        Para que <b className="font-semibold text-gray-800">{usuario.nombre}</b> entre con la huella, Face ID o el bloqueo del celular, sin escribir el PIN. Se hace
        una vez en cada aparato y para cada usuario; el PIN sigue funcionando.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {disponible === false ? (
          <p className="rounded-md bg-maiz-50 px-3 py-2 text-[15px] text-maiz-900">
            Este aparato o navegador no tiene huella o rostro disponible, o la página no está en una dirección segura (https). Ya publicada en Vercel sí funciona.
          </p>
        ) : activa ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-jade-700 px-2 py-1 text-[14px] font-semibold text-white">
              <CheckCircle2 className="size-4" /> Vinculado en este aparato
            </span>
            <Boton
              variante="secundario"
              onClick={() => {
                olvidarBiometria(usuario.id!)
                setActiva(false)
                setMensaje({ ok: true, t: 'Se quitó la huella de este aparato.' })
              }}
            >
              Quitar
            </Boton>
          </>
        ) : (
          <Boton
            icono={Fingerprint}
            disabled={!disponible}
            onClick={async () => {
              setMensaje(null)
              try {
                await activarBiometria(ajustes.nombreGrupo, usuario.id!, usuario.nombre)
                setActiva(true)
                setMensaje({ ok: true, t: 'Listo: ya puede entrar con su huella o rostro.' })
              } catch {
                setMensaje({ ok: false, t: 'No se pudo vincular. Intente de nuevo.' })
              }
            }}
          >
            Vincular con huella o rostro
          </Boton>
        )}
      </div>
      {mensaje && <p className={`mt-2 text-[15px] ${mensaje.ok ? 'text-jade-700' : 'text-grana-700'}`}>{mensaje.t}</p>}
    </div>
  )
}

/** Ventana de "mi cuenta": cambiar PIN, huella en este aparato y cerrar sesión. */
export default function Cuenta({ abierto, onCerrar, usuario }: { abierto: boolean; onCerrar: () => void; usuario: Usuario }) {
  const { salir, esAdmin } = useSesion()
  const navegar = useNavigate()
  const [vista, setVista] = useState<'menu' | 'pin'>('menu')
  const cerrar = () => {
    setVista('menu')
    onCerrar()
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} titulo={vista === 'pin' ? 'Cambiar mi PIN' : 'Mi cuenta'} ancho="max-w-sm">
      {vista === 'pin' ? (
        <CambiarPin usuario={usuario} onListo={() => setVista('menu')} />
      ) : (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <Avatar texto={iniciales(usuario.nombre)} rol={usuario.rol} className="size-12 text-base" />
            <div className="min-w-0">
              <div className="truncate font-semibold text-gray-900">{usuario.nombre}</div>
              <div className="text-[15px] text-gray-500">{NOMBRE_ROL[usuario.rol]}</div>
            </div>
          </div>

          <div className="-mx-2 space-y-0.5">
            <Opcion icono={KeyRound} onClick={() => setVista('pin')}>
              Cambiar mi PIN
            </Opcion>
            <Huella usuario={usuario} />
            <Opcion
              icono={CalendarDays}
              onClick={() => {
                cerrar()
                navegar('/calendario')
              }}
            >
              Calendario de reuniones
            </Opcion>
            {esAdmin && (
              <Opcion
                icono={Settings}
                onClick={() => {
                  cerrar()
                  navegar('/ajustes')
                }}
              >
                Ajustes y usuarios
              </Opcion>
            )}
          </div>

          <Boton
            variante="secundario"
            icono={LogOut}
            className="w-full"
            onClick={async () => {
              try {
                await anotar('acceso', `Salió ${usuario.nombre}`)
              } catch {
                /* salir igual: el registro de acceso no debe impedir cerrar la sesión */
              }
              cerrar()
              salir()
            }}
          >
            Cerrar sesión / cambiar de usuario
          </Boton>
        </div>
      )}
    </Modal>
  )
}

function Opcion({ icono: Icono, children, onClick, detalle }: { icono: typeof KeyRound; children: React.ReactNode; onClick: () => void; detalle?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left text-[15px] text-gray-800 hover:bg-gray-50 cursor-pointer">
      <Icono className="size-[18px] text-gray-500" />
      <span className="flex-1">{children}</span>
      {detalle}
    </button>
  )
}

function Huella({ usuario }: { usuario: Usuario }) {
  const ajustes = useAjustes()
  const [disponible, setDisponible] = useState<boolean | null>(null)
  const [activa, setActiva] = useState(() => !!llaveGuardada(usuario.id!))
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    biometriaDisponible().then(setDisponible)
  }, [])
  if (!disponible) return null
  return (
    <>
      <Opcion
        icono={Fingerprint}
        detalle={activa ? <CheckCircle2 className="size-4 text-anil-700" /> : undefined}
        onClick={async () => {
          setError(null)
          if (activa) {
            olvidarBiometria(usuario.id!)
            setActiva(false)
            return
          }
          try {
            await activarBiometria(ajustes.nombreGrupo, usuario.id!, usuario.nombre)
            setActiva(true)
          } catch {
            setError('No se pudo activar. Intente de nuevo.')
          }
        }}
      >
        {activa ? 'Huella / rostro activado · quitar' : 'Entrar con huella o rostro'}
      </Opcion>
      {error && <p className="px-2 text-[13px] text-grana-700">{error}</p>}
    </>
  )
}

function CambiarPin({ usuario, onListo }: { usuario: Usuario; onListo: () => void }) {
  const [actual, setActual] = useState('')
  const [nuevo, setNuevo] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [hecho, setHecho] = useState(false)
  const [guardando, setGuardando] = useState(false)
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (guardando || hecho) return
        if (!pinCorrecto(usuario, actual)) return setError('El PIN actual no es correcto.')
        const err = validarPin(nuevo) ?? (nuevo !== repetir ? 'Los dos PIN nuevos no son iguales.' : null) ?? (nuevo === actual ? 'El PIN nuevo es igual al actual.' : null)
        if (err) return setError(err)
        setGuardando(true)
        try {
          await cambiarPin(usuario.id!, nuevo)
          await anotar('usuario', `${usuario.nombre} cambió su PIN`)
          setHecho(true)
          setTimeout(onListo, 900)
        } catch (e2) {
          setError(`No se pudo cambiar el PIN: ${(e2 as Error).message || 'error desconocido'}.`)
        } finally {
          setGuardando(false)
        }
      }}
    >
      <Campo etiqueta="PIN actual">
        <EntradaDigitos autoFocus type="password" max={6} valor={actual} onCambio={(v) => (setActual(v), setError(null))} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="PIN nuevo">
          <EntradaDigitos type="password" max={6} valor={nuevo} onCambio={(v) => (setNuevo(v), setError(null))} />
        </Campo>
        <Campo etiqueta="Repítalo">
          <EntradaDigitos type="password" max={6} valor={repetir} onCambio={(v) => (setRepetir(v), setError(null))} />
        </Campo>
      </div>
      {error && (
        <p role="alert" className="text-[15px] text-grana-700">
          {error}
        </p>
      )}
      {hecho && (
        <p role="status" className="text-[15px] text-anil-700">
          PIN cambiado.
        </p>
      )}
      <Boton type="submit" className="w-full" cargando={guardando} disabled={hecho}>
        Guardar
      </Boton>
    </form>
  )
}
