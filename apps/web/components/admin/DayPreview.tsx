import type { CatechismParagraph, Celebration } from '@saecula/contracts'
import { verseProse } from '@saecula/shared/src/lib/verseText'
import { Rank } from '@/components/Rank'

interface DayPreviewProps {
  celebration: Celebration | undefined
  picture: string
  passage: { reference: string; text: string } | null
  paragraphs: CatechismParagraph[]
}

// DayPreview is a day as the app shows it.
export default function DayPreview({ celebration, picture, passage, paragraphs }: DayPreviewProps) {
  return (
    <div className="day-preview">
      <figure className={picture ? '' : 'none'}>
        {picture ? <img src={picture} alt="" /> : <p>Sin imagen propia: la app pone una de la rotación.</p>}
      </figure>
      <div>
        {celebration && (
          <>
            <h3>{celebration.name}</h3>
            <Rank celebration={celebration} />
          </>
        )}
        {passage && (
          <blockquote>
            {verseProse(passage.text)}
            <cite>{passage.reference}</cite>
          </blockquote>
        )}
        {paragraphs.map((p) => (
          <p className="ccc" key={p.number}>
            <strong>CCC {p.number}</strong> {p.text}
          </p>
        ))}
      </div>
    </div>
  )
}
