/** Colour themes. Kept per device (localStorage) and applied before the first paint. */
export const THEMES = [
  { id: 'classic', name: 'Classic', swatch: ['#4f46e5', '#8b85ff', '#11131c'], bar: '#4f46e5' },
  { id: 'vice', name: 'Vice Sunset', swatch: ['#ff3fa4', '#ff8a3d', '#19d3c5', '#1a0b2e'], bar: '#1a0b2e' },
] as const
export type ThemeId = (typeof THEMES)[number]['id']

const KEY = 'study-cards:theme'

export function getTheme(): ThemeId {
  try {
    const t = localStorage.getItem(KEY)
    return THEMES.some((x) => x.id === t) ? (t as ThemeId) : 'classic'
  } catch {
    return 'classic'
  }
}

export function applyTheme(id: ThemeId = getTheme()) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0]
  if (t.id === 'classic') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = t.id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bar)
}

export function setTheme(id: ThemeId) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* fine: still applies for this visit */
  }
  applyTheme(id)
}
