import type { Metadata } from 'next'
import Privacy from '@/components/Privacy'

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What data Saecula keeps, what it uses it for and how you can delete it.',
  alternates: { canonical: '/privacy', languages: { es: '/privacidad', en: '/privacy' } },
}

export default function PrivacyPage() {
  return <Privacy lang="en" />
}
