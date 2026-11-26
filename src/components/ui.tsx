import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle, type LucideIcon } from 'lucide-react'

/*
 * Componentes visuales de la app. Estilo minimalista:
 * fondo claro, superficies blancas con borde fino, verde solo para lo importante.
 */

type Variante = 'primario' | 'secundario' | 'peligro' | 'suave' | 'fantasma'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900',
  secundario: 'bg-white text-gray-800 border border-gray-200 hover:bg-gray-50 active:bg-gray-100',
  peligro: 'bg-red-600 text-white hover:bg-red-700',
  suave: 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  fantasma: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
}

export function Boton({
  variante = 'primario',
  grande,
  icono: Icono,
  cargando,
  className = '',
  children,
  disabled,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; grande?: boolean; icono?: LucideIcon; cargando?: boolean }) {
  const tam = grande ? 'size-5' : 'size-4'
  return (
    <button
      type="button"
      {...p}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[color,background-color,border-color,transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${
        cargando ? '!opacity-70' : ''
      } ${grande ? 'h-12 px-6 text-base' : 'h-10 px-4 text-sm'} ${VARIANTES[variante]} ${className}`}
    >
      {cargando ? <Loader2 className={`${tam} animate-spin`} /> : Icono && <Icono className={tam} strokeWidth={2} />}
      {children}
    </button>
  )
}

/** Botón redondo solo con icono (para cerrar, editar, etc.) */
export function BotonIcono({ icono: Icono, etiqueta, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { icono: LucideIcon; etiqueta: string }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      {...p}
      className={`inline-flex size-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer ${className}`}
    >
      <Icono className="size-5" />
    </button>
  )
}

export function Tarjeta({
  children,
  className = '',
  titulo,
  icono: Icono,
  accion,
  cargando,
}: {
  children: ReactNode
  className?: string
  titulo?: ReactNode
  icono?: LucideIcon
  accion?: ReactNode
  /** Muestra una barrita de carga en el borde de arriba del recuadro */
  cargando?: boolean
}) {
  return (
    <section className={`tarjeta relative overflow-hidden bg-white rounded-xl border border-gray-200/80 p-4 sm:p-5 ${className}`} aria-busy={cargando || undefined}>
      {cargando && <BarraCarga className="absolute inset-x-0 top-0" />}
      {(titulo || accion) && (
        <div className="flex items-center justify-between gap-3 mb-4">
          {titulo && (
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-gray-900">
              {Icono && <Icono className="size-[18px] text-gray-400" />}
              {titulo}
            </h2>
          )}
          {accion}
        </div>
      )}
      {children}
    </section>
  )
}

export function Campo({ etiqueta, ayuda, error, children }: { etiqueta: string; ayuda?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1.5">{etiqueta}</span>
      {children}
      {error ? <span className="block text-xs text-red-600 mt-1">{error}</span> : ayuda && <span className="block text-xs text-gray-500 mt-1">{ayuda}</span>}
    </label>
  )
}

const BASE_ENTRADA =
  'w-full h-11 rounded-lg border border-gray-200 bg-white px-3 text-base text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10'

export function Entrada({ className = '', ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${BASE_ENTRADA} ${className}`} />
}

/** Solo números enteros, con máximo de dígitos (libreta, PIN…). */
export function EntradaDigitos({
  valor,
  onCambio,
  max,
  className = '',
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { valor: string; onCambio: (v: string) => void; max: number }) {
  return (
    <input
      inputMode="numeric"
      autoComplete="off"
      {...p}
      value={valor}
      maxLength={max}
      onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, max))}
      className={`${BASE_ENTRADA} tabular-nums ${className}`}
    />
  )
}

/** Teléfono de Guatemala: solo 8 números, se muestra como 5555 5555. */
export function EntradaTelefono({ valor, onCambio, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { valor: string; onCambio: (v: string) => void }) {
  const digitos = valor.replace(/\D/g, '').slice(0, 8)
  const mostrado = digitos.length > 4 ? `${digitos.slice(0, 4)} ${digitos.slice(4)}` : digitos
  return (
    <input
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      {...p}
      value={mostrado}
      maxLength={9}
      onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 8))}
      className={`${BASE_ENTRADA} tabular-nums tracking-wide`}
    />
  )
}

