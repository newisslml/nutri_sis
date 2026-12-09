// Citas: nombres de modalidad y tipo, grilla del mes y qué avisar. Sin dependencias, para probarlo con node --test.
import { sumarDias } from './validaciones.ts'

export const MODALIDADES = ['presencial', 'online'] as const
export type Modalidad = (typeof MODALIDADES)[number]
export const NOMBRE_MODALIDAD: Record<Modalidad, string> = { presencial: 'Presencial', online: 'Online' }

export const TIPOS_CITA = ['nutricional', 'antropometrico'] as const
export type TipoCita = (typeof TIPOS_CITA)[number]
export const NOMBRE_TIPO_CITA: Record<TipoCita, string> = { nutricional: 'Consulta nutricional', antropometrico: 'Control antropométrico' }

/** Lo que un aviso necesita de una cita (fecha AAAA-MM-DD y hora HH:MM, locales). */
export type CitaAviso = { id: number; fecha: string; hora: string; paciente: string; modalidad: Modalidad; tipo: TipoCita; objetivo: string }
export type Aviso = { clave: string; titulo: string; cuerpo: string }

/** Semanas de lunes a domingo que cubren el mes (1 a 12), con los días del mes anterior y del siguiente que completan la grilla. */
export function semanasDelMes(anio: number, mes: number): string[][] {
  const lunesAntes = (new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay() + 6) % 7 // días entre el lunes y el día 1
  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const inicio = sumarDias(`${anio}-${String(mes).padStart(2, '0')}-01`, -lunesAntes)
  return Array.from({ length: Math.ceil((lunesAntes + diasMes) / 7) }, (_, s) => Array.from({ length: 7 }, (_, d) => sumarDias(inicio, s * 7 + d)))
}

export const lineaCita = (c: CitaAviso) => `${c.hora} · ${c.paciente} · ${NOMBRE_MODALIDAD[c.modalidad]} · ${NOMBRE_TIPO_CITA[c.tipo]}`
const minutosHasta = (c: CitaAviso, ahora: Date) => (new Date(`${c.fecha}T${c.hora}`).getTime() - ahora.getTime()) / 60_000

/**
 * Avisos por mostrar ahora. Con conResumen (al abrir o desbloquear), uno con las consultas que quedan hoy. Además, uno por cada
 * cita que empieza dentro de los próximos 60 minutos y no está en avisadas: la clave lleva fecha y hora, si se cambian vuelve a avisar.
 */
export function porAvisar(citas: CitaAviso[], ahora: Date, avisadas: ReadonlySet<string>, conResumen: boolean): Aviso[] {
  const hoy = ahora.toLocaleDateString('sv-SE')
  const avisos: Aviso[] = []
  const quedanHoy = citas.filter((c) => c.fecha === hoy && minutosHasta(c, ahora) >= 0)
  if (conResumen && quedanHoy.length) {
    avisos.push({ clave: `resumen-${hoy}`, titulo: `Consultas de hoy (${quedanHoy.length})`, cuerpo: quedanHoy.map(lineaCita).join('\n') })
  }
  for (const c of citas) {
    const clave = `${c.id}-${c.fecha}-${c.hora}`
    const minutos = minutosHasta(c, ahora)
    if (minutos > 0 && minutos <= 60 && !avisadas.has(clave)) {
      avisos.push({ clave, titulo: `En ${Math.ceil(minutos)} min: ${c.paciente}`, cuerpo: lineaCita(c) + (c.objetivo ? `\nObjetivo: ${c.objetivo}` : '') })
    }
  }
  return avisos
}
