// Guided prayers: Rosary (decade form) plus section-based prayers, all trilingual.
import type { PrayerLang } from '@saecula/contracts/src/prayers';

export interface RosaryMystery {
  title: Record<PrayerLang, string>;
}

export interface MysterySet {
  id: 'joyful' | 'sorrowful' | 'glorious' | 'luminous';
  name: Record<PrayerLang, string>;
  days: number[];
  mysteries: RosaryMystery[];
}

export interface GuidedStep {
  label: Record<PrayerLang, string>;
  prayerId?: string;
  body?: Record<PrayerLang, string>;
  repeat?: number;
}

export interface GuidedSection {
  title: Record<PrayerLang, string>;
  steps: GuidedStep[];
}

export interface GuidedPrayer {
  id: string;
  title: Record<PrayerLang, string>;
  subtitle: Record<PrayerLang, string>;
  intro: Record<PrayerLang, string>;
  rosary?: { opening: GuidedStep[]; decade: GuidedStep[]; closing: GuidedStep[] };
  sections?: GuidedSection[];
}

export const MYSTERY_SETS: MysterySet[] = [
  {
    id: 'joyful',
    name: {
      en: 'The Joyful Mysteries',
      es: 'Los Misterios Gozosos',
      la: 'Mysteria Gaudiosa',
    },
    days: [1, 6],
    mysteries: [
      {
        title: {
          en: 'The Annunciation',
          es: 'La Anunciación',
          la: 'Annuntiatio',
        },
      },
      {
        title: {
          en: 'The Visitation',
          es: 'La Visitación',
          la: 'Visitatio',
        },
      },
      {
        title: {
          en: 'The Nativity',
          es: 'El Nacimiento de Jesús',
          la: 'Nativitas',
        },
      },
      {
        title: {
          en: 'The Presentation in the Temple',
          es: 'La Presentación en el Templo',
          la: 'Praesentatio in Templo',
        },
      },
      {
        title: {
          en: 'The Finding in the Temple',
          es: 'El Niño Jesús perdido y hallado en el Templo',
          la: 'Inventio in Templo',
        },
      },
    ],
  },
  {
    id: 'luminous',
    name: {
      en: 'The Luminous Mysteries',
      es: 'Los Misterios Luminosos',
      la: 'Mysteria Luminosa',
    },
    days: [4],
    mysteries: [
      {
        title: {
          en: 'The Baptism in the Jordan',
          es: 'El Bautismo en el Jordán',
          la: 'Baptismus in Iordane',
        },
      },
      {
        title: {
          en: 'The Wedding at Cana',
          es: 'Las Bodas de Caná',
          la: 'Nuptiae in Cana',
        },
      },
      {
        title: {
          en: 'The Proclamation of the Kingdom',
          es: 'El Anuncio del Reino de Dios',
          la: 'Proclamatio Regni Dei',
        },
      },
      {
        title: {
          en: 'The Transfiguration',
          es: 'La Transfiguración',
          la: 'Transfiguratio',
        },
      },
      {
        title: {
          en: 'The Institution of the Eucharist',
          es: 'La Institución de la Eucaristía',
          la: 'Institutio Eucharistiae',
        },
      },
    ],
  },
  {
    id: 'sorrowful',
    name: {
      en: 'The Sorrowful Mysteries',
      es: 'Los Misterios Dolorosos',
      la: 'Mysteria Dolorosa',
    },
    days: [2, 5],
    mysteries: [
      {
        title: {
          en: 'The Agony in the Garden',
          es: 'La Oración en el Huerto',
          la: 'Agonia in Horto',
        },
      },
      {
        title: {
          en: 'The Scourging at the Pillar',
          es: 'La Flagelación',
          la: 'Flagellatio',
        },
      },
      {
        title: {
          en: 'The Crowning with Thorns',
          es: 'La Coronación de Espinas',
          la: 'Coronatio Spinis',
        },
      },
      {
        title: {
          en: 'The Carrying of the Cross',
          es: 'Jesús con la Cruz a cuestas',
          la: 'Baiulatio Crucis',
        },
      },
      {
        title: {
          en: 'The Crucifixion',
          es: 'La Crucifixión y Muerte de Jesús',
          la: 'Crucifixio',
        },
      },
    ],
  },
  {
    id: 'glorious',
    name: {
      en: 'The Glorious Mysteries',
      es: 'Los Misterios Gloriosos',
      la: 'Mysteria Gloriosa',
    },
    days: [0, 3],
    mysteries: [
      {
        title: {
          en: 'The Resurrection',
          es: 'La Resurrección',
          la: 'Resurrectio',
        },
      },
      {
        title: {
          en: 'The Ascension',
          es: 'La Ascensión',
          la: 'Ascensio',
        },
      },
      {
        title: {
          en: 'The Descent of the Holy Spirit',
          es: 'La Venida del Espíritu Santo',
          la: 'Descensus Spiritus Sancti',
        },
      },
      {
        title: {
          en: 'The Assumption of Mary',
          es: 'La Asunción de María',
          la: 'Assumptio Mariae',
        },
      },
      {
        title: {
          en: 'The Coronation of Mary',
          es: 'La Coronación de María',
          la: 'Coronatio Mariae',
        },
      },
    ],
  },
];

