import { useState, type ReactNode } from 'react'
import { CheckCircle2, Download, Share, X } from 'lucide-react'
import { OCULTAR_FRANJA, useInstalar, type EstadoInstalar } from '../lib/instalar'
import { Boton, BotonIcono, Modal } from './ui'

/**
 * Botón de instalar que siempre queda a la vista en el encabezado (celular) o en la barra lateral (computadora):
 * - Si la app no está instalada: "Instalar app".
 * - Si se abrió en el navegador pero ya está instalada: palomita "Ya instalada", que explica cómo abrirla.
 * - Si se abrió desde el ícono de la app: no aparece.
 * Si desinstalan la app, el navegador lo avisa y el botón de instalar vuelve solo.
 */
export function BotonInstalar({ compacto }: { compacto?: boolean }) {
  const { estado, instalar } = useInstalar()
  const [ayuda, setAyuda] = useState(false)
  if (estado === 'dentro') return null

  const ya = estado === 'instalada'
  const Icono = ya ? CheckCircle2 : Download
  const texto = ya ? 'Ya instalada en este aparato' : 'Instalar app'
  const abrir = () => (estado === 'instalable' ? instalar() : setAyuda(true))

  return (
    <>
      {compacto ? (
        <button
          onClick={abrir}
          aria-label={texto}
          title={texto}
          className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-md transition-colors hover:bg-white/10 ${ya ? 'text-jade-200' : 'text-maiz-200'}`}
        >
          <Icono className="size-[18px]" />
        </button>
      ) : (
        <button
          onClick={abrir}
          className="mx-1 flex w-[calc(100%-0.5rem)] cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] text-anil-100 transition-colors hover:bg-white/10"
        >
          <Icono className={`size-4 shrink-0 ${ya ? 'text-jade-200' : 'text-maiz-200'}`} />
          <span className="min-w-0 flex-1">{texto}</span>
        </button>
      )}
      <AyudaInstalar estado={estado} abierto={ayuda} onCerrar={() => setAyuda(false)} />
    </>
  )
}

/**
 * Franja amarilla que invita a instalar. Con la X se oculta la franja, pero el botón del encabezado sigue a la vista.
 * Si la app se desinstala, la franja vuelve a ofrecerse.
 */
export function AvisoInstalar() {
  const { estado, instalar } = useInstalar()
  // Se lee en cada vista: si la app se desinstala, lib/instalar borra esta marca y la franja vuelve
  const [, refrescar] = useState(0)
  const oculto = leerOculto()
  const [ayuda, setAyuda] = useState(false)

  if (oculto || !(estado === 'instalable' || estado === 'iphone')) return null

  const ocultar = () => {
    try {
      localStorage.setItem(OCULTAR_FRANJA, '1')
    } catch {
      /* ignorar */
    }
    refrescar((n) => n + 1)
  }

  return (
    <div className="no-imprimir bg-maiz-50 border-b border-maiz-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex items-center gap-3 text-[15px]">
        <Download className="size-4 text-maiz-900 shrink-0" />
        <span className="flex-1 text-maiz-900">
          Instale la app<span className="hidden sm:inline"> para usarla sin internet, como cualquier otra app</span>.
        </span>
        <Boton className="!h-10 !px-3" onClick={() => (estado === 'instalable' ? instalar() : setAyuda(true))}>
          Instalar
        </Boton>
        <BotonIcono icono={X} etiqueta="Ocultar (el botón de instalar queda arriba)" onClick={ocultar} className="!size-10" />
      </div>
      <AyudaInstalar estado={estado} abierto={ayuda} onCerrar={() => setAyuda(false)} />
    </div>
  )
}

function leerOculto(): boolean {
  try {
    return localStorage.getItem(OCULTAR_FRANJA) === '1'
  } catch {
    return false
  }
}

function Pasos({ pasos }: { pasos: ReactNode[] }) {
  return (
    <ol className="space-y-4 text-[15px] text-gray-700">
      {pasos.map((paso, i) => (
        <li key={i} className="flex gap-3">
          <span className="shrink-0 size-6 rounded-full bg-gray-900 text-white text-[13px] font-semibold grid place-items-center">{i + 1}</span>
          <span>{paso}</span>
        </li>
      ))}
    </ol>
  )
}

/** Explica cómo instalar (iPhone o navegadores sin ventana de instalación) o cómo abrir la app ya instalada. */
function AyudaInstalar({ estado, abierto, onCerrar }: { estado: EstadoInstalar; abierto: boolean; onCerrar: () => void }) {
  const titulo = estado === 'instalada' ? 'Ya está instalada' : estado === 'iphone' ? 'Instalar en iPhone' : 'Instalar la app'
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      <div className="space-y-5">
        {estado === 'instalada' ? (
          <p className="text-[15px] text-gray-700">
            La app ya está instalada en este aparato. Para usarla sin internet, ábrala desde el ícono <b>Ahorro</b> de su pantalla de inicio (o del
            escritorio en la computadora), no desde el navegador.
          </p>
        ) : estado === 'iphone' ? (
          <Pasos
            pasos={[
              <>
                Abra esta página en <b>Safari</b>.
              </>,
              <>
                Toque <b>Compartir</b> <Share className="inline size-4 -mt-1 text-anil-700" /> (abajo en la pantalla).
              </>,
              <>
                Toque <b>“Agregar a inicio”</b> y luego <b>“Agregar”</b>.
              </>,
              <>
                Ábrala siempre desde el ícono <b>Ahorro</b> de su pantalla de inicio.
              </>,
            ]}
          />
        ) : (
          <Pasos
            pasos={[
              <>
                En el celular, abra esta página en <b>Chrome</b>. En la computadora, use <b>Chrome</b> o <b>Edge</b>.
              </>,
              <>
                Toque el menú <b>⋮</b> (arriba a la derecha) y elija <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.
              </>,
              <>
                Ábrala siempre desde el ícono <b>Ahorro</b>.
              </>,
            ]}
          />
        )}
        <div className="flex justify-end">
          <Boton onClick={onCerrar}>Entendido</Boton>
        </div>
      </div>
    </Modal>
  )
}
