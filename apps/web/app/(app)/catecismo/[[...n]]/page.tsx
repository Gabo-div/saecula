import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CatechismReader from '@/components/reader/CatechismReader'

export const metadata: Metadata = { title: 'Catecismo' }

export default async function Page({ params }: { params: Promise<{ n?: string[] }> }) {
  const number = Number((await params).n?.[0] ?? 1)
  if (!Number.isInteger(number) || number < 1 || number > 2865) notFound()
  return <CatechismReader number={number} />
}
