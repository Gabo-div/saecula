'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { mdiBookCross, mdiCalendarBlank, mdiCandle, mdiGooglePlay, mdiMessageProcessing } from '@mdi/js'
import { useAuth } from '@/lib/auth-store'
import { useSettings } from '@/lib/settings'
import { privacyHref, SUPPORT_EMAIL } from '@/lib/paths'
import { FirePlate } from './FirePlate'
import { Phoenix } from './Phoenix'
import { SiteHeader } from './SiteHeader'
import { Icon } from './ui'

export default function Landing() {
  const { t } = useTranslation()
  const router = useRouter()
  const token = useAuth((s) => s.token)
  const language = useSettings((s) => s.language)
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
                {t('login.createAccount')}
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
            <a href="#que">{t('web.landing.what')}</a>
            <a href="#fenix">{t('onboarding.whyTitle')}</a>
            <Link href={privacyHref(language)}>{t('profile.privacy')}</Link>
          </nav>
        </section>
        <FirePlate pose="hello" />
      </div>

      <section className="what" id="que">
        <h2>{t('web.landing.what')}</h2>
        <dl>
          {(
            [
              [mdiBookCross, 'bible'],
              [mdiCandle, 'pray'],
              [mdiMessageProcessing, 'ask'],
              [mdiCalendarBlank, 'year'],
            ] as const
          ).map(([icon, key]) => (
            <div key={key}>
              <dt>
                <Icon path={icon} size={34} />
                {t(`web.landing.${key}Title`)}
              </dt>
              <dd>{t(`web.landing.${key}Text`)}</dd>
            </div>
          ))}
        </dl>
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

      <footer>
        <span>{t('web.landing.footer')}</span>
        <Link href={privacyHref(language)}>{t('profile.privacy')}</Link>
        <Link href="/eliminar-cuenta">{t('deleteAccount.title')}</Link>
        <a href={`mailto:${SUPPORT_EMAIL}`}>{t('web.landing.contact')}</a>
      </footer>
    </div>
  )
}
