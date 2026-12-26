'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiKey, ApiKeysResponse, CreatedApiKey, LanguageCode } from '@saecula/contracts'
import { EDITIONS } from '@saecula/shared/src/data/editions'
import { ACCENT_KEYS, ACCENTS } from '@saecula/shared/src/theme/colors'
import { PhoenixAvatar } from '@/components/Phoenix'
import { Field, Problem, Segmented } from '@/components/ui'
import { accountApi, api, errorStatus } from '@/lib/api'
import { useAuth } from '@/lib/auth-store'
import { useLoad } from '@/lib/hooks'
import { LANGUAGES } from '@/lib/i18n'
import { fetchTranslations } from '@/lib/library'
import { privacyHref } from '@/lib/paths'
import { endAccount } from '@/lib/session'
import { useSettings } from '@/lib/settings'

export default function Profile() {
  const { t } = useTranslation()
  const router = useRouter()
  const { email, role } = useAuth()
  const { language, mode, accent, translationId, change } = useSettings()
  const translations = useLoad(fetchTranslations, []).data?.translations ?? []

  const signOut = () => {
    endAccount()
    router.push('/')
  }

  return (
    <main className="wide profile">
      <header>
        <PhoenixAvatar size={104} />
        <h1>{t('profile.title')}</h1>
        <p>{email}</p>
      </header>

      <div className="halves">
        <section>
          <h2>{t('settings.title')}</h2>
          <div className="setting">
            <h3>{t('settings.theme')}</h3>
            <Segmented
              label={t('settings.theme')}
              options={(['dark', 'amoled', 'light'] as const).map((m) => ({ value: m, label: t(`settings.${m}`) }))}
              value={mode}
              onChange={(value) => change({ mode: value })}
            />
          </div>
          <div className="setting">
            <h3>{t('settings.accent')}</h3>
            <div className="swatches">
              {ACCENT_KEYS.map((key, i) => (
                <button
                  key={key}
                  type="button"
                  style={{ background: ACCENTS[key].bright }}
                  aria-label={`${t('settings.accent')} ${i + 1}`}
                  aria-pressed={key === accent}
                  onClick={() => change({ accent: key })}
                />
              ))}
            </div>
          </div>
          <div className="setting">
            <h3>{t('settings.language')}</h3>
            <Segmented<LanguageCode>
              label={t('settings.language')}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
              value={language}
              onChange={(value) => change({ language: value })}
            />
          </div>
          <label className="setting">
            <h3>{t('settings.translation')}</h3>
            <select className="pill" value={translationId} onChange={(e) => change({ translationId: e.target.value })}>
              <option value="">{t('settings.defaultTranslation')}</option>
              {translations.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {EDITIONS[tr.id]?.name ?? tr.id}
                </option>
              ))}
            </select>
          </label>
          <ApiKeys />
        </section>

        <section>
          <h2>{t('profile.help')}</h2>
          <Feedback />
          <p>
            <Link href={privacyHref(language)}>{t('profile.privacy')}</Link>
          </p>
          <h2>{t('profile.account')}</h2>
          <div className="row">
            <button type="button" className="pill" onClick={signOut}>
              {t('profile.signOut')}
            </button>
            {role === 'admin' && (
              <Link className="pill" href="/admin">
                Admin
              </Link>
            )}
          </div>
          <p className="goodbye">
            <Link href="/eliminar-cuenta">{t('deleteAccount.title')}</Link> {t('web.profile.deleteText')}
          </p>
        </section>
      </div>
    </main>
  )
}

function Feedback() {
  const { t } = useTranslation()
  const [message, setMessage] = useState('')
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing')

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setState('sending')
    try {
      await accountApi.sendFeedback(message.trim())
      setMessage('')
      setState('sent')
    } catch {
      setState('failed')
    }
  }

  return (
    <form className="feedback" onSubmit={(e) => void send(e)}>
      <label>
        {t('feedback.intro')}
        <textarea
          name="message"
          rows={4}
          maxLength={4000}
          required
          placeholder={t('feedback.message')}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <button className="pill main" disabled={state === 'sending' || !message.trim()}>
        {t('feedback.title')}
      </button>
      {state === 'sent' && <p role="status">{t('feedback.sent')}</p>}
      {state === 'failed' && (
        <p className="wrong" role="alert">
          {t('feedback.error')}
        </p>
      )}
    </form>
  )
}

function ApiKeys() {
  const { t } = useTranslation()
  const keys = useLoad(async () => (await api.get<ApiKeysResponse>('/api/keys')).data.keys, [])
  const [name, setName] = useState('')
  // Shown only this once: the server cannot give it again.
  const [fresh, setFresh] = useState<CreatedApiKey | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      const { data } = await api.post<CreatedApiKey>('/api/keys', { name: name.trim() })
      setFresh(data)
      setCopied(false)
      setName('')
      keys.again()
    } catch (e) {
      setError(t(errorStatus(e) === 409 ? 'apiKeys.tooMany' : 'apiKeys.createError'))
    }
  }

  const revoke = async (key: ApiKey) => {
    if (!window.confirm(`${key.name}: ${t('apiKeys.revokeConfirm')}`)) return
    setError(null)
    await api.delete(`/api/keys/${encodeURIComponent(key.id)}`).catch(() => setError(t('apiKeys.revokeError')))
    keys.again()
  }

  return (
    <details className="advanced">
      <summary>
        {t('apiKeys.title')} <small>{t('apiKeys.advanced')}</small>
      </summary>
      <p>{t('apiKeys.subtitle')}</p>
      {fresh && (
        <div className="fresh">
          <p>{t('apiKeys.copyOnce')}</p>
          <code>{fresh.key}</code>
          <div className="row">
            <button
              type="button"
              className="pill main"
              onClick={() => void navigator.clipboard.writeText(fresh.key).then(() => setCopied(true))}
            >
              {t(copied ? 'apiKeys.copied' : 'apiKeys.copy')}
            </button>
            <button type="button" className="pill raised" onClick={() => setFresh(null)}>
              {t('apiKeys.done')}
            </button>
          </div>
        </div>
      )}
      <form onSubmit={(e) => void create(e)}>
        <Field
          label={t('apiKeys.namePlaceholder')}
          name="keyName"
          maxLength={64}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="pill" disabled={!name.trim()}>
          {t('apiKeys.newKey')}
        </button>
      </form>
      {error && (
        <p className="wrong" role="alert">
          {error}
        </p>
      )}
      {keys.error ? <Problem text={t('apiKeys.loadError')} again={keys.again} /> : null}
      {keys.data?.length === 0 && <p className="quiet">{t('apiKeys.empty')}</p>}
      <ul>
        {keys.data?.map((k) => (
          <li key={k.id}>
            <span>
              <strong>{k.name}</strong> <code>{k.prefix}…</code>
              <small>
                {k.total_calls} {t('apiKeys.calls')}
                {k.total_errors > 0 && `, ${k.total_errors} ${t('apiKeys.errors')}`}
              </small>
            </span>
            <button type="button" className="pill" onClick={() => void revoke(k)}>
              {t('apiKeys.revoke')}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
