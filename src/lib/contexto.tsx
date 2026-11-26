import { createContext, useContext, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AJUSTES_INICIALES, completarAjustes, db, type Ajustes } from '../db'
import { verificarBiometria } from './biometria'

interface Ctx {
  esAdmin: boolean
  entrarAdmin: (pin: string) => boolean
  entrarConBiometria: () => Promise<boolean>
  salirAdmin: () => void
  /** Ventana para entrar como administrador (PIN o huella), se puede abrir desde cualquier pantalla */
  pidePin: boolean
  setPidePin: (v: boolean) => void
}

const AdminCtx = createContext<Ctx>({
  esAdmin: false,
  entrarAdmin: () => false,
  entrarConBiometria: async () => false,
  salirAdmin: () => {},
  pidePin: false,
  setPidePin: () => {},
})

const CLAVE = 'modo-admin'

function leer(): boolean {
  try {
    return sessionStorage.getItem(CLAVE) === '1'
  } catch {
    return false
  }
}

export function ProveedorAdmin({ children }: { children: ReactNode }) {
  const ajustes = useAjustes()
  const [esAdmin, setEsAdmin] = useState(leer)
  const [pidePin, setPidePin] = useState(false)

  const guardar = (v: boolean) => {
    setEsAdmin(v)
    try {
      sessionStorage.setItem(CLAVE, v ? '1' : '0')
    } catch {
      /* ignorar */
    }
  }

  return (
    <AdminCtx.Provider
      value={{
        esAdmin,
        entrarAdmin: (pin) => {
          const ok = pin === ajustes.pinAdmin
          if (ok) guardar(true)
          return ok
        },
        entrarConBiometria: async () => {
          const ok = await verificarBiometria()
          if (ok) guardar(true)
          return ok
        },
        salirAdmin: () => guardar(false),
        pidePin,
        setPidePin,
      }}
    >
      {children}
    </AdminCtx.Provider>
  )
}

export const useAdmin = () => useContext(AdminCtx)

/** Ajustes del grupo, siempre con valores por defecto completos. */
export function useAjustes(): Ajustes {
  const a = useLiveQuery(() => db.ajustes.get('ajustes'))
  return a ? completarAjustes(a) : AJUSTES_INICIALES
}
