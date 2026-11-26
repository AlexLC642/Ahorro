import { useState } from 'react'
import { useToast } from '../lib/hooks'
import { Boton, Toast } from './ui'
import { FileSpreadsheet, FileText } from 'lucide-react'

/** Botones "PDF" y "Excel" con aviso mientras se genera el archivo. */
export default function Exportar({ pdf, excel }: { pdf?: () => Promise<void>; excel?: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [toast, mostrar] = useToast()
  const correr = async (cual: string, f: () => Promise<void>) => {
    setOcupado(cual)
    try {
      await f()
      mostrar(`${cual} descargado`)
    } catch (e) {
      mostrar(`No se pudo generar: ${(e as Error).message}`)
    } finally {
      setOcupado(null)
    }
  }
  return (
    <>
      {pdf && (
        <Boton variante="secundario" icono={FileText} disabled={!!ocupado} onClick={() => correr('PDF', pdf)}>
          {ocupado === 'PDF' ? 'Generando…' : 'PDF'}
        </Boton>
      )}
      {excel && (
        <Boton variante="secundario" icono={FileSpreadsheet} disabled={!!ocupado} onClick={() => correr('Excel', excel)}>
          {ocupado === 'Excel' ? 'Generando…' : 'Excel'}
        </Boton>
      )}
      <Toast mensaje={toast} />
    </>
  )
}