/**
 * Campo de dinero: muestra "Q", acepta solo números con máximo 2 decimales,
 * sin negativos y sin cantidades absurdas.
 */
export function EntradaQ({
  valor,
  onCambio,
  className = '',
  grande,
  ...p
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & { valor: number | ''; onCambio: (v: number | '') => void; grande?: boolean }) {
  const [texto, setTexto] = useState(valor === '' ? '' : String(valor))
  // Si el valor cambia desde afuera (botones rápidos), actualizar el texto
  useEffect(() => {
    const actual = texto === '' ? '' : Number(texto)
    if (actual !== valor) setTexto(valor === '' ? '' : String(valor))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

  return (
    <div className={`relative ${className}`}>
      <span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-medium text-gray-400 ${grande ? 'text-xl' : ''}`}>Q</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        {...p}
        value={texto}
        onChange={(e) => {
          let t = e.target.value.replace(',', '.').replace(/[^\d.]/g, '')
          const [ent, ...resto] = t.split('.')
          t = resto.length ? `${ent.slice(0, 6)}.${resto.join('').slice(0, 2)}` : ent.slice(0, 6)
          setTexto(t)
          onCambio(t === '' || t === '.' ? '' : Number(t))
        }}
        onFocus={(e) => e.target.select()}
        className={`${BASE_ENTRADA} tabular-nums ${grande ? '!h-14 !text-2xl font-semibold pl-9' : 'pl-8'}`}
      />
    </div>
  )
}

export function Selector({ className = '', ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${BASE_ENTRADA} pr-8 cursor-pointer ${className}`} />
}

export function Casilla({ marcado, onCambio, children, detalle }: { marcado: boolean; onCambio: (v: boolean) => void; children: ReactNode; detalle?: ReactNode }) {
  return (
    <label
      className={`flex items-center gap-3 rounded-lg border px-3.5 py-3 cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.99] ${
        marcado ? 'border-emerald-600/60 bg-emerald-50/60' : 'border-gray-200 bg-white hover:bg-gray-50'
      }`}
    >
      <input type="checkbox" checked={marcado} onChange={(e) => onCambio(e.target.checked)} className="size-[18px] accent-emerald-700" />
      <span className="flex-1 text-[15px] text-gray-800">{children}</span>
      {detalle && <span className="text-sm text-gray-500 tabular-nums">{detalle}</span>}
    </label>
  )
}

export function Insignia({ color = 'gris', children }: { color?: 'verde' | 'rojo' | 'amarillo' | 'gris' | 'azul'; children: ReactNode }) {
  const c = {
    verde: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    rojo: 'bg-red-50 text-red-700 ring-red-600/20',
    amarillo: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    gris: 'bg-gray-50 text-gray-600 ring-gray-500/20',
    azul: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  }[color]
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${c}`}>{children}</span>
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'alerta' | 'error' | 'ok'; children: ReactNode }) {
  const { c, I } = {
    info: { c: 'bg-sky-50/70 border-sky-200/70 text-sky-900', I: Info },
    alerta: { c: 'bg-amber-50/70 border-amber-200/70 text-amber-900', I: AlertTriangle },
    error: { c: 'bg-red-50/70 border-red-200/70 text-red-900', I: XCircle },
    ok: { c: 'bg-emerald-50/70 border-emerald-200/70 text-emerald-900', I: CheckCircle2 },
  }[tipo]
  return (
    <div className={`flex gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${c}`}>
      <I className="size-[18px] shrink-0 mt-px opacity-70" />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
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
    <div className="animate-fondo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-gray-900/30 backdrop-blur-[2px] p-0 sm:p-4" onMouseDown={onCerrar}>
      <div
        className={`animate-hoja w-full ${ancho} max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-gray-900">{titulo}</h2>
          <BotonIcono icono={X} etiqueta="Cerrar" onClick={onCerrar} className="-mr-2" />
        </div>
        {children}
      </div>
    </div>
  )
}

export function Dato({ etiqueta, valor, fuerte, color }: { etiqueta: string; valor: ReactNode; fuerte?: boolean; color?: string }) {
  return (
    <div className="rounded-lg bg-gray-50 px-3.5 py-3">
      <div className="text-xs text-gray-500">{etiqueta}</div>
      <div className={`mt-0.5 tabular-nums ${fuerte ? 'text-lg font-semibold' : 'font-medium'} ${color ?? 'text-gray-900'}`}>{valor}</div>
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="text-center text-sm text-gray-500 py-10">{children}</div>
}

/** Mensaje flotante de confirmación */
export function Toast({ mensaje }: { mensaje: string | null }) {
  if (!mensaje) return null
  return (
    <div role="status" className="animate-toast no-imprimir fixed sobre-nav mb-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-gray-900 text-white pl-3 pr-4 py-2.5 shadow-lg text-sm font-medium max-w-[92vw]">
      <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
      <span className="truncate">{mensaje}</span>
    </div>
  )
}

/** Barra delgada que se mueve: indica que algo está cargando, sin tapar nada. */
export function BarraCarga({ className = '' }: { className?: string }) {
  return (
    <div className={`h-0.5 overflow-hidden bg-emerald-600/10 ${className}`} role="progressbar" aria-label="Cargando">
      <div className="animate-barra h-full w-2/5 rounded-full bg-emerald-600" />
    </div>
  )
}

/** Bloque gris que late suavemente mientras llegan los datos. */
export function Esqueleto({ className = '' }: { className?: string }) {
  return <div className={`animate-brillo rounded-md bg-gray-200/70 ${className}`} />
}

/** Pantalla de espera con la forma de una página (título, cifras y lista). */
export function EsqueletoPagina() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Cargando">
      <div className="space-y-2">
        <Esqueleto className="h-7 w-48" />
        <Esqueleto className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-xl border border-gray-200/80 bg-gray-100">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white px-5 py-4 space-y-2">
            <Esqueleto className="h-3 w-20" />
            <Esqueleto className="h-6 w-24" />
          </div>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-xl border border-gray-200/80 bg-white p-5 space-y-4">
        <BarraCarga className="absolute inset-x-0 top-0" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Esqueleto className="size-8 shrink-0" />
            <Esqueleto className="h-4 flex-1" />
            <Esqueleto className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Hace que el contenido aparezca suavemente (al cambiar de pestaña, por ejemplo). */
export function Aparecer({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`animate-entrada ${className}`}>{children}</div>
}

/** Botones de opción pegados (para filtros y pestañas), en lugar de listas desplegables. */
export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambio,
  className = '',
}: {
  opciones: { v: T; t: ReactNode; n?: number; alerta?: boolean }[]
  valor: T
  onCambio: (v: T) => void
  className?: string
}) {
  return (
    <div className={`inline-flex max-w-full overflow-x-auto rounded-lg bg-gray-100 p-1 ${className}`} role="tablist">
      {opciones.map((o) => {
        const activo = o.v === valor
        return (
          <button
            key={o.v}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onCambio(o.v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-[color,background-color,box-shadow] duration-200 active:scale-[0.97] cursor-pointer ${
              activo ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'
            }`}
          >
            {o.t}
            {o.n != null && o.n > 0 && (
              <span
                className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                  o.alerta ? 'bg-red-100 text-red-700' : activo ? 'bg-gray-100 text-gray-700' : 'bg-gray-200/70 text-gray-600'
                }`}
              >
                {o.n}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** Fila de cifras principales en un recuadro blanco, separadas por líneas finas. */
export function Resumen({ items }: { items: { etiqueta: string; valor: ReactNode; color?: string }[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 overflow-hidden rounded-xl border border-gray-200/80 bg-white">
      {items.map((it, i) => (
        <div key={i} className={`px-4 sm:px-5 py-4 ${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t sm:border-t-0' : ''} ${i === 2 ? 'sm:border-l' : ''} border-gray-100`}>
          <div className="text-xs text-gray-500">{it.etiqueta}</div>
          <div className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${it.color ?? 'text-gray-900'}`}>{it.valor}</div>
        </div>
      ))}
    </div>
  )
}

/** Título de página con descripción y acciones a la derecha */
export function Encabezado({ titulo, descripcion, children }: { titulo: ReactNode; descripcion?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3 mb-1">
      <div className="flex-1 min-w-48">
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{titulo}</h1>
        {descripcion && <p className="text-sm text-gray-500 mt-0.5">{descripcion}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
