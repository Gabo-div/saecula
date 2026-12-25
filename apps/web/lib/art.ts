import hero from '@art/default-hero.jpg'
import angelus from '@art/prayers/angelus.jpg'
import communion from '@art/prayers/communion.jpg'
import confession from '@art/prayers/confession.jpg'
import mercy from '@art/prayers/divine-mercy.jpg'
import rosary from '@art/prayers/rosary.jpg'
import stations from '@art/prayers/stations.jpg'

export const DEFAULT_PICTURE = hero.src

// Public domain: Sassoferrato, Leonardo, Velázquez, Raphael, Rembrandt and Caravaggio.
export const PRAYER_ART: Record<string, string> = {
  rosary: rosary.src,
  angelus: angelus.src,
  stations: stations.src,
  'divine-mercy': mercy.src,
  confession: confession.src,
  communion: communion.src,
}
