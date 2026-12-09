// Pauta que recibe el paciente en cada control (hoja PLAN de la ficha maestra, con el resumen del control como la hoja CTRL).
// Se ve en la pestaña Entrega y se guarda en dos PDF con printToPDF del proceso principal: Consulta nutricional y Control antropométrico.
import { Alert, Anchor, Badge, Button, ColorSwatch, Divider, Group, List, Paper, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { bicompartimental, kerr, type Componente, type DatosAntropometria } from '../../calculo/antropometria'
import { estadoNutricional } from '../../calculo/clasificacion'
import { DIAS } from '../../calculo/gasto'
import { evaluarPediatria } from '../../calculo/pediatria'
import { CODIGOS, GRUPOS_INTERCAMBIO, TIEMPOS_COMIDA, hidratacion, type CodigoGrupo, type Porciones, type Requerimiento } from '../../calculo/intercambio'
import portadaAntropometria from '../../../img/Antropometria.png'
import portadaConsulta from '../../../img/Consulta.png'
import figuraPan from '../../../img/deportista-pan.png'
import figuraMani from '../../../img/deportista-mani.png'
import figuraPollo from '../../../img/deportista-pollo.png'
import figuraPlatano from '../../../img/deportista-platano.png'
import figuraPalta from '../../../img/deportista-palta.png'
import type { Paciente, Pauta } from '../../shared/contratos'
import { formatearEdad, sumarDias } from '../../shared/validaciones'
import { totalComidas } from './alimentacion'
import { llamar } from './api'
import { colorCss } from './graficos'
import { decimal, fechaCL, kcal } from './formato'
import './impresion.css'
import { InformeBicompartimental, InformePentacompartimental, type PuntoEvolucion } from './informes'
import {
  ALIMENTOS_POR_GRUPO,
  ANTES_DE_COMENZAR,
  COLORES_ORINA,
  LECTURA_ORINA,
  COMO_LEER,
  EQUIVALENTES_CER,
  MEDIDAS_CASERAS,
  NOTA_HIDRATACION,
  NOTA_REQUERIMIENTOS,
  PREGUNTAS_FRECUENTES,
  RECOMENDACIONES_GENERALES,
  SUPLEMENTOS,
  UTENSILIOS,
  VIDEO_PORCIONES,
  preparacionesPara
} from './textos-pauta'

/** Códigos agrupados por aporte principal, como en la pauta de la ficha (hoja PLAN). */
const CODIGOS_POR_APORTE: [string, CodigoGrupo[]][] = [
  ['Carbohidratos', ['CER', 'VG', 'VLC', 'FRT', 'AZ']],
  ['Proteínas', ['CBG', 'LAG', 'LMG', 'LBG']],
  ['Lípidos', ['AC', 'ARL']],
  ['Otros', ['INT', 'EX']]
]

/** Macronutriente que más aporta cada grupo: define el color de sus chips y tablas (como en la pauta de la ficha). */
type Macro = 'Carbohidratos' | 'Proteínas' | 'Lípidos' | 'Otros'
const MACRO: Record<CodigoGrupo, Macro> = {
  CER: 'Carbohidratos',
  VG: 'Carbohidratos',
  VLC: 'Carbohidratos',
  FRT: 'Carbohidratos',
  AZ: 'Carbohidratos',
  CBG: 'Proteínas',
  LAG: 'Proteínas',
  LMG: 'Proteínas',
  LBG: 'Proteínas',
  AC: 'Lípidos',
  ARL: 'Lípidos',
  INT: 'Otros',
  EX: 'Otros'
}
const COLOR_MACRO: Record<Macro, string> = { Carbohidratos: 'yellow', Proteínas: 'red', Lípidos: 'green', Otros: 'gray' }

/** Chip de un grupo: "1 CER" con el color de su macronutriente. */
const Chip = ({ codigo, texto }: { codigo: string; texto?: string }) => (
  <Badge size="sm" variant="light" color={COLOR_MACRO[MACRO[codigo as CodigoGrupo]]} radius="sm" tt="none" fw={600} style={{ flexShrink: 0 }}>
    {texto ?? codigo}
  </Badge>
)

/** Porciones de un tiempo de comida como chips; "—" si no tiene ninguna. */
function ChipsPorciones({ p }: { p: Porciones }) {
  const codigos = CODIGOS.filter((c) => (p[c] ?? 0) > 0)
  if (codigos.length === 0) return <Text size="xs">—</Text>
  return (
    <Group gap={4}>
      {codigos.map((c) => (
        <Chip key={c} codigo={c} texto={`${cantidad(p[c]!)} ${c}`} />
      ))}
    </Group>
  )
}

const LEYENDA: Macro[] = ['Proteínas', 'Carbohidratos', 'Lípidos']
const Leyenda = () => (
  <Group gap="md" mb="sm">
    {LEYENDA.map((m) => (
      <Group key={m} gap={4} wrap="nowrap">
        <ColorSwatch size={10} color={colorCss(`${COLOR_MACRO[m]}.6`)} />
        <Text size="xs" c="dimmed">
          {m}
        </Text>
      </Group>
    ))}
  </Group>
)

const gramos = (n: number) => `${Math.round(n).toLocaleString('es-CL')} g`
const FRACCION: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' }
/** 1,5 → "1½", 0,5 → "½", 2 → "2" */
const cantidad = (n: number) => {
  const entero = Math.floor(n)
  const resto = FRACCION[String(Math.round((n - entero) * 100) / 100)]
  return resto ? `${entero || ''}${resto}` : decimal(n)
}
/** "1 CER · ½ FRT · 1 LMG" */
export const textoPorciones = (p: Porciones) =>
  CODIGOS.filter((c) => (p[c] ?? 0) > 0)
    .map((c) => `${cantidad(p[c]!)} ${c}`)
    .join(' · ')

/** Kerr si están todas sus medidas; si no, bicompartimental (Durnin-Womersley, o Slaughter bajo 17 años) con el músculo estimado. */
function composicion(d: DatosAntropometria): { metodo: string; nombreGrasa: string; grasa: Componente; musculo: Componente } | null {
  const k = kerr(d)
  if (!('faltan' in k)) return { metodo: 'Kerr, 5 componentes', nombreGrasa: 'Masa adiposa', grasa: k.resultado.adiposa, musculo: k.resultado.muscular }
  const b = bicompartimental(d)
  if (!('faltan' in b)) return { metodo: b.resultado.metodoGrasa, nombreGrasa: 'Masa grasa', grasa: b.resultado.grasa, musculo: b.resultado.muscular }
  return null
}

/** Personaje de cada sección (sin nombre): se reparten a lo largo de la pauta. */
const Seccion = ({ titulo, salto, figura, children }: { titulo: string; salto?: boolean; figura?: string; children: ReactNode }) => (
  <Paper withBorder p="md" className={salto ? 'pauta-seccion pauta-salto' : 'pauta-seccion'} style={figura ? { display: 'flow-root' } : undefined}>
    {/* Flota a la derecha: el texto la rodea y las tablas y grillas pasan por debajo (impresion.css), nunca quedan tapadas. */}
    {figura && <img src={figura} alt="" className="pauta-figura" />}
    <Title order={3} mb="sm">
      {titulo}
    </Title>
    {children}
  </Paper>
)

/** Portada a página completa (img/), con el nombre del paciente sobre la línea de la franja verde. Solo se imprime. */
const Portada = ({ imagen, nombre }: { imagen: string; nombre: string }) => (
  <div className="portada">
    <img src={imagen} alt="" />
    <p className="portada-nombre">{nombre}</p>
  </div>
)

type Props = {
  paciente: Paciente
  fecha: string
  edadMeses: number | null
  semanaEmbarazo: number | null
  datos: DatosAntropometria | null
  evolucion: PuntoEvolucion[]
  enfermedades: string
  pauta: Pauta
  requerimientos: Requerimiento[] | null
  sinGuardar: boolean
}

export function PautaPaciente({
  paciente,
  fecha,
  edadMeses,
  semanaEmbarazo,
  datos,
  evolucion,
  enfermedades,
  pauta,
  requerimientos,
  sinGuardar
}: Props) {
  const sesion = useQuery({ queryKey: ['sesion'], queryFn: () => llamar('sesion.estado', undefined) })
  const nombre = `${paciente.nombres} ${paciente.apellidos}`
  // data-pdf en <html> deja visible un solo informe (impresion.css); el segundo se guarda junto al primero.
  const guardarPdf = useMutation({
    mutationFn: async () => {
      // El PDF sale siempre en modo claro, aunque la pantalla esté en modo oscuro.
      const raiz = document.documentElement
      const esquema = raiz.getAttribute('data-mantine-color-scheme')
      raiz.setAttribute('data-mantine-color-scheme', 'light')
      try {
        raiz.dataset.pdf = 'nutricional'
        const nutricional = await llamar('archivos.guardarPdf', { nombre: `Consulta nutricional ${nombre} ${fechaCL(fecha)}` })
        if (!nutricional) return null
        raiz.dataset.pdf = 'antropometrico'
        const antropometrico = await llamar('archivos.guardarPdf', {
          nombre: `Control antropométrico ${nombre} ${fechaCL(fecha)}`,
          mismaCarpeta: true
        })
        return [nutricional, antropometrico]
      } finally {
        delete raiz.dataset.pdf
        if (esquema) raiz.setAttribute('data-mantine-color-scheme', esquema)
      }
    }
  })

  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
  const actual = evolucion.findLastIndex((p) => p.fecha === fecha)
  const anterior = actual > 0 ? evolucion[actual - 1] : null
  const agua = datos ? hidratacion(datos.pesoKg) : null
  const ideas = new Map<string, string[]>()
  for (const p of preparacionesPara(paciente.preferencia)) ideas.set(p.tipo, [...(ideas.get(p.tipo) ?? []), p.nombre])

  // Filas de la grilla: los tiempos de comida de la semana, ordenados por la hora más temprana en que aparecen.
  const primeraHora = new Map<string, string>()
  for (const c of pauta.dias.flat()) {
    const h = c.hora || '99'
    if (!primeraHora.has(c.tiempo) || h < primeraHora.get(c.tiempo)!) primeraHora.set(c.tiempo, h)
  }
  const tiempos = [...primeraHora.keys()].sort(
    (a, b) => primeraHora.get(a)!.localeCompare(primeraHora.get(b)!) || TIEMPOS_COMIDA.indexOf(a) - TIEMPOS_COMIDA.indexOf(b)
  )

  const encabezado = (
    <>
      <Text fw={600}>{nombre}</Text>
      <Text size="sm" c="dimmed" mb="sm">
        {[fechaValida && `Control del ${fechaCL(fecha)}`, edadMeses !== null && formatearEdad(edadMeses), sesion.data?.profesional]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </>
  )

  return (
    <Stack>
      <Group data-no-imprimir>
        <Button onClick={() => guardarPdf.mutate()} loading={guardarPdf.isPending} disabled={sinGuardar || !datos}>
          Guardar informes PDF
        </Button>
        {sinGuardar && (
          <Text size="sm" c="dimmed">
            Guarde el control antes de generar los PDF, para que lo entregado quede registrado.
          </Text>
        )}
        {guardarPdf.data && <Text size="sm">PDF guardados: {guardarPdf.data.join(' y ')}</Text>}
        {guardarPdf.error && <Alert color="peligro">{guardarPdf.error.message}</Alert>}
      </Group>

      {!datos ? (
        <Alert color="info">Ingrese fecha, peso y talla en la pestaña Antropometría para armar la entrega.</Alert>
      ) : (
        <>
          <Stack data-informe="nutricional">
            <Divider label="PDF Consulta nutricional" labelPosition="left" data-no-imprimir />
            <Portada imagen={portadaConsulta} nombre={nombre} />
            <Seccion titulo="Pauta de alimentación" figura={figuraPan}>
              {encabezado}
              <Title order={4} mt="md" mb="xs">
                {paciente.sexo === 'F' ? 'Bienvenida' : 'Bienvenido'} {paciente.nombres} a tu equipo de nutrición deportiva
              </Title>
              {ANTES_DE_COMENZAR.map((t) => (
                <Text key={t} size="sm" mb="xs">
                  {t}
                </Text>
              ))}
              <Text size="sm">{UTENSILIOS.intro}</Text>
              <List size="sm" mt={4}>
                {UTENSILIOS.items.map(([herramienta, uso]) => (
                  <List.Item key={herramienta}>
                    <b>{herramienta}</b> {uso}
                  </List.Item>
                ))}
              </List>
            </Seccion>

            <Seccion titulo="Objetivos y requerimientos" figura={figuraMani}>
              <SimpleGrid cols={2} mb="md">
                <Dato titulo="Objetivo principal">{pauta.objetivo || '—'}</Dato>
                <Dato titulo="Prescripción">{pauta.regimen.join(', ') || '—'}</Dato>
                <Dato titulo="Próximo control">
                  {fechaValida ? `${fechaCL(sumarDias(fecha, pauta.semanasProximo * 7))} (en ${pauta.semanasProximo} semanas)` : '—'}
                </Dato>
                <Dato titulo="Metas para el próximo control">{pauta.metas || '—'}</Dato>
              </SimpleGrid>
              {requerimientos && (
                <Table withTableBorder>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Lo que deberás comer</Table.Th>
                      <Table.Th ta="right" c="gray.7" bg="gray.0">
                        Calorías
                      </Table.Th>
                      <Table.Th ta="right" c="red.7" bg="red.0">
                        Proteínas
                      </Table.Th>
                      <Table.Th ta="right" c="yellow.8" bg="yellow.0">
                        Carbohidratos
                      </Table.Th>
                      <Table.Th ta="right" c="green.7" bg="green.0">
                        Lípidos
                      </Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {requerimientos.map((r, i) => (
                      <Table.Tr key={DIAS[i]}>
                        <Table.Td>{DIAS[i]}</Table.Td>
                        <Table.Td ta="right" c="gray.7">
                          {kcal(r.kcal)}
                        </Table.Td>
                        <Table.Td ta="right" c="red.7">
                          {gramos(r.prot)}
                        </Table.Td>
                        <Table.Td ta="right" c="yellow.8">
                          {gramos(Math.max(0, r.cho))}
                        </Table.Td>
                        <Table.Td ta="right" c="green.7">
                          {gramos(r.lip)}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
              <Text size="xs" c="dimmed" mt="xs">
                {NOTA_REQUERIMIENTOS}
              </Text>
              {agua && (
                <>
                  <Title order={4} mt="md" mb="xs">
                    Hidratación
                  </Title>
                  <Table withTableBorder>
                    <Table.Tbody>
                      <Table.Tr>
                        <Table.Td>Durante el día (mínimo)</Table.Td>
                        <Table.Td>
                          {decimal(agua.diaL)} L de agua ({Math.round(agua.diaL / 0.25)} vasos de 250 ml)
                        </Table.Td>
                        <Table.Td>Tomar libremente durante el día</Table.Td>
                      </Table.Tr>
                      <Table.Tr>
                        <Table.Td>Antes del ejercicio</Table.Td>
                        <Table.Td>{decimal(agua.antesEjercicioL)} L de agua, 3 a 4 horas antes</Table.Td>
                        <Table.Td>Tomar junto a la comida previa</Table.Td>
                      </Table.Tr>
                    </Table.Tbody>
                  </Table>
                  <Text size="xs" c="dimmed" mt="xs">
                    {NOTA_HIDRATACION}
                  </Text>
                  <ColorOrina />
                </>
              )}
            </Seccion>

            <Seccion titulo="Plan de alimentación" salto figura={figuraPollo}>
              <Leyenda />
              {tiempos.length === 0 ? (
                <Text size="sm" c="dimmed">
                  La pauta aún no tiene comidas.
                </Text>
              ) : (
                <Table withTableBorder withColumnBorders className="pauta-grilla">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Tiempo</Table.Th>
                      {DIAS.map((d) => (
                        <Table.Th key={d}>{d}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {tiempos.map((t) => (
                      <Table.Tr key={t}>
                        <Table.Td fw={600}>
                          {t}
                          {primeraHora.get(t) !== '99' && (
                            <Text size="xs" c="dimmed">
                              {primeraHora.get(t)}
                            </Text>
                          )}
                        </Table.Td>
                        {pauta.dias.map((d, i) => (
                          <Table.Td key={DIAS[i]}>
                            {d
                              .filter((c) => c.tiempo === t)
                              .map((c, j) => (
                                <div key={j}>
                                  <ChipsPorciones p={c.porciones} />
                                  {c.idea && (
                                    <Text size="xs" c="dimmed" fs="italic">
                                      {c.idea}
                                    </Text>
                                  )}
                                </div>
                              ))}
                          </Table.Td>
                        ))}
                      </Table.Tr>
                    ))}
                    <Table.Tr>
                      <Table.Td fw={600}>Total</Table.Td>
                      {pauta.dias.map((d, i) => (
                        <Table.Td key={DIAS[i]}>
                          <Text size="xs">{kcal(totalComidas(d).kcal)}</Text>
                        </Table.Td>
                      ))}
                    </Table.Tr>
                  </Table.Tbody>
                </Table>
              )}
              <Title order={4} mt="md" mb="xs">
                Cómo leer tu plan
              </Title>
              <List size="sm" type="ordered" spacing={4}>
                {COMO_LEER.map((t) => (
                  <List.Item key={t}>{t}</List.Item>
                ))}
              </List>
              <Text size="sm" mt="xs">
                Mira este video para comprender cómo hacer la lectura de las porciones de tu pauta: <Anchor href={VIDEO_PORCIONES}>{VIDEO_PORCIONES}</Anchor>
              </Text>
              <Title order={4} mt="md" mb="xs">
                Códigos de los grupos
              </Title>
              <Text size="xs" c="dimmed" mb="xs">
                Cada grupo lleva el color del macronutriente que más aporta, para que lo identifiques rápido en tu plan y en las ideas de platos.
              </Text>
              <SimpleGrid cols={4}>
                {CODIGOS_POR_APORTE.map(([aporte, codigos]) => {
                  const color = COLOR_MACRO[MACRO[codigos[0]]]
                  return (
                    <Paper key={aporte} withBorder p="xs" style={{ borderTop: `3px solid var(--mantine-color-${color}-6)` }}>
                      <Text size="xs" fw={700} c={`${color}.8`} mb={6}>
                        {aporte === 'Otros' ? 'Otros' : `Aporte principal: ${aporte}`}
                      </Text>
                      <Stack gap={4}>
                        {codigos.map((c) => (
                          <Group key={c} gap={6} wrap="nowrap" align="flex-start">
                            <Chip codigo={c} />
                            <Text size="xs">{GRUPOS_INTERCAMBIO[c].nombre}</Text>
                          </Group>
                        ))}
                      </Stack>
                    </Paper>
                  )
                })}
              </SimpleGrid>
              <Title order={4} mt="md" mb="xs">
                Medidas caseras
              </Title>
              <List size="sm">
                {MEDIDAS_CASERAS.map((t) => (
                  <List.Item key={t}>{t}</List.Item>
                ))}
              </List>
            </Seccion>

            {/* Secciones en columnas: el personaje va al final de la última columna, donde terminan las tablas, y no
                arriba, donde obligaría a bajar todo el contenido (impresion.css). */}
            <Seccion titulo="Porciones de intercambio" salto>
              <Leyenda />
              {/* En columnas (impresion.css): las tablas se acomodan de arriba abajo sin huecos. Todos los grupos, aunque la pauta no los use (#70). */}
              <div className="pauta-columnas">
                {CODIGOS.map((c) => (
                  <TablaAlimentos key={c} titulo={`${GRUPOS_INTERCAMBIO[c].nombre} (${c})`} filas={ALIMENTOS_POR_GRUPO[c]} macro={MACRO[c]} enColumnas />
                ))}
                <img src={figuraPlatano} alt="" className="pauta-figura-final" />
              </div>
            </Seccion>

            <Seccion titulo="Ideas rápidas para armar tus platos">
              <div className="pauta-columnas">
                {[...ideas].map(([tipo, lista]) => (
                  <div key={tipo}>
                    <Text fw={600} size="sm" mb={4} className="pauta-subtitulo">
                      {tipo}
                    </Text>
                    <List size="sm" mb="sm">
                      {lista.map((nombre) => (
                        <List.Item key={nombre}>{nombre}</List.Item>
                      ))}
                    </List>
                  </div>
                ))}
                <img src={figuraPalta} alt="" className="pauta-figura-final" />
              </div>
            </Seccion>

            {(pauta.recomendaciones.length > 0 || pauta.comentario) && (
              <Seccion titulo="Recomendaciones para ti">
                <List size="sm" spacing={4}>
                  {pauta.recomendaciones.map((t) => (
                    <List.Item key={t}>{t}</List.Item>
                  ))}
                </List>
                {pauta.comentario && (
                  <Text size="sm" mt="sm" style={{ whiteSpace: 'pre-line' }}>
                    {pauta.comentario}
                  </Text>
                )}
              </Seccion>
            )}

            {pauta.suplementos.length > 0 && (
              <Seccion titulo="Suplementación">
                <Table withTableBorder withColumnBorders fz="sm" verticalSpacing={6}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th w="20%">Suplemento</Table.Th>
                      <Table.Th w="14%">Dosis</Table.Th>
                      <Table.Th>Para qué</Table.Th>
                      <Table.Th>Cuándo y cómo</Table.Th>
                      <Table.Th w="16%">Marcas recomendadas</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {pauta.suplementos.map((s, i) => {
                      const info = SUPLEMENTOS.find((x) => x.producto === s.producto)
                      return (
                        <Table.Tr key={i} style={{ verticalAlign: 'top' }}>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {s.producto}
                            </Text>
                            {info && (
                              <Text size="xs" c="dimmed">
                                {info.queEs}
                              </Text>
                            )}
                          </Table.Td>
                          <Table.Td>{s.dosis || info?.dosis}</Table.Td>
                          <Table.Td>{info?.paraQue ?? '—'}</Table.Td>
                          <Table.Td>{info ? `${info.cuando} ${info.como}` : '—'}</Table.Td>
                          <Table.Td>{info?.marcas ?? '—'}</Table.Td>
                        </Table.Tr>
                      )
                    })}
                  </Table.Tbody>
                </Table>
              </Seccion>
            )}

            <Seccion titulo="Preguntas frecuentes y recomendaciones generales" salto>
              <Stack gap="sm">
                {PREGUNTAS_FRECUENTES.map(([p, r]) => (
                  <div key={p} className="pauta-bloque">
                    <Text fw={600} size="sm">
                      {p}
                    </Text>
                    <Text size="sm">{r}</Text>
                  </div>
                ))}
              </Stack>
              <TablaAlimentos titulo="Alimentos equivalentes a 1 CER" filas={EQUIVALENTES_CER} macro="Carbohidratos" />
              <List size="sm" mt="md" spacing={4}>
                {RECOMENDACIONES_GENERALES.map((t) => (
                  <List.Item key={t}>{t}</List.Item>
                ))}
              </List>
            </Seccion>
          </Stack>

          <Stack data-informe="antropometrico">
            <Divider label="PDF Control antropométrico" labelPosition="left" mt="xl" data-no-imprimir />
            <Portada imagen={portadaAntropometria} nombre={nombre} />
            <Seccion titulo="Tu control de hoy">
              {encabezado}
              <ControlDeHoy datos={datos} anterior={anterior?.datos ?? null} paciente={paciente} fecha={fecha} semanaEmbarazo={semanaEmbarazo} />
            </Seccion>
            {/* Mismos informes que las pestañas Pentacompartimental y Bicompartimental: datos, gráficos y evolución. */}
            <div className="pauta-salto">
              <InformePentacompartimental
                datos={datos}
                paciente={paciente}
                fecha={fecha}
                edadMeses={edadMeses}
                semanaEmbarazo={semanaEmbarazo}
                enfermedades={enfermedades}
                evolucion={evolucion}
              />
            </div>
            <div className="pauta-salto">
              <InformeBicompartimental
                datos={datos}
                paciente={paciente}
                fecha={fecha}
                edadMeses={edadMeses}
                semanaEmbarazo={semanaEmbarazo}
                enfermedades={enfermedades}
                evolucion={evolucion}
                ocultarAntecedentes
              />
            </div>
          </Stack>
        </>
      )}
    </Stack>
  )
}

const Dato = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <div>
    <Text size="xs" c="dimmed">
      {titulo}
    </Text>
    <Text size="sm" fw={600} style={{ whiteSpace: 'pre-line' }}>
      {children}
    </Text>
  </div>
)

/** Escala de color de la orina: 8 tonos numerados y qué significa cada tramo (#65). */
function ColorOrina() {
  return (
    <div className="pauta-bloque">
      <Text size="sm" fw={600} mt="sm" mb={4}>
        Compara el color de tu orina
      </Text>
      <Group gap={0} wrap="nowrap">
        {COLORES_ORINA.map((color, i) => (
          <div key={color} style={{ flex: 1, background: color, border: '1px solid #ddd', padding: '6px 0', textAlign: 'center' }}>
            <Text size="xs" fw={600} c="#5a4a1a">
              {i + 1}
            </Text>
          </div>
        ))}
      </Group>
      <Group gap={0} wrap="nowrap" mt={2}>
        {LECTURA_ORINA.map(([desde, hasta, lectura]) => (
          <Text key={desde} size="xs" ta="center" style={{ flex: hasta - desde + 1 }}>
            {desde}–{hasta}: {lectura}
          </Text>
        ))}
      </Group>
    </div>
  )
}

/** enColumnas: margen abajo en vez de arriba, para que la primera tabla de cada columna parta alineada con la otra. */
function TablaAlimentos({ titulo, filas, macro, enColumnas }: { titulo: string; filas: [string, string][]; macro?: Macro; enColumnas?: boolean }) {
  const color = macro ? COLOR_MACRO[macro] : null
  return (
    // En columnas puede seguir en la otra columna o página (sin cortar filas), para no dejar huecos.
    <Table withTableBorder mt={enColumnas ? 0 : 'sm'} mb={enColumnas ? 'sm' : 0} className={enColumnas ? undefined : 'pauta-bloque'}>
      <Table.Thead>
        <Table.Tr bg={color ? `${color}.0` : undefined}>
          <Table.Th c={color ? `${color}.8` : undefined}>
            <Group gap={6} wrap="nowrap">
              {titulo}
              {/* Misma letra que el título (en mayúsculas condensadas y tamaño xs no se leía bien). */}
              {color && (
                <Badge size="sm" color={color} tt="none" style={{ flexShrink: 0 }}>
                  {macro}
                </Badge>
              )}
            </Group>
          </Table.Th>
          <Table.Th>1 porción</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {filas.map(([alimento, porcion]) =>
          porcion ? (
            <Table.Tr key={alimento}>
              <Table.Td>{alimento}</Table.Td>
              <Table.Td>{porcion}</Table.Td>
            </Table.Tr>
          ) : (
            <Table.Tr key={alimento}>
              <Table.Td colSpan={2} fw={700} fz="xs" c={color ? `${color}.7` : undefined}>
                {alimento}
              </Table.Td>
            </Table.Tr>
          )
        )}
      </Table.Tbody>
    </Table>
  )
}

/** Peso, talla, IMC y composición de hoy contra el control anterior con medidas. */
function ControlDeHoy({
  datos,
  anterior,
  paciente,
  fecha,
  semanaEmbarazo
}: {
  datos: DatosAntropometria
  anterior: DatosAntropometria | null
  paciente: Paciente
  fecha: string
  semanaEmbarazo: number | null
}) {
  const imc = (d: DatosAntropometria) => d.pesoKg / (d.tallaCm / 100) ** 2
  const hoy = composicion(datos)
  const antes = anterior && composicion(anterior)
  const { fechaNacimiento: nacimiento, semanasGestacion, pesoNacerG } = paciente
  const ped = evaluarPediatria({ ...datos, nacimiento, fecha, semanasGestacion, pesoNacerG })
  const estado = ped && !semanaEmbarazo ? ped.nutricional : estadoNutricional(imc(datos), datos.edad, semanaEmbarazo)
  const segun = semanaEmbarazo ? `IMC gestacional (semana ${semanaEmbarazo})` : ped ? 'las curvas de crecimiento' : 'IMC'
  const diferencia = (a: number | undefined, b: number | undefined, unidad: string) => {
    if (a === undefined || b === undefined) return '—'
    const d = a - b
    return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${decimal(Math.abs(d))} ${unidad}`
  }
  const filas: [string, number | undefined, number | undefined, string][] = [
    ['Peso', datos.pesoKg, anterior?.pesoKg, 'kg'],
    ['Talla', datos.tallaCm, anterior?.tallaCm, 'cm'],
    ['IMC', imc(datos), anterior ? imc(anterior) : undefined, 'kg/m²'],
    ...(hoy
      ? ([
          [`${hoy.nombreGrasa} (%)`, hoy.grasa.pct, antes?.grasa.pct, '%'],
          [`${hoy.nombreGrasa} (kg)`, hoy.grasa.kg, antes?.grasa.kg, 'kg'],
          ['Masa muscular (kg)', hoy.musculo.kg, antes?.musculo.kg, 'kg']
        ] as [string, number, number | undefined, string][])
      : [])
  ]
  return (
    <>
      <Table withTableBorder>
        <Table.Thead>
          <Table.Tr>
            <Table.Th />
            <Table.Th ta="right">Hoy</Table.Th>
            {anterior && <Table.Th ta="right">Control anterior</Table.Th>}
            {anterior && <Table.Th ta="right">Diferencia</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {filas.map(([nombre, a, b, unidad]) => (
            <Table.Tr key={nombre}>
              <Table.Td>{nombre}</Table.Td>
              <Table.Td ta="right">{a === undefined ? '—' : `${decimal(a)} ${unidad}`}</Table.Td>
              {anterior && <Table.Td ta="right">{b === undefined ? '—' : `${decimal(b)} ${unidad}`}</Table.Td>}
              {anterior && <Table.Td ta="right">{diferencia(a, b, unidad)}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="sm" mt="xs">
        {estado && `Estado nutricional según ${segun}: ${estado.etiqueta}. `}
        {hoy && `Composición corporal estimada con ${hoy.metodo}.`}
      </Text>
    </>
  )
}

