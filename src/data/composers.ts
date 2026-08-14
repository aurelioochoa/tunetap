// The composers behind the classical shelf, and the three eras they span.
//
// This is the "bonus" layer: it is context a kid can read if they want it, on the
// card and on the results screen. It never gates play, is never quizzed, and the
// game is complete with every word of it removed — which is the honest description
// of what it is (VALUES.md: "Not every game must teach", and don't claim otherwise).
// Tune Tap stays a Play-track game; this is the same kind of flavour the site's
// funFacts are.
//
// **Every fact here is a plain, checkable biographical statement.** No anecdotes
// that only survive as legend, no "he wrote it for his lover" stories that cannot
// be sourced. Where something is genuinely disputed — who Elise was, who wrote the
// Minuet in G — the text says it is disputed, because that is the true version and
// it is more interesting anyway.

import type { Era } from './pieces';

export interface Composer {
  id: string;
  name: string;
  born: number;
  died: number;
  /** Country as it would be named today, for a kid looking at a map. */
  countryEn: string;
  countryEs: string;
  /** One sentence, true and checkable. Rides on the results screen above the bio. */
  factEn: string;
  factEs: string;
  /**
   * Three or four sentences — a life, not an anecdote. Same standard as `factEn`:
   * plain checkable statements, and where something is genuinely argued over (how
   * Mozart died, when Pachelbel wrote his canon) the text says it is argued over
   * rather than picking the tidier story. Shown only on the results screen; the
   * shelf card has no room for a paragraph and keeps its one credit line.
   */
  bioEn: string;
  bioEs: string;
}

