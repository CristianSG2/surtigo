import { ref } from 'vue'

export type ColorScheme = 'light' | 'dark'

const STORAGE_KEY = 'surtigo:color-scheme'

function readStoredScheme(): ColorScheme | null {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' ? stored : null
}

function detectSystemScheme(): ColorScheme {
  if (typeof window.matchMedia !== 'function') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyScheme(value: ColorScheme): void {
  document.documentElement.setAttribute('data-theme', value)
}

// Estado compartido a nivel de módulo: un único origen de verdad para toda la app,
// tanto para el botón del header como para los colores de los marcadores del mapa.
const scheme = ref<ColorScheme>(readStoredScheme() ?? detectSystemScheme())
applyScheme(scheme.value)

if (typeof window.matchMedia === 'function') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
    // Si el usuario ya eligió manualmente un tema, esa preferencia guardada manda
    // y dejamos de seguir los cambios del sistema.
    if (readStoredScheme()) return
    scheme.value = event.matches ? 'dark' : 'light'
    applyScheme(scheme.value)
  })
}

function setScheme(value: ColorScheme): void {
  scheme.value = value
  localStorage.setItem(STORAGE_KEY, value)
  applyScheme(value)
}

function toggleScheme(): void {
  setScheme(scheme.value === 'dark' ? 'light' : 'dark')
}

export function useColorScheme() {
  return { scheme, setScheme, toggleScheme }
}
