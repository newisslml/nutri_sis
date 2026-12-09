// Calendario: consultas agendadas en la grilla del mes, las próximas y los avisos de Windows.
import {
  Alert,
  Anchor,
  Autocomplete,
  Badge,
  Button,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
  UnstyledButton
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { MODALIDADES, NOMBRE_MODALIDAD, NOMBRE_TIPO_CITA, porAvisar, semanasDelMes, TIPOS_CITA, type Modalidad, type TipoCita } from '../../shared/citas'
import { citaGuardar, type Cita } from '../../shared/contratos'
import { hoyISO, sumarDias } from '../../shared/validaciones'
import { llamar, validarCon } from './api'
import { fechaCL } from './formato'
import { OBJETIVOS } from './textos-pauta'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_PROXIMAS = 30

/** Citas por fecha, en el orden en que vienen (Map.groupBy es ES2024; el proyecto compila con ES2023). */
function porFecha(citas: Cita[]): Map<string, Cita[]> {
  const m = new Map<string, Cita[]>()
  for (const c of citas) m.set(c.fecha, [...(m.get(c.fecha) ?? []), c])
  return m
}

/** Color de cada tipo de cita: la consulta nutricional en el color de avisos, el control antropométrico en el acento. */
const COLOR_TIPO: Record<TipoCita, string> = { nutricional: 'info', antropometrico: 'acento' }

/** Citas entre dos fechas; la clave ['citas', …] la invalida cualquier cambio. */
const useCitas = (desde: string, hasta: string, opciones: { enabled?: boolean; refetchInterval?: number } = {}) =>
  useQuery({ queryKey: ['citas', desde, hasta], queryFn: () => llamar('citas.listar', { desde, hasta }), ...opciones })

/** Las consultas de hoy (para el botón del inicio). */
export const useCitasDeHoy = () => useCitas(hoyISO(), hoyISO())

/**
 * Avisos de Windows mientras la sesión está abierta: al abrir o desbloquear, las consultas que quedan hoy; después, cada una 1 hora
 * antes. Revisa cada minuto; lo ya avisado se recuerda mientras la app sigue abierta.
 */
export function useAvisosCitas(activo: boolean) {
  const navegar = useNavigate()
  const avisadas = useRef(new Set<string>())
  const resumenPendiente = useRef(true)
  useEffect(() => {
    if (activo) resumenPendiente.current = true // cada apertura o desbloqueo trae su resumen
  }, [activo])
  const hoy = hoyISO()
  const { data, dataUpdatedAt } = useCitas(hoy, sumarDias(hoy, 1), { enabled: activo, refetchInterval: 60_000 })
  useEffect(() => {
    if (!activo || !data || typeof Notification === 'undefined') return
    if (Notification.permission === 'default') void Notification.requestPermission() // modo web; Electron ya lo permite
    if (Notification.permission !== 'granted') return
    for (const aviso of porAvisar(data, new Date(), avisadas.current, resumenPendiente.current)) {
      avisadas.current.add(aviso.clave)
      const n = new Notification(aviso.titulo, { body: aviso.cuerpo })
      n.onclick = () => {
        window.focus()
        navegar('/calendario')
      }
    }
    resumenPendiente.current = false
  }, [activo, data, dataUpdatedAt, navegar])
}

type Formulario = { id?: number; pacienteId: number | null; fecha: string; hora: string; modalidad: Modalidad; tipo: TipoCita; objetivo: string; notas: string }
const nueva = (fecha: string): Formulario => ({ pacienteId: null, fecha, hora: '', modalidad: 'presencial', tipo: 'nutricional', objetivo: '', notas: '' })

export function PantallaCalendario() {
  const hoy = hoyISO()
  const [mes, setMes] = useState(() => ({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) }))
  const [editando, setEditando] = useState<Formulario | null>(null)
  const semanas = semanasDelMes(mes.anio, mes.mes)
  const delMes = useCitas(semanas[0][0], semanas.at(-1)![6])
  const proximas = useCitas(hoy, sumarDias(hoy, DIAS_PROXIMAS))
  const porDia = porFecha(delMes.data ?? [])
  const mover = (n: number) => setMes(({ anio, mes: m }) => ({ anio: anio + Math.floor((m - 1 + n) / 12), mes: ((m - 1 + n + 12) % 12) + 1 }))
  const abrir = (c: Cita) => setEditando({ ...c })

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Calendario</Title>
        <Button color="acento" onClick={() => setEditando(nueva(hoy))}>
          Agendar consulta
        </Button>
      </Group>
      {(delMes.error ?? proximas.error) && <Alert color="peligro">{(delMes.error ?? proximas.error)!.message}</Alert>}
      <Group align="flex-start" wrap="nowrap">
        <Paper withBorder p="md" style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" mb="sm">
            <Title order={3}>
              {MESES[mes.mes - 1]} {mes.anio}
            </Title>
            <Group gap="xs">
              <Button variant="default" size="xs" onClick={() => mover(-1)} aria-label="Mes anterior">
                ‹
              </Button>
              <Button variant="default" size="xs" onClick={() => setMes({ anio: Number(hoy.slice(0, 4)), mes: Number(hoy.slice(5, 7)) })}>
                Hoy
              </Button>
              <Button variant="default" size="xs" onClick={() => mover(1)} aria-label="Mes siguiente">
                ›
              </Button>
            </Group>
          </Group>
          <SimpleGrid cols={7} spacing={4} verticalSpacing={4}>
            {DIAS.map((d) => (
              <Text key={d} size="xs" fw={600} c="dimmed" ta="center">
                {d}
              </Text>
            ))}
            {semanas.flat().map((fecha) => (
              <Dia key={fecha} fecha={fecha} hoy={hoy} delMes={Number(fecha.slice(5, 7)) === mes.mes} citas={porDia.get(fecha) ?? []} agendar={() => setEditando(nueva(fecha))} abrir={abrir} />
            ))}
          </SimpleGrid>
        </Paper>
        <Paper withBorder p="md" w={340} style={{ flexShrink: 0 }}>
          <Title order={3} mb="sm">
            Próximas
          </Title>
          <Proximas citas={proximas.data ?? []} hoy={hoy} abrir={abrir} />
        </Paper>
      </Group>
      {editando && <FormularioCita inicial={editando} cerrar={() => setEditando(null)} />}
    </Stack>
  )
}

