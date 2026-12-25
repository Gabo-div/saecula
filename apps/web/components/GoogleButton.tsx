'use client'

import Script from 'next/script'
import { useCallback, useEffect, useRef } from 'react'
import { useSettings } from '@/lib/settings'

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID

export const googleEnabled = Boolean(CLIENT_ID)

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
export function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const place = useRef<HTMLDivElement>(null)
  const language = useSettings((s) => s.language)
  const latest = useRef(onToken)
  useEffect(() => {
    latest.current = onToken
  })

  const draw = useCallback(() => {
    const google = window.google?.accounts.id
    if (!google || !CLIENT_ID || !place.current) return
    google.initialize({ client_id: CLIENT_ID, callback: (response) => latest.current(response.credential) })
    google.renderButton(place.current, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      width: Math.min(place.current.clientWidth, 400),
      // Google does not know Latin.
      locale: language === 'la' ? 'es' : language,
    })
  }, [language])
  useEffect(draw, [draw])

  return (
    <>
      <Script src="https://accounts.google.com/gsi/client" onReady={draw} />
      <div ref={place} className="google" />
    </>
  )
}
