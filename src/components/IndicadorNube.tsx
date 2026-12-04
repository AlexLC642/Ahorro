import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, CloudOff, RefreshCw, WifiOff } from 'lucide-react'
import { db } from '../db'
import { haceCuanto } from '../lib/nube'
import { useNube, useSujeto } from '../lib/sincronizacion'
import { Boton, Modal } from './ui'

/**
 * Estado de la sincronización, siempre a la vista: punto verde cuando está al día, y un texto claro cuando no.
 * `compacto` es la versión del encabezado en el celular.
 */
export default function IndicadorNube({ compacto }: { compacto?: boolean }) {
  const nube = useNube()

  if (nube.estado === 'vencida')
    return (
      <div className={`flex items-start gap-2 rounded-md bg-maiz-400/20 px-3 py-2 text-[13px] leading-snug text-maiz-100 ${compacto ? 'max-w-[11rem]' : 'mx-1'}`} role="alert">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
        {compacto ? 'La cuenta de la nube venció' : 'La cuenta de la nube venció: los datos siguen aquí pero no se comparten'}
      </div>
    )

  if (nube.estado === 'error')
    return (
      <div className={`flex items-center gap-2 rounded-md bg-white/10 px-3 py-2 text-[13px] text-anil-100 ${compacto ? '' : 'mx-1'}`} role="alert">
        <span className="size-2 shrink-0 rotate-45 bg-grana-200" aria-hidden />
        <span className="min-w-0 flex-1">
          No se pudo sincronizar
          {!compacto && nube.error && <span className="block truncate text-anil-200">{nube.error}</span>}
        </span>
        <button onClick={nube.reintentar} className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold text-white underline-offset-4 hover:underline">
          <RefreshCw className="size-3.5" /> Reintentar
        </button>
      </div>
    )

  if (nube.estado === 'sin-internet')
    return compacto ? (
      <WifiOff className="size-4 text-anil-200" aria-label="Sin internet: se guardará y subirá solo" />
    ) : (
      <div className="mx-1 flex items-center gap-2 rounded-md bg-white/10 px-3 py-2 text-[13px] text-anil-100">
        <CloudOff className="size-3.5 shrink-0" /> Sin internet · se guardará y subirá solo
      </div>
    )

  return <EstadoSincronizado alDia={nube.estado === 'al-dia'} ultima={nube.ultima} compacto={compacto} />
}

/** Cuánto se ve la palomita después de terminar de sincronizar. */
const MS_LISTO = 2500

/**
 * "Sincronizando…" con un punto que late; al terminar sola, sin que nadie toque nada,
 * aparece una palomita con un pequeño salto y luego queda el punto verde de "Sincronizado".
 */
function EstadoSincronizado({ alDia, ultima, compacto }: { alDia: boolean; ultima: string | null; compacto?: boolean }) {
  const [recien, setRecien] = useState(false)
  const antes = useRef(alDia)
  useEffect(() => {
    const venia = antes.current
    antes.current = alDia
    if (!alDia || venia) return
    setRecien(true)
    const t = window.setTimeout(() => setRecien(false), MS_LISTO)
    return () => window.clearTimeout(t)
  }, [alDia])

  return (
    <div className={`flex items-center gap-2 text-[13px] text-anil-100 ${compacto ? '' : 'mx-1 rounded-md bg-white/10 px-3 py-2'}`} role="status">
      {alDia && recien ? (
        <span className="grid size-4 shrink-0 animate-listo place-items-center rounded-full bg-jade-200 text-anil-900" aria-hidden>
          <Check className="size-3" strokeWidth={3} />
        </span>
      ) : (
        <span className={`size-2 shrink-0 rounded-full ${alDia ? 'bg-jade-200' : 'animate-pulse bg-maiz-400'}`} aria-hidden />
      )}
      <span className="min-w-0">
        {alDia ? 'Sincronizado' : 'Sincronizando…'}
        {alDia && !recien && !compacto && ultima && <span className="text-anil-200"> · {haceCuanto(ultima)}</span>}
      </span>
    </div>
  )
}

/**
 * Dexie Cloud pide cosas al usuario también después de entrar (por ejemplo, confirmar que se pierden cambios sin subir
 * al desconectar el aparato). Esas preguntas se muestran aquí.
 */
export function PreguntasNube() {
  const i = useSujeto(db.cloud.userInteraction)
  const [enviando, setEnviando] = useState(false)
  if (!i || i.type === 'email' || i.type === 'otp') return null
  const alertas = i.alerts.map((a) => a.message).filter(Boolean)
  return (
    <Modal abierto onCerrar={() => i.onCancel()} titulo={i.type === 'logout-confirmation' ? 'Hay cambios sin subir' : i.title}>
      <div className="space-y-4">
        {alertas.map((m, n) => (
          <p key={n} className="text-[15px] text-gray-800">
            {m}
          </p>
        ))}
        <div className="flex flex-wrap justify-end gap-2">
          {i.cancelLabel && (
            <Boton variante="fantasma" onClick={() => i.onCancel()}>
              Cancelar
            </Boton>
          )}
          <Boton
            variante={i.type === 'logout-confirmation' ? 'peligro' : 'primario'}
            cargando={enviando}
            onClick={() => {
              setEnviando(true)
              i.onSubmit({})
            }}
          >
            {i.type === 'logout-confirmation' ? 'Desconectar y perder esos cambios' : 'Entendido'}
          </Boton>
        </div>
      </div>
    </Modal>
  )
}
