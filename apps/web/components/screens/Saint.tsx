'use client'

import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { mdiChevronLeft } from '@mdi/js'
import { capitalize } from '@saecula/shared/src/lib/text'
import { Icon, Problem, Spinner } from '@/components/ui'
import { errorStatus } from '@/lib/api'
import { useLoad } from '@/lib/hooks'
import { fetchSaint } from '@/lib/library'
import { useSettings } from '@/lib/settings'
import { titleSize } from './Today'

export default function Saint({ id }: { id: string }) {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const { data: saint, error, again } = useLoad(() => fetchSaint(id), [id, language])

  const year = (y: number) => (y < 0 ? t('web.saints.bc', { year: -y }) : String(y))
  const life = [saint?.born, saint?.died].filter((y) => y !== undefined).map(year)

  return (
    <main className="saint">
      <section>
        <Link className="back" href="/santos">
          <Icon path={mdiChevronLeft} />
          {t('saints.title')}
        </Link>
        {error ? (
          errorStatus(error) === 404 ? (
            <p className="quiet">{t('saints.noDetail')}</p>
          ) : (
            <Problem text={t('saints.loadError')} again={again} />
          )
        ) : !saint ? (
          <Spinner />
        ) : (
          <>
            <h1 className={titleSize(saint.name)}>{saint.name}</h1>
            <p className="office">
              {capitalize(saint.title || t(saint.role === 'father' ? 'saints.roleFather' : 'saints.roleSaint'))}
            </p>
            {life.length > 0 && <p className="life">{life.join(' – ')}</p>}
            {saint.works.length > 0 && (
              <>
                <h2>{t('saints.works')}</h2>
                <ul className="works">
                  {saint.works.map((w) => (
                    <li key={w.id} className="serif">
                      {w.title}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>
      {saint?.image_url && (
        <figure className="plate">
          <img src={saint.image_url} alt={saint.name} />
        </figure>
      )}
    </main>
  )
}
