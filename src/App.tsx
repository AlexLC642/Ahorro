import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useOcupado } from './lib/carga'
import { BarChart3, CalendarDays, ChevronsUpDown, Download, HandCoins, Landmark, LayoutGrid, ScanLine, Settings, Share, Users, X, type LucideIcon } from 'lucide-react'
import { NOMBRE_ROL, type Usuario } from './db'
import { useAjustes, useSesion } from './lib/contexto'
import { generarCalendario } from './lib/sesiones'
import { migrarBaseVieja } from './lib/migracion'
import { reconciliar } from './lib/reconciliar'
import { fijarReuniones } from './lib/prestamos'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { iniciales } from './lib/acceso'
import { useInstalar } from './lib/instalar'
import { seccionDe } from './lib/seccion'
import { Avatar, BarraCarga, Boton, BotonIcono, EsqueletoPagina, Modal } from './components/ui'
import Cuenta from './components/Cuenta'
import OfrecerHuella from './components/OfrecerHuella'
import IndicadorNube, { PreguntasNube } from './components/IndicadorNube'
import Acceso from './pages/Acceso'
import Inicio from './pages/Inicio'
import Asistencia from './pages/Asistencia'
import Ahorradores from './pages/Ahorradores'
import Libreta from './pages/Libreta'
import Prestamos, { IrACaja } from './pages/Prestamos'
import Reportes from './pages/Reportes'
import Ajustes from './pages/Ajustes'
import Calendario from './pages/Calendario'

/**
 * Menú. En la computadora cada caja es su propia sección; en el celular las dos cajas
 * comparten la pestaña "Préstamos" (adentro se cambia de caja). Ajustes es solo del administrador.
 */
const MENU: { a: string; t: string; corto?: string; i: LucideIcon; admin: boolean; grupo: string; donde: 'ambos' | 'escritorio' | 'movil' }[] = [
  { a: '/', t: 'Inicio', i: LayoutGrid, admin: false, grupo: 'General', donde: 'ambos' },
  { a: '/cobro', t: 'Cobro del día', corto: 'Cobro', i: ScanLine, admin: false, grupo: 'General', donde: 'ambos' },
  { a: '/ahorradores', t: 'Ahorradores', corto: 'Personas', i: Users, admin: false, grupo: 'General', donde: 'ambos' },
  { a: '/prestamos/chica', t: 'Caja Chica', i: HandCoins, admin: false, grupo: 'Préstamos', donde: 'escritorio' },
  { a: '/prestamos/grande', t: 'Caja Grande', i: Landmark, admin: false, grupo: 'Préstamos', donde: 'escritorio' },
  { a: '/prestamos', t: 'Préstamos', i: HandCoins, admin: false, grupo: 'Préstamos', donde: 'movil' },
  { a: '/reportes', t: 'Reportes', i: BarChart3, admin: false, grupo: 'Consultas', donde: 'ambos' },
  { a: '/calendario', t: 'Calendario', i: CalendarDays, admin: false, grupo: 'Consultas', donde: 'escritorio' },
  { a: '/ajustes', t: 'Ajustes y usuarios', corto: 'Ajustes', i: Settings, admin: true, grupo: 'Administración', donde: 'escritorio' },
]

/** Resumen corto de un texto (para detectar cambios en el calendario) */
function hashCorto(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

function Marca({ nombre }: { nombre: string }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <img src="/icon.svg" alt="" className="size-8 rounded-md" />
      <div className="angosta min-w-0 font-bold text-[19px] leading-tight text-white line-clamp-2 [text-wrap:balance]">{nombre}</div>
    </div>
  )
}

export default function App() {
  const { usuario } = useSesion()
  // Ya con la primera sincronización hecha (la puerta de la nube), los datos de la versión anterior se pasan
  // al formato nuevo si hace falta: así no se ofrece "crear administrador" mientras eso ocurre
  const [datos, setDatos] = useState<'preparando' | 'listo' | 'error'>('preparando')
  const [intento, setIntento] = useState(0)
  const [lento, setLento] = useState(false)
  useEffect(() => {
    let vivo = true
    const t = window.setTimeout(() => setLento(true), 400)
    migrarBaseVieja().then(
      () => vivo && setDatos('listo'),
      (e) => {
        console.error(e)
        if (vivo) setDatos('error')
      },
    )
    return () => {
      vivo = false
      window.clearTimeout(t)
    }
  }, [intento])
  if (datos !== 'listo')
    return (
      <div className="grid min-h-dvh place-items-center bg-anil-900 px-6 text-center text-white">
        {datos === 'error' ? (
          <div className="max-w-sm space-y-4">
            <p className="text-[15px] text-anil-100">No se pudieron pasar los datos al formato nuevo. Sus datos anteriores siguen guardados en este aparato.</p>
            <Boton
              onClick={() => {
                setDatos('preparando')
                setIntento((i) => i + 1)
              }}
            >
              Intentar de nuevo
            </Boton>
          </div>
        ) : (
          lento && <p className="text-[15px] text-anil-100">Preparando datos…</p>
        )}
      </div>
    )
  // Mientras se averigua si hay alguien adentro, pantalla en blanco (es un instante)
  if (usuario === undefined) return <div className="min-h-dvh bg-anil-900" />
  if (usuario === null) return <Acceso />
  return <Aplicacion usuario={usuario} />
}

