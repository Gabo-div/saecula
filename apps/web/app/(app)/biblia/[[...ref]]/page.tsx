import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import BibleReader from '@/components/reader/BibleReader'
import LastChapter from '@/components/reader/LastChapter'

export const metadata: Metadata = { title: 'Biblia' }

type Props = { params: Promise<{ ref?: string[] }>; searchParams: Promise<{ v?: string }> }

export default async function Page({ params, searchParams }: Props) {
  const { ref } = await params
  if (!ref) return <LastChapter />
  const [book, chapter = '1'] = ref
  if (!/^[1-3]?[A-Z]{2,3}$/.test(book) || !/^\d{1,3}$/.test(chapter)) notFound()
  const { v } = await searchParams
  return <BibleReader book={book} chapter={Number(chapter)} verse={v && /^[\dA-Z]{3}\.\d+\.\d+$/.test(v) ? v : null} />
}
