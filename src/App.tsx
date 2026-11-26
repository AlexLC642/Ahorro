import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useAdmin, useAjustes } from './lib/contexto'
import { useEnLinea } from './lib/hooks'
import { generarCalendario } from './lib/sesiones'
import { llaveGuardada } from './lib/biometria'
import { useInstalar } from './lib/instalar'
import { Boton, Entrada, Modal } from './components/ui'
import Asistencia from './pages/Asistencia'
import Ahorradores from './pages/Ahorradores'
import Libreta from './pages/Libreta'
import Prestamos from './pages/Prestamos'
import Calendario from './pages/Calendario'
import Reportes from './pages/Reportes'
import Ajustes from './pages/Ajustes'

const MENU = [
  { a: '/', t: 'Hoy', i: '✅', admin: false },
  { a: '/ahorradores', t: 'Ahorradores', i: '👥', admin: false },
  { a: '/prestamos', t: 'Préstamos', i: '💵', admin: false },
  { a: '/calendario', t: 'Calendario', i: '📅', admin: true },
  { a: '/reportes', t: 'Reportes', i: '📊', admin: true },
  { a: '/ajustes', t: 'Ajustes', i: '⚙️', admin: true },
]

export default function App() {
  const ajustes = useAjustes()
  const { esAdmin, salirAdmin } = useAdmin()
  const enLinea = useEnLinea()
  const [pidePin, setPidePin] = useState(false)

  useEffect(() => {
    generarCalendario()
  }, [])

  const menu = MENU.filter((m) => !m.admin || esAdmin)

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="no-imprimir bg-emerald-800 text-white sticky top-0 z-40 shadow pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto px-4 py-3 sm:pb-0 flex items-center gap-3">
          <img src="/icon.svg" alt="" className="size-9 rounded-lg" />
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-lg leading-tight truncate">{ajustes.nombreGrupo}</h1>
            <p className="text-xs text-emerald-100 truncate">
              {esAdmin ? 'Administrador' : 'Modo cobro'} · {enLinea ? 'con internet' : 'sin internet (funciona igual)'}
            </p>
          </div>
          {esAdmin ? (
            <button onClick={salirAdmin} className="rounded-lg bg-emerald-900/60 px-3 py-2 text-sm font-semibold hover:bg-emerald-900 cursor-pointer whitespace-nowrap">
              🔓 Salir
            </button>
          ) : (
            <button onClick={() => setPidePin(true)} className="rounded-lg bg-emerald-900/60 px-3 py-2 text-sm font-semibold hover:bg-emerald-900 cursor-pointer whitespace-nowrap">
              🔒 Admin
            </button>
          )}
        </div>
        {/* Pestañas arriba (computadora / tablet) */}
        <nav className="hidden sm:flex max-w-6xl mx-auto px-2 mt-2 gap-1">
          {menu.map((m) => (
            <NavLink
              key={m.a}
              to={m.a}
              end={m.a === '/'}
              className={({ isActive }) =>
                `whitespace-nowrap px-4 py-2.5 rounded-t-xl text-sm font-semibold transition ${
                  isActive ? 'bg-[#f4f7f5] text-emerald-900' : 'text-emerald-50 hover:bg-emerald-700'
                }`
              }
            >
              <span className="mr-1.5">{m.i}</span>
              {m.t}
            </NavLink>
          ))}
        </nav>
      </header>

      <AvisoInstalar />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-[calc(var(--nav-h)+1.25rem)]">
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

      {/* Barra de pestañas abajo (celular), como en las apps nativas */}
      <nav className="no-imprimir sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t shadow-[0_-2px_10px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {menu.map((m) => (
            <NavLink
              key={m.a}
              to={m.a}
              end={m.a === '/'}
              className={({ isActive }) =>
                `flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] font-semibold select-none ${
                  isActive ? 'text-emerald-800' : 'text-gray-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`text-xl leading-none rounded-full px-3 py-1 transition ${isActive ? 'bg-emerald-100' : ''}`}>{m.i}</span>
                  <span className="truncate max-w-full px-0.5">{m.t}</span>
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
    <div className="no-imprimir bg-amber-50 border-b border-amber-200">
      <div className="max-w-6xl mx-auto px-4 py-2 flex items-center gap-3 text-sm">
        <span className="text-xl">📲</span>
        <span className="flex-1 text-amber-900">Instale la app en este aparato para usarla sin internet, como cualquier otra app.</span>
        <Boton variante="primario" className="!py-1.5" onClick={() => (puedeInstalar ? instalar() : setPasosIOS(true))}>
          Instalar
        </Boton>
        <button onClick={ocultar} className="text-amber-700 px-1 cursor-pointer" aria-label="Ocultar">
          ✕
        </button>
      </div>
      <Modal abierto={pasosIOS} onCerrar={() => setPasosIOS(false)} titulo="Instalar en iPhone">
        <ol className="space-y-4 text-base">
          <li className="flex gap-3">
            <b className="shrink-0 size-7 rounded-full bg-emerald-700 text-white grid place-items-center">1</b>
            <span>
              Abra esta página en <b>Safari</b>.
            </span>
          </li>
          <li className="flex gap-3">
            <b className="shrink-0 size-7 rounded-full bg-emerald-700 text-white grid place-items-center">2</b>
            <span>
              Toque el botón <b>Compartir</b> (el cuadrito con la flecha hacia arriba <span className="inline-block border rounded px-1">⬆︎</span>).
            </span>
          </li>
          <li className="flex gap-3">
            <b className="shrink-0 size-7 rounded-full bg-emerald-700 text-white grid place-items-center">3</b>
            <span>
              Busque y toque <b>“Agregar a inicio”</b> y luego <b>“Agregar”</b>.
            </span>
          </li>
          <li className="flex gap-3">
            <b className="shrink-0 size-7 rounded-full bg-emerald-700 text-white grid place-items-center">4</b>
            <span>
              Ábrala desde el ícono <b>Ahorro</b> en su pantalla de inicio. Así sus datos quedan guardados de forma segura.
            </span>
          </li>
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
    <Modal abierto={abierto} onCerrar={cerrar} titulo="Entrar como administrador" ancho="max-w-sm">
      <div className="space-y-4">
        {conHuella && (
          <>
            <Boton
              grande
              className="w-full"
              onClick={async () => {
                if (await entrarConBiometria()) cerrar()
                else setError('No se pudo verificar. Intente de nuevo o use el PIN.')
              }}
            >
              👆 Usar huella o rostro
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
          <Entrada
            autoFocus={!conHuella}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="PIN"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value)
              setError(null)
            }}
            className="text-center text-2xl tracking-[0.5em]"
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
