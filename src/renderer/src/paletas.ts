// Paletas de la interfaz, elegibles en Configuración > Apariencia. Se guardan en este equipo (localStorage), como el modo
// claro/oscuro: rigen también en la pantalla de desbloqueo, antes de abrir la base.
// La interfaz pide colores por su uso (principal, acento, peligro, exito, info) y cada paleta decide cuál es cada uno.
// Los gráficos (violeta fijo), los macros, la colorimetría del pichi y los estados (normal/atención/riesgo) no cambian.
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow/700.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/800.css'
import {
  ActionIcon,
  Button,
  DEFAULT_THEME,
  Paper,
  SegmentedControl,
  type MantineColorsTuple,
  type MantineGradient,
  type MantineThemeOverride
} from '@mantine/core'
import { useLocalStorage } from '@mantine/hooks'

/** Violeta del diseño en Figma (#6359FF, tono 5): la paleta anterior, y el color fijo de los gráficos. */
export const VIOLETA: MantineColorsTuple = ['#EFEEFF', '#DDDBFF', '#B9B4FF', '#938CFF', '#766DFB', '#6359FF', '#564CF2', '#4A40DD', '#4338CA', '#362DA6']
const { red, green, blue } = DEFAULT_THEME.colors

// Salvia y tomate: los colores y el estilo del sitio de Fabián (fabian-garrido-nutricion.vercel.app).
// Rojo #E8412C en botones (tono 6, el que usa Mantine; su hover #D23621 es el del sitio) y #C2321F para texto chico
// (contraste 4,7:1 sobre crema). Verde #3A5230 para el texto y los botones secundarios, salvia #9CAF88 en bordes y
// adornos, sobre un crema #F3ECDC algo más cálido que el del sitio para que el verde resalte (pedido del 2026-12-01).
// Como en el sitio, el texto crema sobre el rojo de los botones contrasta 4:1 (AA pide 4,5:1 en texto chico).
const TOMATE: MantineColorsTuple = ['#FDEDEA', '#FAD4CE', '#F5ABA1', '#F07F70', '#EC5E4B', '#EA4F3A', '#E8412C', '#D23621', '#C2321F', '#8C2618']
const ROJO_TEXTO = '#C2321F'
/** Salvia #9CAF88 en el tono 4; el 6 (#566F44) lleva texto chico y avisos con contraste ≥ 4,5:1. */
const SALVIA: MantineColorsTuple = ['#F2F5EF', '#E3E9DB', '#CAD6BE', '#B3C3A3', '#9CAF88', '#798F65', '#566F44', '#4A603A', '#3D4F30', '#2F3D25']
/** Verde del texto en el tono 6 (#3A5230, 7,3:1 sobre crema); el 5 es el texto secundario (#566F44, 4,7:1). */
const TINTA: MantineColorsTuple = ['#F1F3EE', '#DCE3D5', '#C3CFB8', '#A3B394', '#7D9068', '#566F44', '#3A5230', '#2F4426', '#24351D', '#182414']
/** Modo oscuro como las franjas oscuras del sitio: fondo tinta (tono 7) y texto crema (tono 0). */
const OSCURO: MantineColorsTuple = ['#E9EBE4', '#C9CDBF', '#A3AA98', '#7A846E', '#4A5441', '#363F2F', '#2A3224', '#1F2619', '#192014', '#12170E']
const FUENTE_TITULOS = '"Barlow Condensed", "Arial Narrow", sans-serif'

/** Texto chico en rojo oscuro: variantes light, outline y subtle de los colores que usan el tomate. */
const rojoTexto = Object.fromEntries(
  ['principal', 'acento', 'peligro'].flatMap((n) => [
    [`--mantine-color-${n}-light-color`, ROJO_TEXTO],
    [`--mantine-color-${n}-outline`, ROJO_TEXTO]
  ])
)

type Paleta = {
  nombre: string
  /** Colores que la muestran en Configuración > Apariencia. */
  muestra: string[]
  colores: Record<'principal' | 'acento' | 'peligro' | 'exito' | 'info', MantineColorsTuple>
  /** Lo demás del tema de Mantine que la paleta cambia (fuentes, bordes redondeados, colores extra). */
  tema?: MantineThemeOverride
  /** Variables CSS propias de la paleta por modo (fondo de página, texto secundario, bordes, error). */
  css: { light: Record<string, string>; dark: Record<string, string> }
  /** Pantalla de inicio: fondo del panel en cada modo y degradado de cada botón. */
  inicio: { panel: string; panelOscuro: string; nuevo: MantineGradient; existente: MantineGradient }
}

