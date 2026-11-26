import { useState } from 'react'
import { db, type Persona } from '../db'
import { hoyISO, limpiarNombre } from '../lib/formato'
import { Aviso, Boton, Campo, Entrada } from './ui'

/** Formulario para inscribir o editar un ahorrador. */
export default function FormPersona({ inicial, onGuardado }: { inicial?: Partial<Persona>; onGuardado: (p: Persona) => void }) {
  const editando = !!inicial?.nombre
  const [libreta, setLibreta] = useState<string>(inicial?.libreta ? String(inicial.libreta) : '')
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [telefono, setTelefono] = useState(inicial?.telefono ?? '')
  const [recomendado, setRecomendado] = useState(inicial?.recomendadoPor ? String(inicial.recomendadoPor) : '')
  const [notas, setNotas] = useState(inicial?.notas ?? '')
  const [error, setError] = useState<string | null>(null)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const n = Number(libreta)
    if (!Number.isInteger(n) || n <= 0) return setError('Escriba un número de libreta válido.')
    const nom = limpiarNombre(nombre)
    if (nom.length < 3) return setError('Escriba el nombre completo.')
    const rec = recomendado ? Number(recomendado) : undefined
    if (rec != null && !(await db.personas.get(rec))) return setError(`No existe la libreta ${rec} (quien recomienda).`)

    if (!editando || n !== inicial?.libreta) {
      const otra = await db.personas.get(n)
      if (otra) return setError(`La libreta ${n} ya es de ${otra.nombre}.`)
    }

    const p: Persona = {
      libreta: n,
      nombre: nom,
      telefono: telefono.trim() || undefined,
      recomendadoPor: rec,
      notas: notas.trim() || undefined,
      activo: inicial?.activo ?? true,
      fechaIngreso: inicial?.fechaIngreso ?? hoyISO(),
      fechaRetiro: inicial?.fechaRetiro,
    }

    if (editando && inicial?.libreta != null && n !== inicial.libreta) {
      // Cambió el número de libreta: mover todo su historial al nuevo número
      const viejo = inicial.libreta
      await db.transaction('rw', [db.personas, db.asistencias, db.multas, db.prestamos, db.pagos], async () => {
        await db.personas.delete(viejo)
        await db.personas.add(p)
        await db.asistencias.where({ libreta: viejo }).modify({ libreta: n })
        await db.multas.where({ libreta: viejo }).modify({ libreta: n })
        await db.prestamos.where({ libreta: viejo }).modify({ libreta: n })
        await db.pagos.where({ libreta: viejo }).modify({ libreta: n })
      })
    } else {
      await db.personas.put(p)
    }
    onGuardado(p)
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Campo etiqueta="No. de libreta">
          <Entrada value={libreta} onChange={(e) => setLibreta(e.target.value)} inputMode="numeric" className="text-xl font-bold text-center" autoFocus={!libreta} />
        </Campo>
        <Campo etiqueta="Nombre completo">
          <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombres y apellidos" autoFocus={!!libreta} />
        </Campo>
      </div>
      <Campo etiqueta="Teléfono (opcional)">
        <Entrada value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" placeholder="5555 5555" />
      </Campo>
      <Campo etiqueta="Recomendado por (opcional)" ayuda="Número de libreta de quien lo recomendó. Esa persona se hace responsable si hay problemas con un préstamo.">
        <Entrada value={recomendado} onChange={(e) => setRecomendado(e.target.value)} inputMode="numeric" placeholder="No. de libreta" />
      </Campo>
      <Campo etiqueta="Notas (opcional)">
        <Entrada value={notas} onChange={(e) => setNotas(e.target.value)} />
      </Campo>
      {editando && libreta !== String(inicial?.libreta) && (
        <Aviso tipo="alerta">Va a cambiar el número de libreta. Todo su historial pasará al número nuevo.</Aviso>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full">
        {editando ? 'Guardar cambios' : 'Inscribir'}
      </Boton>
    </form>
  )
}
