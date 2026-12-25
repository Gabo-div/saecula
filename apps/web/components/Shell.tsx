'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  mdiAccountCircle,
  mdiBookCross,
  mdiBookmark,
  mdiBookOpen,
  mdiCalendarBlank,
  mdiCandle,
  mdiCompass,
  mdiFire,
  mdiHomeVariant,
  mdiMessageProcessing,
  mdiShieldCrown,
} from '@mdi/js'
import { useAuth } from '@/lib/auth-store'
import { useMounted } from '@/lib/hooks'
import { loginPathFor } from '@/lib/login'
import { startSession } from '@/lib/session'
import { useStreak } from '@/lib/streak'
import { Phoenix, PhoenixAvatar } from './Phoenix'
import { Icon } from './ui'

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const router = useRouter()
  const pathname = usePathname()
  const mounted = useMounted()
  const token = useAuth((s) => s.token)
  const isAdmin = useAuth((s) => s.role === 'admin')
  const streak = useStreak((s) => s.current)

  useEffect(() => {
    if (token) startSession()
    else if (mounted) router.replace(loginPathFor(window.location.pathname + window.location.search) ?? '/login')
  }, [mounted, token, router])

  if (!mounted || !token) return null

  // On a phone the bar has room for the first five; the others are on the home page,
  // and the panel of the admins on the profile.
  const places = [
    { href: '/hoy', icon: mdiHomeVariant, name: t('home.title') },
    { href: '/biblia', icon: mdiBookCross, name: t('tabs.bible') },
    { href: '/catecismo', icon: mdiBookOpen, name: t('tabs.catechism') },
    { href: '/calendario', icon: mdiCalendarBlank, name: t('tabs.calendar') },
    { href: '/santos', icon: mdiCompass, name: t('tabs.saints') },
    { href: '/oracion', icon: mdiCandle, name: t('home.prayers') },
    { href: '/preguntar', icon: mdiMessageProcessing, name: t('chat.title') },
    { href: '/guardado', icon: mdiBookmark, name: t('bookmarks.title') },
  ]
  const current = (href: string) => (pathname.startsWith(href) ? 'page' : undefined)

  return (
    <div className="shell">
      <nav className="rail" aria-label={t('web.menu')}>
        <Link className="bird" href="/hoy" aria-hidden="true" tabIndex={-1}>
          <PhoenixAvatar size={52} />
        </Link>
        {places.map((p) => (
          <Link key={p.href} href={p.href} aria-current={current(p.href)}>
            <Icon path={p.icon} size={24} />
            <span>{p.name}</span>
          </Link>
        ))}
        {isAdmin && (
          <Link href="/admin">
            <Icon path={mdiShieldCrown} size={24} />
            <span>Admin</span>
          </Link>
        )}
        <div className="end">
          <Link href="/racha" aria-current={current('/racha')} aria-label={`${t('streak.title')}: ${streak ?? 0}`}>
            <Icon path={mdiFire} size={22} />
            {streak ?? 0}
          </Link>
          <Link href="/perfil" aria-current={current('/perfil')} aria-label={t('profile.title')}>
            <Icon path={mdiAccountCircle} size={32} />
          </Link>
        </div>
      </nav>
      {children}
      <DayDone />
    </div>
  )
}

// DayDone celebrates the first reading or prayer of the day without getting in its way.
function DayDone() {
  const { t } = useTranslation()
  const count = useStreak((s) => s.celebrate)
  useEffect(() => {
    if (count === null) return
    const timer = setTimeout(() => useStreak.setState({ celebrate: null }), 8000)
    return () => clearTimeout(timer)
  }, [count])
  return (
    <div className="day-done" role="status">
      {count !== null && (
        <button type="button" onClick={() => useStreak.setState({ celebrate: null })}>
          <Phoenix pose="party" size={92} />
          <span>
            <strong>{t('streak.completedTitle')}</strong>
            {t('streak.keepGoing')}
          </span>
          <b>
            <Icon path={mdiFire} size={30} />
            {count}
          </b>
        </button>
      )}
    </div>
  )
}
