import type { Ajustes } from '../db'
import { q } from './formato'

/**
 * Generador de PDFs con el mismo diseño para todos los reportes:
 * encabezado con el nombre del grupo, recuadros de resumen, tablas con totales,
 * numeración de páginas y espacio para firmas.
 */

export interface Columna {
  t: string // título
  tipo?: 'q' | 'n' | 'texto' // q = quetzales, n = número
  ancho?: number // mm
}
export type Celda = string | number | null | undefined

export interface Tabla {
  titulo?: string
  columnas: Columna[]
  filas: Celda[][]
  pie?: Celda[]
  nota?: string
  vacio?: string // texto si no hay filas
}

export interface DocumentoPDF {
  archivo: string
  titulo: string
  subtitulo?: string
  horizontal?: boolean
  resumen?: { etiqueta: string; valor: string; destacado?: boolean }[]
  bloques: Tabla[]
  notas?: string[]
  firmas?: boolean
}

const VERDE: [number, number, number] = [4, 120, 87]
const VERDE_OSCURO: [number, number, number] = [6, 78, 59]
const VERDE_CLARO: [number, number, number] = [236, 253, 245]
const GRIS: [number, number, number] = [100, 110, 106]

/** Las fuentes estándar del PDF no traen flechas, emojis ni algunos símbolos: se reemplazan. */
function limpio(s: string): string {
  return s
    .replace(/→/g, '->')
    .replace(/−/g, '-')
    .replace(/[✓✔]/g, 'Sí')
    .replace(/[✗✕]/g, 'No')
    .replace(/[⏰]/g, 'Tarde')
    .replace(/\p{Extended_Pictographic}|️/gu, '')
    .trim()
}

function formatear(c: Celda, col: Columna, enPie: boolean): string {
  if (c == null || c === '') return ''
  if (typeof c === 'number') {
    if (col.tipo === 'q') return c === 0 && !enPie ? '' : q(c)
    return String(c)
  }
  return limpio(c)
}

