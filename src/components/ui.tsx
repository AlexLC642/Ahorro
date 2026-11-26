import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

type Variante = 'primario' | 'secundario' | 'peligro' | 'suave' | 'fantasma'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900 shadow-sm',
  secundario: 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50',
  peligro: 'bg-red-600 text-white hover:bg-red-700',
  suave: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  fantasma: 'text-gray-600 hover:bg-gray-100',
}

export function Boton({
  variante = 'primario',
  grande,
  className = '',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; grande?: boolean }) {
  return (
    <button
      type="button"
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
        grande ? 'px-6 py-4 text-lg' : 'px-4 py-2.5 text-sm'
      } ${VARIANTES[variante]} ${className}`}
    />
  )
}

export function Tarjeta({ children, className = '', titulo, accion }: { children: ReactNode; className?: string; titulo?: ReactNode; accion?: ReactNode }) {
  return (
    <section className={`tarjeta bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-5 ${className}`}>
      {(titulo || accion) && (
        <div className="flex items-center justify-between gap-3 mb-3">
          {titulo && <h2 className="text-lg font-bold text-gray-800">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  )
}

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-xs text-gray-500 mt-1">{ayuda}</span>}
    </label>
  )
}

export function Entrada({ className = '', ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...p}
      className={`w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 ${className}`}
    />
  )
}

/** Campo de dinero: muestra "Q" a la izquierda y acepta solo números. */
export function EntradaQ({
  valor,
  onCambio,
  className = '',
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { valor: number | ''; onCambio: (v: number | '') => void }) {
  return (
    <div className={`relative ${className}`}>
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 font-semibold">Q</span>
      <Entrada
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        {...p}
        value={valor}
        onChange={(e) => onCambio(e.target.value === '' ? '' : Number(e.target.value))}
        onFocus={(e) => e.target.select()}
        className="pl-8 tabular-nums"
      />
    </div>
  )
}

export function Selector({ className = '', ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={`w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 ${className}`}
    />
  )
}

export function Casilla({ marcado, onCambio, children, detalle }: { marcado: boolean; onCambio: (v: boolean) => void; children: ReactNode; detalle?: ReactNode }) {
  return (
    <label
      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer select-none transition ${
        marcado ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 bg-white hover:bg-gray-50'
      }`}
    >
      <input type="checkbox" checked={marcado} onChange={(e) => onCambio(e.target.checked)} className="size-5 accent-emerald-700" />
      <span className="flex-1 font-medium">{children}</span>
      {detalle && <span className="text-sm text-gray-600 tabular-nums">{detalle}</span>}
    </label>
  )
}

export function Insignia({ color = 'gris', children }: { color?: 'verde' | 'rojo' | 'amarillo' | 'gris' | 'azul'; children: ReactNode }) {
  const c = {
    verde: 'bg-emerald-100 text-emerald-800',
    rojo: 'bg-red-100 text-red-800',
    amarillo: 'bg-amber-100 text-amber-800',
    gris: 'bg-gray-100 text-gray-700',
    azul: 'bg-sky-100 text-sky-800',
  }[color]
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${c}`}>{children}</span>
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'alerta' | 'error' | 'ok'; children: ReactNode }) {
  const c = {
    info: 'bg-sky-50 border-sky-200 text-sky-900',
    alerta: 'bg-amber-50 border-amber-200 text-amber-900',
    error: 'bg-red-50 border-red-200 text-red-900',
    ok: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  }[tipo]
  return <div className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>
}

export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-lg' }: { abierto: boolean; onCerrar: () => void; titulo: string; children: ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!abierto) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [abierto, onCerrar])
  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onMouseDown={onCerrar}>
      <div
        className={`w-full ${ancho} max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold">{titulo}</h2>
          <button onClick={onCerrar} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 cursor-pointer" aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Dato({ etiqueta, valor, fuerte, color }: { etiqueta: string; valor: ReactNode; fuerte?: boolean; color?: string }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">{etiqueta}</div>
      <div className={`tabular-nums ${fuerte ? 'text-xl font-bold' : 'font-semibold'} ${color ?? ''}`}>{valor}</div>
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="text-center text-gray-500 py-8">{children}</div>
}

/** Pequeño mensaje flotante de confirmación */
export function Toast({ mensaje }: { mensaje: string | null }) {
  if (!mensaje) return null
  return (
    <div className="no-imprimir fixed sobre-nav mb-3 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-gray-900 text-white px-5 py-3 shadow-lg text-sm font-medium">
      {mensaje}
    </div>
  )
}
