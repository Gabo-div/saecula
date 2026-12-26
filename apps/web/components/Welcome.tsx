'use client'

import { useRouter } from 'next/navigation'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiBookCross, mdiCalendarBlank, mdiCandle, mdiFire, mdiMessageProcessing } from '@mdi/js'
import { weekdayInitials } from '@saecula/shared/src/lib/dates'
import { LOCALES } from '@/lib/i18n'
import { safeNext } from '@/lib/login'
import { useSettings } from '@/lib/settings'
import { Arrival } from './Arrival'
import type { Pose } from './Phoenix'
import { Icon } from './ui'

const POSES: Pose[] = ['hello', 'read', 'rise', 'pray', 'party']
const LAST = POSES.length - 1

// What Saecula is and why its mascot is a phoenix, for whoever has just joined.
export default function Welcome() {
  const { t } = useTranslation()
  const router = useRouter()
  const language = useSettings((s) => s.language)
  const [step, setStep] = useState(0)

  const leave = () => router.replace(safeNext(new URLSearchParams(window.location.search).get('next'), '/hoy'))

  const steps = [
    {
      title: t('onboarding.helloTitle'),
      body: <p>{t('onboarding.helloText')}</p>,
    },
    {
      title: t('onboarding.doTitle'),
      body: (
        <ul className="does">
          {[
            [mdiBookCross, t('onboarding.doRead')],
            [mdiCandle, t('onboarding.doPray')],
            [mdiMessageProcessing, t('onboarding.doAsk')],
            [mdiCalendarBlank, t('onboarding.doFollow')],
          ].map(([icon, text]) => (
            <li key={icon}>
              <Icon path={icon} />
              {text}
            </li>
          ))}
        </ul>
      ),
    },
    {
      title: t('onboarding.whyTitle'),
      body: <p>{t('onboarding.whyText')}</p>,
    },
    {
      title: t('onboarding.riseTitle'),
      body: (
        <>
          <p>{t('onboarding.riseText')}</p>
          <blockquote className="serif">
            {t('onboarding.riseVerse')}
            <cite>{t('onboarding.riseReference')}</cite>
          </blockquote>
        </>
      ),
    },
    {
      title: t('onboarding.streakTitle'),
      body: (
        <>
          <p>{t('onboarding.streakText')}</p>
          <ol className="week" aria-hidden="true">
            {weekdayInitials(LOCALES[language]).map((day, i) => (
              <li key={i} style={{ '--day': i } as CSSProperties}>
                <Icon path={mdiFire} size={26} />
                {day}
              </li>
            ))}
          </ol>
        </>
      ),
    },
  ]

  return (
    <Arrival pose={POSES[step]} heat={0.3 + (0.7 * step) / LAST}>
      <div className="story" aria-live="polite">
        <div key={step}>
          <h1>{steps[step].title}</h1>
          {steps[step].body}
        </div>
      </div>
      <ol className="steps">
        {steps.map(({ title }, i) => (
          <li key={title}>
            <button
              type="button"
              aria-label={title}
              aria-current={i === step ? 'step' : undefined}
              onClick={() => setStep(i)}
            >
              {i <= step ? <Icon path={mdiFire} size={24} /> : <i />}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="pill main" onClick={() => (step < LAST ? setStep(step + 1) : leave())}>
        {t(step < LAST ? 'onboarding.next' : 'web.welcome.start')}
      </button>
      <div className="others">
        <button type="button" disabled={step === LAST} onClick={leave}>
          {t('onboarding.skip')}
        </button>
      </div>
    </Arrival>
  )
}
