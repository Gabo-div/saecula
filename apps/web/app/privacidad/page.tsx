import type { Metadata } from 'next'
import Privacy from '@/components/Privacy'

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description: 'Qué datos guarda Saecula, para qué los usa y cómo puedes borrarlos.',
  alternates: { canonical: '/privacidad', languages: { es: '/privacidad', en: '/privacy' } },
}

export default function PrivacyPage() {
  return <Privacy lang="es" />
}
