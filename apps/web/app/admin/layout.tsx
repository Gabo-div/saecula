'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { I18nextProvider } from 'react-i18next'
import { useAuth } from '@/lib/auth-store'
import i18n from '@/lib/i18n'

// The panel is only in Spanish, whatever language the site is in.
const spanish = i18n.cloneInstance({ lng: 'es' })

function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { email, role, clear } = useAuth()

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

  function logout() {
    clear()
    router.push('/admin/login')
  }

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
        <span>rol: {role}</span>
        <button className="btn btn-small btn-ghost" onClick={logout}>
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const onLogin = usePathname() === '/admin/login'
  const isAdmin = useAuth((s) => Boolean(s.token) && s.role === 'admin')
  // The stored session is only readable in the browser, so the first render
  // must match the server's before deciding anything.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // The backend enforces the role; this only keeps the panel out of the way of
  // whoever cannot use it.
  useEffect(() => {
    if (mounted && !isAdmin && !onLogin) router.replace('/admin/login')
  }, [mounted, isAdmin, onLogin, router])

  if (onLogin) return <div className="admin">{children}</div>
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
