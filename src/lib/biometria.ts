import type { Id } from '../db'

/**
 * Entrar con huella, rostro (Face ID) o el bloqueo del celular, usando WebAuthn (las "llaves de acceso").
 * Es el mismo mecanismo que usan las apps nativas; funciona sin internet porque la verificación
 * la hace el propio celular. Solo funciona en HTTPS (Vercel) o en localhost.
 *
 * La llave queda guardada en ESTE aparato, por eso su identificador se guarda en localStorage
 * y no en la base de datos (que viaja en los respaldos a otros aparatos). Cada usuario tiene la suya.
 */

const clave = (usuarioId: Id) => `llave-biometria-${usuarioId}`

const aBase64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)))
const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const azar = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export async function biometriaDisponible(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export function llaveGuardada(usuarioId: Id): string | null {
  try {
    return localStorage.getItem(clave(usuarioId))
  } catch {
    return null
  }
}

export function olvidarBiometria(usuarioId: Id) {
  try {
    localStorage.removeItem(clave(usuarioId))
  } catch {
    /* ignorar */
  }
}

/** Pide la huella/rostro una vez para crear la llave en este aparato. */
export async function activarBiometria(nombreGrupo: string, usuarioId: Id, nombreUsuario: string): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: azar(32),
      rp: { name: nombreGrupo },
      user: { id: azar(16), name: nombreUsuario, displayName: `${nombreUsuario} · ${nombreGrupo}` },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      attestation: 'none',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('No se creó la llave.')
  localStorage.setItem(clave(usuarioId), aBase64(cred.rawId))
}

/** Pide la huella/rostro. Devuelve true si la persona se verificó. */
export async function verificarBiometria(usuarioId: Id): Promise<boolean> {
  const id = llaveGuardada(usuarioId)
  if (!id) return false
  try {
    const r = await navigator.credentials.get({
      publicKey: {
        challenge: azar(32),
        allowCredentials: [{ type: 'public-key', id: deBase64(id) }],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    return !!r
  } catch {
    return false
  }
}

/** true si este navegador permite huella/rostro aquí (necesita https o localhost) */
export function contextoSeguro(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && !!window.PublicKeyCredential
}

/**
 * Entrar sin elegir nombre: el celular pide la huella o el rostro y responde con la llave
 * que se usó; así se sabe quién es. Devuelve el id del usuario o null.
 */
export async function identificarConBiometria(usuarioIds: Id[]): Promise<Id | null> {
  const pares = usuarioIds.map((id) => [id, llaveGuardada(id)] as const).filter((p): p is readonly [Id, string] => !!p[1])
  if (!pares.length) return null
  try {
    const r = (await navigator.credentials.get({
      publicKey: {
        challenge: azar(32),
        allowCredentials: pares.map(([, k]) => ({ type: 'public-key' as const, id: deBase64(k) })),
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null
    if (!r) return null
    const usada = aBase64(r.rawId)
    return pares.find(([, k]) => k === usada)?.[0] ?? null
  } catch {
    return null
  }
}
