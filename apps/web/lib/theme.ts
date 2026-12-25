import { ACCENT_KEYS, buildTheme, EMBER, type AppTheme, type ThemeMode } from '@saecula/shared/src/theme/colors'
import { SETTINGS_KEY } from './settings-key'

const VARIABLES: Partial<Record<keyof AppTheme, string>> = {
  bg: '--bg',
  bgElevated: '--card',
  raised: '--raised',
  sheet: '--sheet',
  border: '--line',
  text: '--text',
  muted: '--muted',
  segment: '--segment',
  onSegment: '--on-segment',
  glass: '--glass',
  onGlass: '--on-glass',
  scrim: '--scrim',
  error: '--error',
  onFill: '--on-fill',
}

const MODES: ThemeMode[] = ['dark', 'amoled', 'light']

// themeCss turns the colours of the phone into the variables the styles use.
export function themeCss(): string {
  const surfaces = MODES.map((mode) => {
    const theme = buildTheme(mode, 'gold')
    const colors = Object.entries(VARIABLES).map(([key, name]) => `${name}:${theme[key as keyof AppTheme]}`)
    return `[data-mode=${mode}]{color-scheme:${mode === 'light' ? 'light' : 'dark'};${colors.join(';')}}`
  })
  const accents = MODES.flatMap((mode) =>
    ACCENT_KEYS.map((key) => {
      const { accent, fill } = buildTheme(mode, key)
      return `[data-mode=${mode}][data-accent=${key}]{--accent:${accent};--fill:${fill}}`
    }),
  )
  return `:root{--ember:${EMBER}}${[...surfaces, ...accents].join('')}`
}

// Runs before the page is painted, or it would flash in the default colours.
export const THEME_SCRIPT = `try{var s=JSON.parse(localStorage.getItem('${SETTINGS_KEY}')).state,d=document.documentElement;d.dataset.mode=s.mode;d.dataset.accent=s.accent;d.lang=s.language}catch(e){}`