export const PALETAS = {
  salvia: {
    nombre: 'Salvia y tomate',
    muestra: ['#9CAF88', '#E8412C', '#F3ECDC', '#3A5230'],
    colores: { principal: TOMATE, acento: TOMATE, peligro: TOMATE, exito: SALVIA, info: SALVIA },
    tema: {
      white: '#FFFEFA', // tarjetas y campos, como los bloques blancos del sitio
      black: '#3A5230', // texto
      colors: { tinta: TINTA, salvia: SALVIA, dark: OSCURO },
      fontFamily: 'Barlow, system-ui, sans-serif',
      headings: {
        fontFamily: FUENTE_TITULOS,
        fontWeight: '800',
        sizes: {
          h1: { fontSize: '44px', lineHeight: '1' },
          h2: { fontSize: '34px', lineHeight: '1' },
          h3: { fontSize: '26px', lineHeight: '1.05' },
          h4: { fontSize: '21px', lineHeight: '1.1' }
        }
      },
      radius: { md: '12px', lg: '22px' }, // campos 12 px y tarjetas 22 px, como en el sitio
      components: {
        Button: Button.extend({ defaultProps: { radius: 'xl' } }), // píldora
        Paper: Paper.extend({ defaultProps: { radius: 'lg' } }),
        ActionIcon: ActionIcon.extend({ defaultProps: { color: 'tinta' } }),
        SegmentedControl: SegmentedControl.extend({ defaultProps: { color: 'tinta', radius: 'xl' } }) // como los chips "abierto" del sitio
      }
    },
    css: {
      light: {
        '--fondo-app': '#F3ECDC',
        '--mantine-color-dimmed': '#566F44',
        '--mantine-color-default-border': '#9CAF88', // bordes de tarjetas, campos y tablas en salvia
        '--mantine-color-error': ROJO_TEXTO,
        '--mantine-color-anchor': ROJO_TEXTO,
        ...rojoTexto
      },
      dark: {
        '--mantine-color-error': 'var(--mantine-color-peligro-4)',
        // En oscuro Mantine usa el tono 8: botones y pestaña activa con el rojo del sitio, que se lee mejor sobre tinta.
        '--mantine-color-principal-filled': 'var(--mantine-color-principal-6)',
        '--mantine-color-principal-filled-hover': 'var(--mantine-color-principal-7)',
        '--mantine-color-acento-filled': 'var(--mantine-color-acento-6)',
        '--mantine-color-tinta-filled': 'var(--mantine-color-dark-4)'
      }
    },
    // Colores planos como en el sitio: el botón principal en rojo y el secundario en tinta, sobre un panel salvia
    // (también en modo oscuro, como las tarjetas salvia de las franjas oscuras del sitio).
    inicio: { panel: 'salvia.4', panelOscuro: 'salvia.4', nuevo: { from: 'principal.6', to: 'principal.6' }, existente: { from: 'tinta.6', to: 'tinta.6' } }
  },
  violeta: {
    nombre: 'Violeta (anterior)',
    muestra: ['#6359FF', '#FFFFFF'],
    colores: { principal: VIOLETA, acento: VIOLETA, peligro: red, exito: green, info: blue },
    css: { light: {}, dark: {} },
    inicio: { panel: '#D9D9D9', panelOscuro: 'dark.6', nuevo: { from: '#6359FF', to: '#4338CA', deg: 135 }, existente: { from: '#6359FF', to: '#4338CA', deg: 135 } }
  }
} satisfies Record<string, Paleta>
export type NombrePaleta = keyof typeof PALETAS

/** Paleta elegida en este equipo; una guardada que ya no exista vuelve a la primera. */
export function usePaleta() {
  const [nombre, setNombre] = useLocalStorage<NombrePaleta>({ key: 'paleta', defaultValue: 'salvia', getInitialValueInEffect: false })
  return [nombre in PALETAS ? nombre : 'salvia', setNombre] as const
}
