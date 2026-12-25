import type { Metadata } from 'next'
import SignIn from '@/components/SignIn'

export const metadata: Metadata = { title: 'Entrar' }

export default function LoginPage() {
  return <SignIn />
}