export const ROSARY: GuidedPrayer = {
  id: 'rosary',
  title: {
    en: 'The Holy Rosary',
    es: 'El Santo Rosario',
    la: 'Sacratissimum Rosarium',
  },
  subtitle: {
    en: 'A meditation on the life of Christ',
    es: 'Meditación de la vida de Cristo',
    la: 'Meditatio vitae Christi',
  },
  intro: {
    en: 'Begin with the sign of the cross. For each decade, announce the mystery, then pray an Our Father, ten Hail Marys, a Glory Be, and the Fátima Prayer. Conclude with the Hail Holy Queen.',
    es: 'Comienza con la señal de la cruz. En cada decena, anuncia el misterio y reza un Padre Nuestro, diez Ave Marías, un Gloria y la Oración de Fátima. Termina con la Salve.',
    la: 'Incipe signo crucis. In singulis decadibus mysterium enuntia, deinde ora Pater Noster, decem Ave Maria, Gloria Patri et orationem Fatimensem. Conclude Salve Regina.',
  },
  rosary: {
    opening: [
      {
        label: {
          en: 'Sign of the Cross',
          es: 'Señal de la Cruz',
          la: 'Signum Crucis',
        },
        prayerId: 'sign-of-the-cross',
      },
      {
        label: {
          en: "Apostles' Creed",
          es: 'Credo de los Apóstoles',
          la: 'Symbolum Apostolorum',
        },
        prayerId: 'apostles-creed',
      },
      {
        label: {
          en: 'Our Father',
          es: 'Padre Nuestro',
          la: 'Pater Noster',
        },
        prayerId: 'our-father',
      },
      {
        label: {
          en: 'Three Hail Marys',
          es: 'Tres Ave Marías',
          la: 'Tria Ave Maria',
        },
        prayerId: 'hail-mary',
        repeat: 3,
      },
      {
        label: {
          en: 'Glory Be',
          es: 'Gloria',
          la: 'Gloria Patri',
        },
        prayerId: 'glory-be',
      },
    ],
    decade: [
      {
        label: {
          en: 'Our Father',
          es: 'Padre Nuestro',
          la: 'Pater Noster',
        },
        prayerId: 'our-father',
      },
      {
        label: {
          en: 'Ten Hail Marys',
          es: 'Diez Ave Marías',
          la: 'Decem Ave Maria',
        },
        prayerId: 'hail-mary',
        repeat: 10,
      },
      {
        label: {
          en: 'Glory Be',
          es: 'Gloria',
          la: 'Gloria Patri',
        },
        prayerId: 'glory-be',
      },
      {
        label: {
          en: 'Fátima Prayer',
          es: 'Oración de Fátima',
          la: 'Oratio Fatimensis',
        },
        body: {
          en: 'O my Jesus, forgive us our sins, save us from the fires of hell, lead all souls to Heaven, especially those most in need of Thy mercy.',
          es: 'Oh Jesús mío, perdona nuestros pecados, líbranos del fuego del infierno, lleva al cielo a todas las almas, especialmente a las más necesitadas de tu misericordia.',
          la: 'O mi Iesu, dimitte nobis debita nostra, libera nos ab igne inferni, conduc in caelum omnes animas, praesertim illas quae maxime indigent misericordia tua.',
        },
      },
    ],
    closing: [
      {
        label: {
          en: 'Hail Holy Queen',
          es: 'Salve',
          la: 'Salve Regina',
        },
        prayerId: 'hail-holy-queen',
      },
    ],
  },
};

