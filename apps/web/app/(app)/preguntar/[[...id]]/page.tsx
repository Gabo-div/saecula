import type { Metadata } from 'next'
import Chat from '@/components/screens/Chat'

export const metadata: Metadata = { title: 'Preguntar' }

type Props = { params: Promise<{ id?: string[] }>; searchParams: Promise<{ q?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const id = (await params).id?.[0]
  const { q = '' } = await searchParams
  return <Chat key={id ?? q} id={id} question={q} />
}
