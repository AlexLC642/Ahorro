import { useEffect, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import type { Usuario } from '../db'
import { useAjustes } from '../lib/contexto'
import { activarBiometria, biometriaDisponible, contextoSeguro, llaveGuardada } from '../lib/biometria'
import { Boton, Modal } from './ui'

const clave = (id: number) => `no-ofrecer-huella-${id}`

function leer(k: string, almacen: 'local' | 'session'): boolean {
  try {
    return (almacen === 'local' ? localStorage : sessionStorage).getItem(k) === '1'
  } catch {
    return true // sin almacenamiento: no molestar
  }
}
function guardar(k: string, almacen: 'local' | 'session') {
  try {
    ;(almacen === 'local' ? localStorage : sessionStorage).setItem(k, '1')
  } catch {
    /* ignorar */
  }
}

/**
 * Después de entrar con PIN, si este celular tiene huella o rostro y el usuario no la ha vinculado,
 * se le ofrece una vez. "Ahora no" no vuelve a preguntar en este aparato (se puede hacer en Ajustes o Mi cuenta).
 */
export default function OfrecerHuella({ usuario }: { usuario: Usuario }) {
  const ajustes = useAjustes()
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    const id = usuario.id!
    if (!contextoSeguro() || llaveGuardada(id) || leer(clave(id), 'local') || leer(clave(id), 'session')) return
    let vivo = true
    biometriaDisponible().then((ok) => {
      if (ok && vivo) {
        guardar(clave(id), 'session') // una vez por sesión como máximo
        setAbierto(true)
      }
    })
    return () => {
      vivo = false
    }
  }, [usuario.id])

  const cerrar = () => setAbierto(false)

  return (
    <Modal abierto={abierto} onCerrar={cerrar} titulo="Entrar más rápido" ancho="max-w-sm">
      {listo ? (
        <div className="space-y-4">
          <p className="text-[16px] text-gray-800">Listo. La próxima vez toque <b>“Entrar con huella o rostro”</b>.</p>
          <Boton className="w-full" onClick={cerrar}>
            Entendido
          </Boton>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-md bg-anil-50 text-anil-700">
              <Fingerprint className="size-7" />
            </span>
            <p className="text-[16px] text-gray-800">
              {usuario.nombre.split(' ')[0]}, ¿quiere entrar con su <b>huella, rostro o el bloqueo de este celular</b> en lugar del PIN? Solo se hace una vez en este aparato.
            </p>
          </div>
          {error && <p className="text-[14px] text-grana-700">{error}</p>}
          <Boton
            grande
            icono={Fingerprint}
            className="w-full"
            onClick={async () => {
              setError(null)
              try {
                await activarBiometria(ajustes.nombreGrupo, usuario.id!, usuario.nombre)
                setListo(true)
              } catch {
                setError('No se pudo vincular. Puede intentarlo después en Ajustes → Respaldo y celular.')
              }
            }}
          >
            Sí, vincular
          </Boton>
          <Boton
            variante="fantasma"
            className="w-full"
            onClick={() => {
              guardar(clave(usuario.id!), 'local')
              cerrar()
            }}
          >
            Ahora no
          </Boton>
        </div>
      )}
    </Modal>
  )
}