export const ANGELUS: GuidedPrayer = {
  id: 'angelus',
  title: {
    en: 'The Angelus',
    es: 'El Ángelus',
    la: 'Angelus',
  },
  subtitle: {
    en: 'In honor of the Incarnation',
    es: 'En honor de la Encarnación',
    la: 'In honorem Incarnationis',
  },
  intro: {
    en: 'Traditionally prayed at dawn, noon, and dusk, alternating versicle and response, with a Hail Mary after each.',
    es: 'Se reza tradicionalmente al amanecer, al mediodía y al atardecer, alternando versículo y respuesta, con un Ave María después de cada uno.',
    la: 'Traditur oratio mane, meridie et vespere, versiculo et responsorio alternis, Ave Maria post singulos.',
  },
  sections: [
    {
      title: {
        en: 'The Angelus',
        es: 'El Ángelus',
        la: 'Angelus',
      },
      steps: [
        {
          label: {
            en: 'V. / R.',
            es: 'V. / R.',
            la: 'V. / R.',
          },
          body: {
            en: 'The Angel of the Lord declared unto Mary,\nand she conceived of the Holy Spirit.',
            es: 'El Ángel del Señor anunció a María,\ny concibió por obra del Espíritu Santo.',
            la: 'Angelus Domini nuntiavit Mariae,\net concepit de Spiritu Sancto.',
          },
        },
        {
          label: {
            en: 'Hail Mary',
            es: 'Ave María',
            la: 'Ave Maria',
          },
          prayerId: 'hail-mary',
        },
        {
          label: {
            en: 'V. / R.',
            es: 'V. / R.',
            la: 'V. / R.',
          },
          body: {
            en: 'Behold the handmaid of the Lord.\nBe it done unto me according to thy word.',
            es: 'He aquí la esclava del Señor.\nHágase en mí según tu palabra.',
            la: 'Ecce ancilla Domini.\nFiat mihi secundum verbum tuum.',
          },
        },
        {
          label: {
            en: 'Hail Mary',
            es: 'Ave María',
            la: 'Ave Maria',
          },
          prayerId: 'hail-mary',
        },
        {
          label: {
            en: 'V. / R.',
            es: 'V. / R.',
            la: 'V. / R.',
          },
          body: {
            en: 'And the Word was made flesh,\nand dwelt among us.',
            es: 'Y el Verbo se hizo carne,\ny habitó entre nosotros.',
            la: 'Et Verbum caro factum est,\net habitavit in nobis.',
          },
        },
        {
          label: {
            en: 'Hail Mary',
            es: 'Ave María',
            la: 'Ave Maria',
          },
          prayerId: 'hail-mary',
        },
        {
          label: {
            en: 'V. / R.',
            es: 'V. / R.',
            la: 'V. / R.',
          },
          body: {
            en: 'Pray for us, O holy Mother of God,\nthat we may be made worthy of the promises of Christ.',
            es: 'Ruega por nosotros, Santa Madre de Dios,\npara que seamos dignos de alcanzar las promesas de Cristo.',
            la: 'Ora pro nobis, sancta Dei Genetrix,\nut digni efficiamur promissionibus Christi.',
          },
        },
        {
          label: {
            en: 'Let us pray',
            es: 'Oremos',
            la: 'Oremus',
          },
          body: {
            en: 'Pour forth, we beseech thee, O Lord, thy grace into our hearts, that we, to whom the Incarnation of Christ thy Son was made known by the message of an angel, may by his Passion and Cross be brought to the glory of his Resurrection. Through the same Christ our Lord. Amen.',
            es: 'Derrama, Señor, tu gracia en nuestros corazones, para que, quienes hemos conocido, por el anuncio del ángel, la Encarnación de tu Hijo Jesucristo, lleguemos, por su Pasión y su Cruz, a la gloria de la Resurrección. Por el mismo Cristo nuestro Señor. Amén.',
            la: 'Gratiam tuam, quaesumus, Domine, mentibus nostris infunde; ut qui, angelo nuntiante, Christi Filii tui Incarnationem cognovimus, per passionem eius et crucem, ad resurrectionis gloriam perducamur. Per eundem Christum Dominum nostrum. Amen.',
          },
        },
      ],
    },
  ],
};

