'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  mdiAccountOutline,
  mdiBookmarkOutline,
  mdiCandle,
  mdiExportVariant,
  mdiFire,
  mdiMessageProcessingOutline,
} from '@mdi/js'
import { todayLocalISO } from '@saecula/shared/src/lib/dates'
import { verseProse } from '@saecula/shared/src/lib/verseText'
import { Rank } from '@/components/Rank'
import { useReadingName } from '@/components/readings'
import { ShareDialog } from '@/components/ShareDialog'
import { Dialog, Icon, Problem, Spinner } from '@/components/ui'
import { DEFAULT_PICTURE } from '@/lib/art'
import { DAY_AND_MONTH, showDate } from '@/lib/dates'
import { useLoad } from '@/lib/hooks'
import { fetchBackground, fetchCalendarDay, fetchDailyVerse, fetchReadings } from '@/lib/library'
import { entityHref, paragraphHref } from '@/lib/paths'
import { useSettings } from '@/lib/settings'
import { useStreak } from '@/lib/streak'

// Names go from "Navidad" to "La Dedicación de la Basílica de Letrán".
export const titleSize = (name: string) =>
  name.length <= 10 ? 'huge' : name.length <= 22 ? 'large' : name.length <= 45 ? 'medium' : 'small'

const orNull = <T,>(part: Promise<T>) => part.catch(() => null)

export default function Today() {
  const { t } = useTranslation()
  const { language, translationId } = useSettings()
  const streak = useStreak((s) => s.current)
  const readingName = useReadingName()
  const [sharing, setSharing] = useState(false)
  const [whole, setWhole] = useState(false)
  const date = todayLocalISO()

  // Each part is worth showing without the others.
  const { data, again } = useLoad(async () => {
    const [verse, calendar, readings] = await Promise.all([
      orNull(fetchDailyVerse(date)),
      orNull(fetchCalendarDay(date)),
      orNull(fetchReadings(date)),
    ])
    const picture = verse?.image_url
      ? { url: verse.image_url, attribution: verse.attribution }
      : await orNull(fetchBackground())
    return { verse, calendar, readings, picture }
  }, [date, language, translationId])

  const [main, ...others] = data?.calendar?.celebrations ?? []
  const saints = others.filter((c) => c.sanctoral).map((c) => c.name)
  const title = main?.name ?? t('home.title')
  const verse = data?.verse
  const text = verse ? verseProse(verse.verses.map((v) => v.text).join(' ')) : ''
  const paragraph = verse?.catechism_paragraphs[0]
  const credits = data?.picture?.attribution
  const picture = data && <img src={data.picture?.url ?? DEFAULT_PICTURE} alt="" />

  return (
    <main className="today">
      <section className="left">
        <p className="date">{showDate(date, language, DAY_AND_MONTH)}</p>
        <h1 className={titleSize(title)}>{title}</h1>
        {main && <Rank celebration={main} />}
        {saints.length > 0 && <p className="also">{t('web.home.alsoToday', { names: saints.join(', ') })}</p>}

        {!data ? (
          <Spinner />
        ) : verse ? (
          <>
            <p className={`serif verse ${text.length > 330 ? 'long' : text.length > 180 ? 'middle' : ''}`}>{text}</p>
            <div className="ref">
              <strong>{verse.reference}</strong>
              <Link className="pill main" href={entityHref(verse.verses[0].entity_id)!}>
                {t('web.home.readChapter')}
              </Link>
              <button type="button" className="pill" onClick={() => setSharing(true)}>
                <Icon path={mdiExportVariant} size={19} />
                {t('bookmarks.share')}
              </button>
            </div>
          </>
        ) : (
          <Problem again={again} />
        )}

        <nav className="quick">
          <Link href="/oracion">
            <Icon path={mdiCandle} size={26} />
            {t('home.prayers')}
          </Link>
          <Link href="/preguntar">
            <Icon path={mdiMessageProcessingOutline} size={26} />
            {t('home.ask')}
          </Link>
          <Link href="/guardado">
            <Icon path={mdiBookmarkOutline} size={26} />
            {t('bookmarks.title')}
          </Link>
        </nav>

        {data && (
          <div className="two">
            {paragraph && (
              <Link className="paragraph-of-day" href={paragraphHref(paragraph.number)}>
                <h2>
                  {t('home.dailyCatechism')} <strong>CCC {paragraph.number}</strong>
                </h2>
                <p className="serif">{paragraph.text}</p>
              </Link>
            )}
            <div className="reads">
              <h2>{t('web.home.massReadings')}</h2>
              {data.readings ? (
                data.readings.readings
                  .filter((r) => !r.alternative)
                  .map((r) => (
                    <Link key={`${r.type}${r.reference}`} href={`/calendario?d=${date}`}>
                      {r.reference}
                      <span>{readingName(r)}</span>
                    </Link>
                  ))
              ) : (
                <p className="quiet">{t('web.home.noReadings')}</p>
              )}
            </div>
          </div>
        )}
      </section>

      <figure className="plate">
        {credits ? (
          <button type="button" aria-label={t('home.picture')} onClick={() => setWhole(true)}>
            {picture}
          </button>
        ) : (
          picture
        )}
      </figure>
      <div className="corner">
        <Link href="/racha" aria-label={t('streak.title')}>
          <Icon path={mdiFire} size={20} />
          {streak ?? 0}
        </Link>
        <Link href="/perfil" aria-label={t('profile.title')}>
          <Icon path={mdiAccountOutline} />
        </Link>
      </div>
      {whole && (
        <Dialog title={t('home.picture')} onClose={() => setWhole(false)}>
          <figure className="whole">
            {picture}
            <figcaption>{credits}</figcaption>
          </figure>
        </Dialog>
      )}
      {sharing && verse && (
        <ShareDialog reference={verse.reference} text={text} onClose={() => setSharing(false)} />
      )}
    </main>
  )
}
