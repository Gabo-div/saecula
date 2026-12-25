'use client'

import { useState } from 'react'
import { useSettings } from '@/lib/settings'
import BibleReader from './BibleReader'

// LastChapter opens the Bible where it was left in this browser.
export default function LastChapter() {
  const [{ book, chapter }] = useState(() => useSettings.getState())
  return <BibleReader book={book} chapter={chapter} verse={null} />
}
