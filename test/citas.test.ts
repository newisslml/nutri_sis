import assert from 'node:assert/strict'
import { test } from 'node:test'
import { porAvisar, semanasDelMes, type CitaAviso } from '../src/shared/citas.ts'

test('calendario: semanas de lunes a domingo con los días de relleno', () => {
  const dic = semanasDelMes(2026, 12) // el 1 de diciembre de 2026 es martes
  assert.equal(dic.length, 5)
  assert.deepEqual(dic[0], ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
  assert.equal(dic[4][6], '2027-01-03')
  const feb = semanasDelMes(2027, 2) // empieza lunes y tiene 28 días: 4 semanas justas
  assert.equal(feb.length, 4)
  assert.equal(feb[0][0], '2027-02-01')
})

const cita = (id: number, fecha: string, hora: string): CitaAviso => ({
  id,
  fecha,
  hora,
  paciente: 'Jorge Muñoz',
  modalidad: 'presencial',
  tipo: 'antropometrico',
  objetivo: 'Aumentar masa muscular'
})

test('avisos: resumen de lo que queda hoy y aviso dentro de la hora previa', () => {
  const ahora = new Date(2026, 11, 1, 9, 0) // 1 de diciembre, 09:00 local
  const citas = [cita(1, '2026-12-01', '08:30'), cita(2, '2026-12-01', '10:00'), cita(3, '2026-12-01', '10:01'), cita(4, '2026-12-02', '09:30')]

  const alAbrir = porAvisar(citas, ahora, new Set(), true)
  assert.equal(alAbrir[0].titulo, 'Consultas de hoy (2)') // la de las 08:30 ya pasó; la de mañana no es de hoy
  assert.equal(alAbrir[0].cuerpo, '10:00 · Jorge Muñoz · Presencial · Control antropométrico\n10:01 · Jorge Muñoz · Presencial · Control antropométrico')
  assert.deepEqual(
    alAbrir.slice(1).map((a) => a.clave),
    ['2-2026-12-01-10:00'] // justo 60 minutos: avisa; 61 minutos: todavía no
  )
  assert.equal(alAbrir[1].titulo, 'En 60 min: Jorge Muñoz')
  assert.match(alAbrir[1].cuerpo, /Objetivo: Aumentar masa muscular$/)

  // Sin resumen y con la cita ya avisada no hay nada nuevo; si cambia la hora, la clave cambia y vuelve a avisar.
  assert.deepEqual(porAvisar(citas, ahora, new Set(['2-2026-12-01-10:00']), false), [])
  const cambiada = porAvisar([cita(2, '2026-12-01', '09:45')], ahora, new Set(['2-2026-12-01-10:00']), false)
  assert.deepEqual(cambiada.map((a) => a.clave), ['2-2026-12-01-09:45'])
  assert.deepEqual(porAvisar([cita(1, '2026-12-01', '08:30')], ahora, new Set(), true), []) // nada queda hoy: sin resumen
})