function Dia(p: { fecha: string; hoy: string; delMes: boolean; citas: Cita[]; agendar: () => void; abrir: (c: Cita) => void }) {
  const esHoy = p.fecha === p.hoy
  return (
    <Paper withBorder radius="md" p={4} mih={92} style={{ opacity: p.delMes ? 1 : 0.45, background: esHoy ? 'var(--mantine-color-acento-light)' : undefined }}>
      <UnstyledButton onClick={p.agendar} aria-label={`Agendar el ${fechaCL(p.fecha)}`} w="100%">
        <Group justify="space-between" gap={0} wrap="nowrap">
          <Text
            size="sm"
            fw={esHoy ? 700 : 500}
            c={esHoy ? 'white' : undefined}
            bg={esHoy ? 'acento.6' : undefined}
            ta="center"
            w={24}
            style={{ borderRadius: 999, lineHeight: '24px' }}
          >
            {Number(p.fecha.slice(8))}
          </Text>
          <Text size="xs" c="dimmed">
            +
          </Text>
        </Group>
      </UnstyledButton>
      <Stack gap={2} mt={2}>
        {p.citas.slice(0, 3).map((c) => (
          <UnstyledButton
            key={c.id}
            onClick={() => p.abrir(c)}
            px={4}
            style={{
              borderRadius: 4,
              borderLeft: `3px solid var(--mantine-color-${COLOR_TIPO[c.tipo]}-filled)`,
              background: `var(--mantine-color-${COLOR_TIPO[c.tipo]}-light)`
            }}
            title={`${c.hora} · ${c.paciente} · ${NOMBRE_MODALIDAD[c.modalidad]} · ${NOMBRE_TIPO_CITA[c.tipo]}`}
          >
            <Text size="xs" truncate>
              <b>{c.hora}</b> {c.paciente}
            </Text>
          </UnstyledButton>
        ))}
        {p.citas.length > 3 && (
          <Text size="xs" c="dimmed" px={4}>
            +{p.citas.length - 3} más
          </Text>
        )}
      </Stack>
    </Paper>
  )
}

function Proximas({ citas, hoy, abrir }: { citas: Cita[]; hoy: string; abrir: (c: Cita) => void }) {
  if (!citas.length)
    return (
      <Text size="sm" c="dimmed">
        No hay consultas agendadas en los próximos {DIAS_PROXIMAS} días.
      </Text>
    )
  const titulo = (f: string) =>
    f === hoy ? 'Hoy' : f === sumarDias(hoy, 1) ? 'Mañana' : `${DIAS_LARGOS[new Date(`${f}T12:00`).getDay()]} ${fechaCL(f)}`
  return (
    <Stack gap="sm">
      {[...porFecha(citas)].map(([fecha, delDia]) => (
        <div key={fecha}>
          <Text size="xs" fw={700} tt="uppercase" c={fecha === hoy ? 'acento' : 'dimmed'} mb={4}>
            {titulo(fecha)}
          </Text>
          <Stack gap={6}>
            {delDia.map((c) => (
              <UnstyledButton key={c.id} onClick={() => abrir(c)} pl="xs" style={{ borderLeft: `3px solid var(--mantine-color-${COLOR_TIPO[c.tipo]}-filled)` }}>
                <Group gap={6} wrap="nowrap">
                  <Text size="sm" fw={700}>
                    {c.hora}
                  </Text>
                  <Text size="sm" truncate>
                    {c.paciente}
                  </Text>
                </Group>
                <Group gap={6}>
                  <Badge size="xs" variant="light" color={c.modalidad === 'online' ? 'info' : 'principal'} tt="none">
                    {NOMBRE_MODALIDAD[c.modalidad]}
                  </Badge>
                  <Text size="xs" c="dimmed">
                    {NOMBRE_TIPO_CITA[c.tipo]}
                  </Text>
                </Group>
                {c.objetivo && (
                  <Text size="xs" c="dimmed">
                    Objetivo: {c.objetivo}
                  </Text>
                )}
              </UnstyledButton>
            ))}
          </Stack>
        </div>
      ))}
    </Stack>
  )
}

