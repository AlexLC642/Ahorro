import Dexie, { type EntityTable } from 'dexie'
import dexieCloud from 'dexie-cloud-addon'
import { URL_NUBE } from './lib/nube'

/** Fecha en formato 'YYYY-MM-DD' (sin hora, para evitar problemas de zona horaria). */
export type FechaISO = string

/** Identificador de texto, único en todos los aparatos (necesario para sincronizar). */
export type Id = string

/** Ahorrador. El número de libreta es único; su id se deduce de él (así dos aparatos no lo duplican). */
export interface Persona {
  id: Id
  libreta: number
  nombre: string
  telefono?: string
  recomendadoPor?: number // libreta de quien lo recomendó (responsable)
  activo: boolean
  fechaIngreso: FechaISO
  fechaRetiro?: FechaISO
  notas?: string
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

/** Un día de reunión (normalmente viernes). */
export interface Sesion {
  id: Id
  fechaOriginal: FechaISO // el viernes que le tocaba
  fecha: FechaISO // la fecha real (puede moverse por día festivo)
  estado: 'pendiente' | 'cerrada' | 'cancelada'
  nota?: string
}

/** Lo que una persona entregó en una sesión (una fila del listado). */
export interface Asistencia {
  id: Id
  sesionId: Id
  libreta: number
  hora: string // 'HH:MM' de llegada
  ahorro: number
  cajaChica: number
  rifa: number
  tarde: boolean
  nota?: string
  /** Parte de `ahorro` que corresponde a semanas anteriores en que faltó (ya está incluida en `ahorro`) */
  ahorroAtrasado?: number
  /** Sesiones (semanas) que cubre ese ahorro atrasado */
  ahorroAtrasadoDe?: Id[]
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

export type TipoMulta = 'semanal' | 'tarde' | 'no_asistio' | 'no_ahorro' | 'sin_libreta' | 'perdida_libreta' | 'otra'

/** Multa: puede quedar pendiente y pagarse en otra sesión. */
export interface Multa {
  id: Id
  libreta: number
  sesionId: Id // sesión en que se generó
  tipo: TipoMulta
  descripcion: string
  monto: number
  pagada: boolean
  sesionPagoId?: Id
  fechaPago?: FechaISO
  /** Quién cobró la multa y cuándo */
  cobradoPor?: string
  cobradoEn?: string
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

export type Caja = 'chica' | 'grande'

export interface Prestamo {
  id: Id
  libreta: number
  caja: Caja
  fecha: FechaISO
  monto: number
  tasaMensual: number // % mensual, ej. 5 = 5%
  plazoMeses: number
  estado: 'activo' | 'pagado' | 'reestructurado'
  origenId?: Id // si viene de una reestructuración
  nota?: string
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

/** Pago de interés y/o abono a capital. */
export interface PagoPrestamo {
  id: Id
  prestamoId: Id
  libreta: number
  fecha: FechaISO
  sesionId?: Id
  interes: number
  abono: number
  saldoDespues: number
  interesDoble?: boolean
  interesACajaChica?: boolean // regla: en reestructuración el último interés va a caja chica
  nota?: string
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

export interface Ajustes {
  id: 'ajustes'
  nombreGrupo: string
  diaReunion: number // 0=domingo ... 5=viernes
  fechaInicio: FechaISO
  fechaCierre: FechaISO
  horaInicio: string // '14:00'
  horaLimite: string // '15:00' desde el minuto siguiente (15:01) es tarde
  horaCierre: string // '16:00' termina el cobro: ya no se admiten más ahorrantes
  ahorroMin: number
  ahorroMax: number
  cuotaCajaChica: number
  cuotaRifa: number
  multas: Record<Exclude<TipoMulta, 'otra' | 'semanal'>, number>
  tasaChica: number
  tasaGrande: number
  plazoChica: number
  plazoGrande: number
  prestamoMin: number
  prestamoMax: number
  /** Ya no se usa: el acceso ahora es con usuarios (se deja para respaldos viejos) */
  pinAdmin?: string
  /** Dinero que ya había en caja al empezar el ciclo */
  saldoInicial: number
  presidenta?: string
  responsable?: string
  /** Reparto al cierre: los intereses de caja chica se dividen entre los integrantes. */
  reparto: {
    soloConPrestamoChica: boolean // regla 7: "No se le dará interés si no realiza préstamos en caja chica"
    incluirCuotasCaja: boolean // los Q4 semanales de caja chica también se reparten
    incluirMultas: boolean
    incluirRifa: boolean
    /** Los Q2 de llegar tarde y faltar son una ganancia aparte: solo para quienes prestaron de Caja Chica */
    extrasSoloCajaChica: boolean
  }
}

export const AJUSTES_INICIALES: Ajustes = {
  id: 'ajustes',
  nombreGrupo: 'Grupo de Ahorro',
  diaReunion: 5,
  fechaInicio: '2026-12-04',
  fechaCierre: '2027-12-10',
  horaInicio: '14:00',
  horaLimite: '15:00',
  horaCierre: '16:00',
  ahorroMin: 30,
  ahorroMax: 200,
  cuotaCajaChica: 4,
  cuotaRifa: 1,
  multas: {
    tarde: 2,
    no_asistio: 2,
    no_ahorro: 3,
    sin_libreta: 5,
    perdida_libreta: 50,
  },
  tasaChica: 5,
  tasaGrande: 5,
  plazoChica: 3,
  plazoGrande: 3,
  prestamoMin: 1000,
  prestamoMax: 5000,
  saldoInicial: 0,
  // Al cierre se entrega todo: intereses de caja chica + los Q5 semanales (caja chica + rifa) + multas
  reparto: {
    soloConPrestamoChica: false,
    incluirCuotasCaja: true,
    incluirMultas: true,
    incluirRifa: true,
    extrasSoloCajaChica: true,
  },
}

/**
 * Multa semanal: la cuota fija que paga cada quien al llegar (antes "caja chica" Q4 + "rifa" Q1).
 * Se guarda separada (cajaChica y rifa) para no perder los datos viejos, pero en pantalla es una sola.
 */
export function multaSemanal(a: Pick<Ajustes, 'cuotaCajaChica' | 'cuotaRifa'>): number {
  return Math.round((a.cuotaCajaChica + a.cuotaRifa) * 100) / 100
}

export const NOMBRE_MULTA: Record<TipoMulta, string> = {
  semanal: 'Multa semanal',
  tarde: 'Llegó tarde',
  no_asistio: 'No asistió',
  no_ahorro: 'No ahorró',
  sin_libreta: 'No trajo libreta',
  perdida_libreta: 'Reposición / pérdida de libreta',
  otra: 'Otra',
}

/** Dinero que sale de la caja y no es préstamo: gastos, devolución de ahorro a quien se retira, etc. */
export interface Salida {
  id: Id
  fecha: FechaISO
  monto: number
  motivo: string
  libreta?: number // si es para una persona (ej. devolución de ahorro)
  /** Quién lo registró en la app (nombre del usuario) */
  registradoPor?: string
  /** Fecha y hora exacta en que se registró (ISO) */
  registradoEn?: string
}

export type TipoHistorial = 'llegada' | 'correccion' | 'persona' | 'prestamo' | 'pago' | 'multa' | 'reunion' | 'ajustes' | 'datos' | 'borrado' | 'salida' | 'usuario' | 'acceso'

/** Bitácora: cada cambio que se hace queda anotado con fecha y hora. */
export interface Historial {
  id: Id
  momento: string // fecha y hora ISO completa
  fecha: FechaISO
  tipo: TipoHistorial
  descripcion: string
  libreta?: number
  monto?: number
  admin: boolean
  /** Nombre de quien lo hizo (usuario con el que se entró) */
  usuario?: string
}

/** Rol de quien usa la app: el administrador puede todo; el cobrador hace lo del día a día. */
export type Rol = 'admin' | 'cobrador'

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: 'Administrador',
  cobrador: 'Cobrador',
}

/** Persona que usa la app en este aparato (entra con su nombre y su PIN). */
export interface Usuario {
  id: Id
  nombre: string
  rol: Rol
  pinHash: string
  sal: string
  activo: boolean
  creado: string
  ultimoAcceso?: string
}

export const NOMBRE_HISTORIAL: Record<TipoHistorial, string> = {
  llegada: 'Llegada',
  correccion: 'Corrección',
  persona: 'Ahorrador',
  prestamo: 'Préstamo',
  pago: 'Pago de préstamo',
  multa: 'Multa',
  reunion: 'Reunión',
  ajustes: 'Ajustes',
  datos: 'Datos',
  borrado: 'Borrado',
  salida: 'Salida de dinero',
  usuario: 'Usuario',
  acceso: 'Acceso',
}

class AhorroDB extends Dexie {
  historial!: EntityTable<Historial, 'id'>
  salidas!: EntityTable<Salida, 'id'>
  personas!: EntityTable<Persona, 'id'>
  sesiones!: EntityTable<Sesion, 'id'>
  asistencias!: EntityTable<Asistencia, 'id'>
  multas!: EntityTable<Multa, 'id'>
  prestamos!: EntityTable<Prestamo, 'id'>
  pagos!: EntityTable<PagoPrestamo, 'id'>
  ajustes!: EntityTable<Ajustes, 'id'>
  usuarios!: EntityTable<Usuario, 'id'>

