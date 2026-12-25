'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiChevronLeft, mdiChevronRight } from '@mdi/js'
import type { LanguageCode } from '@saecula/contracts'
import { GUIDED, MYSTERY_SETS, mysterySetFor } from '@saecula/shared/src/data/guided'
import { guidedSteps, pick, shortName } from '@saecula/shared/src/lib/guidedSteps'
import { Phoenix } from '@/components/Phoenix'
import { Icon, IconButton, Segmented } from '@/components/ui'
import { PRAYER_ART } from '@/lib/art'
import { LANGUAGES } from '@/lib/i18n'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'

export default function GuidedPrayer({ id }: { id: string }) {
  const { t } = useTranslation()
  const prayer = GUIDED.find((g) => g.id === id)!
  const language = useSettings((s) => s.language)
  const [chosen, setLang] = useState<LanguageCode | null>(null)
  const lang = chosen ?? language
  const [set, setSet] = useState(() => mysterySetFor(new Date()))
  // Which step and which of its beads; null before it begins.
  const [place, setPlace] = useState<{ step: number; bead: number } | null>(null)
  const steps = useMemo(() => guidedSteps(prayer, set, lang, t('prayers.order')), [prayer, set, lang, t])
  const begin = () => setPlace({ step: 0, bead: 1 })
  const step = place && steps[place.step]
  const finished = place !== null && !step

  useEffect(() => {
    if (finished) void useStreak.getState().checkin('prayer')
  }, [finished])

  const advance = useCallback(
    () =>
      setPlace((p) => {
        if (!p || !steps[p.step]) return p
        return p.bead < steps[p.step].beads ? { ...p, bead: p.bead + 1 } : { step: p.step + 1, bead: 1 }
      }),
    [steps],
  )
  const back = useCallback(
    () =>
      setPlace((p) => {
        if (!p || (p.step === 0 && p.bead === 1)) return p
        return p.bead > 1 ? { ...p, bead: p.bead - 1 } : { step: p.step - 1, bead: 1 }
      }),
    [],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') advance()
      if (e.key === 'ArrowLeft') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance, back])

  return (
    <main className="guided">
      <section>
        <Link className="back" href="/oracion">
          <Icon path={mdiChevronLeft} />
          {t('home.prayers')}
        </Link>

        {!place && (
          <div className="intro">
            <h1>{pick(prayer.title, lang)}</h1>
            <Segmented
              label={t('prayers.language')}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
              value={lang}
              onChange={setLang}
            />
            <p className="serif">{pick(prayer.intro, lang)}</p>
            {prayer.rosary && (
              <>
                <h2>{t('prayers.mysteries')}</h2>
                <Segmented
                  label={t('prayers.mysteries')}
                  options={MYSTERY_SETS.map((s) => ({ value: s.id, label: shortName(s, lang) }))}
                  value={set.id}
                  onChange={(chosen) => setSet(MYSTERY_SETS.find((s) => s.id === chosen)!)}
                />
                <ol>
                  {set.mysteries.map((m) => (
                    <li key={m.title.la}>{pick(m.title, lang)}</li>
                  ))}
                </ol>
              </>
            )}
            <button type="button" className="pill main" onClick={begin}>
              {t('prayers.begin')}
            </button>
          </div>
        )}

        {finished && (
          <div className="finished">
            <Phoenix pose="pray" size={240} />
            <h1>{t('prayers.finished')}</h1>
            <p>
              {[pick(prayer.title, lang), prayer.rosary && pick(set.name, lang)].filter(Boolean).join(', ')}
            </p>
            <div className="row">
              <Link className="pill main" href="/hoy">
                {t('prayers.done')}
              </Link>
              <button type="button" className="pill" onClick={begin}>
                {t('prayers.again')}
              </button>
            </div>
          </div>
        )}

        {place && step && (
          <>
            <header className="progress">
              {step.beads > 1 ? (
                <div className="beads" aria-hidden="true">
                  {Array.from({ length: step.beads }, (_, i) => (
                    <i key={i} className={i < place.bead ? 'on' : undefined} />
                  ))}
                </div>
              ) : (
                <progress max={steps.length} value={place.step + 1} aria-label={t('web.prayers.steps')} />
              )}
              <p>
                <span>{step.section}</span>
                <span className="count">
                  {step.beads > 1 ? `${place.bead} / ${step.beads}` : `${place.step + 1} / ${steps.length}`}
                </span>
              </p>
            </header>
            <div className="step" lang={lang} aria-live="polite">
              <h1>{step.label}</h1>
              {step.text && <p className="serif">{step.text}</p>}
            </div>
            <footer>
              <IconButton
                icon={mdiChevronLeft}
                label={t('web.prayers.previous')}
                disabled={place.step === 0 && place.bead === 1}
                onClick={back}
              />
              <button type="button" className="pill main" aria-label={t('web.prayers.next')} onClick={advance}>
                <Icon path={mdiChevronRight} size={30} />
              </button>
            </footer>
          </>
        )}
      </section>
      <figure className="plate">
        <img src={PRAYER_ART[prayer.id]} alt="" />
      </figure>
    </main>
  )
}