const STATION_NAMES: RosaryMystery[] = [
  {
    title: {
      en: '1. Jesus is condemned to death',
      es: '1. Jesús es condenado a muerte',
      la: '1. Iesus morte condemnatur',
    },
  },
  {
    title: {
      en: '2. Jesus takes up his cross',
      es: '2. Jesús carga con la cruz',
      la: '2. Iesus crucem accipit',
    },
  },
  {
    title: {
      en: '3. Jesus falls the first time',
      es: '3. Jesús cae por primera vez',
      la: '3. Iesus primum cadit',
    },
  },
  {
    title: {
      en: '4. Jesus meets his mother',
      es: '4. Jesús encuentra a su madre',
      la: '4. Iesus matrem suam obviat',
    },
  },
  {
    title: {
      en: '5. Simon of Cyrene helps Jesus carry the cross',
      es: '5. Simón de Cirene ayuda a Jesús a llevar la cruz',
      la: '5. Simon Cyrenaeus Iesum crucem baiulare adiuvat',
    },
  },
  {
    title: {
      en: '6. Veronica wipes the face of Jesus',
      es: '6. Verónica limpia el rostro de Jesús',
      la: '6. Veronica faciem Iesu tergit',
    },
  },
  {
    title: {
      en: '7. Jesus falls the second time',
      es: '7. Jesús cae por segunda vez',
      la: '7. Iesus iterum cadit',
    },
  },
  {
    title: {
      en: '8. Jesus meets the women of Jerusalem',
      es: '8. Jesús encuentra a las mujeres de Jerusalén',
      la: '8. Iesus mulieres Ierusalem obviat',
    },
  },
  {
    title: {
      en: '9. Jesus falls the third time',
      es: '9. Jesús cae por tercera vez',
      la: '9. Iesus tertium cadit',
    },
  },
  {
    title: {
      en: '10. Jesus is stripped of his garments',
      es: '10. Jesús es despojado de sus vestiduras',
      la: '10. Iesus vestibus spoliatur',
    },
  },
  {
    title: {
      en: '11. Jesus is nailed to the cross',
      es: '11. Jesús es clavado en la cruz',
      la: '11. Iesus cruci affigitur',
    },
  },
  {
    title: {
      en: '12. Jesus dies on the cross',
      es: '12. Jesús muere en la cruz',
      la: '12. Iesus in cruce moritur',
    },
  },
  {
    title: {
      en: '13. Jesus is taken down from the cross',
      es: '13. Jesús es bajado de la cruz',
      la: '13. Iesus de cruce deponitur',
    },
  },
  {
    title: {
      en: '14. Jesus is laid in the tomb',
      es: '14. Jesús es sepultado',
      la: '14. Iesus in sepulcro ponitur',
    },
  },
];

export const STATIONS: GuidedPrayer = {
  id: 'stations',
  title: {
    en: 'Stations of the Cross',
    es: 'Vía Crucis',
    la: 'Via Crucis',
  },
  subtitle: {
    en: "A meditation on Christ's Passion",
    es: 'Meditación de la Pasión de Cristo',
    la: 'Meditatio passionis Christi',
  },
  intro: {
    en: 'At each station, adore Christ with the versicle and response, then pray an Our Father, a Hail Mary, and a Glory Be.',
    es: 'En cada estación, adora a Cristo con el versículo y la respuesta, y luego reza un Padre Nuestro, un Ave María y un Gloria.',
    la: 'In singulis stationibus Christum versiculo et responsorio adora, deinde ora Pater Noster, Ave Maria et Gloria Patri.',
  },
  sections: STATION_NAMES.map((station) => ({
    title: station.title,
    steps: [
      {
        label: {
          en: 'V. / R.',
          es: 'V. / R.',
          la: 'V. / R.',
        },
        body: {
          en: 'We adore you, O Christ, and we bless you.\nBecause by your holy cross you have redeemed the world.',
          es: 'Te adoramos, oh Cristo, y te bendecimos.\nQue por tu santa cruz redimiste al mundo.',
          la: 'Adoramus te, Christe, et benedicimus tibi.\nQuia per sanctam crucem tuam redemisti mundum.',
        },
      },
      {
        label: {
          en: 'Our Father',
          es: 'Padre Nuestro',
          la: 'Pater Noster',
        },
        prayerId: 'our-father',
      },
      {
        label: {
          en: 'Hail Mary',
          es: 'Ave María',
          la: 'Ave Maria',
        },
        prayerId: 'hail-mary',
      },
      {
        label: {
          en: 'Glory Be',
          es: 'Gloria',
          la: 'Gloria Patri',
        },
        prayerId: 'glory-be',
      },
    ],
  })),
};

const MERCY_DECADE_LABELS: Record<PrayerLang, string>[] = [
  { en: 'Decade 1', es: 'Primera decena', la: 'Prima decas' },
  { en: 'Decade 2', es: 'Segunda decena', la: 'Secunda decas' },
  { en: 'Decade 3', es: 'Tercera decena', la: 'Tertia decas' },
  { en: 'Decade 4', es: 'Cuarta decena', la: 'Quarta decas' },
  { en: 'Decade 5', es: 'Quinta decena', la: 'Quinta decas' },
];

