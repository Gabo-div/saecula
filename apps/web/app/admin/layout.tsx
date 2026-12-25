'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I18nextProvider } from 'react-i18next'
import { useAuth } from '@/lib/auth-store'
import { useMounted } from '@/lib/hooks'
import i18n from '@/lib/i18n'
import { loginPathFor } from '@/lib/login'

// The panel is only in Spanish, whatever language the site is in.
const spanish = i18n.cloneInstance({ lng: 'es' })

function Sidebar() {
  const pathname = usePathname()
  const email = useAuth((s) => s.email)

  const links = [
    { href: '/admin', label: 'Inicio' },
    { href: '/admin/diario', label: 'Diario' },
    { href: '/admin/imagenes', label: 'Imágenes' },
    { href: '/admin/santos', label: 'Santos' },
    { href: '/admin/textos', label: 'Textos' },
    { href: '/admin/comentarios', label: 'Comentarios' },
    { href: '/admin/grafo', label: 'Grafo' },
    { href: '/admin/nodos', label: 'Nodos' },
  ]

  return (
    <aside className="admin-sidebar">
      <Link className="brand" href="/admin">
        <span className="brand-mark">S</span>
        Saecula
      </Link>
      <nav aria-label="Panel">
        {links.map((l) => (
          <Link key={l.href} href={l.href} aria-current={pathname === l.href ? 'page' : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="spacer" />
      <div className="user-info">
        <span>{email}</span>
        <Link className="btn btn-small btn-ghost" href="/hoy">
          Volver a la app
        </Link>
      </div>
    </aside>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const mounted = useMounted()
  const token = useAuth((s) => s.token)
  const isAdmin = useAuth((s) => Boolean(s.token) && s.role === 'admin')

  // The backend enforces the role; this only keeps the panel out of the way of
  // whoever cannot use it.
  useEffect(() => {
    if (!mounted || isAdmin) return
    const login = loginPathFor(window.location.pathname + window.location.search) ?? '/login'
    router.replace(token ? '/hoy' : login)
  }, [mounted, token, isAdmin, router])

  if (!mounted || !isAdmin) return null

  return (
    <I18nextProvider i18n={spanish}>
      <div className="admin admin-shell" lang="es">
        <Sidebar />
        <main className="admin-main">{children}</main>
      </div>
    </I18nextProvider>
  )
}
