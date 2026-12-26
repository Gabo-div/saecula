'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useSettings } from '@/lib/settings'
import { Phoenix, type Pose } from './Phoenix'
import { SiteHeader } from './SiteHeader'

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7]
const SPARKS = [0, 1, 2, 3, 4, 5, 6, 7, 8]

// Where one arrives: Ignis opens a card in front of its fire, which burns as high as
// `heat` says, from 0 to 1. It is always night there, or the fire is lost.
export function Arrival({ pose, heat, children }: { pose: Pose; heat: number; children: ReactNode }) {
  const accent = useSettings((s) => s.accent)
  return (
    <div className="arrive" data-mode="dark" data-accent={accent} style={{ '--heat': heat } as CSSProperties}>
      <div className="fire" aria-hidden="true">
        {ROWS.map((row) => (
          <i key={row} style={{ '--row': row, backgroundImage: `url(/fire/${row}.svg)` } as CSSProperties} />
        ))}
        {SPARKS.map((spark) => (
          <b key={spark} />
        ))}
      </div>
      <SiteHeader />
      <main>
        <div className="card">
          {/* Another pose is another bird, which rises again. */}
          <div key={pose} className="perch" data-pose={pose}>
            <Phoenix pose={pose} size={300} />
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
