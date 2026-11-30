import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, KeyRound, Minus, Pencil, ShieldCheck, UserPlus } from 'lucide-react'
import { anotar, db, NOMBRE_ROL, type Rol, type Usuario } from '../db'
import { useSesion } from '../lib/contexto'
import { adminsActivosSin, cambiarPin, crearUsuario, iniciales, validarNombreUsuario, validarPin } from '../lib/acceso'
import { limpiarNombre } from '../lib/formato'
import { Aviso, Avatar, Boton, Campo, Casilla, Entrada, EntradaDigitos, Insignia, Modal, Segmentado } from './ui'

/** Qué puede hacer cada rol (se muestra al crear un usuario para que quede claro). */
const PERMISOS: Record<Rol, string[]> = {
  cobrador: [
    'Ver el inicio y los reportes (solo consulta) y lo que él cobró',
    'Registrar llegadas, ahorro y multas del día',
    'Dar préstamos de Caja Chica y Caja Grande y cobrar intereses y abonos',
    'Inscribir ahorradores y ver su expediente',
    'Corregir una llegada mientras el día está abierto (queda en el historial)',
    'No puede borrar nada',
  ],
  admin: [
    'Todo lo del cobrador',
    'Ver el historial de todos y lo que cobró cada cobrador',
    'Borrar o corregir cualquier registro y cerrar el día',
    'Crear usuarios, ajustes, calendario y respaldos',
  ],
}

/** Tabla de permisos: [qué, ¿el cobrador puede?]. El administrador puede todo. */
const PERMISOS_TABLA: [string, boolean][] = [
  ['Registrar llegadas, ahorro y multas del día', true],
  ['Dar préstamos, ampliarlos y cobrar intereses y abonos', true],
  ['Inscribir ahorradores y ver su libreta', true],
  ['Ver el inicio y los reportes (solo consulta)', true],
  ['Corregir una llegada mientras el día está abierto', true],
  ['Ver el historial de todos y lo que cobró cada cobrador', false],
  ['Borrar registros y cerrar o reabrir el día', false],
  ['Registrar salidas de dinero de la caja', false],
  ['Cambiar el reglamento, usuarios, calendario y respaldos', false],
]