  constructor() {
    super('grupo-ahorro-nube', { addons: [dexieCloud] })
    // Ids de texto y sin índices únicos (lo pide la sincronización). Los campos verdadero/falso no se indexan.
    this.version(1).stores({
      personas: 'id, libreta, nombre',
      sesiones: 'id, fechaOriginal, fecha, estado',
      asistencias: 'id, sesionId, libreta, [sesionId+libreta]',
      multas: 'id, libreta, sesionId, sesionPagoId, tipo',
      prestamos: 'id, libreta, estado, caja',
      pagos: 'id, prestamoId, libreta, sesionId, fecha',
      ajustes: 'id',
      historial: 'id, momento, fecha, tipo, libreta',
      salidas: 'id, fecha, libreta',
      usuarios: 'id, nombre',
    })
    // Una sola cuenta de nube por grupo. Con `requireAuth` la base no se abre hasta iniciar sesión (pantalla propia, en español).
    // `nameSuffix: false` deja el mismo nombre de base en el aparato (grupo-ahorro-nube).
    this.cloud.configure({ databaseUrl: URL_NUBE, requireAuth: true, customLoginGui: true, nameSuffix: false })
  }
}

export const db = new AhorroDB()

/** Id de un ahorrador: se deduce de su número de libreta. */
export const idPersona = (libreta: number): Id => 'per' + libreta

/** Id de una reunión: se deduce de su fecha original, así todos los aparatos generan la misma. */
export const idSesion = (fechaOriginal: FechaISO): Id => 'ses' + fechaOriginal

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz'

/** Id nuevo, único y ordenable por tiempo (`ms` solo se cambia al migrar datos viejos, para conservar su orden): prefijo de 3 letras + hora (base 36, 9 caracteres) + 10 caracteres al azar. */
export function nuevoId(prefijo: string, ms: number = Date.now()): Id {
  const hora = ms.toString(36).padStart(9, '0')
  const azar = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => BASE36[b % 36]).join('')
  return prefijo + hora + azar
}

// Todo lo que se crea sin id recibe uno nuevo (así los `add({...})` no tienen que pasarlo).
// En Dexie hay que devolver la llave desde el gancho; Dexie la copia al objeto.
const PREFIJOS: [Dexie.Table<{ id?: Id }, Id>, string][] = [
  [db.asistencias, 'asi'],
  [db.multas, 'mul'],
  [db.prestamos, 'pre'],
  [db.pagos, 'pag'],
  [db.salidas, 'sal'],
  [db.historial, 'his'],
  [db.usuarios, 'usu'],
] as unknown as [Dexie.Table<{ id?: Id }, Id>, string][]
for (const [tabla, prefijo] of PREFIJOS) {
  tabla.hook('creating', (llave, obj) => {
    if (llave != null) return
    const id = nuevoId(prefijo)
    obj.id = id
    return id
  })
}
db.personas.hook('creating', (llave, obj) => {
  if (llave != null) return
  const id = idPersona(obj.libreta)
  obj.id = id
  return id
})
db.sesiones.hook('creating', (llave, obj) => {
  if (llave != null) return
  const id = idSesion(obj.fechaOriginal)
  obj.id = id
  return id
})

/*
 * Constancia automática: todo lo que se crea queda con el nombre de quien lo registró
 * (préstamos, pagos, llegadas, multas, salidas de dinero e inscripciones).
 * Al cargar un respaldo se apaga, para no poner otro nombre en registros viejos.
 */
let sellar = true
export async function sinSello<T>(tarea: () => Promise<T>): Promise<T> {
  sellar = false
  try {
    return await tarea()
  } finally {
    sellar = true
  }
}
for (const t of [db.personas, db.asistencias, db.multas, db.prestamos, db.pagos, db.salidas] as Dexie.Table<{ registradoPor?: string; registradoEn?: string }, unknown>[]) {
  t.hook('creating', (_llave, obj) => {
    if (!sellar) return
    if (!obj.registradoEn) obj.registradoEn = new Date().toISOString()
    if (obj.registradoPor) return
    const quien = usuarioEnSesion()
    if (quien) obj.registradoPor = quien.nombre
  })
}

/** Datos de quién cobra ahora (para multas pagadas después) */
export function selloCobro(): { cobradoPor?: string; cobradoEn: string } {
  return { cobradoPor: usuarioEnSesion()?.nombre, cobradoEn: new Date().toISOString() }
}

/** Clave donde se guarda quién entró (dura mientras la app esté abierta). */
export const CLAVE_SESION = 'usuario-actual'

/** Quién está usando la app ahora (lo guarda la pantalla de acceso). */
export function usuarioEnSesion(): { id: Id; nombre: string; rol: Rol } | null {
  try {
    const v = sessionStorage.getItem(CLAVE_SESION)
    return v ? JSON.parse(v) : null
  } catch {
    return null
  }
}

/** Anota un cambio en el historial. Nunca hace fallar la operación principal. */
export async function anotar(tipo: TipoHistorial, descripcion: string, extra: { libreta?: number; monto?: number } = {}) {
  try {
    const ahora = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    const quien = usuarioEnSesion()
    await db.historial.add({
      momento: ahora.toISOString(),
      fecha: `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`,
      tipo,
      descripcion,
      admin: quien?.rol === 'admin',
      usuario: quien?.nombre,
      ...extra,
    })
  } catch {
    /* el historial nunca debe impedir guardar */
  }
}

export async function obtenerAjustes(): Promise<Ajustes> {
  const a = await db.ajustes.get('ajustes')
  if (!a) return AJUSTES_INICIALES
  return completarAjustes(a)
}

/** Rellena con valores por defecto lo que falte (por si se agregan ajustes nuevos). */
export function completarAjustes(a: Partial<Ajustes>): Ajustes {
  return {
    ...AJUSTES_INICIALES,
    ...a,
    multas: { ...AJUSTES_INICIALES.multas, ...a.multas },
    reparto: { ...AJUSTES_INICIALES.reparto, ...a.reparto },
  }
}

/** Pide al navegador que no borre los datos aunque falte espacio. */
export async function pedirAlmacenamientoPersistente() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    /* no disponible */
  }
}
