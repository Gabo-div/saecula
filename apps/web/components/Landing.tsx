'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiBookCross, mdiBookOpen, mdiCalendarBlank, mdiCandle, mdiGooglePlay, mdiMessageProcessing } from '@mdi/js'
import fire from '@art/phoenix/pictures/fire@4x.webp'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { PRAYER_ART } from '@/lib/art'
import { useAuth } from '@/lib/auth-store'
import { useSettings } from '@/lib/settings'
import { privacyHref, SUPPORT_EMAIL } from '@/lib/paths'
import { Decade } from './landing/Decade'
import { HomePhone, Laptop, Phone } from './landing/Devices'
import { OurFather } from './landing/OurFather'
import { Paintings } from './landing/Paintings'
import { NextDates, YearWheel } from './landing/YearWheel'
import { Phoenix, PhoenixAvatar } from './Phoenix'
import { SiteHeader } from './SiteHeader'
import { Icon } from './ui'

const QUESTIONS = ['cost', 'official', 'wrong', 'private', 'languages', 'leave'] as const
const CARDS = [
  { name: 'bible', icon: mdiBookCross },
  { name: 'catechism', icon: mdiBookOpen },
  { name: 'mass', icon: mdiCalendarBlank },
  { name: 'prayer', icon: mdiCandle },
  { name: 'ask', icon: mdiMessageProcessing },
] as const
const REEL = [
  { screen: 'bible', word: 'tabs.bible' },
  { screen: 'prayers', word: 'home.prayers' },
  { screen: 'saint', word: 'tabs.saints' },
  { screen: 'calendar', word: 'tabs.calendar' },
] as const

export default function Landing() {
  const { t } = useTranslation()
  const router = useRouter()
  const token = useAuth((s) => s.token)
  const { language, accent } = useSettings()
  // The page is built once and served on any day, so only the browser knows the date.
  const [today, setToday] = useState<string | null>(null)
  useEffect(() => setToday(todayLocalISO()), [])
  useEffect(() => {
    if (token) router.replace('/hoy')
  }, [token, router])

  return (
    <div className="landing">
      <SiteHeader>
        <nav>
          <a href="#dentro">{t('web.landing.inside')}</a>
          <a href="#pinturas">{t('web.landing.paintings')}</a>
          <a href="#fenix">{t('onboarding.whyTitle')}</a>
          <a href="#preguntas">{t('web.landing.faqTitle')}</a>
        </nav>
        <Link className="pill main" href="/login">
          {t('login.signIn')}
        </Link>
      </SiteHeader>

      <main className="hero">
        <div>
          <h1>{t('web.landing.title')}</h1>
          <div className="row">
            <Link className="pill main big" href="/login?mode=register">
              {t('web.landing.create')}
            </Link>
            <DownloadButton />
          </div>
          <Link className="have" href="/login">
            {t('web.landing.haveAccount')}
          </Link>
        </div>
        <div className="held">
          <HomePhone />
        </div>
        <div className="aside">
          <p>{t('web.landing.text')}</p>
          <strong>2865</strong>
          <p>{t('web.landing.numbers')}</p>
        </div>
        <div className="panel">
          <div className="moving" aria-hidden="true">
            <span>{t('web.landing.words')}</span>
            <span>{t('web.landing.words')}</span>
          </div>
          <p>{t('web.landing.panel')}</p>
        </div>
      </main>

      <section className="promise" id="dentro">
        <div className="arches" aria-hidden="true">
          {CARDS.slice(0, 4).map(({ name, icon }) => (
            <span key={name}>
              <Icon path={icon} size={44} />
            </span>
          ))}
        </div>
        <h2>{t('web.landing.promiseTitle')}</h2>
        <p>{t('web.landing.promiseText')}</p>
        <Laptop screen="today-wide" />
      </section>

      <section className="cards">
        <h2>{t('web.landing.cardsTitle')}</h2>
        <ul>
          {CARDS.map(({ name, icon }) => (
            <li key={name}>
              <Icon path={icon} size={26} />
              <div>
                <h3>{t(`web.landing.cards.${name}`)}</h3>
                <p>{t(`web.landing.cards.${name}Text`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="show">
        <h2>{t('web.landing.phoneTitle')}</h2>
        <p>{t('web.landing.phoneText')}</p>
        <DownloadButton />
        <div className="reel">
          <div>
            <Phone
              screens={REEL.map((r) => r.screen)}
              alts={REEL.map((r) => t(`web.landing.screens.${r.screen}`))}
            />
            <ul>
              {REEL.map(({ screen, word }, i) => (
                <li key={screen} style={{ '--i': i } as CSSProperties}>
                  <strong>{t(word)}</strong>
                  <p>{t(`web.landing.phones.${screen}`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="reading">
        <h2>{t('web.landing.prayerTitle')}</h2>
        <p>{t('web.landing.prayerText')}</p>
        <OurFather />
        <p className="quiet">{t('web.landing.prayerMore')}</p>
        <Laptop screen="bible-wide" />
      </section>

      <section className="year">
        {today ? <YearWheel today={today} /> : <div className="wheel" />}
        <div>
          <h2>{t('web.landing.yearTitle')}</h2>
          <p>{t('web.landing.yearText')}</p>
          {today && <NextDates today={today} />}
        </div>
      </section>

      <section className="gallery" id="pinturas">
        <h2>{t('web.landing.paintingsTitle')}</h2>
        <p>{t('web.landing.paintingsText')}</p>
        <Paintings />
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
        <h2>{t('web.landing.askTitle')}</h2>
        <p>{t('web.landing.askText')}</p>
        <figure>
          <p>{t('web.landing.question')}</p>
          <div>
            <PhoenixAvatar size={52} />
            <p>{t('web.landing.answer')}</p>
            <p>
              <strong>CCC 969</strong> <strong>CCC 971</strong>
            </p>
          </div>
        </figure>
      </section>

      <section className="why" id="fenix">
        <Phoenix pose="rise" size={340} />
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

      {/* The fire keeps its night in every theme. */}
      <section className="begin" data-mode="dark" data-accent={accent}>
        <img src={fire.src} alt="" width={fire.width} height={fire.height} loading="lazy" />
        <img src={fire.src} alt="" width={fire.width} height={fire.height} loading="lazy" />
        <img src={fire.src} alt="" width={fire.width} height={fire.height} loading="lazy" />
        <h2>{t('web.landing.closeTitle')}</h2>
        <p>{t('web.landing.closeText')}</p>
        <div className="row">
          <Link className="pill main big" href="/login?mode=register">
            {t('web.landing.create')}
          </Link>
          <DownloadButton />
        </div>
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

function DownloadButton() {
  const { t } = useTranslation()
  return (
    <Link className="pill big get" href="/descargar">
      {t('web.landing.download')}
      <Icon path={mdiGooglePlay} size={20} />
    </Link>
  )
}
