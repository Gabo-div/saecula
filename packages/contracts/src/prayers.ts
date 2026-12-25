// The common prayers, shared by the mobile app and the web so a correction
// reaches both.
export type PrayerLang = 'en' | 'es' | 'la';

export interface Prayer {
  id: string;
  title: Record<PrayerLang, string>;
  text: Record<PrayerLang, string>;
}

export const PRAYERS: Prayer[] = [
  {
    id: 'sign-of-the-cross',
    title: {
      en: 'Sign of the Cross',
      es: 'Señal de la Cruz',
      la: 'Signum Crucis',
    },
    text: {
      en: 'In the name of the Father,\nand of the Son,\nand of the Holy Spirit.\nAmen.',
      es: 'En el nombre del Padre,\ny del Hijo,\ny del Espíritu Santo.\nAmén.',
      la: 'In nomine Patris,\net Filii,\net Spiritus Sancti.\nAmen.',
    },
  },
  {
    id: 'our-father',
    title: {
      en: 'Our Father',
      es: 'Padre Nuestro',
      la: 'Pater Noster',
    },
    text: {
      en: 'Our Father, who art in heaven,\nhallowed be thy name;\nthy kingdom come,\nthy will be done\non earth as it is in heaven.\nGive us this day our daily bread,\nand forgive us our trespasses,\nas we forgive those who trespass against us;\nand lead us not into temptation,\nbut deliver us from evil.\nAmen.',
      es: 'Padre nuestro, que estás en el cielo,\nsantificado sea tu Nombre;\nvenga a nosotros tu reino;\nhágase tu voluntad\nen la tierra como en el cielo.\nDanos hoy nuestro pan de cada día;\nperdona nuestras ofensas,\ncomo también nosotros perdonamos a los que nos ofenden;\nno nos dejes caer en la tentación,\ny líbranos del mal.\nAmén.',
      la: 'Pater noster, qui es in caelis,\nsanctificetur nomen tuum.\nAdveniat regnum tuum.\nFiat voluntas tua,\nsicut in caelo et in terra.\nPanem nostrum quotidianum da nobis hodie,\net dimitte nobis debita nostra,\nsicut et nos dimittimus debitoribus nostris.\nEt ne nos inducas in tentationem,\nsed libera nos a malo.\nAmen.',
    },
  },
  {
    id: 'hail-mary',
    title: {
      en: 'Hail Mary',
      es: 'Ave María',
      la: 'Ave Maria',
    },
    text: {
      en: 'Hail Mary, full of grace,\nthe Lord is with thee;\nblessed art thou amongst women,\nand blessed is the fruit of thy womb, Jesus.\nHoly Mary, Mother of God,\npray for us sinners,\nnow and at the hour of our death.\nAmen.',
      es: 'Dios te salve, María, llena eres de gracia,\nel Señor es contigo;\nbendita tú eres entre todas las mujeres,\ny bendito es el fruto de tu vientre, Jesús.\nSanta María, Madre de Dios,\nruega por nosotros, pecadores,\nahora y en la hora de nuestra muerte.\nAmén.',
      la: 'Ave Maria, gratia plena,\nDominus tecum.\nBenedicta tu in mulieribus,\net benedictus fructus ventris tui, Iesus.\nSancta Maria, Mater Dei,\nora pro nobis peccatoribus,\nnunc et in hora mortis nostrae.\nAmen.',
    },
  },
  {
    id: 'glory-be',
    title: {
      en: 'Glory Be',
      es: 'Gloria',
      la: 'Gloria Patri',
    },
    text: {
      en: 'Glory be to the Father,\nand to the Son,\nand to the Holy Spirit.\nAs it was in the beginning,\nis now, and ever shall be,\nworld without end.\nAmen.',
      es: 'Gloria al Padre,\ny al Hijo,\ny al Espíritu Santo.\nComo era en el principio,\nahora y siempre,\npor los siglos de los siglos.\nAmén.',
      la: 'Gloria Patri,\net Filio,\net Spiritui Sancto.\nSicut erat in principio,\net nunc, et semper,\net in saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'apostles-creed',
    title: {
      en: "Apostles' Creed",
      es: 'Credo de los Apóstoles',
      la: 'Symbolum Apostolorum',
    },
    text: {
      en: 'I believe in God,\nthe Father almighty,\nCreator of heaven and earth,\nand in Jesus Christ, his only Son, our Lord,\nwho was conceived by the Holy Spirit,\nborn of the Virgin Mary,\nsuffered under Pontius Pilate,\nwas crucified, died and was buried;\nhe descended into hell;\non the third day he rose again from the dead;\nhe ascended into heaven,\nand is seated at the right hand of God the Father almighty;\nfrom there he will come to judge the living and the dead.\nI believe in the Holy Spirit,\nthe holy catholic Church,\nthe communion of saints,\nthe forgiveness of sins,\nthe resurrection of the body,\nand life everlasting.\nAmen.',
      es: 'Creo en Dios,\nPadre todopoderoso,\nCreador del cielo y de la tierra.\nCreo en Jesucristo, su único Hijo, nuestro Señor,\nque fue concebido por obra y gracia del Espíritu Santo,\nnació de Santa María Virgen,\npadeció bajo el poder de Poncio Pilato,\nfue crucificado, muerto y sepultado,\ndescendió a los infiernos,\nal tercer día resucitó de entre los muertos,\nsubió a los cielos\ny está sentado a la derecha de Dios, Padre todopoderoso.\nDesde allí ha de venir a juzgar a vivos y muertos.\nCreo en el Espíritu Santo,\nla santa Iglesia católica,\nla comunión de los santos,\nel perdón de los pecados,\nla resurrección de la carne\ny la vida eterna.\nAmén.',
      la: 'Credo in Deum Patrem omnipotentem,\nCreatorem caeli et terrae.\nEt in Iesum Christum, Filium eius unicum, Dominum nostrum,\nqui conceptus est de Spiritu Sancto,\nnatus ex Maria Virgine,\npassus sub Pontio Pilato,\ncrucifixus, mortuus, et sepultus,\ndescendit ad inferos,\ntertia die resurrexit a mortuis,\nascendit ad caelos,\nsedet ad dexteram Dei Patris omnipotentis,\ninde venturus est iudicare vivos et mortuos.\nCredo in Spiritum Sanctum,\nsanctam Ecclesiam catholicam,\nsanctorum communionem,\nremissionem peccatorum,\ncarnis resurrectionem,\nvitam aeternam.\nAmen.',
    },
  },
  {
    id: 'nicene-creed',
    title: {
      en: 'Nicene Creed',
      es: 'Credo de Nicea',
      la: 'Symbolum Nicaenum',
    },
    text: {
      en: 'I believe in one God,\nthe Father almighty,\nmaker of heaven and earth,\nof all things visible and invisible.\nI believe in one Lord Jesus Christ,\nthe Only Begotten Son of God,\nborn of the Father before all ages.\nGod from God, Light from Light,\ntrue God from true God,\nbegotten, not made, consubstantial with the Father;\nthrough him all things were made.\nFor us men and for our salvation\nhe came down from heaven,\nand by the Holy Spirit was incarnate of the Virgin Mary,\nand became man.\nFor our sake he was crucified under Pontius Pilate,\nhe suffered death and was buried,\nand rose again on the third day\nin accordance with the Scriptures.\nHe ascended into heaven\nand is seated at the right hand of the Father.\nHe will come again in glory\nto judge the living and the dead\nand his kingdom will have no end.\nI believe in the Holy Spirit, the Lord, the giver of life,\nwho proceeds from the Father and the Son,\nwho with the Father and the Son is adored and glorified,\nwho has spoken through the prophets.\nI believe in one, holy, catholic and apostolic Church.\nI confess one Baptism for the forgiveness of sins\nand I look forward to the resurrection of the dead\nand the life of the world to come.\nAmen.',
      es: 'Creo en un solo Dios,\nPadre todopoderoso,\nCreador del cielo y de la tierra,\nde todo lo visible y lo invisible.\nCreo en un solo Señor, Jesucristo,\nHijo único de Dios,\nnacido del Padre antes de todos los siglos:\nDios de Dios, Luz de Luz,\nDios verdadero de Dios verdadero,\nengendrado, no creado,\nde la misma naturaleza del Padre,\npor quien todo fue hecho;\nque por nosotros, los hombres,\ny por nuestra salvación bajó del cielo,\ny por obra del Espíritu Santo\nse encarnó de María, la Virgen,\ny se hizo hombre;\ny por nuestra causa fue crucificado\nen tiempos de Poncio Pilato;\npadeció y fue sepultado,\ny resucitó al tercer día, según las Escrituras,\ny subió al cielo,\ny está sentado a la derecha del Padre;\ny de nuevo vendrá con gloria\npara juzgar a vivos y muertos,\ny su reino no tendrá fin.\nCreo en el Espíritu Santo,\nSeñor y dador de vida,\nque procede del Padre y del Hijo,\nque con el Padre y el Hijo\nrecibe una misma adoración y gloria,\ny que habló por los profetas.\nCreo en la Iglesia,\nque es una, santa, católica y apostólica.\nConfieso que hay un solo Bautismo\npara el perdón de los pecados.\nEspero la resurrección de los muertos\ny la vida del mundo futuro.\nAmén.',
      la: 'Credo in unum Deum,\nPatrem omnipotentem,\nfactorem caeli et terrae,\nvisibilium omnium et invisibilium.\nEt in unum Dominum Iesum Christum,\nFilium Dei unigenitum,\net ex Patre natum ante omnia saecula.\nDeum de Deo, lumen de lumine,\nDeum verum de Deo vero,\ngenitum, non factum, consubstantialem Patri:\nper quem omnia facta sunt.\nQui propter nos homines\net propter nostram salutem\ndescendit de caelis.\nEt incarnatus est de Spiritu Sancto\nex Maria Virgine,\net homo factus est.\nCrucifixus etiam pro nobis sub Pontio Pilato;\npassus et sepultus est,\net resurrexit tertia die, secundum Scripturas,\net ascendit in caelum,\nsedet ad dexteram Patris.\nEt iterum venturus est cum gloria,\niudicare vivos et mortuos,\ncuius regni non erit finis.\nEt in Spiritum Sanctum,\nDominum et vivificantem:\nqui ex Patre Filioque procedit.\nQui cum Patre et Filio\nsimul adoratur et conglorificatur:\nqui locutus est per prophetas.\nEt unam, sanctam, catholicam\net apostolicam Ecclesiam.\nConfiteor unum baptisma\nin remissionem peccatorum.\nEt exspecto resurrectionem mortuorum,\net vitam venturi saeculi.\nAmen.',
    },
  },
  {
    id: 'act-of-faith',
    title: {
      en: 'Act of Faith',
      es: 'Acto de Fe',
      la: 'Actus Fidei',
    },
    text: {
      en: 'O my God,\nI firmly believe that you are one God\nin three divine Persons,\nFather, Son, and Holy Spirit.\nI believe that your divine Son became man\nand died for our sins,\nand that he will come to judge the living and the dead.\nI believe these and all the truths\nwhich the holy Catholic Church teaches,\nbecause you have revealed them\nwho are eternal truth and wisdom,\nwho can neither deceive nor be deceived.\nIn this faith I intend to live and die.\nAmen.',
      es: 'Señor Dios, creo firmemente\ny confieso todas y cada una de las verdades\nque la santa Iglesia católica propone,\nporque tú las revelaste, oh Dios,\nque eres la eterna Verdad y Sabiduría,\nque ni se engaña ni nos puede engañar.\nQuiero vivir y morir en esta fe.\nAmén.',
      la: 'Domine Deus, firma fide credo et confiteor\nomnia et singula quae sancta Ecclesia Catholica proponit,\nquia tu, Deus, ea omnia revelasti,\nqui es aeterna veritas et sapientia\nquae nec fallere nec falli potest.\nIn hac fide vivere et mori statuo.\nAmen.',
    },
  },
  {
    id: 'act-of-hope',
    title: {
      en: 'Act of Hope',
      es: 'Acto de Esperanza',
      la: 'Actus Spei',
    },
    text: {
      en: 'O Lord God,\nI hope by your grace for the pardon of all my sins\nand after life here to gain eternal happiness,\nbecause you have promised it\nwho are infinitely powerful, faithful, kind, and merciful.\nIn this hope I intend to live and die.\nAmen.',
      es: 'Señor Dios mío,\nespero por tu gracia la remisión de todos mis pecados;\ny después de esta vida, alcanzar la eterna felicidad,\nporque tú lo prometiste,\nque eres infinitamente poderoso, fiel, benigno\ny lleno de misericordia.\nQuiero vivir y morir en esta esperanza.\nAmén.',
      la: 'Domine Deus,\nspero per gratiam tuam remissionem omnium peccatorum,\net post hanc vitam aeternam felicitatem me esse consecuturum:\nquia tu promisisti,\nqui es infinite potens, fidelis, benignus, et misericors.\nIn hac spe vivere et mori statuo.\nAmen.',
    },
  },
  {
    id: 'act-of-love',
    title: {
      en: 'Act of Love',
      es: 'Acto de Caridad',
      la: 'Actus Caritatis',
    },
    text: {
      en: 'O Lord God,\nI love you above all things\nand I love my neighbor for your sake,\nbecause you are the highest, infinite and perfect good,\nworthy of all my love.\nIn this love I intend to live and die.\nAmen.',
      es: 'Dios mío,\nte amo sobre todas las cosas\ny al prójimo por ti,\nporque tú eres el infinito, sumo y perfecto Bien,\ndigno de todo amor.\nQuiero vivir y morir en este amor.\nAmén.',
      la: 'Domine Deus,\namo te super omnia\net proximum meum propter te,\nquia tu es summum, infinitum, et perfectissimum bonum,\nomni dilectione dignum.\nIn hac caritate vivere et mori statuo.\nAmen.',
    },
  },
  {
    id: 'act-of-contrition',
    title: {
      en: 'Act of Contrition',
      es: 'Acto de Contrición',
      la: 'Actus Contritionis',
    },
    text: {
      en: 'O my God,\nI am heartily sorry for having offended Thee,\nand I detest all my sins,\nbecause I dread the loss of heaven and the pains of hell;\nbut most of all because they offend Thee, my God,\nwho art all good and deserving of all my love.\nI firmly resolve, with the help of Thy grace,\nto confess my sins, to do penance,\nand to amend my life.\nAmen.',
      es: 'Señor mío Jesucristo,\nDios y Hombre verdadero,\nCreador, Padre y Redentor mío;\npor ser Tú quien eres, Bondad infinita,\ny porque te amo sobre todas las cosas,\nme pesa de todo corazón haberte ofendido.\nTambién me pesa porque puedes castigarme\ncon las penas del infierno.\nAyudado de tu divina gracia,\npropongo firmemente nunca más pecar,\nconfesarme y cumplir la penitencia que me fuere impuesta.\nAmén.',
      la: 'Deus meus,\nex toto corde paenitet me omnium meorum peccatorum,\neaque detestor, quia peccando,\nnon solum poenas a te iuste statutas promeritus sum,\nsed praesertim quia offendi te,\nsummum bonum, ac dignum qui super omnia diligaris.\nIdeo firmiter propono,\nadiuvante gratia tua,\nde cetero me non peccaturum peccandique occasiones proximas fugiturum.\nAmen.',
    },
  },
  {
    id: 'confiteor',
    title: {
      en: 'I Confess',
      es: 'Yo Confieso',
      la: 'Confiteor',
    },
    text: {
      en: 'I confess to almighty God\nand to you, my brothers and sisters,\nthat I have greatly sinned,\nin my thoughts and in my words,\nin what I have done and in what I have failed to do,\nthrough my fault, through my fault,\nthrough my most grievous fault;\ntherefore I ask blessed Mary ever-Virgin,\nall the Angels and Saints,\nand you, my brothers and sisters,\nto pray for me to the Lord our God.\nAmen.',
      es: 'Yo confieso ante Dios todopoderoso\ny ante vosotros, hermanos,\nque he pecado mucho\nde pensamiento, palabra, obra y omisión.\nPor mi culpa, por mi culpa, por mi gran culpa.\nPor eso ruego a santa María, siempre Virgen,\na los ángeles, a los santos\ny a vosotros, hermanos,\nque intercedáis por mí ante Dios, nuestro Señor.\nAmén.',
      la: 'Confiteor Deo omnipotenti\net vobis, fratres,\nquia peccavi nimis\ncogitatione, verbo, opere et omissione:\nmea culpa, mea culpa, mea maxima culpa.\nIdeo precor beatam Mariam semper Virginem,\nomnes Angelos et Sanctos,\net vos, fratres,\norare pro me ad Dominum Deum nostrum.\nAmen.',
    },
  },
  {
    id: 'morning-prayer',
    title: {
      en: 'Morning Prayer',
      es: 'Oración de la Mañana',
      la: 'Oratio Matutina',
    },
    text: {
      en: 'O Lord God almighty,\nwho hast brought us to the beginning of this day,\ndefend us today by thy power,\nthat we may not fall into any sin,\nbut that all our words, thoughts, and actions\nmay be directed to do what is just in thy sight.\nThrough Christ our Lord.\nAmen.',
      es: 'Señor, Dios todopoderoso,\nque nos has hecho llegar al comienzo de este día:\ndanos tu ayuda para que no caigamos hoy en pecado,\nsino que nuestras palabras, pensamientos y acciones\nsigan el camino de tus mandatos.\nPor Cristo nuestro Señor.\nAmén.',
      la: 'Domine Deus omnipotens,\nqui ad principium huius diei nos pervenire fecisti:\ntua nos hodie salva virtute;\nut in hac die ad nullum declinemus peccatum,\nsed semper ad tuam iustitiam faciendam\nnostra procedant eloquia,\ndirigantur cogitationes et opera.\nPer Christum Dominum nostrum.\nAmen.',
    },
  },
  {
    id: 'grace-before-meals',
    title: {
      en: 'Grace before Meals',
      es: 'Bendición antes de Comer',
      la: 'Benedictio ante Mensam',
    },
    text: {
      en: 'Bless us, O Lord, and these thy gifts,\nwhich we are about to receive from thy bounty.\nThrough Christ our Lord.\nAmen.',
      es: 'Bendícenos, Señor,\ny bendice estos alimentos\nque por tu bondad vamos a tomar.\nPor Jesucristo nuestro Señor.\nAmén.',
      la: 'Benedic, Domine, nos et haec tua dona\nquae de tua largitate sumus sumpturi.\nPer Christum Dominum nostrum.\nAmen.',
    },
  },
  {
    id: 'grace-after-meals',
    title: {
      en: 'Grace after Meals',
      es: 'Acción de Gracias después de Comer',
      la: 'Gratiarum Actio post Mensam',
    },
    text: {
      en: 'We give thee thanks, almighty God,\nfor all thy benefits,\nwho livest and reignest\nfor ever and ever.\nAmen.',
      es: 'Te damos gracias por todos tus beneficios,\nomnipotente Dios,\nque vives y reinas\npor los siglos de los siglos.\nAmén.',
      la: 'Agimus tibi gratias, omnipotens Deus,\npro universis beneficiis tuis,\nqui vivis et regnas\nin saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'night-prayer',
    title: {
      en: 'Night Prayer',
      es: 'Oración de la Noche',
      la: 'Oratio Nocturna',
    },
    text: {
      en: 'Visit, we beseech thee, O Lord, this dwelling,\nand drive far from it all the snares of the enemy;\nlet thy holy angels dwell herein\nto preserve us in peace,\nand let thy blessing be always upon us.\nThrough Christ our Lord.\nAmen.',
      es: 'Visita, Señor, esta habitación:\naleja de ella las insidias del enemigo;\nque tus santos ángeles habiten en ella\ny nos guarden en paz,\ny que tu bendición permanezca siempre con nosotros.\nPor Cristo nuestro Señor.\nAmén.',
      la: 'Visita, quaesumus, Domine, habitationem istam,\net omnes insidias inimici ab ea longe repelle:\nangeli tui sancti habitent in ea,\nqui nos in pace custodiant;\net benedictio tua sit super nos semper.\nPer Christum Dominum nostrum.\nAmen.',
    },
  },
  {
    id: 'guardian-angel',
    title: {
      en: 'Guardian Angel Prayer',
      es: 'Ángel de la Guarda',
      la: 'Angele Dei',
    },
    text: {
      en: 'Angel of God,\nmy guardian dear,\nto whom God’s love commits me here,\never this day be at my side,\nto light and guard,\nto rule and guide.\nAmen.',
      es: 'Ángel de la Guarda,\ndulce compañía,\nno me desampares\nni de noche ni de día.\nNo me dejes solo,\nque me perdería.\nAmén.',
      la: 'Angele Dei,\nqui custos es mei,\nme tibi commissum pietate superna,\nhodie illumina, custodi,\nrege et guberna.\nAmen.',
    },
  },
  {
    id: 'saint-michael',
    title: {
      en: 'Saint Michael the Archangel',
      es: 'San Miguel Arcángel',
      la: 'Sancte Michael Archangele',
    },
    text: {
      en: 'Saint Michael the Archangel,\ndefend us in battle.\nBe our protection against the wickedness and snares of the devil.\nMay God rebuke him, we humbly pray;\nand do thou, O Prince of the heavenly host,\nby the power of God,\ncast into hell Satan and all the evil spirits\nwho prowl about the world\nseeking the ruin of souls.\nAmen.',
      es: 'San Miguel Arcángel,\ndefiéndenos en la batalla.\nSé nuestro amparo\ncontra la perversidad y asechanzas del demonio.\nQue Dios manifieste sobre él su poder,\nes nuestra humilde súplica.\nY tú, oh Príncipe de la Milicia Celestial,\ncon el poder que Dios te ha conferido,\narroja al infierno a Satanás\ny a los demás espíritus malignos\nque vagan por el mundo\npara la perdición de las almas.\nAmén.',
      la: 'Sancte Michael Archangele,\ndefende nos in proelio;\ncontra nequitiam et insidias diaboli esto praesidium.\nImperet illi Deus, supplices deprecamur:\ntuque, Princeps militiae caelestis,\nSatanam aliosque spiritus malignos,\nqui ad perditionem animarum pervagantur in mundo,\ndivina virtute in infernum detrude.\nAmen.',
    },
  },
  {
    id: 'hail-holy-queen',
    title: {
      en: 'Hail Holy Queen',
      es: 'Salve Regina',
      la: 'Salve Regina',
    },
    text: {
      en: 'Hail, holy Queen, Mother of Mercy,\nour life, our sweetness, and our hope.\nTo thee do we cry,\npoor banished children of Eve;\nto thee do we send up our sighs,\nmourning and weeping in this valley of tears.\nTurn then, most gracious Advocate,\nthine eyes of mercy toward us;\nand after this our exile,\nshow unto us the blessed fruit of thy womb, Jesus.\nO clement, O loving, O sweet Virgin Mary.\nPray for us, O holy Mother of God,\nthat we may be made worthy of the promises of Christ.\nAmen.',
      es: 'Dios te salve, Reina y Madre de misericordia,\nvida, dulzura y esperanza nuestra; Dios te salve.\nA ti llamamos los desterrados hijos de Eva;\na ti suspiramos, gimiendo y llorando,\nen este valle de lágrimas.\nEa, pues, Señora, abogada nuestra,\nvuelve a nosotros esos tus ojos misericordiosos;\ny después de este destierro,\nmuéstranos a Jesús, fruto bendito de tu vientre.\n¡Oh clementísima, oh piadosa, oh dulce Virgen María!\nRuega por nosotros, Santa Madre de Dios,\npara que seamos dignos de alcanzar las promesas de nuestro Señor Jesucristo.\nAmén.',
      la: 'Salve, Regina, Mater misericordiae,\nvita, dulcedo, et spes nostra, salve.\nAd te clamamus, exsules filii Hevae.\nAd te suspiramus, gementes et flentes\nin hac lacrimarum valle.\nEia ergo, advocata nostra,\nillos tuos misericordes oculos ad nos converte.\nEt Iesum, benedictum fructum ventris tui,\nnobis post hoc exsilium ostende.\nO clemens, O pia, O dulcis Virgo Maria.\nOra pro nobis, sancta Dei Genetrix,\nut digni efficiamur promissionibus Christi.\nAmen.',
    },
  },
  {
    id: 'memorare',
    title: {
      en: 'Memorare',
      es: 'Acordaos',
      la: 'Memorare',
    },
    text: {
      en: 'Remember, O most gracious Virgin Mary,\nthat never was it known\nthat anyone who fled to thy protection,\nimplored thy help,\nor sought thy intercession,\nwas left unaided.\nInspired by this confidence\nI fly unto thee,\nO Virgin of virgins, my Mother.\nTo thee do I come,\nbefore thee I stand,\nsinful and sorrowful.\nO Mother of the Word Incarnate,\ndespise not my petitions,\nbut in thy mercy hear and answer me.\nAmen.',
      es: 'Acordaos, oh piadosísima Virgen María,\nque jamás se ha oído decir\nque ninguno de los que han acudido a tu protección,\nimplorando tu asistencia\ny reclamando tu socorro,\nhaya sido abandonado de ti.\nAnimado con esta confianza,\na ti también acudo, oh Madre,\nVirgen de las vírgenes,\ny aunque gimiendo\nbajo el peso de mis pecados,\nme atrevo a comparecer\nante tu presencia soberana.\nNo deseches mis humildes súplicas,\noh Madre del Verbo divino,\nantes bien, escúchalas\ny acógelas benignamente.\nAmén.',
      la: 'Memorare, o piissima Virgo Maria,\nnon esse auditum a saeculo,\nquemquam ad tua currentem praesidia,\ntua implorantem auxilia,\ntua petentem suffragia,\nesse derelictum.\nEgo tali animatus confidentia,\nad te, Virgo virginum, Mater, curro,\nad te venio,\ncoram te gemens peccator assisto.\nNoli, Mater Verbi,\nverba mea despicere;\nsed audi propitia et exaudi.\nAmen.',
    },
  },
  {
    id: 'sub-tuum-praesidium',
    title: {
      en: 'We Fly to Thy Protection',
      es: 'Bajo tu Amparo',
      la: 'Sub Tuum Praesidium',
    },
    text: {
      en: 'We fly to thy protection,\nO holy Mother of God.\nDespise not our petitions\nin our necessities,\nbut deliver us always\nfrom all dangers,\nO glorious and blessed Virgin.\nAmen.',
      es: 'Bajo tu amparo nos acogemos,\nsanta Madre de Dios;\nno deseches las súplicas\nque te dirigimos en nuestras necesidades;\nantes bien, líbranos siempre de todo peligro,\noh Virgen gloriosa y bendita.\nAmén.',
      la: 'Sub tuum praesidium confugimus,\nsancta Dei Genetrix;\nnostras deprecationes ne despicias\nin necessitatibus,\nsed a periculis cunctis\nlibera nos semper,\nVirgo gloriosa et benedicta.\nAmen.',
    },
  },
  {
    id: 'regina-caeli',
    title: {
      en: 'Regina Caeli',
      es: 'Reina del Cielo',
      la: 'Regina Caeli',
    },
    text: {
      en: 'Queen of Heaven, rejoice, alleluia.\nFor he whom you did merit to bear, alleluia,\nhas risen, as he said, alleluia.\nPray for us to God, alleluia.\nRejoice and be glad, O Virgin Mary, alleluia.\nFor the Lord has truly risen, alleluia.\nLet us pray.\nO God, who gave joy to the world\nthrough the resurrection of thy Son,\nour Lord Jesus Christ,\ngrant, we beseech thee,\nthat through the intercession of the Virgin Mary, his Mother,\nwe may obtain the joys of everlasting life.\nThrough the same Christ our Lord.\nAmen.',
      es: 'Reina del cielo, alégrate, aleluya.\nPorque el Señor, a quien has merecido llevar, aleluya,\nha resucitado, según su palabra, aleluya.\nRuega al Señor por nosotros, aleluya.\nGózate y alégrate, Virgen María, aleluya.\nPorque verdaderamente ha resucitado el Señor, aleluya.\nOremos.\nOh Dios, que por la resurrección de tu Hijo,\nnuestro Señor Jesucristo,\nhas llenado el mundo de alegría,\nconcédenos, por intercesión de su Madre, la Virgen María,\nllegar a alcanzar los gozos eternos.\nPor Jesucristo nuestro Señor.\nAmén.',
      la: 'Regina caeli, laetare, alleluia:\nquia quem meruisti portare, alleluia,\nresurrexit, sicut dixit, alleluia.\nOra pro nobis Deum, alleluia.\nGaude et laetare, Virgo Maria, alleluia.\nQuia surrexit Dominus vere, alleluia.\nOremus.\nDeus, qui per resurrectionem Filii tui,\nDomini nostri Iesu Christi,\nmundum laetificare dignatus es,\npraesta, quaesumus,\nut per eius Genetricem Virginem Mariam\nperpetuae capiamus gaudia vitae.\nPer Christum Dominum nostrum.\nAmen.',
    },
  },
  {
    id: 'magnificat',
    title: {
      en: 'Magnificat',
      es: 'Magníficat',
      la: 'Magnificat',
    },
    text: {
      en: 'My soul proclaims the greatness of the Lord,\nmy spirit rejoices in God my Savior,\nfor he has looked with favor on his lowly servant.\nFrom this day all generations will call me blessed:\nthe Almighty has done great things for me,\nand holy is his Name.\nHe has mercy on those who fear him\nin every generation.\nHe has shown the strength of his arm,\nhe has scattered the proud in their conceit.\nHe has cast down the mighty from their thrones,\nand has lifted up the lowly.\nHe has filled the hungry with good things,\nand the rich he has sent away empty.\nHe has come to the help of his servant Israel\nfor he has remembered his promise of mercy,\nthe promise he made to our fathers,\nto Abraham and his children forever.\nGlory to the Father, and to the Son,\nand to the Holy Spirit:\nas it was in the beginning, is now,\nand will be forever.\nAmen.',
      es: 'Proclama mi alma la grandeza del Señor,\nse alegra mi espíritu en Dios, mi salvador;\nporque ha mirado la humillación de su esclava.\nDesde ahora me felicitarán todas las generaciones,\nporque el Poderoso ha hecho obras grandes por mí:\nsu nombre es santo,\ny su misericordia llega a sus fieles\nde generación en generación.\nÉl hace proezas con su brazo:\ndispersa a los soberbios de corazón,\nderriba del trono a los poderosos\ny enaltece a los humildes,\na los hambrientos los colma de bienes\ny a los ricos los despide vacíos.\nAuxilia a Israel, su siervo,\nacordándose de la misericordia\n—como lo había prometido a nuestros padres—\nen favor de Abrahán y su descendencia por siempre.\nGloria al Padre, y al Hijo,\ny al Espíritu Santo.\nComo era en el principio, ahora y siempre,\npor los siglos de los siglos.\nAmén.',
      la: 'Magnificat anima mea Dominum,\net exsultavit spiritus meus in Deo salvatore meo,\nquia respexit humilitatem ancillae suae.\nEcce enim ex hoc beatam me dicent omnes generationes,\nquia fecit mihi magna, qui potens est,\net sanctum nomen eius,\net misericordia eius in progenies et progenies\ntimentibus eum.\nFecit potentiam in brachio suo,\ndispersit superbos mente cordis sui;\ndeposuit potentes de sede\net exaltavit humiles;\nesurientes implevit bonis\net divites dimisit inanes.\nSuscepit Israel puerum suum,\nrecordatus misericordiae,\nsicut locutus est ad patres nostros,\nAbraham et semini eius in saecula.\nGloria Patri, et Filio,\net Spiritui Sancto.\nSicut erat in principio, et nunc et semper,\net in saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'come-holy-spirit',
    title: {
      en: 'Come, Holy Spirit',
      es: 'Ven, Espíritu Santo',
      la: 'Veni, Sancte Spiritus',
    },
    text: {
      en: 'Come, Holy Spirit,\nfill the hearts of your faithful\nand kindle in them the fire of your love.\nSend forth your Spirit and they shall be created.\nAnd you shall renew the face of the earth.\nLet us pray.\nO God, who by the light of the Holy Spirit\ndid instruct the hearts of the faithful,\ngrant that by the same Holy Spirit\nwe may be truly wise\nand ever enjoy his consolations.\nThrough Christ our Lord.\nAmen.',
      es: 'Ven, Espíritu Santo,\nllena los corazones de tus fieles\ny enciende en ellos el fuego de tu amor.\nEnvía tu Espíritu y todo será creado.\nY renovarás la faz de la tierra.\nOremos.\nOh Dios, que has iluminado los corazones de tus hijos\ncon la luz del Espíritu Santo,\nhaznos dóciles a tu Espíritu\npara gustar siempre el bien\ny gozar de su consuelo.\nPor Cristo nuestro Señor.\nAmén.',
      la: 'Veni, Sancte Spiritus,\nreple tuorum corda fidelium,\net tui amoris in eis ignem accende.\nEmitte Spiritum tuum et creabuntur.\nEt renovabis faciem terrae.\nOremus.\nDeus, qui corda fidelium\nSancti Spiritus illustratione docuisti,\nda nobis in eodem Spiritu recta sapere,\net de eius semper consolatione gaudere.\nPer Christum Dominum nostrum.\nAmen.',
    },
  },
  {
    id: 'pentecost-sequence',
    title: {
      en: 'Pentecost Sequence',
      es: 'Secuencia de Pentecostés',
      la: 'Sequentia Pentecostes',
    },
    text: {
      en: 'Come, Holy Spirit, come!\nAnd from your celestial home\nshed a ray of light divine!\nCome, Father of the poor!\nCome, source of all our store!\nCome, within our bosoms shine.\nYou, of comforters the best;\nyou, the soul’s most welcome guest;\nsweet refreshment here below;\nin our labor, rest most sweet;\ngrateful coolness in the heat;\nsolace in the midst of woe.\nO most blessed Light divine,\nshine within these hearts of yours,\nand our inmost being fill!\nWhere you are not, we have naught,\nnothing good in deed or thought,\nnothing free from taint of ill.\nHeal our wounds, our strength renew;\non our dryness pour your dew;\nwash the stains of guilt away:\nbend the stubborn heart and will;\nmelt the frozen, warm the chill;\nguide the steps that go astray.\nOn the faithful, who adore\nand confess you, evermore\nin your sevenfold gift descend;\ngive them virtue’s sure reward;\ngive them your salvation, Lord;\ngive them joys that never end.\nAmen.',
      es: 'Ven, Espíritu divino,\nmanda tu luz desde el cielo.\nPadre amoroso del pobre;\ndon, en tus dones espléndido;\nluz que penetra las almas;\nfuente del mayor consuelo.\nVen, dulce huésped del alma,\ndescanso de nuestro esfuerzo,\ntregua en el duro trabajo,\nbrisa en las horas de fuego,\ngozo que enjuga las lágrimas\ny reconforta en los duelos.\nEntra hasta el fondo del alma,\ndivina luz, y enriquécenos.\nMira el vacío del hombre,\nsi tú le faltas por dentro;\nmira el poder del pecado,\ncuando no envías tu aliento.\nRiega la tierra en sequía,\nsana el corazón enfermo,\nlava las manchas,\ninfunde calor de vida en el hielo,\ndoma el espíritu indómito,\nguía al que tuerce el sendero.\nReparte tus siete dones,\nsegún la fe de tus siervos;\npor tu bondad y tu gracia,\ndale al esfuerzo su mérito;\nsalva al que busca salvarse\ny danos tu gozo eterno.\nAmén.',
      la: 'Veni, Sancte Spiritus,\net emitte caelitus\nlucis tuae radium.\nVeni, pater pauperum,\nveni, dator munerum,\nveni, lumen cordium.\nConsolator optime,\ndulcis hospes animae,\ndulce refrigerium.\nIn labore requies,\nin aestu temperies,\nin fletu solacium.\nO lux beatissima,\nreple cordis intima\ntuorum fidelium.\nSine tuo numine,\nnihil est in homine,\nnihil est innoxium.\nLava quod est sordidum,\nriga quod est aridum,\nsana quod est saucium.\nFlecte quod est rigidum,\nfove quod est frigidum,\nrege quod est devium.\nDa tuis fidelibus,\nin te confidentibus,\nsacrum septenarium.\nDa virtutis meritum,\nda salutis exitum,\nda perenne gaudium.\nAmen.',
    },
  },
  {
    id: 'anima-christi',
    title: {
      en: 'Soul of Christ',
      es: 'Alma de Cristo',
      la: 'Anima Christi',
    },
    text: {
      en: 'Soul of Christ, sanctify me.\nBody of Christ, save me.\nBlood of Christ, inebriate me.\nWater from the side of Christ, wash me.\nPassion of Christ, strengthen me.\nO good Jesus, hear me.\nWithin thy wounds hide me.\nSuffer me not to be separated from thee.\nFrom the malignant enemy defend me.\nIn the hour of my death call me,\nand bid me come to thee,\nthat with thy saints I may praise thee\nfor ever and ever.\nAmen.',
      es: 'Alma de Cristo, santifícame.\nCuerpo de Cristo, sálvame.\nSangre de Cristo, embriágame.\nAgua del costado de Cristo, lávame.\nPasión de Cristo, confórtame.\n¡Oh, buen Jesús!, óyeme.\nDentro de tus llagas, escóndeme.\nNo permitas que me aparte de ti.\nDel maligno enemigo, defiéndeme.\nEn la hora de mi muerte, llámame\ny mándame ir a ti,\npara que con tus santos te alabe\npor los siglos de los siglos.\nAmén.',
      la: 'Anima Christi, sanctifica me.\nCorpus Christi, salva me.\nSanguis Christi, inebria me.\nAqua lateris Christi, lava me.\nPassio Christi, conforta me.\nO bone Iesu, exaudi me.\nIntra tua vulnera absconde me.\nNe permittas me separari a te.\nAb hoste maligno defende me.\nIn hora mortis meae voca me.\nEt iube me venire ad te,\nut cum Sanctis tuis laudem te\nin saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'spiritual-communion',
    title: {
      en: 'Spiritual Communion',
      es: 'Comunión Espiritual',
      la: 'Communio Spiritalis',
    },
    text: {
      en: 'My Jesus,\nI believe that you are present\nin the Most Holy Sacrament.\nI love you above all things,\nand I desire to receive you into my soul.\nSince I cannot at this moment\nreceive you sacramentally,\ncome at least spiritually into my heart.\nI embrace you as if you were already there\nand unite myself wholly to you.\nNever permit me to be separated from you.\nAmen.',
      es: 'Creo, Jesús mío,\nque estás real y verdaderamente presente\nen el Santísimo Sacramento del Altar.\nTe amo sobre todas las cosas\ny deseo recibirte en mi alma.\nPero como ahora no puedo recibirte sacramentado,\nven al menos espiritualmente a mi corazón.\nComo si ya te hubiese recibido,\nte abrazo y me uno del todo a ti.\nSeñor, no permitas que jamás me aparte de ti.\nAmén.',
      la: 'Mi Iesu,\ncredo te in sanctissimo Sacramento altaris\nvere praesentem esse.\nAmo te super omnia\net te in animam meam recipere desidero.\nCum autem nunc te sacramentaliter recipere non possim,\nveni saltem spiritaliter in cor meum.\nTamquam si iam venisses,\nte amplector et totum me tibi coniungo.\nNe permittas me umquam separari a te.\nAmen.',
    },
  },
  {
    id: 'suscipe',
    title: {
      en: 'Suscipe of Saint Ignatius',
      es: 'Tomad, Señor, y Recibid',
      la: 'Suscipe',
    },
    text: {
      en: 'Take, Lord, and receive all my liberty,\nmy memory, my understanding,\nand my entire will,\nall that I have and possess.\nThou hast given all to me;\nto thee, O Lord, I return it.\nAll is thine; dispose of it\nwholly according to thy will.\nGive me thy love and thy grace,\nfor this is sufficient for me.\nAmen.',
      es: 'Tomad, Señor, y recibid\ntoda mi libertad, mi memoria,\nmi entendimiento y toda mi voluntad,\ntodo mi haber y mi poseer.\nVos me lo disteis;\na Vos, Señor, lo torno.\nTodo es vuestro;\ndisponed a toda vuestra voluntad.\nDadme vuestro amor y gracia,\nque esta me basta.\nAmén.',
      la: 'Suscipe, Domine, universam meam libertatem.\nAccipe memoriam, intellectum\natque voluntatem omnem.\nQuidquid habeo vel possideo,\nmihi largitus es;\nid tibi totum restituo,\nac tuae prorsus voluntati trado gubernandum.\nAmorem tui solum cum gratia tua mihi dones,\net dives sum satis,\nnec aliud quidquam ultra posco.\nAmen.',
    },
  },
  {
    id: 'benedictus',
    title: {
      en: 'Benedictus',
      es: 'Benedictus',
      la: 'Benedictus',
    },
    text: {
      en: 'Blessed be the Lord, the God of Israel;\nhe has come to his people and set them free.\nHe has raised up for us a mighty savior,\nborn of the house of his servant David.\nThrough his holy prophets he promised of old\nthat he would save us from our enemies,\nfrom the hands of all who hate us.\nHe promised to show mercy to our fathers\nand to remember his holy covenant.\nThis was the oath he swore to our father Abraham:\nto set us free from the hands of our enemies,\nfree to worship him without fear,\nholy and righteous in his sight\nall the days of our life.\nYou, my child, shall be called\nthe prophet of the Most High;\nfor you will go before the Lord\nto prepare his way,\nto give his people knowledge of salvation\nby the forgiveness of their sins.\nIn the tender compassion of our God\nthe dawn from on high shall break upon us,\nto shine on those who dwell in darkness\nand the shadow of death,\nand to guide our feet into the way of peace.\nGlory to the Father, and to the Son,\nand to the Holy Spirit:\nas it was in the beginning, is now,\nand will be forever.\nAmen.',
      es: 'Bendito sea el Señor, Dios de Israel,\nporque ha visitado y redimido a su pueblo,\nsuscitándonos una fuerza de salvación\nen la casa de David, su siervo,\nsegún lo había predicho desde antiguo\npor boca de sus santos profetas.\nEs la salvación que nos libra de nuestros enemigos\ny de la mano de todos los que nos odian;\nrealizando la misericordia\nque tuvo con nuestros padres,\nrecordando su santa alianza\ny el juramento que juró a nuestro padre Abrahán.\nPara concedernos que, libres de temor,\narrancados de la mano de los enemigos,\nle sirvamos con santidad y justicia,\nen su presencia, todos nuestros días.\nY a ti, niño, te llamarán profeta del Altísimo,\nporque irás delante del Señor\na preparar sus caminos,\nanunciando a su pueblo la salvación,\nel perdón de sus pecados.\nPor la entrañable misericordia de nuestro Dios,\nnos visitará el sol que nace de lo alto,\npara iluminar a los que viven en tinieblas\ny en sombra de muerte,\npara guiar nuestros pasos\npor el camino de la paz.\nGloria al Padre, y al Hijo,\ny al Espíritu Santo.\nComo era en el principio, ahora y siempre,\npor los siglos de los siglos.\nAmén.',
      la: 'Benedictus Dominus, Deus Israel,\nquia visitavit et fecit redemptionem plebi suae,\net erexit cornu salutis nobis\nin domo David pueri sui,\nsicut locutus est per os sanctorum,\nqui a saeculo sunt, prophetarum eius,\nsalutem ex inimicis nostris\net de manu omnium, qui oderunt nos;\nad faciendam misericordiam cum patribus nostris\net memorari testamenti sui sancti,\niusiurandum, quod iuravit ad Abraham patrem nostrum,\ndaturum se nobis,\nut sine timore, de manu inimicorum liberati,\nserviamus illi\nin sanctitate et iustitia coram ipso\nomnibus diebus nostris.\nEt tu, puer, propheta Altissimi vocaberis:\npraeibis enim ante faciem Domini parare vias eius,\nad dandam scientiam salutis plebi eius\nin remissionem peccatorum eorum,\nper viscera misericordiae Dei nostri,\nin quibus visitabit nos oriens ex alto,\nilluminare his, qui in tenebris\net in umbra mortis sedent,\nad dirigendos pedes nostros in viam pacis.\nGloria Patri, et Filio,\net Spiritui Sancto.\nSicut erat in principio, et nunc et semper,\net in saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'nunc-dimittis',
    title: {
      en: 'Nunc Dimittis',
      es: 'Nunc Dimittis',
      la: 'Nunc Dimittis',
    },
    text: {
      en: 'Lord, now you let your servant go in peace;\nyour word has been fulfilled:\nmy own eyes have seen the salvation\nwhich you have prepared in the sight of every people:\na light to reveal you to the nations\nand the glory of your people Israel.\nGlory to the Father, and to the Son,\nand to the Holy Spirit:\nas it was in the beginning, is now,\nand will be forever.\nAmen.',
      es: 'Ahora, Señor, según tu promesa,\npuedes dejar a tu siervo irse en paz.\nPorque mis ojos han visto a tu Salvador,\na quien has presentado ante todos los pueblos:\nluz para alumbrar a las naciones\ny gloria de tu pueblo Israel.\nGloria al Padre, y al Hijo,\ny al Espíritu Santo.\nComo era en el principio, ahora y siempre,\npor los siglos de los siglos.\nAmén.',
      la: 'Nunc dimittis servum tuum, Domine,\nsecundum verbum tuum in pace,\nquia viderunt oculi mei salutare tuum,\nquod parasti ante faciem omnium populorum,\nlumen ad revelationem gentium\net gloriam plebis tuae Israel.\nGloria Patri, et Filio,\net Spiritui Sancto.\nSicut erat in principio, et nunc et semper,\net in saecula saeculorum.\nAmen.',
    },
  },
  {
    id: 'te-deum',
    title: {
      en: 'Te Deum',
      es: 'Te Deum',
      la: 'Te Deum',
    },
    text: {
      en: 'You are God: we praise you;\nyou are the Lord: we acclaim you;\nyou are the eternal Father:\nall creation worships you.\nTo you all angels, all the powers of heaven,\nCherubim and Seraphim, sing in endless praise:\nHoly, holy, holy Lord, God of power and might,\nheaven and earth are full of your glory.\nThe glorious company of apostles praise you.\nThe noble fellowship of prophets praise you.\nThe white-robed army of martyrs praise you.\nThroughout the world the holy Church acclaims you:\nFather, of majesty unbounded,\nyour true and only Son, worthy of all worship,\nand the Holy Spirit, advocate and guide.\nYou, Christ, are the king of glory,\nthe eternal Son of the Father.\nWhen you became man to set us free\nyou did not spurn the Virgin’s womb.\nYou overcame the sting of death,\nand opened the kingdom of heaven to all believers.\nYou are seated at God’s right hand in glory.\nWe believe that you will come, and be our judge.\nCome then, Lord, and help your people,\nbought with the price of your own blood,\nand bring us with your saints\nto glory everlasting.\nSave your people, Lord, and bless your inheritance.\nGovern and uphold them now and always.\nDay by day we bless you.\nWe praise your name for ever.\nKeep us today, Lord, from all sin.\nHave mercy on us, Lord, have mercy.\nLord, show us your love and mercy,\nfor we put our trust in you.\nIn you, Lord, is our hope:\nand we shall never hope in vain.\nAmen.',
      es: 'A ti, oh Dios, te alabamos,\na ti, Señor, te reconocemos.\nA ti, eterno Padre,\nte venera toda la creación.\nLos ángeles todos,\nlos cielos y todas las potestades te honran.\nLos querubines y serafines\nte cantan sin cesar:\nSanto, Santo, Santo es el Señor,\nDios del universo.\nLos cielos y la tierra\nestán llenos de la majestad de tu gloria.\nA ti te ensalza\nel glorioso coro de los apóstoles,\nla multitud admirable de los profetas,\nel blanco ejército de los mártires.\nA ti la Iglesia santa,\nextendida por toda la tierra, te proclama:\nPadre de inmensa majestad,\nHijo único y verdadero, digno de adoración,\nEspíritu Santo, Defensor.\nTú eres el Rey de la gloria, Cristo.\nTú eres el Hijo único del Padre.\nTú, para liberar al hombre,\naceptaste la condición humana\nsin desdeñar el seno de la Virgen.\nTú, rotas las cadenas de la muerte,\nabriste a los creyentes el reino del cielo.\nTú te sientas a la derecha de Dios\nen la gloria del Padre.\nCreemos que un día has de venir como juez.\nTe rogamos, pues, que vengas en ayuda de tus siervos,\na quienes redimiste con tu preciosa sangre.\nHaz que en la gloria eterna\nnos asociemos a tus santos.\nSalva a tu pueblo, Señor,\ny bendice tu heredad.\nSé su pastor\ny ensálzalo eternamente.\nDía tras día te bendecimos\ny alabamos tu nombre para siempre,\npor eternidad de eternidades.\nDígnate, Señor, en este día\nguardarnos del pecado.\nTen piedad de nosotros, Señor,\nten piedad de nosotros.\nQue tu misericordia, Señor,\nvenga sobre nosotros,\ncomo lo esperamos de ti.\nEn ti, Señor, confié,\nno me veré defraudado para siempre.\nAmén.',
      la: 'Te Deum laudamus:\nte Dominum confitemur.\nTe aeternum Patrem,\nomnis terra veneratur.\nTibi omnes angeli,\ntibi caeli et universae potestates:\ntibi cherubim et seraphim\nincessabili voce proclamant:\nSanctus, Sanctus, Sanctus,\nDominus Deus Sabaoth.\nPleni sunt caeli et terra\nmaiestatis gloriae tuae.\nTe gloriosus apostolorum chorus,\nte prophetarum laudabilis numerus,\nte martyrum candidatus laudat exercitus.\nTe per orbem terrarum\nsancta confitetur Ecclesia,\nPatrem immensae maiestatis;\nvenerandum tuum verum et unicum Filium;\nSanctum quoque Paraclitum Spiritum.\nTu rex gloriae, Christe.\nTu Patris sempiternus es Filius.\nTu, ad liberandum suscepturus hominem,\nnon horruisti Virginis uterum.\nTu, devicto mortis aculeo,\naperuisti credentibus regna caelorum.\nTu ad dexteram Dei sedes,\nin gloria Patris.\nIudex crederis esse venturus.\nTe ergo quaesumus, tuis famulis subveni,\nquos pretioso sanguine redemisti.\nAeterna fac cum sanctis tuis\nin gloria numerari.\nSalvum fac populum tuum, Domine,\net benedic hereditati tuae.\nEt rege eos, et extolle illos\nusque in aeternum.\nPer singulos dies benedicimus te;\net laudamus nomen tuum in saeculum,\net in saeculum saeculi.\nDignare, Domine, die isto\nsine peccato nos custodire.\nMiserere nostri, Domine,\nmiserere nostri.\nFiat misericordia tua, Domine, super nos,\nquemadmodum speravimus in te.\nIn te, Domine, speravi:\nnon confundar in aeternum.\nAmen.',
    },
  },
  {
    id: 'eternal-rest',
    title: {
      en: 'Eternal Rest',
      es: 'Descanso Eterno',
      la: 'Requiem Aeternam',
    },
    text: {
      en: 'Eternal rest grant unto them, O Lord,\nand let perpetual light shine upon them.\nMay they rest in peace.\nAmen.',
      es: 'Dale, Señor, el descanso eterno.\nBrille para él la luz perpetua.\nDescanse en paz.\nAmén.',
      la: 'Requiem aeternam dona eis, Domine,\net lux perpetua luceat eis.\nRequiescant in pace.\nAmen.',
    },
  },
];
