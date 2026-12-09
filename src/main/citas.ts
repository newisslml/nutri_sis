// Calendario: consultas agendadas de los pacientes.
import type { Cita, CitaGuardar, SugerenciaCita } from '../shared/contratos'
import type { DB } from './db'

const SELECT = `SELECT c.id, c.paciente_id AS pacienteId, p.nombres || ' ' || p.apellidos AS paciente, c.fecha, c.hora, c.modalidad, c.tipo,
  c.objetivo, c.notas FROM cita c JOIN paciente p ON p.id = c.paciente_id`

/** Citas entre dos fechas (inclusive), por fecha y hora. */
export function listar(db: DB, desde: string, hasta: string): Cita[] {
  return db.prepare(`${SELECT} WHERE c.fecha BETWEEN ? AND ? ORDER BY c.fecha, c.hora, c.id`).all(desde, hasta) as Cita[]
}

export function dePaciente(db: DB, pacienteId: number): Cita[] {
  return db.prepare(`${SELECT} WHERE c.paciente_id = ? ORDER BY c.fecha, c.hora`).all(pacienteId) as Cita[]
}

function obtener(db: DB, id: number): Cita {
  const fila = db.prepare(`${SELECT} WHERE c.id = ?`).get(id) as Cita | undefined
  if (!fila) throw new Error('Cita no encontrada')
  return fila
}

export function guardar(db: DB, c: CitaGuardar, profesionalId: number): Cita {
  const campos = { pacienteId: c.pacienteId, fecha: c.fecha, hora: c.hora, modalidad: c.modalidad, tipo: c.tipo, objetivo: c.objetivo, notas: c.notas }
  if (c.id === undefined) {
    const { lastInsertRowid } = db
      .prepare(
        `INSERT INTO cita (paciente_id, profesional_id, fecha, hora, modalidad, tipo, objetivo, notas)
         VALUES (@pacienteId, @profesionalId, @fecha, @hora, @modalidad, @tipo, @objetivo, @notas)`
      )
      .run({ ...campos, profesionalId })
    return obtener(db, Number(lastInsertRowid))
  }
  const { changes } = db
    .prepare(
      `UPDATE cita SET paciente_id = @pacienteId, fecha = @fecha, hora = @hora, modalidad = @modalidad, tipo = @tipo, objetivo = @objetivo,
         notas = @notas WHERE id = @id`
    )
    .run({ ...campos, id: c.id })
  if (!changes) throw new Error('Cita no encontrada')
  return obtener(db, c.id)
}

export function eliminar(db: DB, id: number): void {
  db.prepare('DELETE FROM cita WHERE id = ?').run(id)
}

/** Lo que dejó planteado el último control del paciente: próximo control según la pauta, objetivo y metas. */
export function sugerencia(db: DB, pacienteId: number): SugerenciaCita {
  const fila = db
    .prepare(
      `SELECT date(fecha, '+' || (ifnull(json_extract(pauta, '$.semanasProximo'), 6) * 7) || ' days') AS fecha,
         ifnull(json_extract(pauta, '$.objetivo'), '') AS objetivo, ifnull(json_extract(pauta, '$.metas'), '') AS metas
       FROM control WHERE paciente_id = ? ORDER BY fecha DESC, id DESC LIMIT 1`
    )
    .get(pacienteId) as SugerenciaCita | undefined
  return fila ?? { fecha: null, objetivo: '', metas: '' }
}
