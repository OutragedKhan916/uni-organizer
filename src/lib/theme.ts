/** Appearance is kept per device. index.html applies the same two keys before the first paint. */
export type Mode = 'light' | 'dark' | 'system'

/** Value, label, and the swatch shown beside it (the light-mode accent). */
export const COLORS = [
  ['plum', 'Plum', '#5f3b4d'],
  ['ocean', 'Ocean', '#1f4f8b'],
  ['forest', 'Forest', '#2f5d46'],
  ['teal', 'Teal', '#155e63'],
  ['rose', 'Rose', '#8e2f4f'],
  ['graphite', 'Graphite', '#3a3f4b'],
] as const

const read = (key: string) => {
  try { return localStorage.getItem(key) } catch { return null }
}
const write = (key: string, value: string) => {
  try { localStorage.setItem(key, value) } catch { /* storage unavailable */ }
}
const prefersDark = () => matchMedia('(prefers-color-scheme: dark)')

export const savedMode = (): Mode => {
  const value = read('theme')
  return value === 'light' || value === 'dark' ? value : 'system'
}
export const savedColor = () => COLORS.find(([value]) => value === read('accent'))?.[0] ?? 'plum'

export function setMode(mode: Mode) {
  write('theme', mode)
  document.documentElement.dataset.theme = mode === 'system' ? (prefersDark().matches ? 'dark' : 'light') : mode
}
export function setColor(color: string) {
  write('accent', color)
  document.documentElement.dataset.accent = color
}

/** Follows the device while the choice is "Match device". */
export const followDevice = () => {
  const media = prefersDark()
  const apply = () => { if (savedMode() === 'system') setMode('system') }
  media.addEventListener('change', apply)
  return () => media.removeEventListener('change', apply)
}