export const DIVINE_MERCY: GuidedPrayer = {
  id: 'divine-mercy',
  title: {
    en: 'Divine Mercy Chaplet',
    es: 'Coronilla de la Divina Misericordia',
    la: 'Corona Divinae Misericordiae',
  },
  subtitle: {
    en: 'Trust in the mercy of God',
    es: 'Confianza en la misericordia de Dios',
    la: 'Fiducia in misericordia Dei',
  },
  intro: {
    en: 'Prayed on rosary beads. After the opening prayers, on each decade offer the Eternal Father on the large bead and the pardon plea ten times on the small beads. Conclude with the Trisagion three times.',
    es: 'Se reza con las cuentas del rosario. Tras las oraciones iniciales, en cada decena ofrece el Padre Eterno en la cuenta grande y la súplica diez veces en las cuentas pequeñas. Termina con el Trisagio tres veces.',
    la: 'Oratur globulis rosarii. Post orationes initiales, in singulis decadibus Patrem Aeternum in globulo maiore offer et deprecationem decies in globulis minoribus. Conclude Trisagio ter dicto.',
  },
  sections: [
    {
      title: {
        en: 'Opening',
        es: 'Inicio',
        la: 'Initium',
      },
      steps: [
        {
          label: {
            en: 'Sign of the Cross',
            es: 'Señal de la Cruz',
            la: 'Signum Crucis',
          },
          prayerId: 'sign-of-the-cross',
        },
        {
          label: {
            en: 'Our Father',
            es: 'Padre Nuestro',
            la: 'Pater Noster',
          },
          prayerId: 'our-father',
        },
        {
          label: {
            en: 'Hail Mary',
            es: 'Ave María',
            la: 'Ave Maria',
          },
          prayerId: 'hail-mary',
        },
        {
          label: {
            en: "Apostles' Creed",
            es: 'Credo de los Apóstoles',
            la: 'Symbolum Apostolorum',
          },
          prayerId: 'apostles-creed',
        },
      ],
    },
    ...MERCY_DECADE_LABELS.map((label) => ({
      title: label,
      steps: [
        {
          label: {
            en: 'Eternal Father',
            es: 'Padre Eterno',
            la: 'Pater Aeterne',
          },
          body: {
            en: 'Eternal Father, I offer you the Body and Blood, Soul and Divinity of your dearly beloved Son, our Lord Jesus Christ, in atonement for our sins and those of the whole world.',
            es: 'Padre Eterno, te ofrezco el Cuerpo y la Sangre, el Alma y la Divinidad de tu amadísimo Hijo, nuestro Señor Jesucristo, en expiación de nuestros pecados y los del mundo entero.',
            la: 'Pater Aeterne, offero tibi Corpus et Sanguinem, Animam et Divinitatem dilectissimi Filii tui, Domini nostri Iesu Christi, in propitiatione pro peccatis nostris et totius mundi.',
          },
        },
        {
          label: {
            en: 'For the sake of His sorrowful Passion',
            es: 'Por su dolorosa Pasión',
            la: 'Pro dolorosa Eius passione',
          },
          repeat: 10,
          body: {
            en: 'For the sake of His sorrowful Passion, have mercy on us and on the whole world.',
            es: 'Por su dolorosa Pasión, ten misericordia de nosotros y del mundo entero.',
            la: 'Pro dolorosa Eius passione, miserere nobis et totius mundi.',
          },
        },
      ],
    })),
    {
      title: {
        en: 'Closing',
        es: 'Conclusión',
        la: 'Conclusio',
      },
      steps: [
        {
          label: {
            en: 'Holy God',
            es: 'Dios Santo',
            la: 'Sanctus Deus',
          },
          repeat: 3,
          body: {
            en: 'Holy God, Holy Mighty One, Holy Immortal One, have mercy on us and on the whole world.',
            es: 'Dios Santo, Santo Fuerte, Santo Inmortal, ten misericordia de nosotros y del mundo entero.',
            la: 'Sanctus Deus, Sanctus Fortis, Sanctus Immortalis, miserere nobis et totius mundi.',
          },
        },
      ],
    },
  ],
};

