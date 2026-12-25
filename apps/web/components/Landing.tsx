'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiGooglePlay } from '@mdi/js'
import fire from '@art/phoenix/pictures/fire@4x.webp'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { PRAYER_ART } from '@/lib/art'
import { useAuth } from '@/lib/auth-store'
import { useSettings } from '@/lib/settings'
import { privacyHref, SUPPORT_EMAIL } from '@/lib/paths'
import { FirePlate } from './FirePlate'
import { Decade } from './landing/Decade'
import { OurFather } from './landing/OurFather'
import { NextDates, YearWheel } from './landing/YearWheel'
import { Phoenix, PhoenixAvatar } from './Phoenix'
import { SiteHeader } from './SiteHeader'
import { Icon } from './ui'

const QUESTIONS = ['cost', 'official', 'wrong', 'private', 'languages', 'leave'] as const

export default function Landing() {
  const { t } = useTranslation()
  const router = useRouter()
  const token = useAuth((s) => s.token)
  const language = useSettings((s) => s.language)
  // The page is built once and served on any day, so only the browser knows the date.
  const [today, setToday] = useState<string | null>(null)
  useEffect(() => setToday(todayLocalISO()), [])
  useEffect(() => {
    if (token) router.replace('/hoy')
  }, [token, router])

  return (
    <div className="landing">
      <div className="arrive">
        <section>
          <SiteHeader />
          <main>
            <h1>{t('web.landing.title')}</h1>
            <p>{t('web.landing.text')}</p>
            <div className="row">
              <Link className="pill main big" href="/login?mode=register">
                {t('web.landing.create')}
              </Link>
              <Link className="pill big" href="/login">
                {t('web.landing.haveAccount')}
              </Link>
            </div>
            <p className="play">
              <Icon path={mdiGooglePlay} size={20} />
              {t('web.landing.play')}
            </p>
          </main>
          <nav>
            <a href="#dentro">{t('web.landing.inside')}</a>
            <a href="#fenix">{t('onboarding.whyTitle')}</a>
            <a href="#preguntas">{t('web.landing.faqTitle')}</a>
          </nav>
        </section>
        <FirePlate pose="hello" />
      </div>

      <section className="lord" id="dentro">
        <h2>{t('web.landing.prayerTitle')}</h2>
        <p>{t('web.landing.prayerText')}</p>
        <OurFather />
        <p className="quiet">{t('web.landing.prayerMore')}</p>
      </section>

      <section className="year">
        {today ? <YearWheel today={today} /> : <div className="wheel" />}
        <div>
          <h2>{t('web.landing.yearTitle')}</h2>
          <p>{t('web.landing.yearText')}</p>
          {today && <NextDates today={today} />}
        </div>
      </section>

      <section className="rosary">
        <div>
          <h2>{t('web.landing.prayTitle')}</h2>
          <p>{t('web.landing.prayText')}</p>
          <Decade today={today} />
        </div>
        <img src={PRAYER_ART.rosary} alt="" width={520} height={657} loading="lazy" />
      </section>

      <section className="asking">
        <div>
          <h2>{t('web.landing.askTitle')}</h2>
          <p>{t('web.landing.askText')}</p>
        </div>
        <figure>
          <p className="asked">{t('web.landing.question')}</p>
          <div>
            <PhoenixAvatar size={44} />
            <p>
              {t('web.landing.answer')} <strong>CCC 969</strong> <strong>CCC 971</strong>
            </p>
          </div>
        </figure>
      </section>

      <section className="why" id="fenix">
        <Phoenix pose="rise" size={420} />
        <div>
          <h2>{t('onboarding.whyTitle')}</h2>
          <p>{t('onboarding.whyText')}</p>
          <p>{t('onboarding.riseText')}</p>
          <blockquote className="serif">
            {t('onboarding.riseVerse')}
            <cite>{t('onboarding.riseReference')}</cite>
          </blockquote>
        </div>
      </section>

      <section className="faq" id="preguntas">
        <h2>{t('web.landing.faqTitle')}</h2>
        <div>
          {QUESTIONS.map((key) => (
            <details key={key}>
              <summary>{t(`web.landing.faq.${key}`)}</summary>
              <p>{t(`web.landing.faq.${key}Text`)}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="begin">
        <img src={fire.src} alt="" loading="lazy" />
        <img src={fire.src} alt="" loading="lazy" />
        <img src={fire.src} alt="" loading="lazy" />
        <h2>{t('web.landing.closeTitle')}</h2>
        <p>{t('web.landing.closeText')}</p>
        <Link className="pill main big" href="/login?mode=register">
          {t('web.landing.create')}
        </Link>
      </section>

      <footer>
        <span>{t('web.landing.footer')}</span>
        <Link href={privacyHref(language)}>{t('profile.privacy')}</Link>
        <Link href="/eliminar-cuenta">{t('deleteAccount.title')}</Link>
        <a href={`mailto:${SUPPORT_EMAIL}`}>{t('web.landing.contact')}</a>
      </footer>
    </div>
  )
}