export const COMPOSERS: Record<string, Composer> = {
  pachelbel: {
    id: 'pachelbel',
    name: 'Johann Pachelbel',
    born: 1653,
    died: 1706,
    countryEn: 'Germany',
    countryEs: 'Alemania',
    factEn:
      'His Canon in D was almost unknown for 250 years; a recording in the 1960s turned it into one of the most played pieces of music there is.',
    factEs:
      'Su Canon en re fue casi desconocido durante 250 años; una grabación de los años sesenta lo convirtió en una de las piezas más tocadas que existen.',
    bioEn:
      'He was born in Nuremberg and spent his life as a church organist, working in Vienna, Eisenach, Erfurt, Stuttgart and finally back home in Nuremberg. Most of what he wrote was organ and choir music for church services, and he was known in his own time as a teacher: one of his pupils was Johann Christoph Bach, who later taught his younger brother Johann Sebastian. Nobody knows when he wrote the Canon in D — no dated manuscript survives, and the guesses range across his whole career. It sat almost unplayed until a French recording in 1968 made it famous, more than 250 years after he died.',
    bioEs:
      'Nació en Núremberg y se pasó la vida como organista de iglesia, trabajando en Viena, Eisenach, Erfurt, Stuttgart y por fin de vuelta en su Núremberg natal. Casi todo lo que escribió era música de órgano y de coro para los oficios, y en su época se le conocía como maestro: uno de sus alumnos fue Johann Christoph Bach, que más tarde enseñó a su hermano pequeño Johann Sebastian. Nadie sabe cuándo escribió el Canon en re: no se conserva ningún manuscrito fechado y las hipótesis abarcan toda su carrera. La pieza casi no se tocaba hasta que una grabación francesa de 1968 la hizo famosa, más de 250 años después de su muerte.',
  },
  vivaldi: {
    id: 'vivaldi',
    name: 'Antonio Vivaldi',
    born: 1678,
    died: 1741,
    countryEn: 'Italy',
    countryEs: 'Italia',
    factEn:
      'He was a priest with bright red hair, and he taught music at a school for orphaned girls in Venice for most of his life.',
    factEs:
      'Era sacerdote y pelirrojo, y durante casi toda su vida enseñó música en una escuela para niñas huérfanas de Venecia.',
    bioEn:
      'He was born in Venice and ordained a priest in 1703, though asthma kept him from saying Mass for most of his life. For nearly forty years he taught at the Ospedale della Pietà, a Venetian home for abandoned children, and wrote music for its girls’ orchestra and choir, which visitors travelled to hear. He composed around 500 concertos as well as operas and church music, and The Four Seasons is four of those concertos. He died poor in Vienna in 1741, and his music was barely played again until the 1900s.',
    bioEs:
      'Nació en Venecia y fue ordenado sacerdote en 1703, aunque el asma le impidió decir misa casi toda su vida. Durante casi cuarenta años enseñó en el Ospedale della Pietà, una casa veneciana para niñas abandonadas, y escribió música para su orquesta y su coro, que la gente viajaba a escuchar. Compuso unos 500 conciertos, además de óperas y música sacra, y Las cuatro estaciones son cuatro de esos conciertos. Murió pobre en Viena en 1741 y su música apenas se volvió a tocar hasta el siglo XX.',
  },
  bach: {
    id: 'bach',
    name: 'Johann Sebastian Bach',
    born: 1685,
    died: 1750,
    countryEn: 'Germany',
    countryEs: 'Alemania',
    factEn:
      'He had twenty children, and several of them grew up to be famous composers too. His own music was mostly forgotten until about eighty years after he died.',
    factEs:
      'Tuvo veinte hijos, y varios llegaron a ser compositores famosos. Su propia música quedó casi olvidada hasta unos ochenta años después de su muerte.',
    bioEn:
      'He was orphaned at ten and raised by an older brother, who was an organist and taught him to play. He worked all his life as a church and court musician, ending with twenty-seven years as director of music in Leipzig, where he had to write new pieces for the Sunday services week after week. He had twenty children over two marriages, and four of his sons became well-known composers themselves. In his own lifetime he was admired more as an organist than as a composer, and his music was mostly known only to specialists until the 1800s brought it back.',
    bioEs:
      'Quedó huérfano a los diez años y lo crió un hermano mayor, organista, que le enseñó a tocar. Trabajó toda su vida como músico de iglesia y de corte, y terminó con veintisiete años como director de música en Leipzig, donde tenía que escribir obras nuevas para los oficios del domingo semana tras semana. Tuvo veinte hijos en dos matrimonios, y cuatro de sus hijos llegaron a ser compositores conocidos. En su época se le admiraba más como organista que como compositor, y su música fue cosa de especialistas hasta que el siglo XIX la recuperó.',
  },
  petzold: {
    id: 'petzold',
    name: 'Christian Petzold',
    born: 1677,
    died: 1733,
    countryEn: 'Germany',
    countryEs: 'Alemania',
    factEn:
      'For two hundred years everyone thought Bach wrote his Minuet in G, because it was copied into a notebook Bach kept for his family. It was only credited back to Petzold in 1970.',
    factEs:
      'Durante doscientos años todos creyeron que su Minueto en sol era de Bach, porque estaba copiado en un cuaderno que Bach tenía para su familia. No se le devolvió la autoría hasta 1970.',
    bioEn:
      'He was an organist in Dresden, playing at the Sophienkirche and working for the Saxon court, and he was well enough thought of in his day to be one of the city’s leading keyboard players. Very little of his music survives, which is why almost nobody knows his name. His Minuet in G reached us only because someone copied it into the notebook Bach kept for his wife Anna Magdalena, and for two centuries it was printed as Bach’s own. Scholars traced it back to Petzold in 1970 — the piece never changed, only the name at the top of it.',
    bioEs:
      'Fue organista en Dresde, tocaba en la Sophienkirche y trabajaba para la corte de Sajonia, y en su tiempo se le tenía por uno de los mejores teclistas de la ciudad. Se conserva muy poca música suya, y por eso casi nadie conoce su nombre. Su Minueto en sol llegó hasta nosotros solo porque alguien lo copió en el cuaderno que Bach guardaba para su mujer, Anna Magdalena, y durante dos siglos se imprimió como obra de Bach. Los estudiosos se lo devolvieron a Petzold en 1970: la pieza no cambió, solo el nombre que va arriba.',
  },
  handel: {
    id: 'handel',
    name: 'George Frideric Handel',
    born: 1685,
    died: 1759,
    countryEn: 'Germany and Britain',
    countryEs: 'Alemania y Reino Unido',
    factEn:
      'He was born in Germany the same year as Bach, in towns a few days’ ride apart, and the two never met.',
    factEs:
      'Nació en Alemania el mismo año que Bach, en ciudades separadas por unos días de viaje, y los dos nunca llegaron a conocerse.',
    bioEn:
      'He was born in Halle in 1685, learned his trade writing Italian operas in Italy, and moved to London in 1712, where he stayed for the rest of his life and became a British subject in 1727. When London audiences tired of Italian opera he switched to oratorios sung in English, and Messiah is the one everybody still knows. He wrote music for royal occasions too — the Water Music was played from a barge on the Thames for King George I. He went blind in his last years and kept performing anyway, and he is buried in Westminster Abbey.',
    bioEs:
      'Nació en Halle en 1685, aprendió el oficio escribiendo óperas italianas en Italia y se mudó a Londres en 1712, donde se quedó el resto de su vida y se hizo súbdito británico en 1727. Cuando el público londinense se cansó de la ópera italiana, se pasó a los oratorios cantados en inglés, y El Mesías es el que todo el mundo sigue conociendo. También escribió música para ocasiones reales: la Música acuática se tocó desde una barcaza en el Támesis para el rey Jorge I. Se quedó ciego en sus últimos años y siguió actuando igual; está enterrado en la abadía de Westminster.',
  },
  haydn: {
    id: 'haydn',
    name: 'Joseph Haydn',
    born: 1732,
    died: 1809,
    countryEn: 'Austria',
    countryEs: 'Austria',
    factEn:
      'He worked for the same family for almost thirty years, writing music to order for their palace — over a hundred symphonies in all.',
    factEs:
      'Trabajó para la misma familia casi treinta años, escribiendo música por encargo para su palacio: más de cien sinfonías en total.',
    bioEn:
      'He grew up poor, sang as a choirboy in Vienna, and spent almost thirty years as court composer to the Esterházy family, cut off in their country palace with an orchestra to write for. Working that far from everyone else, he said, forced him to become original. He wrote more than a hundred symphonies and dozens of string quartets, and is often called the father of both forms. He was a friend of Mozart and, later, a teacher of the young Beethoven; two long visits to London in the 1790s made him famous across Europe.',
    bioEs:
      'Creció pobre, cantó de niño en el coro de una iglesia de Viena y pasó casi treinta años como compositor de la corte de los Esterházy, aislado en su palacio de campo con una orquesta para la que escribir. Trabajar tan lejos de todos, decía él, fue lo que le obligó a ser original. Escribió más de cien sinfonías y decenas de cuartetos de cuerda, y se le suele llamar el padre de las dos formas. Fue amigo de Mozart y, más tarde, maestro del joven Beethoven; dos largas estancias en Londres en los años noventa lo hicieron famoso en toda Europa.',
  },
  mozart: {
    id: 'mozart',
    name: 'Wolfgang Amadeus Mozart',
    born: 1756,
    died: 1791,
    countryEn: 'Austria',
    countryEs: 'Austria',
    factEn:
      'He started composing at five and toured Europe as a child performer. He wrote more than six hundred pieces before he died at thirty-five.',
    factEs:
      'Empezó a componer a los cinco años y recorrió Europa tocando siendo niño. Escribió más de seiscientas obras antes de morir a los treinta y cinco.',
    bioEn:
      'He was born in Salzburg and taken on tour across Europe from the age of six by his father Leopold, playing for courts and audiences alongside his older sister Nannerl, who was a fine keyboard player too. He settled in Vienna at twenty-five and worked freelance — teaching, performing and writing operas — rather than for a single patron, which was unusual and left his money unreliable. He wrote more than six hundred works: symphonies, concertos, chamber music and the operas that are still staged everywhere. He died in 1791 at thirty-five, and what killed him is still argued over: he was buried in a common grave, so there is nothing left to examine.',
    bioEs:
      'Nació en Salzburgo y su padre, Leopold, lo llevó de gira por Europa desde los seis años, tocando ante cortes y públicos junto a su hermana mayor, Nannerl, que también era una gran teclista. Se instaló en Viena a los veinticinco y trabajó por su cuenta —dando clases, tocando y escribiendo óperas— en vez de servir a un solo patrón, algo poco común que le dejó el dinero siempre inseguro. Escribió más de seiscientas obras: sinfonías, conciertos, música de cámara y las óperas que se siguen representando en todas partes. Murió en 1791 a los treinta y cinco años, y aún se discute de qué: lo enterraron en una fosa común, así que no queda nada que examinar.',
  },
  beethoven: {
    id: 'beethoven',
    name: 'Ludwig van Beethoven',
    born: 1770,
    died: 1827,
    countryEn: 'Germany',
    countryEs: 'Alemania',
    factEn:
      'He began going deaf in his twenties and was almost completely deaf by the end. He wrote his Ninth Symphony, with its Ode to Joy, when he could no longer hear it played.',
    factEs:
      'Empezó a quedarse sordo a los veintitantos y al final apenas oía nada. Escribió su Novena Sinfonía, con el Himno de la alegría, cuando ya no podía oírla sonar.',
    bioEn:
      'He was born in Bonn and moved to Vienna at twenty-one, where he studied for a while with Haydn and made his name first as a pianist. His hearing began to fail in his late twenties; in a letter to his brothers in 1802, found after his death, he wrote about how frightening that was for a musician. He went on writing anyway — nine symphonies, thirty-two piano sonatas, one opera — and by the first performance of the Ninth Symphony in 1824 he could not hear the orchestra playing it. In his last years visitors wrote their side of the conversation in notebooks, and about a hundred and forty of those books survive.',
    bioEs:
      'Nació en Bonn y se mudó a Viena a los veintiún años, donde estudió una temporada con Haydn y se hizo un nombre primero como pianista. El oído empezó a fallarle a los veintitantos; en una carta a sus hermanos de 1802, encontrada tras su muerte, escribió lo aterrador que era eso para un músico. Siguió componiendo igual —nueve sinfonías, treinta y dos sonatas para piano, una ópera— y en el estreno de la Novena Sinfonía, en 1824, ya no podía oír a la orquesta que la tocaba. En sus últimos años las visitas escribían su parte de la conversación en cuadernos, y se conservan unos ciento cuarenta de ellos.',
  },
  chopin: {
    id: 'chopin',
    name: 'Frédéric Chopin',
    born: 1810,
    died: 1849,
    countryEn: 'Poland',
    countryEs: 'Polonia',
    factEn:
      'He wrote almost everything for one instrument — the piano — and left Poland at twenty, never returning. He asked for his heart to be sent back to Warsaw, and it was.',
    factEs:
      'Escribió casi todo para un solo instrumento, el piano. Salió de Polonia a los veinte años y nunca volvió: pidió que enviaran su corazón a Varsovia, y así se hizo.',
    bioEn:
      'He grew up near Warsaw, was playing in public by eight, and left Poland at twenty; an uprising broke out weeks later and he never went home. He settled in Paris, where he made his living mostly by teaching and by playing in small rooms rather than big concert halls — he disliked performing to crowds and did it rarely. Almost everything he wrote is for solo piano, including the twenty-four preludes, one in every key. He was ill for years and died at thirty-nine; the illness was long assumed to be tuberculosis, but that is still argued over.',
    bioEs:
      'Creció cerca de Varsovia, tocaba en público a los ocho años y salió de Polonia a los veinte; semanas después estalló un levantamiento y ya no volvió nunca. Se instaló en París, donde se ganaba la vida sobre todo dando clases y tocando en salones pequeños más que en grandes salas: no le gustaba actuar ante multitudes y lo hizo pocas veces. Casi todo lo que escribió es para piano solo, incluidos los veinticuatro preludios, uno en cada tonalidad. Estuvo enfermo durante años y murió a los treinta y nueve; durante mucho tiempo se dio por hecho que era tuberculosis, pero todavía se discute.',
  },
  tchaikovsky: {
    id: 'tchaikovsky',
    name: 'Pyotr Ilyich Tchaikovsky',
    born: 1840,
    died: 1893,
    countryEn: 'Russia',
    countryEs: 'Rusia',
    factEn:
      'He wrote the music for three ballets — Swan Lake, The Sleeping Beauty and The Nutcracker — and they are still the three most danced ballets in the world.',
    factEs:
      'Escribió la música de tres ballets —El lago de los cisnes, La bella durmiente y El cascanueces— y siguen siendo los tres ballets más bailados del mundo.',
    bioEn:
      'He trained first as a civil servant and worked in the Ministry of Justice before giving it up at twenty-one to study at the brand-new St Petersburg Conservatory. For thirteen years a wealthy widow, Nadezhda von Meck, paid him an allowance so he could compose full-time, on the condition that the two of them never meet — and they never did. Besides the three ballets he wrote symphonies, concertos and operas, and the 1812 Overture with its cannon. He died in 1893, nine days after conducting the first performance of his Sixth Symphony; what caused his death is still disputed.',
    bioEs:
      'Se formó primero como funcionario y trabajó en el Ministerio de Justicia antes de dejarlo a los veintiún años para estudiar en el recién creado Conservatorio de San Petersburgo. Durante trece años una viuda rica, Nadezhda von Meck, le pagó una asignación para que pudiera componer a tiempo completo, con la condición de no verse nunca; y nunca se vieron. Además de los tres ballets escribió sinfonías, conciertos y óperas, y la Obertura 1812, con sus cañones. Murió en 1893, nueve días después de dirigir el estreno de su Sexta Sinfonía; la causa de su muerte todavía se discute.',
  },
  saintSaens: {
    id: 'saintSaens',
    name: 'Camille Saint-Saëns',
    born: 1835,
    died: 1921,
    countryEn: 'France',
    countryEs: 'Francia',
    factEn:
      'He wrote The Carnival of the Animals for fun and then refused to let it be published while he was alive — except for one piece, The Swan.',
    factEs:
      'Escribió El carnaval de los animales por diversión y luego prohibió publicarlo mientras viviera, salvo una pieza: El cisne.',
    bioEn:
      'He was a startling child musician — he could read and play difficult piano music before he was five, and gave his first full public concert at ten. As an adult he was an organist in Paris for twenty years, and he also studied fossils, astronomy and mathematics seriously enough to write about them. He worried that the Carnival was too silly and would spoil his reputation, so he kept it unpublished until after his death in 1921; only The Swan appeared in his lifetime. He lived long enough to write music for a film in 1908, one of the first composers ever to do so.',
    bioEs:
      'Fue un niño músico asombroso: leía y tocaba piezas difíciles de piano antes de cumplir cinco años y dio su primer concierto público completo a los diez. De adulto fue organista en París durante veinte años, y además estudió fósiles, astronomía y matemáticas lo bastante en serio como para escribir sobre ellos. Temía que El carnaval fuera demasiado gracioso y le estropeara la fama, así que lo dejó sin publicar hasta después de su muerte, en 1921; solo El cisne apareció en vida suya. Vivió lo suficiente para escribir la música de una película en 1908, uno de los primeros compositores que lo hizo.',
  },
  grieg: {
    id: 'grieg',
    name: 'Edvard Grieg',
    born: 1843,
    died: 1907,
    countryEn: 'Norway',
    countryEs: 'Noruega',
    factEn:
      'He built himself a tiny hut by a lake in Norway to compose in, with just a piano, a desk and a stove.',
    factEs:
      'Se construyó una cabaña diminuta junto a un lago en Noruega para componer, con solo un piano, un escritorio y una estufa.',
    bioEn:
      'He was born in Bergen and sent to study at the conservatory in Leipzig at fifteen, where he was taught the German music of the day and was not especially happy. Back in Norway he built his own style out of the folk songs and dances of his country, which was then ruled from Sweden and looking for a voice of its own. Ibsen asked him to write music for the play Peer Gynt, and those short pieces became the best known thing he wrote. He and his wife Nina, a singer, lived at Troldhaugen outside Bergen, where he worked in a small hut by the water.',
    bioEs:
      'Nació en Bergen y a los quince años lo enviaron a estudiar al conservatorio de Leipzig, donde le enseñaron la música alemana de la época y no fue especialmente feliz. De vuelta en Noruega construyó su propio estilo con las canciones y danzas populares de su país, que entonces se gobernaba desde Suecia y buscaba una voz propia. Ibsen le pidió música para la obra Peer Gynt, y esas piezas breves acabaron siendo lo más conocido que escribió. Él y su mujer, la cantante Nina, vivían en Troldhaugen, a las afueras de Bergen, donde trabajaba en una cabañita junto al agua.',
  },
};

