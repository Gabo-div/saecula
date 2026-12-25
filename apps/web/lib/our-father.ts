import type { LanguageCode } from '@saecula/contracts'
import { PRAYERS } from '@saecula/contracts/src/prayers'

// The Catechism closes its comment on the prayer with a paragraph for each line. These
// are its words, here because the pages open to everyone cannot ask the server.
export const PARAGRAPHS = [
  { number: 2802, verse: '6:9' },
  { number: 2858, verse: '6:9' },
  { number: 2859, verse: '6:10' },
  { number: 2860, verse: '6:10' },
  { number: 2861, verse: '6:11' },
  { number: 2862, verse: '6:12' },
  { number: 2863, verse: '6:13' },
  { number: 2864, verse: '6:13' },
]

export const SUMMARIES: Record<LanguageCode, string[]> = {
  es: [
    '“Que estás en el cielo” no designa un lugar, sino la majestad de Dios y su presencia en el corazón de los justos. El cielo, la Casa del Padre, constituye la verdadera patria hacia donde tendemos y a la que ya pertenecemos.',
    'Al pedir: “Santificado sea tu Nombre” entramos en el plan de Dios, la santificación de su Nombre —revelado a Moisés, después en Jesús— por nosotros y en nosotros, lo mismo que en toda nación y en cada hombre.',
    'En la segunda petición, la Iglesia tiene principalmente a la vista el retorno de Cristo y la venida final del Reino de Dios. También ora por el crecimiento del Reino de Dios en el “hoy” de nuestras vidas.',
    'En la tercera petición, rogamos al Padre que una nuestra voluntad a la de su Hijo para realizar su Plan de salvación en la vida del mundo.',
    'En la cuarta petición, al decir “danos”, expresamos, en comunión con nuestros hermanos, nuestra confianza filial en nuestro Padre del cielo. “Nuestro pan” designa el alimento terrenal necesario para la subsistencia de todos y significa también el Pan de Vida: Palabra de Dios y Cuerpo de Cristo. Se recibe en el “hoy” de Dios, como el alimento indispensable, lo más esencial del Festín del Reino que anticipa la Eucaristía.',
    'La quinta petición implora para nuestras ofensas la misericordia de Dios, la cual no puede penetrar en nuestro corazón si no hemos sabido perdonar a nuestros enemigos, a ejemplo y con la ayuda de Cristo.',
    'Al decir: “No nos dejes caer en la tentación”, pedimos a Dios que no nos permita tomar el camino que conduce al pecado. Esta petición implora el Espíritu de discernimiento y de fuerza; solicita la gracia de la vigilancia y la perseverancia final.',
    'En la última petición, “y líbranos del mal”, el cristiano pide a Dios, con la Iglesia, que manifieste la victoria, ya conquistada por Cristo, sobre el “príncipe de este mundo”, sobre Satanás, el ángel que se opone personalmente a Dios y a su plan de salvación.',
  ],
  en: [
    '"Who art in heaven" does not refer to a place but to God\'s majesty and his presence in the hearts of the just. Heaven, the Father\'s house, is the true homeland toward which we are heading and to which, already, we belong.',
    'By asking "hallowed be thy name" we enter into God\'s plan, the sanctification of his name - revealed first to Moses and then in Jesus - by us and in us, in every nation and in each man.',
    'By the second petition, the Church looks first to Christ\'s return and the final coming of the Reign of God. It also prays for the growth of the Kingdom of God in the "today" of our own lives.',
    'In the third petition, we ask our Father to unite our will to that of his Son, so as to fulfill his plan of salvation in the life of the world.',
    'In the fourth petition, by saying "give us," we express in communion with our brethren our filial trust in our heavenly Father. "Our daily bread" refers to the earthly nourishment necessary to everyone for subsistence, and also to the Bread of Life: the Word of God and the Body of Christ. It is received in God\'s "today," as the indispensable, (super-) essential nourishment of the feast of the coming Kingdom anticipated in the Eucharist.',
    'The fifth petition begs God\'s mercy for our offences, mercy which can penetrate our hearts only if we have learned to forgive our enemies, with the example and help of Christ.',
    'When we say "lead us not into temptation" we are asking God not to allow us to take the path that leads to sin. This petition implores the Spirit of discernment and strength; it requests the grace of vigilance and final perseverance.',
    'In the last petition, "but deliver us from evil," Christians pray to God with the Church to show forth the victory, already won by Christ, over the "ruler of this world," Satan, the angel personally opposed to God and to his plan of salvation.',
  ],
  la: [
    '« Qui es in caelis » quemdam locum non denotat, sed maiestatem Dei et Eius in iustorum corde praesentiam. Caelum, Patris mansio, veram constituit patriam ad quam tendimus et ad quam iam pertinemus.',
    'Petentes: « Sanctificetur Nomen Tuum » ingredimur Dei consilium, sanctificationem Eius Nominis — revelati Moysi, deinde in Iesu — a nobis et in nobis, sicut etiam in omni gente et in unoquoque homine.',
    'Secunda petitione, Ecclesia reditum Christi et finalem Regni Dei Adventum praecipue intendit. Etiam orat pro Regni Dei incremento in nostrarum vitarum « hodie ».',
    'In tertia petitione, Patrem nostrum precamur ut nostram voluntatem cum illa coniungat Filii Sui ad Suum salutis consilium in vita mundi adimplendum.',
    'In quarta petitione, dicentes « Da nobis », in communione cum fratribus nostris, nostram filialem exprimimus fiduciam erga Patrem nostrum caelestem. « Panem nostrum » nutrimentum indicat terrestre ad omnium subsistentiam necessarium atque etiam vitae significat Panem: Verbum Dei et corpus Christi. Recipitur in « Hodie » Dei, tamquam nutrimentum pernecessarium, (super-)substantiale Convivii Regni, quod Eucharistia anticipat.',
    'Quinta petitio pro nostris offensis misericordiam postulat Dei, quae nostrum cor nequit penetrare, nisi nostris inimicis indulgere didicimus secundum Christi exemplum et cum Eius adiutorio.',
    'Cum dicimus « Ne nos inducas in tentationem », Deum rogamus ne permittat nos viam aggredi quae ad peccatum ducit. Haec petitio Spiritum implorat discretionis et roboris; gratiam efflagitat vigilantiae et finalem perseverantiam.',
    'In ultima petitione, « Sed libera nos a Malo », christianus Deum cum Ecclesia precatur, ut victoriam, iam a Christo obtentam, de « principe huius mundi », de Satana, angelo qui se personaliter Deo Eiusque salutis consilio opponit, manifestet.',
  ],
}

// Lines of the prayer that go on with the one before: "on earth as it is in heaven" and
// "as we forgive those who trespass against us".
const CONTINUES = [4, 7]

export function prayerLines(language: LanguageCode): { lines: string[]; amen: string } {
  const lines: string[] = []
  const printed = PRAYERS.find((p) => p.id === 'our-father')!.text[language].split('\n')
  printed.slice(0, -1).forEach((text, i) => {
    if (CONTINUES.includes(i)) lines[lines.length - 1] += `\n${text}`
    else lines.push(text)
  })
  return { lines, amen: printed.at(-1)! }
}
