'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { HomePhone } from './landing/Devices'

export default function Download() {
  const { t } = useTranslation()
  return (
    <main className="document download">
      <div>
        <h1>{t('web.download.title')}</h1>
        <p>{t('web.download.text')}</p>
        <p>{t('web.download.meanwhile')}</p>
        <Link className="pill main" href="/hoy">
          {t('web.download.browser')}
        </Link>
      </div>
      <HomePhone />
    </main>
  )
}
