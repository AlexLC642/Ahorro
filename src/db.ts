import Dexie, { type EntityTable } from 'dexie'

/** Fecha en formato 'YYYY-MM-DD' (sin hora, para evitar problemas de zona horaria). */
export type FechaISO = string

/** Ahorrador. El número de libreta es su identificador único. */
export interface Persona {
  libreta: number
  nombre: string
  telefono?: string
  recomendadoPor?: number // libreta de quien lo recomendó (responsable)
  activo: boolean
  fechaIngreso: FechaISO
  fechaRetiro?: FechaISO
  notas?: string
}

/** Un día de reunión (normalmente viernes). */
export interface Sesion {
  id?: number
  fechaOriginal: FechaISO // el viernes que le tocaba
  fecha: FechaISO // la fecha real (puede moverse por día festivo)
  estado: 'pendiente' | 'cerrada' | 'cancelada'
  nota?: string
}

/** Lo que una persona entregó en una sesión (una fila del listado). */
export interface Asistencia {
  id?: number
  sesionId: number
  libreta: number
  hora: string // 'HH:MM' de llegada
  ahorro: number
  cajaChica: number
  rifa: number
  tarde: boolean
  nota?: string
}

export type TipoMulta = 'tarde' | 'no_asistio' | 'no_ahorro' | 'sin_libreta' | 'perdida_libreta' | 'otra'

/** Multa: puede quedar pendiente y pagarse en otra sesión. */
export interface Multa {
  id?: number
  libreta: number
  sesionId: number // sesión en que se generó
  tipo: TipoMulta
  descripcion: string
  monto: number
  pagada: boolean
  sesionPagoId?: number
  fechaPago?: FechaISO
}

export type Caja = 'chica' | 'grande'

export interface Prestamo {
  id?: number
  libreta: number
  caja: Caja
  fecha: FechaISO
  monto: number
  tasaMensual: number // % mensual, ej. 5 = 5%
  plazoMeses: number
  estado: 'activo' | 'pagado' | 'reestructurado'
  origenId?: number // si viene de una reestructuración
  nota?: string
}

/** Pago de interés y/o abono a capital. */
export interface PagoPrestamo {
  id?: number
  prestamoId: number
  libreta: number
  fecha: FechaISO
  sesionId?: number
  interes: number
  abono: number
  saldoDespues: number
  interesDoble?: boolean
  interesACajaChica?: boolean // regla: en reestructuración el último interés va a caja chica
  nota?: string
}

export interface Ajustes {
  id: 'ajustes'
  nombreGrupo: string
  diaReunion: number // 0=domingo ... 5=viernes
  fechaInicio: FechaISO
  fechaCierre: FechaISO
  horaInicio: string // '14:00'
  horaLimite: string // '15:00' después de esta hora = tarde
  horaCierre: string // '15:45' después no se aceptan ahorros
  ahorroMin: number
  ahorroMax: number
  cuotaCajaChica: number
  cuotaRifa: number
  multas: Record<Exclude<TipoMulta, 'otra'>, number>
  tasaChica: number
  tasaGrande: number
  plazoChica: number
  plazoGrande: number
  prestamoMin: number
  prestamoMax: number
  pinAdmin: string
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
  horaCierre: '15:45',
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
  pinAdmin: '1234',
  saldoInicial: 0,
  // Al cierre se entrega todo: intereses de caja chica + los Q5 semanales (caja chica + rifa) + multas
  reparto: {
    soloConPrestamoChica: false,
    incluirCuotasCaja: true,
    incluirMultas: true,
    incluirRifa: true,
  },
}

export const NOMBRE_MULTA: Record<TipoMulta, string> = {
  tarde: 'Llegó tarde',
  no_asistio: 'No asistió',
  no_ahorro: 'No ahorró',
  sin_libreta: 'No trajo libreta',
  perdida_libreta: 'Reposición / pérdida de libreta',
  otra: 'Otra',
}

/** Dinero que sale de la caja y no es préstamo: gastos, devolución de ahorro a quien se retira, etc. */
export interface Salida {
  id?: number
  fecha: FechaISO
  monto: number
  motivo: string
  libreta?: number // si es para una persona (ej. devolución de ahorro)
}

export type TipoHistorial = 'llegada' | 'correccion' | 'persona' | 'prestamo' | 'pago' | 'multa' | 'reunion' | 'ajustes' | 'datos' | 'borrado' | 'salida'

/** Bitácora: cada cambio que se hace queda anotado con fecha y hora. */
export interface Historial {
  id?: number
  momento: string // fecha y hora ISO completa
  fecha: FechaISO
  tipo: TipoHistorial
  descripcion: string
  libreta?: number
  monto?: number
  admin: boolean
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
}

class AhorroDB extends Dexie {
  historial!: EntityTable<Historial, 'id'>
  salidas!: EntityTable<Salida, 'id'>
  personas!: EntityTable<Persona, 'libreta'>
  sesiones!: EntityTable<Sesion, 'id'>
  asistencias!: EntityTable<Asistencia, 'id'>
  multas!: EntityTable<Multa, 'id'>
  prestamos!: EntityTable<Prestamo, 'id'>
  pagos!: EntityTable<PagoPrestamo, 'id'>
  ajustes!: EntityTable<Ajustes, 'id'>

  constructor() {
    super('grupo-ahorro')
    this.version(1).stores({
      // Nota: los campos verdadero/falso (activo, pagada) no se indexan; IndexedDB no los acepta como clave.
      personas: 'libreta, nombre',
      sesiones: '++id, &fechaOriginal, fecha, estado',
      asistencias: '++id, sesionId, libreta, &[sesionId+libreta]',
      multas: '++id, libreta, sesionId, sesionPagoId',
      prestamos: '++id, libreta, estado, caja',
      pagos: '++id, prestamoId, libreta, sesionId, fecha',
      ajustes: 'id',
    })
    this.version(2).stores({
      historial: '++id, fecha, tipo, libreta',
    })
    this.version(3).stores({
      salidas: '++id, fecha, libreta',
    })
  }
}

export const db = new AhorroDB()

/** Anota un cambio en el historial. Nunca hace fallar la operación principal. */
export async function anotar(tipo: TipoHistorial, descripcion: string, extra: { libreta?: number; monto?: number } = {}) {
  try {
    const ahora = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    let admin = false
    try {
      admin = sessionStorage.getItem('modo-admin') === '1'
    } catch {
      /* ignorar */
    }
    await db.historial.add({
      momento: ahora.toISOString(),
      fecha: `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`,
      tipo,
      descripcion,
      admin,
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
