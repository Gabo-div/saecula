'use client'

import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import allSaints from '@/art/paintings/all-saints.webp'
import assumption from '@/art/paintings/assumption.webp'
import christmas from '@/art/paintings/christmas.webp'
import epiphany from '@/art/paintings/epiphany.webp'
import goodFriday from '@/art/paintings/good-friday.webp'
import immaculate from '@/art/paintings/immaculate.webp'
import joseph from '@/art/paintings/joseph.webp'
import peterAndPaul from '@/art/paintings/peter-and-paul.webp'

// What the app shows on these feasts, as they come in the liturgical year. All are in
// the public domain. The focus is what a closed picture lets see, from left to right.
const PAINTINGS = [
  { feast: 'immaculate', artist: 'Bartolomé Esteban Murillo', art: immaculate, focus: 50 },
  { feast: 'christmas', artist: 'Gerard van Honthorst', art: christmas, focus: 53 },
  { feast: 'epiphany', artist: 'Sandro Botticelli', art: epiphany, focus: 53 },
  { feast: 'joseph', artist: 'Guido Reni', art: joseph, focus: 42 },
  { feast: 'goodFriday', artist: 'Diego Velázquez', art: goodFriday, focus: 50 },
  { feast: 'peterAndPaul', artist: 'El Greco', art: peterAndPaul, focus: 69 },
  { feast: 'assumption', artist: 'Peter Paul Rubens', art: assumption, focus: 55 },
  { feast: 'allSaints', artist: 'Albrecht Dürer', art: allSaints, focus: 50 },
] as const

export function Paintings() {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string>('christmas')
  return (
    <ul className="paintings">
      {PAINTINGS.map(({ feast, artist, art, focus }) => (
        <li key={feast} className={feast === open ? 'open' : undefined}>
          <button
            type="button"
            aria-expanded={feast === open}
            onClick={() => setOpen(feast)}
            onPointerEnter={({ pointerType }) => pointerType === 'mouse' && setOpen(feast)}
          >
            <img
              src={art.src}
              style={{ '--focus': `${-focus}%` } as CSSProperties}
              alt=""
              width={960}
              height={1000}
              loading="lazy"
            />
            <span>
              <strong>{t(`web.landing.feasts.${feast}`)}</strong>
              {artist}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