export interface EraInfo {
  id: Era;
  from: number;
  to: number;
  nameEn: string;
  nameEs: string;
  /** What actually changed in the music — the part worth knowing. */
  blurbEn: string;
  blurbEs: string;
}

/**
 * The three eras, with the dates historians conventionally use. The boundaries are
 * conventions rather than events — nobody woke up in 1750 and started composing
 * differently — and the blurbs say what changed rather than just naming a period.
 */
export const ERAS: EraInfo[] = [
  {
    id: 'baroque',
    from: 1600,
    to: 1750,
    nameEn: 'Baroque',
    nameEs: 'Barroco',
    blurbEn:
      'Busy, patterned music, often built from one small idea repeated and turned around. Keyboard music was played on the harpsichord, which plucks its strings and cannot play loud or soft.',
    blurbEs:
      'Música ocupada y llena de dibujos, hecha a menudo con una idea pequeña repetida y girada. La música de teclado se tocaba en el clavecín, que pulsa las cuerdas y no puede sonar fuerte ni suave.',
  },
  {
    id: 'classical',
    from: 1750,
    to: 1820,
    nameEn: 'Classical',
    nameEs: 'Clásico',
    blurbEn:
      'Clearer and more balanced, built from tunes you can sing, in neat matching phrases. The piano arrived, and it could finally play loud and soft — which is what its full name, pianoforte, means.',
    blurbEs:
      'Más claro y equilibrado, hecho con melodías que se pueden cantar, en frases que se responden. Llegó el piano, que por fin podía sonar suave y fuerte: eso significa su nombre completo, pianoforte.',
  },
  {
    id: 'romantic',
    from: 1820,
    to: 1900,
    nameEn: 'Romantic',
    nameEs: 'Romántico',
    blurbEn:
      'Bigger feelings and freer time, with the beat stretching and relaxing instead of staying strict. Composers started writing music about places, stories and their own countries.',
    blurbEs:
      'Sentimientos más grandes y tiempo más libre: el pulso se estira y se afloja en vez de ir siempre igual. Los compositores empezaron a escribir música sobre lugares, cuentos y sus propios países.',
  },
];

export function composerById(id: string): Composer | undefined {
  return COMPOSERS[id];
}

export function eraById(id: Era): EraInfo | undefined {
  return ERAS.find((e) => e.id === id);
}
