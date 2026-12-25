'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth-store'

function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { email, role, clear } = useAuth()

  const links = [
    { href: '/admin/grafo', label: 'Grafo' },
    { href: '/admin/nodos', label: 'Nodos' },
    { href: '/admin/textos', label: 'Textos' },
    { href: '/admin/comentarios', label: 'Comentarios' },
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
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={pathname.startsWith(l.href) ? 'active' : ''}>
          {l.label}
        </Link>
      ))}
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
    <div className="admin admin-shell">
      <Sidebar />
      <main className="admin-main">{children}</main>
    </div>
  )
}
