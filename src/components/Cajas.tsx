import type { ReactNode } from 'react'
import type { Caja } from '../db'
import { q, redondear } from '../lib/formato'

/*
 * La Caja Grande y la Caja Chica siempre se muestran por separado, con su hilo de color:
 * Caja Grande = maíz oscuro (letra blanca), Caja Chica = maíz claro (letra oscura).
 * Así cada préstamo, interés y abono dice de qué caja es, en pantalla, PDF y Excel.
 */

export const NOMBRE_CAJA: Record<Caja, string> = { grande: 'Caja Grande', chica: 'Caja Chica' }

/** Clases del hilo de cada caja */
export const HILO_CAJA: Record<Caja, { lleno: string; borde: string; punto: string; texto: string }> = {
  grande: { lleno: 'bg-maiz-700 text-white', borde: 'border-maiz-700', punto: 'bg-maiz-700', texto: 'text-maiz-700' },
  chica: { lleno: 'bg-maiz-400 text-maiz-900', borde: 'border-maiz-400', punto: 'bg-maiz-400', texto: 'text-maiz-900' },
}

/** Etiqueta "Caja Grande" / "Caja Chica" con su color. */
export function InsigniaCaja({ caja, corta, className = '' }: { caja: Caja; corta?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-sm px-1.5 py-px text-[12px] font-semibold whitespace-nowrap ${HILO_CAJA[caja].lleno} ${className}`}>
      {corta ? (caja === 'grande' ? 'C. Grande' : 'C. Chica') : NOMBRE_CAJA[caja]}
    </span>
  )
}

/** Rombo pequeño del color de la caja (para encabezados de grupo). */
export function MarcaCaja({ caja }: { caja: Caja }) {
  return <span className={`inline-block size-2 rotate-45 shrink-0 ${HILO_CAJA[caja].punto}`} aria-hidden />
}

export interface CifraCaja {
  etiqueta: string
  valor: number
  /** 'sale' = dinero que salió (préstamos), 'debe' = por cobrar, 'alerta' = atrasado */
  tono?: 'sale' | 'debe' | 'alerta'
  detalle?: ReactNode
}

/**
 * Panel de una caja: el hilo de color arriba, el nombre y sus cifras en un renglón.
 * Se usan dos, lado a lado (Grande y Chica).
 */
export function PanelCaja({ caja, items, pie }: { caja: Caja; items: CifraCaja[]; pie?: ReactNode }) {
  const color = { sale: 'text-grana-700', debe: 'text-maiz-700', alerta: 'text-grana-700' }
  return (
    <section className={`rounded-md border border-gray-200 border-t-4 ${HILO_CAJA[caja].borde} bg-white`} aria-label={NOMBRE_CAJA[caja]}>
      <div className="flex items-center gap-2 px-4 pt-3 sm:px-5">
        <MarcaCaja caja={caja} />
        <h3 className="text-[15px] font-semibold text-gray-900">{NOMBRE_CAJA[caja]}</h3>
      </div>
      <dl className={`grid grid-cols-2 ${items.length >= 4 ? 'sm:grid-cols-4' : items.length === 3 ? 'sm:grid-cols-3' : ''} gap-x-4 gap-y-3 px-4 pb-4 pt-2 sm:px-5`}>
        {items.map((it) => (
          <div key={it.etiqueta} className="min-w-0">
            <dt className="truncate text-[13px] text-gray-600">{it.etiqueta}</dt>
            <dd className={`angosta text-[22px] font-bold leading-tight tabular-nums ${it.valor ? (it.tono ? color[it.tono] : 'text-gray-900') : 'text-gray-500'}`}>{q(it.valor)}</dd>
            {it.detalle && <dd className="text-[12px] leading-snug text-gray-600">{it.detalle}</dd>}
          </div>
        ))}
      </dl>
      {pie && <div className="border-t border-gray-100 px-4 py-2.5 text-[13px] text-gray-600 sm:px-5">{pie}</div>}
    </section>
  )
}

/** Los dos paneles de caja, uno al lado del otro. */
export function PanelesCaja({ grande, chica }: { grande: CifraCaja[]; chica: CifraCaja[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <PanelCaja caja="grande" items={grande} />
      <PanelCaja caja="chica" items={chica} />
    </div>
  )
}

export interface LineaDesglose {
  t: ReactNode
  v: number
  /** se muestra aunque sea cero */
  siempre?: boolean
}
export interface GrupoDesglose {
  /** Sin título: las líneas van sueltas */
  titulo?: ReactNode
  caja?: Caja
  lineas: LineaDesglose[]
}

/**
 * Desglose de dinero por grupos, como un libro: líneas sueltas (Ahorro, Multas) y
 * grupos con subtotal (Caja Grande, Caja Chica). Las líneas en cero se ocultan para no saturar.
 */
export function Desglose({ grupos, signo = '', className = '' }: { grupos: GrupoDesglose[]; signo?: '' | '+ ' | '− '; className?: string }) {
  return (
    <dl className={`space-y-1.5 text-[15px] ${className}`}>
      {grupos.map((g, i) => {
        const lineas = g.lineas.filter((l) => l.v || l.siempre)
        if (!g.titulo) {
          return lineas.map((l, j) => (
            <div key={`${i}-${j}`} className="flex items-baseline justify-between gap-3">
              <dt className="text-gray-600">{l.t}</dt>
              <dd className={`tabular-nums whitespace-nowrap ${l.v ? 'text-gray-900' : 'text-gray-400'}`}>
                {l.v ? signo : ''}
                {q(l.v)}
              </dd>
            </div>
          ))
        }
        const sub = redondear(g.lineas.reduce((s, l) => s + l.v, 0))
        return (
          <div key={i} className="pt-1">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="flex items-center gap-2 font-medium text-gray-900">
                {g.caja && <MarcaCaja caja={g.caja} />}
                {g.titulo}
              </dt>
              <dd className={`tabular-nums whitespace-nowrap font-medium ${sub ? 'text-gray-900' : 'text-gray-400'}`}>
                {sub ? signo : ''}
                {q(sub)}
              </dd>
            </div>
            {sub > 0 && lineas.length > 0 && (
              <div className={`ml-[3px] mt-1 space-y-1 border-l-2 pl-3.5 ${g.caja ? HILO_CAJA[g.caja].borde : 'border-gray-200'}`}>
                {lineas.map((l, j) => (
                  <div key={j} className="flex items-baseline justify-between gap-3 text-[14px]">
                    <dt className="text-gray-600">{l.t}</dt>
                    <dd className="tabular-nums whitespace-nowrap text-gray-700">{q(l.v)}</dd>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </dl>
  )
}
