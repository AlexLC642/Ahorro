import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Download,
  Fingerprint,
  HandCoins,
  Lock,
  LockOpen,
  Settings,
  Share,
  Users,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useAdmin, useAjustes } from './lib/contexto'
import { useEnLinea } from './lib/hooks'
import { generarCalendario } from './lib/sesiones'
import { llaveGuardada } from './lib/biometria'
import { useInstalar } from './lib/instalar'
import { Boton, BotonIcono, EntradaDigitos, Modal } from './components/ui'
import Asistencia from './pages/Asistencia'
import Ahorradores from './pages/Ahorradores'
import Libreta from './pages/Libreta'
import Prestamos from './pages/Prestamos'
import Calendario from './pages/Calendario'
import Reportes from './pages/Reportes'
import Ajustes from './pages/Ajustes'

const MENU: { a: string; t: string; corto?: string; i: LucideIcon; admin: boolean }[] = [
  { a: '/', t: 'Hoy', i: CheckCircle2, admin: false },
  { a: '/ahorradores', t: 'Ahorradores', corto: 'Personas', i: Users, admin: false },
  { a: '/prestamos', t: 'Préstamos', i: HandCoins, admin: false },
  { a: '/calendario', t: 'Calendario', i: CalendarDays, admin: true },
  { a: '/reportes', t: 'Reportes', i: BarChart3, admin: true },
  { a: '/ajustes', t: 'Ajustes', i: Settings, admin: true },
]

function Marca({ nombre, modo }: { nombre: string; modo: string }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <img src="/icon.svg" alt="" className="size-9 rounded-[10px]" />
      <div className="min-w-0">
        <div className="font-semibold text-[15px] leading-tight text-gray-900 truncate">{nombre}</div>
        <div className="text-xs text-gray-500">{modo}</div>
      </div>
    </div>
  )
}

