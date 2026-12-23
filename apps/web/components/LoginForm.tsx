'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { authApi, apiErrorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { safeNext } from '@/lib/login'

interface LoginFormProps {
  title: string
  subtitle: string
  // Where to go when the URL names no page to return to.
  home: string
  adminOnly?: boolean
}

export default function LoginForm({ title, subtitle, home, adminOnly }: LoginFormProps) {
  const router = useRouter()
  const { setSession } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await authApi.login(email, password)
      if (adminOnly && res.user.role !== 'admin') {
        setError('Esta cuenta no tiene permisos de administrador.')
        return
      }
      setSession({ token: res.token, email: res.user.email, role: res.user.role })
      router.push(safeNext(new URLSearchParams(window.location.search).get('next'), home))
      router.refresh()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <h1>{title}</h1>
        <p className="sub">{subtitle}</p>
        {error && <div className="error">{error}</div>}
        <div className="form-grid">
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </label>
          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading ? 'Ingresando…' : 'Ingresar'}
          </button>
        </div>
        <p className="status-line" style={{ marginTop: 14 }}>
          <Link href="/">← Volver a la landing</Link>
        </p>
      </form>
    </div>
  )
}
