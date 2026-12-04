import { useState } from 'react'
import { anotar, db, idPersona, type Persona } from '../db'
import { hoyISO, limpiarNombre, normalizar } from '../lib/formato'
import { formatearTelefono, validarLibreta, validarNombre, validarTelefono } from '../lib/validar'
import { Aviso, Boton, Campo, Entrada, EntradaDigitos, EntradaTelefono } from './ui'

/** Formulario para inscribir o editar un ahorrador. */
export default function FormPersona({ inicial, onGuardado }: { inicial?: Partial<Persona>; onGuardado: (p: Persona) => void }) {
  const editando = !!inicial?.nombre
  const [libreta, setLibreta] = useState<string>(inicial?.libreta ? String(inicial.libreta) : '')
  const [nombre, setNombre] = useState(inicial?.nombre ?? '')
  const [telefono, setTelefono] = useState(inicial?.telefono ?? '')
  const [recomendado, setRecomendado] = useState(inicial?.recomendadoPor ? String(inicial.recomendadoPor) : '')
  const [notas, setNotas] = useState(inicial?.notas ?? '')
  const [error, setError] = useState<string | null>(null)
  const telDigitos = telefono.replace(/\D/g, '').length

  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (guardando) return
    setError(null)
    setGuardando(true)
    try {
      await procesar()
    } catch (err) {
      setError(`No se pudo guardar: ${(err as Error).message || 'error desconocido'}. Intente de nuevo.`)
    } finally {
      setGuardando(false)
    }
  }

  const procesar = async () => {
    const errLib = validarLibreta(libreta.trim())
    if (errLib) return setError(errLib)
    const n = Number(libreta)
    const errNom = validarNombre(nombre)
    if (errNom) return setError(errNom)
    const nom = limpiarNombre(nombre)
    const errTel = validarTelefono(telefono)
    if (errTel) return setError(errTel)
    const rec = recomendado.trim() ? Number(recomendado) : undefined
    if (rec != null) {
      if (validarLibreta(recomendado.trim())) return setError('El número de quien recomienda no es válido.')
      if (rec === n) return setError('Una persona no puede recomendarse a sí misma.')
      if (!(await db.personas.get(idPersona(rec)))) return setError(`No existe la libreta ${rec} (quien recomienda).`)
    }

    if (!editando || n !== inicial?.libreta) {
      const otra = await db.personas.get(idPersona(n))
      if (otra) return setError(`La libreta ${n} ya es de ${otra.nombre}.`)
    }
    // Avisar si ya hay alguien con el mismo nombre (puede ser un error de captura)
    const mismoNombre = (await db.personas.toArray()).find((x) => x.libreta !== inicial?.libreta && normalizar(x.nombre) === normalizar(nom))
    if (mismoNombre && !confirm(`Ya existe “${mismoNombre.nombre}” con la libreta ${mismoNombre.libreta}. ¿Es otra persona y desea guardar de todos modos?`)) return

    const p: Persona = {
      id: idPersona(n),
      libreta: n,
      nombre: nom,
      telefono: formatearTelefono(telefono),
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
        await db.personas.delete(idPersona(viejo))
        await db.personas.add(p)
        await db.asistencias.where({ libreta: viejo }).modify({ libreta: n })
        await db.multas.where({ libreta: viejo }).modify({ libreta: n })
        await db.prestamos.where({ libreta: viejo }).modify({ libreta: n })
        await db.pagos.where({ libreta: viejo }).modify({ libreta: n })
      })
      await anotar('persona', `Cambió el número de libreta de ${viejo} a ${n} (${nom})`, { libreta: n })
    } else {
      await db.personas.put(p)
      if (editando) {
        const cambios = [
          inicial?.nombre !== p.nombre && `nombre “${inicial?.nombre}” → “${p.nombre}”`,
          (inicial?.telefono ?? '') !== (p.telefono ?? '') && `teléfono ${inicial?.telefono || '—'} → ${p.telefono || '—'}`,
          inicial?.recomendadoPor !== p.recomendadoPor && `recomendado por ${inicial?.recomendadoPor ?? '—'} → ${p.recomendadoPor ?? '—'}`,
          (inicial?.notas ?? '') !== (p.notas ?? '') && 'notas',
        ].filter(Boolean)
        if (cambios.length) await anotar('persona', `Editó a ${p.nombre}: ${cambios.join(', ')}`, { libreta: n })
      } else {
        await anotar('persona', `Inscribió a ${p.nombre}`, { libreta: n })
      }
    }
    onGuardado(p)
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Campo etiqueta="No. de libreta">
          <EntradaDigitos valor={libreta} onCambio={setLibreta} max={4} className="text-lg font-semibold text-center" autoFocus={!libreta} />
        </Campo>
        <Campo etiqueta="Nombre completo">
          <Entrada
            value={nombre}
            // Solo letras, espacios, punto, guion y apóstrofo; máximo 80
            onChange={(e) => setNombre(e.target.value.replace(/[^\p{L} .'-]/gu, '').replace(/\s{2,}/g, ' ').slice(0, 80))}
            placeholder="Nombres y apellidos"
            autoComplete="off"
            autoFocus={!!libreta}
          />
        </Campo>
      </div>
      <Campo
        etiqueta="Teléfono (opcional)"
        error={telDigitos > 0 && telDigitos < 8 ? `Faltan ${8 - telDigitos} número${8 - telDigitos === 1 ? '' : 's'} (deben ser 8)` : null}
        ayuda="8 números, sin el +502"
      >
        <EntradaTelefono valor={telefono} onCambio={setTelefono} placeholder="5555 5555" />
      </Campo>
      <Campo etiqueta="Recomendado por (opcional)" ayuda="Número de libreta de quien lo recomendó. Esa persona se hace responsable si hay problemas con un préstamo.">
        <EntradaDigitos valor={recomendado} onCambio={setRecomendado} max={4} placeholder="No. de libreta" />
      </Campo>
      <Campo etiqueta="Notas (opcional)">
        <Entrada value={notas} onChange={(e) => setNotas(e.target.value.slice(0, 200))} maxLength={200} />
      </Campo>
      {editando && libreta !== String(inicial?.libreta) && (
        <Aviso tipo="alerta">Va a cambiar el número de libreta. Todo su historial pasará al número nuevo.</Aviso>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Boton type="submit" grande className="w-full" cargando={guardando}>
        {editando ? 'Guardar cambios' : 'Inscribir'}
      </Boton>
    </form>
  )
}
