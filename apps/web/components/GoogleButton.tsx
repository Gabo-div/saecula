'use client'

import Script from 'next/script'
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import logo from '@art/google.png'
import { useSettings } from '@/lib/settings'

interface GoogleId {
  initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: Record<string, string | number>) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

// The button is Google's own: it only hands over the token to whoever clicks on it.
// Without a client id Google draws none, so a disabled one keeps its place.
export function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  const { t } = useTranslation()
  const place = useRef<HTMLDivElement>(null)
  const language = useSettings((s) => s.language)
  const latest = useRef({ onToken, language })
  const drawnIn = useRef<string>(undefined)
  useEffect(() => {
    latest.current = { onToken, language }
  })

  // The script calls the first one it was given, so it reads what is current.
  const draw = useCallback(() => {
    const { language } = latest.current
    const google = window.google?.accounts.id
    // The script and the page can be ready in any order, and both ask for it.
    if (!google || !clientId || !place.current || drawnIn.current === language) return
    drawnIn.current = language
    google.initialize({ client_id: clientId, callback: (response) => latest.current.onToken(response.credential) })
    google.renderButton(place.current, {
      type: 'standard',
      theme: place.current.closest<HTMLElement>('[data-mode]')?.dataset.mode === 'light' ? 'outline' : 'outline_dark',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      width: Math.min(place.current.clientWidth, 400),
      // Google does not know Latin.
      locale: language === 'la' ? 'es' : language,
    })
  }, [clientId])
  useEffect(draw, [draw, language])

  if (!clientId)
    return (
      <button type="button" className="google-off" disabled>
        <img src={logo.src} alt="" width={22} height={22} />
        {t('login.google')}
      </button>
    )
  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" onReady={draw} />
      <div ref={place} className="google" />
    </>
  )
}