function Aplicacion({ usuario }: { usuario: Usuario }) {
  const ajustes = useAjustes()
  const { esAdmin } = useSesion()
  const ubicacion = useLocation()
  const [cuenta, setCuenta] = useState(false)

  useEffect(() => {
    generarCalendario()
  }, [])

  // Corrección automática: al entrar y cada vez que cambian llegadas o multas (con un pequeño retraso, para que
  // termine de guardarse lo que se esté haciendo). Quita multas de falta que ya no corresponden o que están repetidas.
  const huella = useLiveQuery(async () => {
    const multas = await db.multas.toArray()
    return `${await db.asistencias.count()}|${multas.length}|${multas.filter((m) => m.pagada).length}`
  })
  useEffect(() => {
    if (huella === undefined) return
    const t = window.setTimeout(() => {
      reconciliar().catch((e) => console.error('No se pudo reconciliar', e))
    }, 1500)
    return () => window.clearTimeout(t)
  }, [huella])

  // Las fechas de reunión definen en qué viernes toca pagar cada préstamo
  const reuniones = useLiveQuery(() => db.sesiones.toArray())
  if (reuniones) fijarReuniones(reuniones.filter((s) => s.estado !== 'cancelada').map((s) => s.fecha))
  // Clave que cambia cuando cambia el calendario: obliga a recalcular las fechas de pago en las pantallas
  const claveCalendario = reuniones ? reuniones.map((s) => (s.estado === 'cancelada' ? 'x' : s.fecha)).join() : ''

  const menu = MENU.filter((m) => (!m.admin || esAdmin) && m.donde !== 'movil')
  // Abajo en el celular caben 5: Ajustes queda en "Mi cuenta"
  const pestanas = MENU.filter((m) => m.donde !== 'escritorio')

  return (
    <div className="min-h-dvh">
      {/* ---------- Menú lateral (computadora) ---------- */}
      <aside className="no-imprimir hidden lg:flex fixed inset-y-0 left-0 z-40 w-64 flex-col bg-anil-900 px-3 py-5 text-white">
        <div className="px-3 mb-7">
          <Marca nombre={ajustes.nombreGrupo} />
        </div>
        <nav className="flex-1 space-y-0.5">
          {menu.map((m, i) => (
            <div key={m.a}>
              {m.grupo !== menu[i - 1]?.grupo && <div className={`px-3 pb-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-anil-300 ${i ? 'pt-6' : ''}`}>{m.grupo}</div>}
              <NavLink
                to={m.a}
                end={m.a === '/'}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] font-medium transition-colors ${
                    isActive ? 'bg-white/10 text-white' : 'text-anil-100 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <m.i className={`size-[18px] ${isActive ? 'text-white' : 'text-anil-300 group-hover:text-anil-100'}`} strokeWidth={isActive ? 2.2 : 1.9} />
                    <span className="flex-1">{m.t}</span>
                    {/* Rombo del color de la sección */}
                    <span
                      className={`size-2.5 rotate-45 rounded-[1px] transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`}
                      style={{ background: seccionDe(m.a).marca ?? seccionDe(m.a).color }}
                      aria-hidden
                    />
                  </>
                )}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="space-y-2">
          <IndicadorNube />
          <button
            onClick={() => setCuenta(true)}
            className="flex w-full items-center gap-3 rounded-md bg-white/[0.07] px-2.5 py-2 text-left hover:bg-white/[0.12] cursor-pointer"
          >
            <Avatar texto={iniciales(usuario.nombre)} rol={usuario.rol} className="size-9 text-[13px]" />
            <span className="flex-1 min-w-0">
              <span className="block truncate text-[15px] font-medium text-white">{usuario.nombre}</span>
              <span className="block text-[13px] text-anil-200">{NOMBRE_ROL[usuario.rol]}</span>
            </span>
            <ChevronsUpDown className="size-4 text-anil-300" />
          </button>
        </div>
      </aside>

      <div className="lg:pl-64 flex min-h-dvh flex-col">
        {/* ---------- Encabezado (celular / tablet) ---------- */}
        <header className="no-imprimir lg:hidden sticky top-0 z-40 bg-anil-900 pt-[env(safe-area-inset-top)]">
          <div className="flex h-14 items-center gap-3 px-4">
            <div className="flex-1 min-w-0">
              <Marca nombre={ajustes.nombreGrupo} />
            </div>
            <IndicadorNube compacto />
            <button onClick={() => setCuenta(true)} className="rounded-md cursor-pointer" aria-label={`Mi cuenta: ${usuario.nombre}`}>
              <Avatar texto={iniciales(usuario.nombre)} rol={usuario.rol} className="size-8 text-[13px]" />
            </button>
          </div>
        </header>

        <AvisoInstalar />

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-9 pb-[calc(var(--nav-h)+1.5rem)]">
          {/* Mientras llega el calendario se ve la forma de la página (las fechas de pago dependen de él) */}
          {!reuniones && <EsqueletoPagina />}
          {reuniones && (
            // Cada pantalla entra con una animación corta al cambiar de sección
            <div key={ubicacion.pathname} className="animate-entrada">
              <Routes key={claveCalendario.length + ':' + hashCorto(claveCalendario)}>
                <Route path="/" element={<Inicio />} />
                <Route path="/cobro" element={<Asistencia />} />
                <Route path="/ahorradores" element={<Ahorradores />} />
                <Route path="/libreta/:libreta" element={<Libreta />} />
                <Route path="/prestamos" element={<IrACaja />} />
                <Route path="/prestamos/:caja" element={<Prestamos />} />
                <Route path="/calendario" element={<Calendario />} />
                <Route path="/reportes" element={<Reportes />} />
                {esAdmin && <Route path="/ajustes" element={<Ajustes />} />}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          )}
        </main>
      </div>

      {/* ---------- Pestañas abajo (celular / tablet), como en las apps nativas ---------- */}
      <nav className="no-imprimir lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="flex">
          {pestanas.map((m) => (
            <NavLink
              key={m.a}
              to={m.a}
              end={m.a === '/'}
              className={({ isActive }) =>
                `relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 h-16 text-[12px] font-semibold select-none transition-colors ${
                  isActive ? 'text-gray-900' : 'text-gray-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {/* Hilo de color arriba de la pestaña activa */}
                  <span
                    className={`absolute top-0 inset-x-3 h-[3px] transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`}
                    style={{ background: seccionDe(m.a).color }}
                    aria-hidden
                  />
                  <m.i className="size-[22px]" strokeWidth={isActive ? 2.3 : 1.8} />
                  <span className="truncate max-w-full px-0.5">{m.corto ?? m.t}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <BarraGlobal />
      <Cuenta abierto={cuenta} onCerrar={() => setCuenta(false)} usuario={usuario} />
      <OfrecerHuella usuario={usuario} />
      <PreguntasNube />
    </div>
  )
}

/** Barra de carga arriba de todo. Solo aparece si algo tarda más de un instante (no parpadea). */
function BarraGlobal() {
  const ocupado = useOcupado()
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!ocupado) {
      setVisible(false)
      return
    }
    const t = setTimeout(() => setVisible(true), 150)
    return () => clearTimeout(t)
  }, [ocupado])
  if (!visible) return null
  return (
    <div className="no-imprimir animate-fondo pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[60] lg:left-64">
      <BarraCarga />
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
    <div className="no-imprimir bg-maiz-50 border-b border-maiz-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-2.5 flex items-center gap-3 text-[15px]">
        <Download className="size-4 text-maiz-900 shrink-0" />
        <span className="flex-1 text-maiz-900">
          Instale la app<span className="hidden sm:inline"> para usarla sin internet, como cualquier otra app</span>.
        </span>
        <Boton className="!h-10 !px-3" onClick={() => (puedeInstalar ? instalar() : setPasosIOS(true))}>
          Instalar
        </Boton>
        <BotonIcono icono={X} etiqueta="Ocultar" onClick={ocultar} className="!size-10" />
      </div>
      <Modal abierto={pasosIOS} onCerrar={() => setPasosIOS(false)} titulo="Instalar en iPhone">
        <ol className="space-y-4 text-[15px] text-gray-700">
          {[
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
          ].map((paso, i) => (
            <li key={i} className="flex gap-3">
              <span className="shrink-0 size-6 rounded-full bg-gray-900 text-white text-[13px] font-semibold grid place-items-center">{i + 1}</span>
              <span>{paso}</span>
            </li>
          ))}
        </ol>
      </Modal>
    </div>
  )
}
