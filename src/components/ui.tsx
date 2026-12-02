import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle, type LucideIcon } from 'lucide-react'
import { useSeccion } from '../lib/seccion'

/*
 * Componentes visuales de la app: "Telar del grupo".
 * Fondo de manta, paneles blancos de esquina firme, y el color en franjas enteras (una por sección).
 * El estado se dice con forma (lleno, punteado, borde firme) y texto, nunca solo con color.
 */

type Variante = 'primario' | 'secundario' | 'peligro' | 'suave' | 'fantasma'

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-anil-700 text-white hover:bg-anil-800 active:bg-anil-900',
  secundario: 'bg-white text-gray-900 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 active:bg-gray-100',
  peligro: 'bg-grana-700 text-white hover:bg-grana-800',
  suave: 'bg-anil-50 text-anil-800 hover:bg-anil-100',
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
      data-variante={variante}
      className={`inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-[color,background-color,box-shadow,transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none ${
        cargando ? '!opacity-70' : ''
      } ${grande ? 'h-13 px-6 text-[17px]' : 'h-11 px-4 text-[15px]'} ${VARIANTES[variante]} ${className}`}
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
      className={`inline-flex size-10 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer ${className}`}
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
    <section className={`tarjeta relative overflow-hidden bg-white rounded-md border border-gray-200 p-4 sm:p-5 ${className}`} aria-busy={cargando || undefined}>
      {cargando && <BarraCarga className="absolute inset-x-0 top-0" />}
      {(titulo || accion) && (
        <div className="flex items-center justify-between gap-3 mb-4">
          {titulo && (
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-gray-900">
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
      <span className="block text-[15px] font-medium text-gray-800 mb-1.5">{etiqueta}</span>
      {children}
      {error ? <span className="block text-sm text-grana-700 mt-1">{error}</span> : ayuda && <span className="block text-sm text-gray-500 mt-1">{ayuda}</span>}
    </label>
  )
}

const BASE_ENTRADA =
  'w-full h-12 rounded-md border border-gray-300 bg-white px-3 text-[17px] text-gray-900 placeholder:text-gray-500 outline-none transition focus:border-anil-600 focus:ring-3 focus:ring-anil-600/20'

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
      <span className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-gray-500 ${grande ? 'text-xl' : ''}`}>Q</span>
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
        className={`${BASE_ENTRADA} tabular-nums ${grande ? 'angosta !h-15 !text-[28px] font-bold pl-9' : 'pl-8'}`}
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
      className={`flex items-center gap-3 rounded-md border px-3.5 py-3 cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-150 active:scale-[0.99] ${
        marcado ? 'border-anil-600 bg-anil-50' : 'border-gray-300 border-dashed bg-white hover:bg-gray-50'
      }`}
    >
      <input type="checkbox" checked={marcado} onChange={(e) => onCambio(e.target.checked)} className="size-[18px] accent-anil-700" />
      <span className="flex-1 text-[16px] text-gray-900">{children}</span>
      {detalle && <span className="text-sm text-gray-500 tabular-nums">{detalle}</span>}
    </label>
  )
}

/**
 * Etiqueta de estado. La forma acompaña al color: lleno = resuelto, punteado = pendiente o aviso,
 * borde firme = atención. Siempre lleva texto.
 */
export function Insignia({ color = 'gris', children }: { color?: 'verde' | 'rojo' | 'amarillo' | 'gris' | 'azul'; children: ReactNode }) {
  const c = {
    verde: 'bg-jade-700 text-white border-jade-700',
    rojo: 'bg-grana-50 text-grana-800 border-grana-700',
    amarillo: 'bg-maiz-50 text-maiz-900 border-maiz-500 border-dashed',
    gris: 'bg-transparent text-gray-600 border-gray-400 border-dashed',
    azul: 'bg-anil-50 text-anil-800 border-anil-200',
  }[color]
  return <span className={`inline-flex items-center rounded-sm border px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap ${c}`}>{children}</span>
}

export function Aviso({ tipo = 'info', children }: { tipo?: 'info' | 'alerta' | 'error' | 'ok'; children: ReactNode }) {
  const { c, I } = {
    info: { c: 'bg-anil-50 border-anil-100 text-anil-900', I: Info },
    alerta: { c: 'bg-maiz-50 border-maiz-200 text-maiz-900', I: AlertTriangle },
    error: { c: 'bg-grana-50 border-grana-100 text-grana-800', I: XCircle },
    ok: { c: 'bg-jade-50 border-jade-100 text-jade-800', I: CheckCircle2 },
  }[tipo]
  return (
    <div className={`flex gap-2.5 rounded-md border px-3.5 py-3 text-[15px] ${c}`}>
      <I className="size-[18px] shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

const ENFOCABLES = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-lg' }: { abierto: boolean; onCerrar: () => void; titulo: string; children: ReactNode; ancho?: string }) {
  const idTitulo = useId()
  const hoja = useRef<HTMLDivElement>(null)
  const pulsoEnFondo = useRef(false)
  const cerrar = useRef(onCerrar)
  cerrar.current = onCerrar

  useEffect(() => {
    if (!abierto) return
    const previo = document.activeElement as HTMLElement | null
    // Mover el foco adentro (al primer campo si lo hay; si no, a la hoja)
    const t = setTimeout(() => {
      const h = hoja.current
      if (!h || h.contains(document.activeElement)) return
      const campo = h.querySelector<HTMLElement>('input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled])')
      ;(campo ?? h).focus({ preventScroll: true })
    }, 0)
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return cerrar.current()
      if (e.key !== 'Tab' || !hoja.current) return
      const lista = Array.from(hoja.current.querySelectorAll<HTMLElement>(ENFOCABLES)).filter((x) => x.offsetParent !== null)
      if (!lista.length) {
        e.preventDefault()
        return hoja.current.focus()
      }
      const primero = lista[0]
      const ultimo = lista[lista.length - 1]
      const activo = document.activeElement
      if (e.shiftKey && (activo === primero || activo === hoja.current)) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault()
        primero.focus()
      } else if (!hoja.current.contains(activo)) {
        e.preventDefault()
        primero.focus()
      }
    }
    window.addEventListener('keydown', f)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', f)
      if (previo && document.contains(previo)) previo.focus({ preventScroll: true })
    }
  }, [abierto])

  if (!abierto) return null
  return (
    <div
      className="animate-fondo fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-anil-900/40 p-0 sm:p-4"
      onMouseDown={(e) => {
        pulsoEnFondo.current = e.target === e.currentTarget
      }}
      onMouseUp={(e) => {
        // Solo se cierra si el clic completo (al pulsar y al soltar) fue en el fondo
        if (pulsoEnFondo.current && e.target === e.currentTarget) onCerrar()
        pulsoEnFondo.current = false
      }}
    >
      <div
        ref={hoja}
        tabIndex={-1}
        className={`animate-hoja w-full ${ancho} max-h-[92dvh] overflow-y-auto rounded-t-lg sm:rounded-md border-t-[6px] border-anil-700 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_16px_48px_-12px_rgba(27,26,65,0.35)] outline-none`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id={idTitulo} className="angosta text-[24px] font-bold leading-tight text-gray-900">{titulo}</h2>
          <BotonIcono icono={X} etiqueta="Cerrar" onClick={onCerrar} className="-mr-2" />
        </div>
        {children}
      </div>
    </div>
  )
}

export function Dato({ etiqueta, valor, fuerte, color }: { etiqueta: string; valor: ReactNode; fuerte?: boolean; color?: string }) {
  return (
    <div className="rounded-md bg-gray-50 px-3.5 py-3">
      <div className="text-[13px] text-gray-600">{etiqueta}</div>
      <div className={`mt-0.5 tabular-nums ${fuerte ? 'text-lg font-semibold' : 'font-medium'} ${color ?? 'text-gray-900'}`}>{valor}</div>
    </div>
  )
}

export function Vacio({ children }: { children: ReactNode }) {
  return <div className="text-center text-[15px] text-gray-600 py-10">{children}</div>
}

/** Mensaje flotante de confirmación */
export function Toast({ mensaje }: { mensaje: string | null }) {
  if (!mensaje) return null
  return (
    <div role="status" className="animate-toast no-imprimir fixed sobre-nav mb-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-md bg-anil-900 text-white pl-3 pr-4 py-3 shadow-[0_10px_30px_-8px_rgba(27,26,65,0.5)] text-[15px] font-medium max-w-[92vw]">
      <CheckCircle2 className="size-4 text-maiz-400 shrink-0" />
      <span className="truncate">{mensaje}</span>
    </div>
  )
}

/** Barra delgada que se mueve: indica que algo está cargando, sin tapar nada. */
export function BarraCarga({ className = '' }: { className?: string }) {
  return (
    <div className={`h-[3px] overflow-hidden bg-maiz-100 ${className}`} role="progressbar" aria-label="Cargando">
      <div className="animate-barra h-full w-2/5 bg-maiz-400" />
    </div>
  )
}

/** Bloque gris que late suavemente mientras llegan los datos. */
export function Esqueleto({ className = '' }: { className?: string }) {
  return <div className={`animate-brillo rounded-sm bg-gray-200 ${className}`} />
}

/** Pantalla de espera con la forma de una página (título, cifras y lista). */
export function EsqueletoPagina() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando">
      <div className="space-y-2 pb-2">
        <Esqueleto className="h-9 w-56" />
        <Esqueleto className="h-4 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-md border border-gray-200 bg-gray-200">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white px-5 py-4 space-y-2">
            <Esqueleto className="h-3 w-20" />
            <Esqueleto className="h-7 w-24" />
          </div>
        ))}
      </div>
      <div className="relative overflow-hidden rounded-md border border-gray-200 bg-white p-5 space-y-4">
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
    <div className={`inline-flex max-w-full flex-wrap gap-y-1 rounded-md bg-gray-200/70 p-1 ${className}`} role="tablist">
      {opciones.map((o) => {
        const activo = o.v === valor
        return (
          <button
            key={o.v}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onCambio(o.v)}
            className={`inline-flex grow sm:grow-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-2 text-[15px] font-semibold transition-[color,background-color,box-shadow] duration-200 active:scale-[0.97] cursor-pointer ${
              activo ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(27,26,65,0.15)]' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {o.t}
            {o.n != null && o.n > 0 && (
              <span
                className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${
                  o.alerta ? 'bg-grana-700 text-white' : activo ? 'bg-gray-100 text-gray-700' : 'bg-gray-300/60 text-gray-700'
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

/**
 * Renglón de cifras, como la fila de totales del listado de papel: un solo panel dividido por hilos finos.
 */
export interface Cifra {
  etiqueta: string
  valor: ReactNode
  color?: string
  detalle?: ReactNode
  /** Marca de atención: un rombo además del color */
  atencion?: boolean
  onClick?: () => void
}

export function Cifras({ items, columnas = 4 }: { items: Cifra[]; columnas?: 2 | 3 | 4 | 5 }) {
  const cols = { 2: 'grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4', 5: 'grid-cols-2 lg:grid-cols-5' }[columnas]
  // Con un número impar de cifras, la última ocupa las dos columnas del celular (sin hueco gris)
  const impar = items.length % 2 === 1
  return (
    <div className={`grid ${cols} gap-px overflow-hidden rounded-md border border-gray-200 bg-gray-200`}>
      {items.map((it, i) => {
        const Cont = it.onClick ? 'button' : 'div'
        return (
          <Cont
            key={i}
            {...(it.onClick ? { type: 'button' as const, onClick: it.onClick } : {})}
            className={`bg-white px-4 py-4 sm:px-5 text-left ${impar && i === items.length - 1 ? 'col-span-2 lg:col-span-1' : ''} ${it.onClick ? 'cursor-pointer transition-colors hover:bg-gray-50' : ''}`}
          >
            <div className="flex items-center gap-1.5 text-[14px] text-gray-600">
              {it.atencion && <span className="size-2 rotate-45 bg-grana-700" aria-hidden />}
              {it.etiqueta}
            </div>
            <div className={`angosta mt-1 text-[28px] font-bold leading-none tabular-nums ${it.color ?? 'text-gray-900'}`}>{it.valor}</div>
            {it.detalle && <div className="mt-1.5 text-[13px] leading-snug text-gray-600">{it.detalle}</div>}
          </Cont>
        )
      })}
    </div>
  )
}

/** Círculo con las iniciales de una persona */
export function Avatar({ texto, rol, className = '' }: { texto: string; rol?: 'admin' | 'cobrador'; className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-md font-bold ${
        rol === 'admin' ? 'bg-grana-700 text-white' : 'bg-maiz-400 text-maiz-900'
      } ${className || 'size-9 text-sm'}`}
      aria-hidden
    >
      {texto}
    </span>
  )
}

/**
 * Franja de la sección: el título de cada pantalla sobre un color entero que llega de orilla a orilla,
 * cerrada abajo por la orilla tejida. El color lo decide la sección (lib/seccion.ts).
 */
export function Encabezado({ titulo, descripcion, children }: { titulo: ReactNode; descripcion?: ReactNode; children?: ReactNode }) {
  const s = useSeccion()
  return (
    <header
      className="franja banda relative -mt-6 lg:-mt-9 pt-7 lg:pt-10 pb-9"
      data-tono={s.tono}
      style={{ ['--franja' as string]: s.color, ['--orilla-a' as string]: s.orilla, ['--orilla-b' as string]: s.color }}
    >
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex-1 min-w-52">
          <h1 className="angosta text-[34px] sm:text-[40px] font-bold leading-[1.02] tracking-[-0.01em] [text-wrap:balance]">{titulo}</h1>
          {descripcion && <p className="mt-2 text-[15px] leading-snug opacity-85">{descripcion}</p>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
      <div className="orilla absolute bottom-0 -left-[100vmax] -right-[100vmax]" aria-hidden />
    </header>
  )
}