export const CONFESSION: GuidedPrayer = {
  id: 'confession',
  title: {
    en: 'Confession',
    es: 'La Confesión',
    la: 'Confessio',
  },
  subtitle: {
    en: 'Preparing for the sacrament',
    es: 'Preparación para el sacramento',
    la: 'Praeparatio ad sacramentum',
  },
  intro: {
    en: 'A guide to examine your conscience and make a good confession. Sins are confessed to a priest, who gives you God’s forgiveness in the sacrament: this guide does not take its place.',
    es: 'Una guía para examinar tu conciencia y hacer una buena confesión. Los pecados se confiesan a un sacerdote, que te da el perdón de Dios en el sacramento: esta guía no lo sustituye.',
    la: 'Adiumentum ad conscientiam examinandam et ad bene confitendum. Peccata sacerdoti confitenda sunt, qui in sacramento Dei veniam tribuit: hoc adiumentum eius locum non tenet.',
  },
  sections: [
    {
      title: {
        en: 'Examination of conscience',
        es: 'Examen de conciencia',
        la: 'Examen conscientiae',
      },
      steps: [
        {
          label: {
            en: 'Sign of the Cross',
            es: 'Señal de la Cruz',
            la: 'Signum Crucis',
          },
          prayerId: 'sign-of-the-cross',
        },
        {
          label: {
            en: 'Come, Holy Spirit',
            es: 'Ven, Espíritu Santo',
            la: 'Veni, Sancte Spiritus',
          },
          prayerId: 'come-holy-spirit',
        },
        {
          label: {
            en: 'God first',
            es: 'Dios, lo primero',
            la: 'Deus ante omnia',
          },
          body: {
            en: 'Do I love God above all things, or does something else hold his place?\n\nDo I set aside time to pray?\n\nHave I used his name without respect?\n\nHave I missed Mass on a Sunday or a holy day through my own fault?',
            es: '¿Amo a Dios sobre todas las cosas, o hay algo que ocupa su lugar?\n\n¿Dedico tiempo a la oración?\n\n¿He usado su nombre sin respeto?\n\n¿He faltado a misa por mi culpa un domingo o un día de precepto?',
            la: 'Amone Deum super omnia, an aliquid aliud locum eius tenet?\n\nTempusne orationi tribuo?\n\nNomenne eius sine reverentia adhibui?\n\nMissamne die dominica vel festo de praecepto mea culpa omisi?',
          },
        },
        {
          label: {
            en: 'Family and life',
            es: 'La familia y la vida',
            la: 'Familia et vita',
          },
          body: {
            en: 'Do I honor my parents and care for my family?\n\nHave I hated, insulted, or hurt anyone?\n\nIs there someone I refuse to forgive?\n\nHave I harmed life or health, my own or another’s?',
            es: '¿Honro a mis padres y cuido de mi familia?\n\n¿He odiado, insultado o herido a alguien?\n\n¿Hay alguien a quien no quiero perdonar?\n\n¿He dañado la vida o la salud, la mía o la de otros?',
            la: 'Honorone parentes meos et familiam meam curo?\n\nOdine aliquem, aut contumelia vel vulnere affeci?\n\nEstne aliquis cui ignoscere nolo?\n\nVitaene vel valetudini, meae aut alterius, nocui?',
          },
        },
        {
          label: {
            en: 'Purity and faithfulness',
            es: 'Pureza y fidelidad',
            la: 'Castitas et fidelitas',
          },
          body: {
            en: 'Have I been faithful to my husband, my wife, or my promises?\n\nHave I respected my body and the bodies of others in what I look at, think, and do?',
            es: '¿He sido fiel a mi esposo, a mi esposa o a mis promesas?\n\n¿He respetado mi cuerpo y el de los demás en lo que miro, pienso y hago?',
            la: 'Fuine fidelis coniugi meo vel promissis meis?\n\nCorpusne meum et aliorum reveritus sum aspectu, cogitatione, opere?',
          },
        },
        {
          label: {
            en: 'What belongs to others',
            es: 'Los bienes ajenos',
            la: 'Bona aliena',
          },
          body: {
            en: 'Have I stolen, cheated, or kept what is not mine, without giving it back?\n\nAm I fair in my work and in what I pay?\n\nDo I let envy or greed rule me?\n\nDo I share with those in need?',
            es: '¿He robado, engañado o retenido lo que no es mío, sin devolverlo?\n\n¿Soy justo en mi trabajo y en lo que pago?\n\n¿Me dejo llevar por la envidia o la avaricia?\n\n¿Comparto con quien pasa necesidad?',
            la: 'Furatusne sum, aut fefelli, aut rem alienam retinui neque reddidi?\n\nSumne iustus in labore meo et in solvendo?\n\nInvidiane vel avaritia me regit?\n\nCommunicone bona mea cum egentibus?',
          },
        },
        {
          label: {
            en: 'The truth',
            es: 'La verdad',
            la: 'Veritas',
          },
          body: {
            en: 'Have I lied?\n\nHave I spoken ill of someone, or judged without knowing?\n\nHave I damaged the good name of another and left it so?',
            es: '¿He mentido?\n\n¿He hablado mal de alguien, o he juzgado sin saber?\n\n¿He dañado la fama de otro sin repararla?',
            la: 'Mentitusne sum?\n\nMalene de aliquo locutus sum, aut temere iudicavi?\n\nFamamne alterius laesi neque reparavi?',
          },
        },
        {
          label: {
            en: 'The good left undone',
            es: 'El bien que no hice',
            la: 'Bonum omissum',
          },
          body: {
            en: 'What good could I have done, and did not do?\n\nAm I sorry, and do I want to change with God’s help?',
            es: '¿Qué bien pude hacer y no hice?\n\n¿Me arrepiento, y quiero cambiar con la ayuda de Dios?',
            la: 'Quid boni facere potui neque feci?\n\nPaenitetne me, et volone Deo adiuvante mutari?',
          },
        },
      ],
    },
    {
      title: {
        en: 'With the priest',
        es: 'Con el sacerdote',
        la: 'Coram sacerdote',
      },
      steps: [
        {
          label: {
            en: 'Greeting',
            es: 'Saludo',
            la: 'Salutatio',
          },
          body: {
            en: 'Make the sign of the cross and say:\n\nBless me, Father, for I have sinned. It has been (how long) since my last confession.',
            es: 'Haz la señal de la cruz y di:\n\nAve María Purísima.\n\n(Sin pecado concebida.)\n\nBendígame, Padre, porque he pecado. Hace (cuánto tiempo) que no me confieso.',
            la: 'Signum crucis fac et dic:\n\nBenedic mihi, Pater, quia peccavi. Ab ultima confessione (quantum temporis) praeteriit.',
          },
        },
        {
          label: {
            en: 'Tell your sins',
            es: 'Di tus pecados',
            la: 'Confitere peccata tua',
          },
          body: {
            en: 'Say them simply. Tell every grave sin you remember, what it was and about how many times. The others are good to tell too.\n\nEnd with:\n\nFor these sins, and for those I do not remember, I ask forgiveness.',
            es: 'Dilos con sencillez. Confiesa todos los pecados graves que recuerdes, cuáles fueron y más o menos cuántas veces. También es bueno decir los demás.\n\nTermina con:\n\nDe estos pecados, y de los que no recuerdo, pido perdón.',
            la: 'Simpliciter ea dic. Omnia peccata gravia quorum memor es confitere, qualia fuerint et fere quoties. Cetera quoque confiteri bonum est.\n\nConclude:\n\nDe his peccatis, et de iis quorum memor non sum, veniam peto.',
          },
        },
        {
          label: {
            en: 'Listen',
            es: 'Escucha',
            la: 'Audi',
          },
          body: {
            en: 'The priest may give you advice, and he gives you a penance. If you do not understand something, ask him.',
            es: 'El sacerdote puede darte un consejo y te pone una penitencia. Si no entiendes algo, pregúntale.',
            la: 'Sacerdos consilium dare potest et paenitentiam tibi imponit. Si quid non intellegis, eum interroga.',
          },
        },
        {
          label: {
            en: 'Act of Contrition',
            es: 'Acto de Contrición',
            la: 'Actus Contritionis',
          },
          prayerId: 'act-of-contrition',
        },
        {
          label: {
            en: 'Absolution',
            es: 'Absolución',
            la: 'Absolutio',
          },
          body: {
            en: 'The priest says:\n\nGod, the Father of mercies, through the death and the resurrection of his Son has reconciled the world to himself and sent the Holy Spirit among us for the forgiveness of sins; through the ministry of the Church may God give you pardon and peace, and I absolve you from your sins in the name of the Father, and of the Son, and of the Holy Spirit.\n\nAnswer: Amen.',
            es: 'El sacerdote dice:\n\nDios, Padre misericordioso, que reconcilió consigo al mundo por la muerte y la resurrección de su Hijo y derramó el Espíritu Santo para la remisión de los pecados, te conceda, por el ministerio de la Iglesia, el perdón y la paz. Y yo te absuelvo de tus pecados en el nombre del Padre, y del Hijo, y del Espíritu Santo.\n\nResponde: Amén.',
            la: 'Sacerdos dicit:\n\nDeus, Pater misericordiarum, qui per mortem et resurrectionem Filii sui mundum sibi reconciliavit et Spiritum Sanctum effudit in remissionem peccatorum, per ministerium Ecclesiae indulgentiam tibi tribuat et pacem. Et ego te absolvo a peccatis tuis in nomine Patris, et Filii, et Spiritus Sancti.\n\nResponde: Amen.',
          },
        },
      ],
    },
    {
      title: {
        en: 'Afterwards',
        es: 'Después',
        la: 'Postea',
      },
      steps: [
        {
          label: {
            en: 'Your penance',
            es: 'Tu penitencia',
            la: 'Paenitentia tua',
          },
          body: {
            en: 'Do the penance the priest gave you, today if you can. If you harmed someone, think how you can repair it.',
            es: 'Cumple la penitencia que te puso el sacerdote, hoy mismo si puedes. Si hiciste daño a alguien, piensa cómo repararlo.',
            la: 'Paenitentiam a sacerdote impositam, hodie si potes, perfice. Si cui nocuisti, cogita quomodo damnum repares.',
          },
        },
        {
          label: {
            en: 'Thanksgiving: Psalm 103',
            es: 'Acción de gracias: Salmo 103',
            la: 'Gratiarum actio: Psalmus 103',
          },
          body: {
            en: 'Praise the LORD, my soul,\nand don’t forget all his benefits,\nwho forgives all your sins,\nwho heals all your diseases.\nThe LORD is merciful and gracious,\nslow to anger, and abundant in loving kindness.\nAs far as the east is from the west,\nso far has he removed our transgressions from us.',
            es: 'Bendice, alma mía, al Señor,\ny no olvides sus beneficios.\nÉl perdona todas tus culpas\ny cura todas tus enfermedades.\nEl Señor es compasivo y misericordioso,\nlento a la ira y rico en clemencia.\nComo dista el oriente del ocaso,\nasí aleja de nosotros nuestros delitos.',
            la: 'Benedic, anima mea, Domino\net noli oblivisci omnes retributiones eius.\nQui propitiatur omnibus iniquitatibus tuis,\nqui sanat omnes infirmitates tuas.\nMiserator et misericors Dominus,\nlonganimis et multae misericordiae.\nQuantum distat ortus ab occidente,\nlonge fecit a nobis iniquitates nostras.',
          },
        },
      ],
    },
  ],
};

