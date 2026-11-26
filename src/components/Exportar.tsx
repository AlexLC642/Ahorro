import { useState } from 'react'
import { useToast } from '../lib/hooks'
import { Boton, Toast } from './ui'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { conCarga } from '../lib/carga'

/** Botones "PDF" y "Excel" con aviso mientras se genera el archivo. */
export default function Exportar({ pdf, excel }: { pdf?: () => Promise<void>; excel?: () => Promise<void> }) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [toast, mostrar] = useToast()
  const correr = async (cual: string, f: () => Promise<void>) => {
    setOcupado(cual)
    try {
      await conCarga(f)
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
        <Boton variante="secundario" icono={FileText} disabled={!!ocupado && ocupado !== 'PDF'} cargando={ocupado === 'PDF'} onClick={() => correr('PDF', pdf)}>
          {ocupado === 'PDF' ? 'Generando…' : 'PDF'}
        </Boton>
      )}
      {excel && (
        <Boton variante="secundario" icono={FileSpreadsheet} disabled={!!ocupado && ocupado !== 'Excel'} cargando={ocupado === 'Excel'} onClick={() => correr('Excel', excel)}>
          {ocupado === 'Excel' ? 'Generando…' : 'Excel'}
        </Boton>
      )}
      <Toast mensaje={toast} />
    </>
  )
}