export async function descargarPDF(d: DocumentoPDF, ajustes: Ajustes) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ orientation: d.horizontal ? 'landscape' : 'portrait', unit: 'mm', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 12
  const ARRIBA = 31
  const generado = new Date().toLocaleString('es-GT', { dateStyle: 'short', timeStyle: 'short' })

  const encabezado = () => {
    doc.setFillColor(...VERDE)
    doc.rect(0, 0, W, 3.5, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(...VERDE_OSCURO)
    doc.text(limpio(ajustes.nombreGrupo), M, 12)
    doc.setFontSize(11.5)
    doc.setTextColor(25, 35, 30)
    doc.text(limpio(d.titulo), M, 18.5)
    if (d.subtitulo) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(...GRIS)
      doc.text(limpio(d.subtitulo), M, 23.5)
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...GRIS)
    doc.text(`Generado: ${generado}`, W - M, 12, { align: 'right' })
    doc.setDrawColor(200, 210, 205)
    doc.setLineWidth(0.3)
    doc.line(M, 26.5, W - M, 26.5)
  }

  encabezado()
  let y = ARRIBA

  // Recuadros de resumen
  if (d.resumen?.length) {
    const cols = d.horizontal ? 5 : 4
    const gap = 3
    const bw = (W - 2 * M - gap * (cols - 1)) / cols
    const bh = 13
    d.resumen.forEach((r, i) => {
      const fila = Math.floor(i / cols)
      const x = M + (i % cols) * (bw + gap)
      const by = y + fila * (bh + gap)
      doc.setFillColor(...(r.destacado ? VERDE_CLARO : ([246, 248, 247] as [number, number, number])))
      doc.setDrawColor(...(r.destacado ? ([167, 243, 208] as [number, number, number]) : ([228, 232, 230] as [number, number, number])))
      doc.roundedRect(x, by, bw, bh, 1.5, 1.5, 'FD')
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...GRIS)
      doc.text(limpio(r.etiqueta), x + 2.5, by + 4.6)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      doc.setTextColor(...(r.destacado ? VERDE_OSCURO : ([25, 35, 30] as [number, number, number])))
      doc.text(limpio(r.valor), x + 2.5, by + 10.3)
    })
    y += Math.ceil(d.resumen.length / cols) * (bh + gap) + 3
  }

  for (const b of d.bloques) {
    if (y > H - 30) {
      doc.addPage()
      encabezado()
      y = ARRIBA
    }
    if (b.titulo) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.5)
      doc.setTextColor(...VERDE_OSCURO)
      doc.text(limpio(b.titulo), M, y + 3)
      y += 5.5
    }
    const vacio = b.filas.length === 0
    autoTable(doc, {
      startY: y,
      head: [b.columnas.map((c) => limpio(c.t))],
      body: vacio ? [[{ content: b.vacio ?? 'Sin datos', colSpan: b.columnas.length, styles: { halign: 'center', textColor: 150 } }]] : b.filas.map((f) => f.map((c, i) => formatear(c, b.columnas[i], false))),
      foot: b.pie && !vacio ? [b.pie.map((c, i) => formatear(c, b.columnas[i], true))] : undefined,
      showFoot: 'lastPage',
      showHead: 'everyPage',
      theme: 'grid',
      margin: { left: M, right: M, top: ARRIBA, bottom: 16 },
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.5, lineColor: [215, 222, 218], lineWidth: 0.1, textColor: [30, 38, 34], overflow: 'linebreak' },
      headStyles: { fillColor: VERDE, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
      footStyles: { fillColor: VERDE_CLARO, textColor: VERDE_OSCURO, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 249] },
      columnStyles: Object.fromEntries(
        b.columnas.map((c, i) => [i, { ...(c.tipo === 'q' || c.tipo === 'n' ? { halign: 'right' as const } : {}), ...(c.ancho ? { cellWidth: c.ancho } : {}) }]),
      ),
      didParseCell: (h) => {
        const c = b.columnas[h.column.index]
        if (c && (c.tipo === 'q' || c.tipo === 'n') && !vacio) h.cell.styles.halign = 'right'
      },
      didDrawPage: () => encabezado(),
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
    if (b.nota) {
      doc.setFont('helvetica', 'italic')
      doc.setFontSize(7.5)
      doc.setTextColor(...GRIS)
      const lineas = doc.splitTextToSize(limpio(b.nota), W - 2 * M)
      doc.text(lineas, M, y + 1)
      y += lineas.length * 3.5 + 1
    }
    y += 4
  }

  if (d.notas?.length) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...GRIS)
    for (const n of d.notas) {
      const lineas = doc.splitTextToSize(limpio(n), W - 2 * M)
      if (y + lineas.length * 3.8 > H - 16) {
        doc.addPage()
        encabezado()
        y = ARRIBA
      }
      doc.text(lineas, M, y)
      y += lineas.length * 3.8 + 1
    }
  }

  if (d.firmas) {
    if (y + 28 > H - 16) {
      doc.addPage()
      encabezado()
      y = ARRIBA
    }
    const yl = y + 20
    const ancho = 62
    const pos = [W / 2 - ancho - 12, W / 2 + 12]
    const nombres = [
      ['Presidenta', ajustes.presidenta],
      ['Responsable', ajustes.responsable],
    ]
    doc.setDrawColor(60)
    doc.setLineWidth(0.3)
    pos.forEach((x, i) => {
      doc.line(x, yl, x + ancho, yl)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(30)
      doc.text(nombres[i][0]!, x + ancho / 2, yl + 4.5, { align: 'center' })
      if (nombres[i][1]) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.text(limpio(nombres[i][1]!), x + ancho / 2, yl + 8.5, { align: 'center' })
      }
    })
  }

  // Pie de página con numeración
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...GRIS)
    doc.text(limpio(`${ajustes.nombreGrupo} · ${d.titulo}`), M, H - 7)
    doc.text(`Página ${i} de ${total}`, W - M, H - 7, { align: 'right' })
  }

  doc.save(d.archivo)
}