function FormularioCita({ inicial, cerrar }: { inicial: Formulario; cerrar: () => void }) {
  const qc = useQueryClient()
  const navegar = useNavigate()
  const form = useForm<Formulario>({ initialValues: inicial, validate: validarCon(citaGuardar) })
  const pacientes = useQuery({ queryKey: ['pacientes', '', null], queryFn: () => llamar('pacientes.listar', { busqueda: '', perfil: null }) })
  const { pacienteId, fecha, hora } = form.values
  // Lo que dejó planteado el último control: rellena objetivo y metas de una cita nueva y propone la fecha.
  const sugerencia = useQuery({
    queryKey: ['citas', 'sugerencia', pacienteId],
    queryFn: () => llamar('citas.sugerencia', { pacienteId: pacienteId! }),
    enabled: pacienteId !== null && inicial.id === undefined
  })
  useEffect(() => {
    if (!sugerencia.data) return
    form.setValues((v) => ({ objetivo: v.objetivo || sugerencia.data.objetivo, notas: v.notas || sugerencia.data.metas }))
  }, [sugerencia.data]) // solo al llegar la sugerencia de otro paciente
  const delDia = useCitas(fecha, fecha, { enabled: /^\d{4}-\d{2}-\d{2}$/.test(fecha) })
  const choque = delDia.data?.find((c) => c.hora === hora && c.id !== inicial.id)
  const listo = () => {
    qc.invalidateQueries({ queryKey: ['citas'] })
    cerrar()
  }
  const guardar = useMutation({ mutationFn: (v: Formulario) => llamar('citas.guardar', { ...v, pacienteId: v.pacienteId! }), onSuccess: listo })
  const eliminar = useMutation({ mutationFn: () => llamar('citas.eliminar', { id: inicial.id! }), onSuccess: listo })

  return (
    <Modal opened onClose={cerrar} title={inicial.id ? 'Editar consulta' : 'Agendar consulta'} size="lg">
      <form onSubmit={form.onSubmit((v) => guardar.mutate(v))}>
        <Stack>
          <Select
            label="Paciente"
            placeholder="Buscar por nombre"
            searchable
            data={(pacientes.data ?? []).map((p) => ({ value: String(p.id), label: p.nombre }))}
            value={pacienteId === null ? null : String(pacienteId)}
            onChange={(v) => form.setFieldValue('pacienteId', v === null ? null : Number(v))}
            error={form.errors.pacienteId}
            nothingFoundMessage="Sin pacientes con ese nombre"
          />
          {sugerencia.data?.fecha && sugerencia.data.fecha !== fecha && (
            <Text size="sm" c="dimmed">
              Próximo control sugerido por su última pauta: {fechaCL(sugerencia.data.fecha)} ·{' '}
              <Anchor component="button" type="button" size="sm" onClick={() => form.setFieldValue('fecha', sugerencia.data.fecha!)}>
                Usar esa fecha
              </Anchor>
            </Text>
          )}
          <SimpleGrid cols={2}>
            <TextInput type="date" label="Fecha" {...form.getInputProps('fecha')} />
            <TextInput type="time" label="Hora" {...form.getInputProps('hora')} />
          </SimpleGrid>
          {choque && <Alert color="yellow">A esa hora ya está agendado {choque.paciente}.</Alert>}
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              Modalidad
            </Text>
            <SegmentedControl data={MODALIDADES.map((m) => ({ value: m, label: NOMBRE_MODALIDAD[m] }))} {...form.getInputProps('modalidad')} />
          </Stack>
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              Para
            </Text>
            <SegmentedControl data={TIPOS_CITA.map((t) => ({ value: t, label: NOMBRE_TIPO_CITA[t] }))} {...form.getInputProps('tipo')} />
          </Stack>
          <Autocomplete label="Objetivo del próximo control" data={OBJETIVOS} {...form.getInputProps('objetivo')} />
          <Textarea label="Metas o notas" autosize minRows={2} {...form.getInputProps('notas')} />
          {(guardar.error ?? eliminar.error) && <Alert color="peligro">{(guardar.error ?? eliminar.error)!.message}</Alert>}
          <Group justify="space-between">
            <Group>
              {inicial.id !== undefined && (
                <Button
                  variant="outline"
                  color="peligro"
                  loading={eliminar.isPending}
                  onClick={() => window.confirm('¿Eliminar esta consulta del calendario?') && eliminar.mutate()}
                >
                  Eliminar
                </Button>
              )}
              {pacienteId !== null && (
                <Anchor component="button" type="button" size="sm" onClick={() => navegar(`/pacientes/${pacienteId}`)}>
                  Abrir ficha
                </Anchor>
              )}
            </Group>
            <Button type="submit" loading={guardar.isPending}>
              Guardar
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  )
}
