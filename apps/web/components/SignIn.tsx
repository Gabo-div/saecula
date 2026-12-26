'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { signInErrorKey } from '@saecula/shared/src/lib/signInError'
import { authApi, errorStatus } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { safeNext, welcomePathFor } from '@/lib/login'
import { privacyHref } from '@/lib/paths'
import type { AuthResponse } from '@/lib/types'
import { Arrival } from './Arrival'
import { GoogleButton } from './GoogleButton'
import type { Pose } from './Phoenix'
import { Field } from './ui'

type Mode = 'login' | 'register' | 'verify' | 'forgot' | 'reset'

const SCENES: Record<Mode, { pose: Pose; heat: number }> = {
  login: { pose: 'hello', heat: 0.6 },
  register: { pose: 'rise', heat: 0.8 },
  verify: { pose: 'talk', heat: 0.7 },
  forgot: { pose: 'rest', heat: 0.2 },
  reset: { pose: 'read', heat: 0.4 },
}

export default function SignIn() {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const token = useAuth((s) => s.token)
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isNew = useRef(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'register') setMode('register')
  }, [])
  // Also for whoever comes here already signed in.
  useEffect(() => {
    if (!token) return
    const next = safeNext(new URLSearchParams(window.location.search).get('next'), '/hoy')
    router.replace(isNew.current ? welcomePathFor(next) : next)
  }, [token, router])

  const go = (to: Mode) => {
    setError(null)
    setMode(to)
  }

  const enter = ({ token, user, first_sign_in }: AuthResponse) => {
    isNew.current = Boolean(first_sign_in)
    useAuth.getState().setSession({ token, email: user.email, role: user.role })
  }

  const attempt = async (action: () => Promise<void>, explain: (e: unknown) => string) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(explain(e))
    } finally {
      setBusy(false)
    }
  }
  const said = (e: unknown) => t(signInErrorKey(errorStatus(e)))
  const badCode = () => t('login.invalidCode')

  const actions: Record<Mode, () => Promise<void>> = {
    login: () =>
      attempt(async () => enter(await authApi.login(email, password)), (e) => {
        if (errorStatus(e) !== 403) return said(e)
        setMode('verify')
        return t('login.emailNotVerified')
      }),
    register: () =>
      attempt(async () => {
        await authApi.register(email, password)
        setMode('verify')
      }, said),
    verify: () => attempt(async () => enter(await authApi.confirmVerifyCode(email, code)), badCode),
    forgot: () =>
      attempt(async () => {
        await authApi.forgotPassword(email)
        setMode('reset')
      }, said),
    reset: () =>
      attempt(async () => {
        await authApi.resetPassword(email, code, newPassword)
        setPassword('')
        setCode('')
        setMode('login')
      }, badCode),
  }

  const withGoogle = (idToken: string) =>
    void attempt(async () => enter(await authApi.loginWithGoogle(idToken)), (e) =>
      t(errorStatus(e) === 409 ? 'login.googleConflict' : 'login.googleFailed'),
    )

  const signing = mode === 'login' || mode === 'register'
  const [title, intro, action] = {
    login: [t('web.login.title'), '', t('login.signIn')],
    register: [t('web.login.registerTitle'), '', t('login.createAccount')],
    verify: [t('login.verifyTitle'), t('login.verifySubtitle'), t('login.confirmCode')],
    forgot: [t('login.forgotTitle'), t('login.forgotSubtitle'), t('login.sendResetCode')],
    reset: [t('login.forgotTitle'), t('login.resetSubtitle'), t('login.resetPassword')],
  }[mode]

  const codeField = (
    <Field
      label={t('login.codePlaceholder')}
      name="code"
      className="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      required
      autoFocus
      placeholder="000000"
      value={code}
      onChange={(e) => setCode(e.target.value)}
    />
  )

  return (
    <Arrival {...SCENES[mode]}>
      <h1>{title}</h1>
      {intro && <p>{intro}</p>}
      {signing && (
        <>
          <GoogleButton onToken={withGoogle} />
          <p className="or">{t('web.login.or')}</p>
        </>
      )}
      <form
        // Each step is a new form, or the browser would offer the email as a code.
        key={signing ? 'sign' : mode}
        onSubmit={(e) => {
          e.preventDefault()
          void actions[mode]()
        }}
      >
        {(signing || mode === 'forgot') && (
          <Field
            label={t('login.email')}
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t('login.emailExample')}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value.trim())}
          />
        )}
        {signing && (
          <Field
            label={t('login.password')}
            hint={mode === 'register' ? t('web.login.passwordHint') : undefined}
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={t(mode === 'login' ? 'login.yourPassword' : 'login.createPassword')}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {(mode === 'verify' || mode === 'reset') && codeField}
        {mode === 'reset' && (
          <Field
            label={t('login.newPassword')}
            hint={t('web.login.passwordHint')}
            name="newPassword"
            type="password"
            autoComplete="new-password"
            placeholder={t('login.createPassword')}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        )}
        {error && (
          <p className="wrong" role="alert">
            {error}
          </p>
        )}
        <button className="pill main" disabled={busy}>
          {action}
        </button>
        {mode === 'register' && (
          <p className="agree">
            {t('web.login.agree')} <Link href={privacyHref(i18n.language)}>{t('profile.privacy')}</Link>.
          </p>
        )}
      </form>

      <div className="others">
        {mode === 'login' && (
          <button type="button" onClick={() => go('forgot')}>
            {t('login.forgotPassword')}
          </button>
        )}
        {signing && (
          <button type="button" onClick={() => go(mode === 'login' ? 'register' : 'login')}>
            {t(mode === 'login' ? 'login.noAccount' : 'login.haveAccount')}
          </button>
        )}
        {mode === 'verify' && (
          <button type="button" disabled={busy} onClick={() => void attempt(() => authApi.requestVerifyCode(email), said)}>
            {t('login.resendCode')}
          </button>
        )}
        {!signing && (
          <button type="button" onClick={() => go('login')}>
            {t('login.backToLogin')}
          </button>
        )}
      </div>
    </Arrival>
  )
}
