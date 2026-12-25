import embers from '@art/phoenix/pictures/embers@4x.webp'
import fire from '@art/phoenix/pictures/fire@4x.webp'
import { Phoenix, type Pose } from './Phoenix'

// Ignis over its fire, on the pages where one arrives.
export function FirePlate({ pose }: { pose: Pose }) {
  return (
    <div className="plate fire" aria-hidden="true">
      <img className="flames" src={fire.src} alt="" />
      <i />
      <Phoenix pose={pose} size={480} />
      <img className="embers" src={embers.src} alt="" />
    </div>
  )
}