export default function App() {
  const ajustes = useAjustes()
  const { esAdmin, salirAdmin } = useAdmin()
  const enLinea = useEnLinea()
  const [pidePin, setPidePin] = useState(false)

  useEffect(() => {
    generarCalendario()
  }, [])

  const menu = MENU.filter((m) => !m.admin || esAdmin)
  const modo = esAdmin ? 'Administrador' : 'Modo cobro'
  const alternarAdmin = () => (esAdmin ? salirAdmin() : setPidePin(true))

  return (
    <div className="min-h-dvh">
      {/* ---------- Menú lateral (computadora) ---------- */}
      <aside className="no-imprimir hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col border-r border-gray-200/80 bg-white px-3 py-5">
        <div className="px-2 mb-8">
          <Marca nombre={ajustes.nombreGrupo} modo={modo} />
        </div>
        <nav className="flex-1 space-y-0.5">
          {menu.map((m) => (
            <NavLink
              key={m.a}
              to={m.a}
              end={m.a === '/'}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-gray-100 text-gray-900' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <m.i className={`size-[18px] ${isActive ? 'text-emerald-700' : 'text-gray-400 group-hover:text-gray-600'}`} />
                  {m.t}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 px-1">
          {!enLinea && (
            <div className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
              <WifiOff className="size-3.5" /> Sin internet · todo se guarda igual
            </div>
          )}
          <button
            onClick={alternarAdmin}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-gray-900 cursor-pointer"
          >
            {esAdmin ? <LockOpen className="size-[18px] text-emerald-700" /> : <Lock className="size-[18px] text-gray-400" />}
            {esAdmin ? 'Salir de administrador' : 'Entrar como administrador'}
          </button>
        </div>
      </aside>

      <div className="lg:pl-64 flex min-h-dvh flex-col">
        {/* ---------- Encabezado (celular / tablet) ---------- */}
        <header className="no-imprimir lg:hidden sticky top-0 z-40 border-b border-gray-200/80 bg-white/90 backdrop-blur pt-[env(safe-area-inset-top)]">
          <div className="flex h-14 items-center gap-3 px-4">
            <div className="flex-1 min-w-0">
              <Marca nombre={ajustes.nombreGrupo} modo={modo} />
            </div>
            {!enLinea && <WifiOff className="size-4 text-gray-400" aria-label="Sin internet" />}
            <BotonIcono icono={esAdmin ? LockOpen : Lock} etiqueta={esAdmin ? 'Salir de administrador' : 'Entrar como administrador'} onClick={alternarAdmin} className={esAdmin ? '!text-emerald-700' : ''} />
          </div>
        </header>

        <AvisoInstalar />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8 pb-[calc(var(--nav-h)+1.5rem)]">
          <Routes>
            <Route path="/" element={<Asistencia />} />
            <Route path="/ahorradores" element={<Ahorradores />} />
            <Route path="/libreta/:libreta" element={<Libreta />} />
            <Route path="/prestamos" element={<Prestamos />} />
            {esAdmin && <Route path="/calendario" element={<Calendario />} />}
            {esAdmin && <Route path="/reportes" element={<Reportes />} />}
            {esAdmin && <Route path="/ajustes" element={<Ajustes />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      {/* ---------- Pestañas abajo (celular / tablet), como en las apps nativas ---------- */}
      <nav className="no-imprimir lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-gray-200/80 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {menu.map((m) => (
            <NavLink
              key={m.a}
              to={m.a}
              end={m.a === '/'}
              className={({ isActive }) =>
                `flex-1 min-w-0 flex flex-col items-center justify-center gap-1 h-16 text-[11px] font-medium select-none transition-colors ${
                  isActive ? 'text-emerald-700' : 'text-gray-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <m.i className="size-[22px]" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="truncate max-w-full px-0.5">{m.corto ?? m.t}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <PedirPin abierto={pidePin} onCerrar={() => setPidePin(false)} />
    </div>
  )
}

/** Franja que invita a instalar la app (solo si todavía no está instalada). */
function AvisoInstalar() {
  const { instalada, puedeInstalar, esIOS, instalar } = useInstalar()
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem('ocultar-instalar') === '1'
    } catch {
      return false
    }
  })
  const [pasosIOS, setPasosIOS] = useState(false)

  if (instalada || oculto || !(puedeInstalar || esIOS)) return null

  const ocultar = () => {
    setOculto(true)
    try {
      localStorage.setItem('ocultar-instalar', '1')
    } catch {
      /* ignorar */
    }
  }

  return (
    <div className="no-imprimir border-b border-gray-200/80 bg-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex items-center gap-3 text-sm">
        <Download className="size-4 text-emerald-700 shrink-0" />
        <span className="flex-1 text-gray-700">
          Instale la app<span className="hidden sm:inline"> para usarla sin internet, como cualquier otra app</span>.
        </span>
        <Boton className="!h-8 !px-3" onClick={() => (puedeInstalar ? instalar() : setPasosIOS(true))}>
          Instalar
        </Boton>
        <BotonIcono icono={X} etiqueta="Ocultar" onClick={ocultar} className="!size-8" />
      </div>
      <Modal abierto={pasosIOS} onCerrar={() => setPasosIOS(false)} titulo="Instalar en iPhone">
        <ol className="space-y-4 text-[15px] text-gray-700">
          {[
            <>
              Abra esta página en <b>Safari</b>.
            </>,
            <>
              Toque <b>Compartir</b> <Share className="inline size-4 -mt-1 text-sky-600" /> (abajo en la pantalla).
            </>,
            <>
              Toque <b>“Agregar a inicio”</b> y luego <b>“Agregar”</b>.
            </>,
            <>
              Ábrala siempre desde el ícono <b>Ahorro</b> de su pantalla de inicio.
            </>,
          ].map((paso, i) => (
            <li key={i} className="flex gap-3">
              <span className="shrink-0 size-6 rounded-full bg-gray-900 text-white text-xs font-semibold grid place-items-center">{i + 1}</span>
              <span>{paso}</span>
            </li>
          ))}
        </ol>
      </Modal>
    </div>
  )
}

function PedirPin({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const { entrarAdmin, entrarConBiometria } = useAdmin()
  const ajustes = useAjustes()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const conHuella = abierto && !!llaveGuardada()

  const cerrar = () => {
    setPin('')
    setError(null)
    onCerrar()
  }

  return (
    <Modal abierto={abierto} onCerrar={cerrar} titulo="Administrador" ancho="max-w-sm">
      <div className="space-y-4">
        {conHuella && (
          <>
            <Boton
              grande
              icono={Fingerprint}
              className="w-full"
              onClick={async () => {
                if (await entrarConBiometria()) cerrar()
                else setError('No se pudo verificar. Intente de nuevo o use el PIN.')
              }}
            >
              Usar huella o rostro
            </Boton>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span className="h-px flex-1 bg-gray-200" />o con PIN<span className="h-px flex-1 bg-gray-200" />
            </div>
          </>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (entrarAdmin(pin)) cerrar()
            else setError('PIN incorrecto')
          }}
          className="space-y-4"
        >
          <EntradaDigitos
            autoFocus={!conHuella}
            type="password"
            max={8}
            placeholder="PIN"
            valor={pin}
            onCambio={(v) => {
              setPin(v)
              setError(null)
            }}
            className="!h-14 text-center text-2xl tracking-[0.5em]"
          />
          {error && <p className="text-sm text-red-600 text-center">{error}</p>}
          {ajustes.pinAdmin === '1234' && <p className="text-xs text-gray-500 text-center">El PIN inicial es 1234. Cámbielo en Ajustes.</p>}
          <Boton type="submit" className="w-full" grande variante={conHuella ? 'secundario' : 'primario'}>
            Entrar
          </Boton>
        </form>
      </div>
    </Modal>
  )
}
