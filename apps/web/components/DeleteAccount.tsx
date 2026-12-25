'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accountApi, errorStatus, type AccountProof } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { useLoad, useMounted } from '@/lib/hooks'
import { SUPPORT_EMAIL } from '@/lib/paths'
import { endAccount } from '@/lib/session'
import { GoogleButton, googleEnabled } from './GoogleButton'
import { Field, Problem, Spinner } from './ui'

// DeleteAccount is open to everyone: whoever is not signed in reads here how to do it.
export default function DeleteAccount() {
  const { t } = useTranslation()
  const mounted = useMounted()
  const signedIn = useAuth((s) => Boolean(s.token))
  const [done, setDone] = useState(false)

  return (
    <main className="document">
      <h1>{t('deleteAccount.title')}</h1>
      {done ? (
        <p role="status">{t('web.deletion.done')}</p>
      ) : (
        <>
          <p>{t('deleteAccount.intro')}</p>
          {mounted && signedIn ? (
            <Confirm onDone={() => setDone(true)} />
          ) : (
            <Link className="pill main" href="/login?next=%2Feliminar-cuenta">
              {t('web.deletion.signIn')}
            </Link>
          )}
          <p>
            {t('web.deletion.noAccess')} <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>{' '}
            {t('web.deletion.noAccessEnd')}
          </p>
        </>
      )}
    </main>
  )
}

function Confirm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation()
  const { data: account, error: failed, again } = useLoad(accountApi.get, [])
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async (proof: AccountProof) => {
    setBusy(true)
    setError(null)
    try {
      await accountApi.remove(proof)
      onDone()
      endAccount()
    } catch (e) {
      const wrong = 'password' in proof ? 'deleteAccount.wrongPassword' : 'deleteAccount.wrongGoogle'
      setError(t(errorStatus(e) === 403 ? wrong : 'deleteAccount.error'))
      setBusy(false)
    }
  }

  if (failed) return <Problem again={again} />
  if (!account) return <Spinner />
  return (
    <div className="confirm">
      <p>{t('web.deletion.signedInAs', { email: account.email })}</p>
      {account.has_password && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void remove({ password })
          }}
        >
          <Field
            label={t('deleteAccount.password')}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="pill danger" disabled={busy}>
            {t('deleteAccount.confirm')}
          </button>
        </form>
      )}
      {account.has_google && googleEnabled && (
        <>
          <p>{t('deleteAccount.withGoogle')}</p>
          <GoogleButton onToken={(google_id_token) => void remove({ google_id_token })} />
        </>
      )}
      {error && (
        <p className="wrong" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