export default function Usuarios({ mostrar }: { mostrar: (m: string) => void }) {
  const { usuario: yo } = useSesion()
  const usuarios = useLiveQuery(() => db.usuarios.toArray(), [], [] as Usuario[])
  const [editar, setEditar] = useState<Usuario | 'nuevo' | null>(null)
  const [pinDe, setPinDe] = useState<Usuario | null>(null)
  const ordenados = [...usuarios].sort((a, b) => Number(b.activo) - Number(a.activo) || (a.rol === b.rol ? a.nombre.localeCompare(b.nombre) : a.rol === 'admin' ? -1 : 1))
  const admins = usuarios.filter((u) => u.activo && u.rol === 'admin').length

  const activos = usuarios.filter((u) => u.activo).length
  const cobradores = usuarios.filter((u) => u.activo && u.rol === 'cobrador').length

  return (
    <div className="max-w-4xl space-y-5">
      <section className="rounded-md border border-gray-200 bg-white" aria-label="Usuarios de la app">
        <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold text-gray-900">Quién usa la app</h2>
            <p className="text-[14px] text-gray-600">
              {activos} {activos === 1 ? 'usuario activo' : 'usuarios activos'} · {admins} {admins === 1 ? 'administrador' : 'administradores'} · {cobradores} {cobradores === 1 ? 'cobrador' : 'cobradores'}
            </p>
          </div>
          <Boton icono={UserPlus} onClick={() => setEditar('nuevo')}>
            Agregar usuario
          </Boton>
        </div>
        {admins === 1 && (
          <div className="border-b border-gray-100 px-4 py-3 sm:px-5">
            <Aviso tipo="info">Le recomendamos tener al menos dos administradores, por si uno olvida su PIN.</Aviso>
          </div>
        )}
        <ul className="divide-y divide-gray-100">
          {ordenados.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <Avatar texto={iniciales(u.nombre)} rol={u.rol} className={`size-11 text-[15px] ${u.activo ? '' : 'opacity-40'}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`truncate text-[16px] font-semibold ${u.activo ? 'text-gray-900' : 'text-gray-500 line-through'}`}>{u.nombre}</span>
                  {u.id === yo?.id && <Insignia color="azul">Usted</Insignia>}
                  {!u.activo && <Insignia color="gris">No puede entrar</Insignia>}
                </div>
                <div className="text-[14px] text-gray-600">
                  <span className="inline-flex items-center gap-1">
                    {u.rol === 'admin' && <ShieldCheck className="size-3.5 text-anil-700" aria-hidden />}
                    {NOMBRE_ROL[u.rol]}
                  </span>
                  {' · '}
                  {u.ultimoAcceso ? `entró ${new Date(u.ultimoAcceso).toLocaleString('es-GT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'todavía no ha entrado'}
                </div>
              </div>
              <div className="flex basis-full gap-2 sm:basis-auto">
                <Boton variante="secundario" icono={KeyRound} className="!h-10 flex-1 !px-3 !text-[14px] sm:flex-none" onClick={() => setPinDe(u)}>
                  Cambiar PIN
                </Boton>
                <Boton variante="secundario" icono={Pencil} className="!h-10 flex-1 !px-3 !text-[14px] sm:flex-none" onClick={() => setEditar(u)}>
                  Editar
                </Boton>
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-gray-100 px-4 py-3 text-[14px] text-gray-600 sm:px-5">
          Cada persona entra con <b className="font-semibold text-gray-800">su nombre y su PIN</b> (o su huella). Todo lo que registra queda en el historial con su nombre.
        </p>
      </section>

      {/* Qué puede hacer cada rol */}
      <section className="rounded-md border border-gray-200 bg-white" aria-label="Qué puede hacer cada rol">
        <h2 className="border-b border-gray-200 px-4 py-3.5 text-[17px] font-semibold text-gray-900 sm:px-5">Qué puede hacer cada uno</h2>
        <table className="tabla">
          <thead>
            <tr>
              <th className="pl-4 sm:pl-5">Puede…</th>
              <th className="w-28 text-center">Cobrador</th>
              <th className="w-32 pr-4 text-center sm:pr-5">Administrador</th>
            </tr>
          </thead>
          <tbody>
            {PERMISOS_TABLA.map(([t, cobrador]) => (
              <tr key={t}>
                <td className="pl-4 text-gray-800 sm:pl-5">{t}</td>
                <td className="text-center">{cobrador ? <Check className="mx-auto size-5 text-jade-700" aria-label="Sí" /> : <Minus className="mx-auto size-5 text-gray-400" aria-label="No" />}</td>
                <td className="pr-4 text-center sm:pr-5">
                  <Check className="mx-auto size-5 text-jade-700" aria-label="Sí" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Modal abierto={editar != null} onCerrar={() => setEditar(null)} titulo={editar === 'nuevo' ? 'Agregar usuario' : 'Editar usuario'} ancho="max-w-md">
        {editar != null && (
          <FormUsuario
            usuario={editar === 'nuevo' ? undefined : editar}
            todos={usuarios}
            esYo={editar !== 'nuevo' && editar.id === yo?.id}
            onListo={(m) => {
              setEditar(null)
              mostrar(m)
            }}
          />
        )}
      </Modal>
      <Modal abierto={pinDe != null} onCerrar={() => setPinDe(null)} titulo={`Nuevo PIN · ${pinDe?.nombre ?? ''}`} ancho="max-w-sm">
        {pinDe && (
          <FormPin
            usuario={pinDe}
            onListo={() => {
              setPinDe(null)
              mostrar('PIN cambiado')
            }}
          />
        )}
      </Modal>
    </div>
  )
}

function FormUsuario({ usuario, todos, esYo, onListo }: { usuario?: Usuario; todos: Usuario[]; esYo: boolean; onListo: (m: string) => void }) {
  const [nombre, setNombre] = useState(usuario?.nombre ?? '')
  const [rol, setRol] = useState<Rol>(usuario?.rol ?? 'cobrador')
  const [activo, setActivo] = useState(usuario?.activo ?? true)
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (guardando) return
    setGuardando(true)
    try {
      await guardarUsuario()
    } catch (err) {
      setError(`No se pudo guardar: ${(err as Error).message || 'error desconocido'}. Intente de nuevo.`)
    } finally {
      setGuardando(false)
    }
  }

  const guardarUsuario = async () => {
    const err = validarNombreUsuario(nombre, todos, usuario?.id) ?? (!usuario ? (validarPin(pin) ?? (pin !== pin2 ? 'Los dos PIN no son iguales.' : null)) : null)
    if (err) return setError(err)
    if (!usuario) {
      await crearUsuario({ nombre, rol, pin })
      return onListo(`Usuario creado: ${limpiarNombre(nombre)}`)
    }
    // Nunca dejar la app sin administrador activo
    const dejaDeSerAdmin = usuario.rol === 'admin' && usuario.activo && (rol !== 'admin' || !activo)
    if (dejaDeSerAdmin && (await adminsActivosSin(usuario.id!)) === 0) return setError('Debe quedar al menos un administrador activo.')
    if (esYo && dejaDeSerAdmin && !confirm('Se va a quitar a usted mismo como administrador y saldrá de esta sección. ¿Continuar?')) return
    const cambios: string[] = []
    const n = limpiarNombre(nombre)
    if (n !== usuario.nombre) cambios.push(`nombre: ${usuario.nombre} → ${n}`)
    if (rol !== usuario.rol) cambios.push(`rol: ${NOMBRE_ROL[usuario.rol]} → ${NOMBRE_ROL[rol]}`)
    if (activo !== usuario.activo) cambios.push(activo ? 'reactivado' : 'desactivado')
    await db.usuarios.update(usuario.id!, { nombre: n, rol, activo })
    if (cambios.length) await anotar('usuario', `Cambió el usuario ${usuario.nombre}: ${cambios.join('; ')}`)
    onListo('Usuario guardado')
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <Campo etiqueta="Nombre">
        <Entrada autoFocus value={nombre} onChange={(e) => (setNombre(e.target.value.slice(0, 40)), setError(null))} placeholder="Ej. Juana Pérez" />
      </Campo>
      <div>
        <span className="block text-[15px] font-medium text-gray-700 mb-1.5">Rol</span>
        <Segmentado
          valor={rol}
          onCambio={(v) => (setRol(v), setError(null))}
          opciones={[
            { v: 'cobrador', t: 'Cobrador' },
            { v: 'admin', t: 'Administrador' },
          ]}
        />
        <ul className="mt-2 space-y-0.5 pl-5 text-[14px] text-gray-700 list-[square] marker:text-maiz-500">
          {PERMISOS[rol].map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      {!usuario && (
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="PIN (4 a 6 números)">
            <EntradaDigitos type="password" max={6} valor={pin} onCambio={(v) => (setPin(v), setError(null))} />
          </Campo>
          <Campo etiqueta="Repita el PIN">
            <EntradaDigitos type="password" max={6} valor={pin2} onCambio={(v) => (setPin2(v), setError(null))} />
          </Campo>
        </div>
      )}
      {usuario && (
        <Casilla marcado={activo} onCambio={setActivo} detalle={activo ? '' : 'no podrá entrar'}>
          Puede entrar a la app
        </Casilla>
      )}
      {error && (
        <p role="alert" className="text-[15px] text-grana-700">
          {error}
        </p>
      )}
      <Boton type="submit" className="w-full" cargando={guardando}>
        {usuario ? 'Guardar' : 'Crear usuario'}
      </Boton>
    </form>
  )
}

function FormPin({ usuario, onListo }: { usuario: Usuario; onListo: () => void }) {
  const [pin, setPin] = useState('')
  const [pin2, setPin2] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (guardando) return
        const err = validarPin(pin) ?? (pin !== pin2 ? 'Los dos PIN no son iguales.' : null)
        if (err) return setError(err)
        setGuardando(true)
        try {
          await cambiarPin(usuario.id!, pin)
          await anotar('usuario', `Cambió el PIN de ${usuario.nombre}`)
          onListo()
        } catch (e2) {
          setError(`No se pudo cambiar el PIN: ${(e2 as Error).message || 'error desconocido'}.`)
          setGuardando(false)
        }
      }}
    >
      <p className="text-[15px] text-gray-600">Escriba el PIN nuevo y dígaselo a {usuario.nombre} en persona.</p>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="PIN nuevo">
          <EntradaDigitos autoFocus type="password" max={6} valor={pin} onCambio={(v) => (setPin(v), setError(null))} />
        </Campo>
        <Campo etiqueta="Repítalo">
          <EntradaDigitos type="password" max={6} valor={pin2} onCambio={(v) => (setPin2(v), setError(null))} />
        </Campo>
      </div>
      {error && (
        <p role="alert" className="text-[15px] text-grana-700">
          {error}
        </p>
      )}
      <Boton type="submit" className="w-full" cargando={guardando}>
        Guardar PIN
      </Boton>
    </form>
  )
}
