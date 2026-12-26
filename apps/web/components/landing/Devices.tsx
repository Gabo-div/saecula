'use client'

import { useTranslation } from 'react-i18next'
import { useSettings } from '@/lib/settings'

// The app as it is, photographed on Christmas Day in the language of the page.
function Screen({ name, alt, lazy }: { name: string; alt: string; lazy?: boolean }) {
  const language = useSettings((s) => s.language)
  const wide = name.endsWith('-wide')
  return (
    <img
      src={`/screens/${language}/${name}.webp`}
      alt={alt}
      width={wide ? 1800 : 600}
      height={wide ? 1125 : 1298}
      loading={lazy ? 'lazy' : undefined}
    />
  )
}

export function Laptop({ screen }: { screen: 'today-wide' | 'bible-wide' }) {
  const { t } = useTranslation()
  return (
    <div className="laptop">
      <div>
        <Screen name={screen} alt={t(`web.landing.screens.${screen}`)} lazy />
      </div>
    </div>
  )
}

// Only the first screen can be seen at the start. The browser would not load the others
// until they came in, too late, so they do not wait.
export function Phone({ screens, alts }: { screens: readonly string[]; alts: string[] }) {
  return (
    <div className="phone">
      <div>
        <div>
          {screens.map((screen, i) => (
            <Screen key={screen} name={screen} alt={alts[i]} />
          ))}
        </div>
      </div>
    </div>
  )
}

// A phone with the home of the app, already seen at an angle: it is a picture as a whole.
export function HomePhone() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  return (
    <img
      className="home-phone"
      src={`/screens/${language}/home.webp`}
      alt={t('web.landing.screens.today')}
      width={850}
      height={1329}
    />
  )
}
