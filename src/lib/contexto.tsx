import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AJUSTES_INICIALES, anotar, CLAVE_SESION, completarAjustes, db, usuarioEnSesion, type Ajustes, type Id, type Usuario } from '../db'
import { identificarConBiometria, verificarBiometria } from './biometria'
import { pinCorrecto } from './acceso'

/**
 * Sesión: quién está usando la app en este momento.
 * - Administrador: puede todo (reportes, ajustes, usuarios, borrar y corregir).
 * - Cobrador: registra llegadas, cobros, préstamos y pagos, inscribe ahorradores y ve el panel.
 * La sesión dura mientras la app esté abierta y se cierra sola tras un rato sin uso.
 */

const MINUTOS_INACTIVO = 30

interface Ctx {
  /** undefined = cargando */
  usuario: Usuario | null | undefined
  esAdmin: boolean
  entrar: (u: Usuario, pin: string) => Promise<boolean>
  entrarConBiometria: (u: Usuario) => Promise<boolean>
  /** Entrar con huella sin elegir nombre: el celular dice quién es */
  entrarConHuella: (usuarios: Usuario[]) => Promise<boolean>
  salir: () => void
}

const SesionCtx = createContext<Ctx>({
  usuario: undefined,
  esAdmin: false,
  entrar: async () => false,
  entrarConBiometria: async () => false,
  entrarConHuella: async () => false,
  salir: () => {},
})

function guardarSesion(u: Usuario | null) {
  try {
    if (u) sessionStorage.setItem(CLAVE_SESION, JSON.stringify({ id: u.id, nombre: u.nombre, rol: u.rol }))
    else sessionStorage.removeItem(CLAVE_SESION)
  } catch {
    /* sin almacenamiento: la sesión vive solo en memoria */
  }
}

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [id, setId] = useState<Id | null>(() => usuarioEnSesion()?.id ?? null)
  // Se lee de la base de datos: si el administrador cambia el rol o desactiva al usuario, se nota al instante
  // Al cambiar de usuario, useLiveQuery devuelve un instante el resultado anterior:
  // por eso se guarda junto con el id que se consultó y se ignora si no coincide
  const consulta = useLiveQuery(async () => ({ id, u: id == null ? null : ((await db.usuarios.get(id)) ?? null) }), [id])
  const usuario = consulta && consulta.id === id ? consulta.u : undefined
  const valido = usuario && usuario.activo ? usuario : usuario === undefined ? undefined : null

  const salir = useCallback(() => {
    guardarSesion(null)
    setId(null)
  }, [])

  // Si el usuario ya no existe o fue desactivado, se cierra la sesión
  useEffect(() => {
    if (id != null && usuario !== undefined && (!usuario || !usuario.activo)) salir()
  }, [id, usuario, salir])

  // Mantener sincronizado el nombre y rol guardados (el historial los usa)
  useEffect(() => {
    if (valido) guardarSesion(valido)
  }, [valido])

  // Cierre automático por inactividad
  useEffect(() => {
    if (id == null) return
    let t = window.setTimeout(salir, MINUTOS_INACTIVO * 60_000)
    const reiniciar = () => {
      window.clearTimeout(t)
      t = window.setTimeout(salir, MINUTOS_INACTIVO * 60_000)
    }
    const eventos = ['pointerdown', 'keydown', 'scroll'] as const
    eventos.forEach((e) => window.addEventListener(e, reiniciar, { passive: true }))
    return () => {
      window.clearTimeout(t)
      eventos.forEach((e) => window.removeEventListener(e, reiniciar))
    }
  }, [id, salir])

  const abrir = async (u: Usuario) => {
    guardarSesion(u)
    setId(u.id)
    await db.usuarios.update(u.id, { ultimoAcceso: new Date().toISOString() })
    await anotar('acceso', `Entró ${u.nombre}`)
  }

  return (
    <SesionCtx.Provider
      value={{
        usuario: id == null ? null : valido,
        esAdmin: valido?.rol === 'admin',
        entrar: async (u, pin) => {
          if (!u.activo || !pinCorrecto(u, pin)) return false
          await abrir(u)
          return true
        },
        entrarConBiometria: async (u) => {
          if (!u.activo || !(await verificarBiometria(u.id))) return false
          await abrir(u)
          return true
        },
        entrarConHuella: async (lista) => {
          const id = await identificarConBiometria(lista.filter((u) => u.activo).map((u) => u.id))
          const u = lista.find((x) => x.id === id)
          if (!u) return false
          await abrir(u)
          return true
        },
        salir,
      }}
    >
      {children}
    </SesionCtx.Provider>
  )
}

export const useSesion = () => useContext(SesionCtx)

/** Atajo usado en toda la app: ¿quien entró es administrador? */
export function useAdmin() {
  const s = useContext(SesionCtx)
  return { esAdmin: s.esAdmin, usuario: s.usuario }
}

/** Ajustes del grupo, siempre con valores por defecto completos. */
export function useAjustes(): Ajustes {
  const a = useLiveQuery(() => db.ajustes.get('ajustes'))
  return a ? completarAjustes(a) : AJUSTES_INICIALES
}