export const COMMUNION: GuidedPrayer = {
  id: 'communion',
  title: {
    en: 'Holy Communion',
    es: 'La Comunión',
    la: 'Sancta Communio',
  },
  subtitle: {
    en: 'Before and after receiving',
    es: 'Antes y después de comulgar',
    la: 'Ante et post Communionem',
  },
  intro: {
    en: 'Prayers to prepare for Communion and to give thanks for it. To receive, one must be in the grace of God and have fasted for an hour. Anyone aware of a grave sin goes to confession first.',
    es: 'Oraciones para prepararse a comulgar y para dar gracias. Para recibir la Comunión hay que estar en gracia de Dios y guardar una hora de ayuno. Quien tenga conciencia de un pecado grave debe confesarse antes.',
    la: 'Orationes ad Communionem praeparandam et ad gratias agendas. Ad communicandum oportet in Dei gratia esse et unam horam ieiunare. Qui peccati gravis conscius est, prius confiteatur.',
  },
  sections: [
    {
      title: {
        en: 'Before Communion',
        es: 'Antes de comulgar',
        la: 'Ante Communionem',
      },
      steps: [
        {
          label: {
            en: 'Act of Faith',
            es: 'Acto de Fe',
            la: 'Actus Fidei',
          },
          prayerId: 'act-of-faith',
        },
        {
          label: {
            en: 'Act of Hope',
            es: 'Acto de Esperanza',
            la: 'Actus Spei',
          },
          prayerId: 'act-of-hope',
        },
        {
          label: {
            en: 'Act of Love',
            es: 'Acto de Caridad',
            la: 'Actus Caritatis',
          },
          prayerId: 'act-of-love',
        },
        {
          label: {
            en: 'Lord, I am not worthy',
            es: 'Señor, no soy digno',
            la: 'Domine, non sum dignus',
          },
          body: {
            en: 'Lord, I am not worthy\nthat you should enter under my roof,\nbut only say the word\nand my soul shall be healed.',
            es: 'Señor, no soy digno\nde que entres en mi casa,\npero una palabra tuya\nbastará para sanarme.',
            la: 'Domine, non sum dignus,\nut intres sub tectum meum,\nsed tantum dic verbo\net sanabitur anima mea.',
          },
        },
      ],
    },
    {
      title: {
        en: 'After Communion',
        es: 'Después de comulgar',
        la: 'Post Communionem',
      },
      steps: [
        {
          label: {
            en: 'In silence',
            es: 'En silencio',
            la: 'In silentio',
          },
          body: {
            en: 'Jesus is with you. Stay with him for a while without hurrying: thank him, tell him what you carry in your heart, and pray to him for others.',
            es: 'Jesús está contigo. Quédate un rato con él, sin prisa: dale gracias, cuéntale lo que llevas en el corazón y pídele por los demás.',
            la: 'Iesus tecum est. Mane cum eo paulisper sine festinatione: gratias ei age, dic ei quae in corde geris, et pro aliis eum ora.',
          },
        },
        {
          label: {
            en: 'Soul of Christ',
            es: 'Alma de Cristo',
            la: 'Anima Christi',
          },
          prayerId: 'anima-christi',
        },
        {
          label: {
            en: 'Suscipe of Saint Ignatius',
            es: 'Tomad, Señor, y Recibid',
            la: 'Suscipe',
          },
          prayerId: 'suscipe',
        },
      ],
    },
  ],
};

export const GUIDED: GuidedPrayer[] = [ROSARY, ANGELUS, STATIONS, DIVINE_MERCY, CONFESSION, COMMUNION];

// mysterySetFor is the set of mysteries prayed on a date, by the phone's own
// weekday: the Rosary is an evening prayer, when UTC is already on tomorrow.
export function mysterySetFor(date: Date): MysterySet {
  return MYSTERY_SETS.find((s) => s.days.includes(date.getDay())) ?? MYSTERY_SETS[0];
}
