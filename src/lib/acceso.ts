import { anotar, db, nuevoId, usuarioEnSesion, type Id, type Rol, type Usuario } from '../db'
import { limpiarNombre } from './formato'

/**
 * Acceso a la app: cada persona que la usa tiene su nombre, su rol y un PIN de 4 a 6 números.
 * Todo vive en este aparato (funciona sin internet). El PIN no se guarda tal cual:
 * se guarda su "huella" (SHA-256 con una sal al azar), así no se puede leer desde un respaldo.
 */

// ---------- SHA-256 (en JavaScript puro: funciona igual en http, https y sin internet) ----------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function sha256(texto: string): string {
  const datos = new TextEncoder().encode(texto)
  const largo = datos.length
  const total = Math.ceil((largo + 9) / 64) * 64
  const m = new Uint8Array(total)
  m.set(datos)
  m[largo] = 0x80
  const bits = largo * 8
  const vista = new DataView(m.buffer)
  vista.setUint32(total - 8, Math.floor(bits / 2 ** 32))
  vista.setUint32(total - 4, bits >>> 0)

  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19])
  const w = new Uint32Array(64)
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let i = 0; i < total; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = vista.getUint32(i + t * 4)
    for (let t = 16; t < 64; t++) {
      const s0 = rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3)
      const s1 = rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10)
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let t = 0; t < 64; t++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) | 0
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      hh = g
      g = f
      f = e
      e = (d + t1) | 0
      d = c
      c = b
      b = a
      a = (t1 + t2) | 0
    }
    h[0] += a
    h[1] += b
    h[2] += c
    h[3] += d
    h[4] += e
    h[5] += f
    h[6] += g
    h[7] += hh
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, '0')).join('')
}

function salNueva(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

export const huellaPin = (pin: string, sal: string) => sha256(`${sal}:${pin}`)

export function pinCorrecto(u: Usuario, pin: string): boolean {
  return huellaPin(pin, u.sal) === u.pinHash
}

// ---------- Validaciones ----------

export function validarPin(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) return 'El PIN debe tener de 4 a 6 números.'
  if (/^(\d)\1+$/.test(pin)) return 'El PIN no puede ser el mismo número repetido (ej. 1111).'
  if ('0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'El PIN no puede ser una serie seguida (ej. 1234).'
  return null
}

export function validarNombreUsuario(nombre: string, otros: Usuario[], idPropio?: Id): string | null {
  const n = limpiarNombre(nombre)
  if (n.length < 2) return 'Escriba el nombre de la persona.'
  if (n.length > 40) return 'El nombre es demasiado largo.'
  if (otros.some((u) => u.id !== idPropio && u.nombre.toLowerCase() === n.toLowerCase())) return 'Ya hay un usuario con ese nombre.'
  return null
}

// ---------- Guardar ----------

export async function crearUsuario(datos: { nombre: string; rol: Rol; pin: string }): Promise<Usuario> {
  const sal = salNueva()
  const u: Usuario = {
    id: nuevoId('usu'),
    nombre: limpiarNombre(datos.nombre),
    rol: datos.rol,
    sal,
    pinHash: huellaPin(datos.pin, sal),
    activo: true,
    creado: new Date().toISOString(),
  }
  await db.usuarios.add(u)
  await anotar('usuario', `${usuarioEnSesion() ? '' : 'Primer uso: '}Creó el usuario ${u.nombre} (${datos.rol === 'admin' ? 'administrador' : 'cobrador'})`)
  return u
}

export async function cambiarPin(id: Id, pin: string) {
  const sal = salNueva()
  await db.usuarios.update(id, { sal, pinHash: huellaPin(pin, sal) })
}

/** Cuántos administradores activos quedarían si se cambia este usuario (nunca debe quedar en cero). */
export async function adminsActivosSin(id: Id): Promise<number> {
  return (await db.usuarios.toArray()).filter((u) => u.id !== id && u.activo && u.rol === 'admin').length
}

export function iniciales(nombre: string): string {
  const p = nombre.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : (p[0]?.[1] ?? ''))).toUpperCase()
}
