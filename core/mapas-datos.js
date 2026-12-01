/* =========================================================
   Datos del módulo Mapas.
   Nombres, niveles, facciones y ubicaciones recopilados de The Division Wiki (Fandom, texto CC BY-SA),
   NamuWiki y guías de la comunidad; las descripciones son propias.
   El juego recrea las ciudades a escala 1:1, así que cada lugar va en su edificio real.
   prec: 'real'  → está en el edificio o lugar real que el juego recrea
         'aprox' → se sabe la zona pero no el punto exacto (se avisa en la ficha)
   Coordenadas [longitud, latitud].
   ========================================================= */
App.mapasDatos = (function () {
  const FACCIONES = {
    hyenas: { name: 'Hyenas', color: '#e8b923' },
    trueSons: { name: 'True Sons', color: '#e5484d' },
    outcasts: { name: 'Outcasts', color: '#b072e8' },
    blackTusk: { name: 'Black Tusk', color: '#9aa3ad' },
    cleaners: { name: 'Cleaners', color: '#ff8a3d' },
    rikers: { name: 'Rikers', color: '#4fb8e8' }
  };

  const TIPOS = {
    zona: { name: 'Zonas', icon: '', color: '#cfd5dc' },
    dz: { name: 'Zonas Oscuras', icon: '☣', color: '#e5484d' },
    asentamiento: { name: 'Asentamientos', icon: '⌂', color: '#3ccf8e' },
    fortaleza: { name: 'Fortalezas', icon: '★', color: '#ff7a1a' },
    mision: { name: 'Misiones', icon: '◆', color: '#ffd166' },
    control: { name: 'Puntos de control', icon: '⚑', color: '#e5484d' },
    lugar: { name: 'Lugares', icon: '●', color: '#8ec5ff' },
    casa: { name: 'Casas seguras', icon: '◘', color: '#7ee0c3' },
    shd: { name: 'Cachés SHD', icon: '▣', color: '#ff9f43', collect: true },
    hunter: { name: 'Hunters', icon: '☠', color: '#c084fc', collect: true },
    colec: { name: 'Comms y ECHO', icon: '✉', color: '#f6d365', collect: true },
    elite: { name: 'Named Elites', icon: '♛', color: '#ff6b6b' },
    recurso: { name: 'Recursos', icon: '◈', color: '#7bd88f' },
    sub: { name: 'Subterráneo', icon: '⇩', color: '#9aa3ad' },
    otro: { name: 'Otros', icon: '?', color: '#cfd5dc', collect: true },
    secundaria: { name: 'Misiones secundarias', icon: '◇', color: '#ffe08a' },
    llave: { name: 'Cajas y llaves', icon: '⚿', color: '#d4a373', collect: true },
    dzx: { name: 'Detalle de Zonas Oscuras', icon: '☣', color: '#ff8a8a' }
  };
  const FUENTES = {
    bk: { name: 'TD2 Brooklyn Map (Strappazzon), CC BY-SA 4.0', url: 'https://github.com/Strappazzon/td2-map-brooklyn' },
    gs: { name: 'GameStrafe (se lee en vivo de su GitHub; no se copia)', url: 'https://github.com/gamestrafe/thedivision2' }
  };

  const WIKI = 'https://thedivision.fandom.com/wiki/';

  const CIUDADES = [
    {
      id: 'dc', name: 'Washington D.C.', short: 'D.C.',
      view: { center: [-77.0335, 38.8925], zoom: 13.7, pitch: 55, bearing: -12 },
      core: [[-77.0665, 38.8805], [-77.0030, 38.9070]],
      bounds: [[-77.13, 38.83], [-76.95, 38.95]],
      intro: '13 zonas, 3 Zonas Oscuras y 5 fortalezas. Nivel 1 a 30 en la campaña; en el endgame todo escala a 40.',
      extra: [
        { title: 'Casas seguras sin zona confirmada', items: ['Final Epiphany', 'The Ring', "Liberty's Call", 'The Archive'] },
        { title: 'Zona sin ubicación confirmada', items: ['West Station'] },
        { title: 'Afueras (DLC del año 1)', items: ['The Pentagon', 'Manning National Zoo', 'Washington National Airport', 'Camp White Oak', 'Kenly College'] },
        { title: 'Misiones sin ubicación confirmada', items: ['Bank Headquarters', 'DCD Headquarters', 'Federal Emergency Bunker'] }
      ]
    },
    {
      id: 'ny', name: 'Lower Manhattan', short: 'Nueva York',
      view: { center: [-74.0060, 40.7090], zoom: 14.8, pitch: 55, bearing: 29 },
      core: [[-74.0185, 40.7010], [-73.9905, 40.7170]],
      bounds: [[-74.03, 40.695], [-73.98, 40.722]],
      intro: 'Warlords of New York: 4 zonas, 8 puntos de control, Cleaners y Rikers. Nivel 40.',
      extra: [
        { title: 'Asentamiento', items: ['Haven (antiguo correo, en el centro de Lower Manhattan; sin punto exacto confirmado)'] },
        { title: 'Casas seguras', items: ['Courthouse Subway (Civic Center)', 'The Food Bank (Financial District, en un banco abandonado)'] }
      ]
    },
    {
      id: 'coney', name: 'Coney Island', short: 'Coney Island',
      view: { center: [-73.9815, 40.5745], zoom: 15.6, pitch: 55, bearing: 0 },
      core: [[-73.9870, 40.5725], [-73.9760, 40.5765]],
      bounds: [[-74.01, 40.565], [-73.96, 40.585]],
      intro: 'Dos misiones del año 1 que llevan a Warlords of New York.',
      extra: []
    },
    {
      id: 'bk', name: 'Brooklyn', short: 'Brooklyn',
      view: { center: [-73.9905, 40.7000], zoom: 15.4, pitch: 55, bearing: 20 },
      core: [[-73.9975, 40.6970], [-73.9828, 40.7062]], fitBoost: 0.3,
      bounds: [[-74.005, 40.69], [-73.975, 40.71]],
      intro: 'Battle for Brooklyn (2025): 2 zonas, el asentamiento The Bridge, 4 puntos de control, 10 cachés SHD, 8 Hunters y más. Nivel 40.',
      extra: [
        { title: 'Misiones principales (se juegan en instancias aparte)', items: ['H5 Refinery (jefes: Violet, Jasinski)', 'The Art Museum (jefes: Vinnie-Gogh, "Rat Queen", Donnie, Monet; adentro está el ECHO "Born")', 'Army Terminal (jefes: Johnny "Grey" Linder, LM-21 "Marauder")'] },
        { title: 'Sobre las ubicaciones', items: ['Convertidas del mapa del juego de TD2 Brooklyn Map (CC BY-SA 4.0) a coordenadas reales, con un error estimado de 10 a 25 m.'] }
      ]
    }
  ];

  const P = (o) => o;   // solo para leer mejor la lista
  const LUGARES = [
    /* ===================== Washington D.C. — zonas ===================== */
    P({ id: 'z-wh', city: 'dc', type: 'zona', name: 'White House', level: '1-2', at: [-77.0365, 38.9002], prec: 'aprox',
      controls: [['The Vault', 'hyenas'], ['Ellipse Fuel Depot', 'trueSons']], safehouse: 'Base de Operaciones', wiki: 'White_House_(Zone)' }),
    P({ id: 'z-de', city: 'dc', type: 'zona', name: 'Downtown East', level: '2-4', at: [-77.0228, 38.9005], prec: 'aprox',
      controls: [['Fallen Cranes', 'hyenas'], ['Demolition Site', 'hyenas'], ['Red Dragon', 'hyenas'], ['MLK Memorial Library', 'hyenas']],
      safehouse: 'Asentamiento The Theater', missions: ['Grand Washington Hotel'], wiki: 'Downtown_East' }),
    P({ id: 'z-ft', city: 'dc', type: 'zona', name: 'Federal Triangle', level: '4-6', at: [-77.0272, 38.8952], prec: 'aprox',
      controls: [['Navy Plaza', 'trueSons']], safehouse: 'The 1040',
      missions: ['Jefferson Trade Center', 'ViewPoint Museum'], side: ['Department of Justice', 'National Archives'], wiki: 'Federal_Triangle' }),
    P({ id: 'z-em', city: 'dc', type: 'zona', name: 'East Mall', level: '7-10', at: [-77.0232, 38.8898], prec: 'aprox',
      controls: [['Metro Ruins', 'trueSons'], ['Sinkhole', 'trueSons'], ['Solar Farm', 'trueSons'], ['Crash Site', 'trueSons']],
      safehouse: 'Asentamiento The Castle', missions: ['American History Museum', 'Air & Space Museum', 'Jefferson Plaza'], wiki: 'East_Mall' }),
    P({ id: 'z-sw', city: 'dc', type: 'zona', name: 'Southwest', level: '11-14', at: [-77.0215, 38.8848], prec: 'aprox',
      controls: [['The Choke', 'trueSons'], ['No Hope Hotel', 'trueSons']], missions: ['Space Administration HQ'], wiki: 'Southwest' }),
    P({ id: 'z-dw', city: 'dc', type: 'zona', name: 'Downtown West', level: '15-16', at: [-77.0418, 38.9013], prec: 'aprox',
      controls: [["The World's End", 'outcasts'], ['Toxic Alley', 'hyenas']], safehouse: 'Asentamiento The Campus', wiki: 'Downtown_West' }),
    P({ id: 'z-ch', city: 'dc', type: 'zona', name: 'Constitution Hall', level: '17-18', at: [-77.0418, 38.8932], prec: 'aprox',
      controls: [['The Ivy Tunnel', 'outcasts'], ['Haunted House', 'outcasts'], ['The Nest', 'outcasts']], wiki: 'Constitution_Hall' }),
    P({ id: 'z-wpp', city: 'dc', type: 'zona', name: 'West Potomac Park', level: '19-20', at: [-77.0452, 38.8868], prec: 'aprox',
      controls: [['The Mast', 'outcasts'], ['Flooded Levee', 'trueSons'], ['Washington Monument', 'trueSons']], safehouse: 'The Shop',
      missions: ['Lincoln Memorial'], wiki: 'West_Potomac_Park' }),
    P({ id: 'z-fb', city: 'dc', type: 'zona', name: 'Foggy Bottom', level: '21-22', at: [-77.0497, 38.8972], prec: 'aprox',
      controls: [['Sleeping Giant', 'outcasts'], ['Navy Hill', 'outcasts'], ['Taxi Graveyard', 'outcasts']], safehouse: 'Truman',
      missions: ['Potomac Event Center'], side: ['Bureau Headquarters', 'Greenhouse Community', 'Columbia Plaza Broadcast'], wiki: 'Foggy_Bottom' }),
    P({ id: 'z-we', city: 'dc', type: 'zona', name: 'West End', level: '23-24', at: [-77.0508, 38.9050], prec: 'aprox',
      controls: [['New Venice', 'outcasts'], ['Riverside Gas Station', 'outcasts'], ['Overgrowth', 'outcasts']], safehouse: 'The Attic',
      side: ['Potomac Relief Camp', 'Rayburn House'], wiki: 'West_End' }),
    P({ id: 'z-js', city: 'dc', type: 'zona', name: 'Judiciary Square', level: '25-26', at: [-77.0168, 38.8978], prec: 'aprox',
      controls: [['Hotel Infirmary', 'hyenas'], ['Cinderblock', 'hyenas']], safehouse: 'Last Stop',
      missions: ['District Union Arena (fortaleza)'], side: ['Police Headquarters', 'Judiciary Square Metro Station'], wiki: 'Judiciary_Square' }),
    P({ id: 'z-chill', city: 'dc', type: 'zona', name: 'Capitol Hill', level: '30', at: [-77.0035, 38.8878], prec: 'aprox',
      missions: ['Capitol Building (fortaleza)'], wiki: 'Capitol_Hill' }),

    /* ===================== D.C. — Zonas Oscuras ===================== */
    P({ id: 'dz-e', city: 'dc', type: 'dz', name: 'Dark Zone East', at: [-77.0063, 38.8973], prec: 'aprox', based: 'Alrededores de Union Station',
      desc: 'La más grande de las tres: parques abandonados y líneas de visión largas. Fue zona militar hasta que explotó un depósito de DC-62.', wiki: 'Dark_Zone_East' }),
    P({ id: 'dz-s', city: 'dc', type: 'dz', name: 'Dark Zone South', at: [-77.0255, 38.8795], prec: 'aprox', based: 'Waterfront (frente al río, zona del mercado de pescado)',
      desc: 'La más chica: interiores y pasillos, combate de cerca. Era el depósito principal de DC-62.', wiki: 'D.C._Dark_Zones' }),
    P({ id: 'dz-w', city: 'dc', type: 'dz', name: 'Dark Zone West', at: [-77.0630, 38.9058], prec: 'aprox', based: 'Georgetown',
      desc: 'Barrio residencial partido por un canal; combate a media distancia. Fue donde se probó el DC-62.', wiki: 'Dark_Zone_West' }),

    /* ===================== D.C. — asentamientos ===================== */
    P({ id: 's-wh', city: 'dc', type: 'asentamiento', name: 'Base de Operaciones', at: [-77.0365, 38.8977], prec: 'real', based: 'La Casa Blanca',
      desc: 'Tu base en D.C.: vendedores, recalibración, proyectos y el ala del clan.', wiki: 'D.C._Base_of_Operations' }),
    P({ id: 's-theater', city: 'dc', type: 'asentamiento', name: 'The Theater', at: [-77.0258, 38.8967], prec: 'real', based: "Ford's Theatre, calle 10",
      desc: 'Primer asentamiento de la campaña, sobre los techos de la manzana del teatro. Líder: Odessa Sawyer.', wiki: 'Theater_Settlement' }),
    P({ id: 's-castle', city: 'dc', type: 'asentamiento', name: 'The Castle', at: [-77.0260, 38.8888], prec: 'real', based: 'Smithsonian Castle',
      desc: 'Asentamiento en el National Mall, rodeado por los True Sons.', wiki: 'Castle_Settlement' }),
    P({ id: 's-campus', city: 'dc', type: 'asentamiento', name: 'The Campus', at: [-77.0470, 38.8995], prec: 'aprox', based: 'Un campus universitario en Downtown West (probablemente la George Washington University)',
      desc: 'Asentamiento universitario.', wiki: 'Campus_Settlement' }),

    /* ===================== D.C. — fortalezas ===================== */
    P({ id: 'f-dua', city: 'dc', type: 'fortaleza', name: 'District Union Arena', level: '26', faction: 'hyenas', at: [-77.0209, 38.8981], prec: 'real', based: 'Capital One Arena',
      desc: 'Fortaleza de los Hyenas.', wiki: 'District_Union_Arena' }),
    P({ id: 'f-ri', city: 'dc', type: 'fortaleza', name: 'Roosevelt Island', level: '27-29', faction: 'outcasts', at: [-77.0642, 38.8963], prec: 'real', based: 'Theodore Roosevelt Island',
      desc: 'Fortaleza de los Outcasts en la isla del Potomac; se llega cruzando el puente.', wiki: 'Theodore_Roosevelt_Island' }),
    P({ id: 'f-cap', city: 'dc', type: 'fortaleza', name: 'Capitol Building', level: '30', faction: 'trueSons', at: [-77.0091, 38.8899], prec: 'real', based: 'El Capitolio',
      desc: 'Última fortaleza de la campaña, base de los True Sons.', wiki: 'Capitol_Hill' }),
    P({ id: 'f-tb', city: 'dc', type: 'fortaleza', name: 'Tidal Basin', faction: 'blackTusk', at: [-77.0393, 38.8843], prec: 'aprox', based: 'Tidal Basin (el área, no un edificio)',
      desc: 'Fortaleza de los Black Tusk que abre el endgame.', wiki: 'Tidal_Basin' }),

    /* ===================== D.C. — misiones principales ===================== */
    P({ id: 'm-gwh', city: 'dc', type: 'mision', name: 'Grand Washington Hotel', at: [-77.0258, 38.9002], prec: 'aprox', based: 'Hotel ficticio en Downtown East',
      desc: 'Misión del Theater contra los Hyenas.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-jtc', city: 'dc', type: 'mision', name: 'Jefferson Trade Center', at: [-77.0288, 38.8935], prec: 'real', based: 'Sede de la EPA (con la estación de metro Federal Triangle en la entrada)',
      desc: 'Misión SHD contra los Hyenas.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-vp', city: 'dc', type: 'mision', name: 'ViewPoint Museum', at: [-77.0193, 38.8931], prec: 'real', based: 'Antiguo Newseum, Pennsylvania Ave.',
      desc: 'Los True Sons usan el museo para transmitir propaganda.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-ahm', city: 'dc', type: 'mision', name: 'American History Museum', at: [-77.0300, 38.8912], prec: 'real', based: 'Museo Nacional de Historia Estadounidense',
      desc: 'Misión del Theater.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-asm', city: 'dc', type: 'mision', name: 'Air & Space Museum', at: [-77.0198, 38.8881], prec: 'real', based: 'Museo Nacional del Aire y el Espacio',
      desc: 'Misión del Theater.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-sah', city: 'dc', type: 'mision', name: 'Space Administration HQ', at: [-77.0163, 38.8830], prec: 'aprox', based: 'Probablemente la sede de la NASA (300 E St SW)',
      desc: 'Misión SHD.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-lm', city: 'dc', type: 'mision', name: 'Lincoln Memorial', at: [-77.0502, 38.8893], prec: 'real', based: 'Monumento a Lincoln',
      desc: 'Misión principal en West Potomac Park.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-pec', city: 'dc', type: 'mision', name: 'Potomac Event Center', at: [-77.0558, 38.8957], prec: 'real', based: 'Kennedy Center',
      desc: 'Misión principal en Foggy Bottom.', wiki: 'Missions_in_Tom_Clancy%27s_The_Division_2' }),
    P({ id: 'm-pent', city: 'dc', type: 'mision', name: 'The Pentagon', at: [-77.0563, 38.8719], prec: 'real', based: 'El Pentágono',
      desc: 'Afueras de D.C., contenido del año 1.', wiki: 'The_Pentagon' }),
    P({ id: 'm-zoo', city: 'dc', type: 'mision', name: 'Manning National Zoo', at: [-77.0498, 38.9296], prec: 'real', based: 'Zoológico Nacional del Smithsonian',
      desc: 'Afueras de D.C., contenido del año 1.', wiki: 'Manning_National_Zoo' }),
    P({ id: 'm-dca', city: 'dc', type: 'mision', name: 'Washington National Airport', at: [-77.0402, 38.8512], prec: 'real', based: 'Aeropuerto Nacional Reagan',
      desc: 'Lugar de las afueras.', wiki: 'Washington_National_Airport' }),

    /* ===================== D.C. — puntos de control con lugar real ===================== */
    P({ id: 'c-wm', city: 'dc', type: 'control', name: 'Washington Monument', faction: 'trueSons', zone: 'West Potomac Park', at: [-77.0353, 38.8895], prec: 'real', based: 'Monumento a Washington', wiki: 'Washington_Monument' }),
    P({ id: 'c-efd', city: 'dc', type: 'control', name: 'Ellipse Fuel Depot', faction: 'trueSons', zone: 'White House', at: [-77.0365, 38.8938], prec: 'aprox', gsReplace: true, based: 'Zona de The Ellipse, al sur de la Casa Blanca', wiki: 'Ellipse_Fuel_Depot' }),
    P({ id: 'c-mlk', city: 'dc', type: 'control', name: 'MLK Memorial Library', faction: 'hyenas', zone: 'Downtown East', at: [-77.0248, 38.8986], prec: 'real', based: 'Biblioteca Martin Luther King Jr. (901 G St NW)', wiki: 'MLK_Memorial_Library' }),
    P({ id: 'c-nh', city: 'dc', type: 'control', name: 'Navy Hill', faction: 'outcasts', zone: 'Foggy Bottom', at: [-77.0512, 38.8953], prec: 'aprox', gsReplace: true, based: 'Zona de Navy Hill, Foggy Bottom', wiki: 'Navy_Hill' }),
    P({ id: 'c-crash', city: 'dc', type: 'control', name: 'Crash Site', faction: 'trueSons', zone: 'East Mall', at: [-77.0127, 38.8898], prec: 'aprox', gsReplace: true, based: 'Donde cayó el Air Force One, frente al Capitolio (al norte del Jardín Botánico)', wiki: 'Crash_Site' }),

    /* ===================== D.C. — lugares de misiones secundarias ===================== */
    P({ id: 'l-arch', city: 'dc', type: 'lugar', name: 'National Archives', at: [-77.0230, 38.8928], prec: 'real', based: 'Archivos Nacionales', desc: 'Misión secundaria en Federal Triangle.' }),
    P({ id: 'l-doj', city: 'dc', type: 'lugar', name: 'Department of Justice', at: [-77.0250, 38.8932], prec: 'real', based: 'Edificio del Departamento de Justicia', desc: 'Misión secundaria en Federal Triangle.' }),
    P({ id: 'l-phq', city: 'dc', type: 'lugar', name: 'Police Headquarters', at: [-77.0158, 38.8949], prec: 'real', based: 'Sede de la policía (300 Indiana Ave NW)', desc: 'Misión secundaria en Judiciary Square.' }),
    P({ id: 'l-jsm', city: 'dc', type: 'lugar', name: 'Judiciary Square Metro Station', at: [-77.0166, 38.8960], prec: 'real', based: 'Estación Judiciary Square', desc: 'Misión secundaria SHD en Judiciary Square.' }),
    P({ id: 'l-cpb', city: 'dc', type: 'lugar', name: 'Columbia Plaza Broadcast', at: [-77.0525, 38.8960], prec: 'real', based: 'Columbia Plaza', desc: 'Misión secundaria en Foggy Bottom.' }),

    /* ===================== Lower Manhattan ===================== */
    P({ id: 'z-cc', city: 'ny', type: 'zona', name: 'Civic Center', level: '40', at: [-74.0035, 40.7150], prec: 'aprox',
      controls: [['The Gate', 'rikers'], ['City Hall', 'cleaners']], safehouse: 'Courthouse Subway', missions: ['Teniente: Theo Parnell'], wiki: 'Civic_Center' }),
    P({ id: 'z-tb', city: 'ny', type: 'zona', name: 'Two Bridges', level: '40', at: [-73.9955, 40.7118], prec: 'aprox',
      controls: [['D-Railed', 'cleaners'], ['Brooklyn Bridge', 'cleaners']], missions: ['Teniente: Vivian Conley'], wiki: 'Two_Bridges' }),
    P({ id: 'z-fd', city: 'ny', type: 'zona', name: 'Financial District', level: '40', at: [-74.0078, 40.7062], prec: 'aprox',
      controls: [['Celebration Hotel', 'rikers'], ['Waterfront', 'rikers']], safehouse: 'The Food Bank', missions: ['Teniente: James Dragov'], wiki: 'Financial_District' }),
    P({ id: 'z-bp', city: 'ny', type: 'zona', name: 'Battery Park', level: '40', at: [-74.0158, 40.7046], prec: 'aprox',
      controls: [["Widow's Web", 'rikers'], ['Boathouse', 'cleaners']], missions: ['Teniente: Javier Kajika', 'Final: Aaron Keener'], wiki: 'Battery_Park' }),
    P({ id: 'c-cityhall', city: 'ny', type: 'control', name: 'City Hall', faction: 'cleaners', zone: 'Civic Center', at: [-74.0060, 40.7128], prec: 'real', based: 'Ayuntamiento de Nueva York',
      desc: 'Era la base de la JTF en Lower Manhattan hasta el ataque de Keener.', wiki: 'City_Hall' }),
    P({ id: 'c-bbridge', city: 'ny', type: 'control', name: 'Brooklyn Bridge', faction: 'cleaners', zone: 'Two Bridges', at: [-74.0020, 40.7100], prec: 'aprox', based: 'Acceso al Puente de Brooklyn del lado de Manhattan', wiki: 'Brooklyn_Bridge' }),
    P({ id: 'l-wall', city: 'ny', type: 'mision', name: 'Wall Street', at: [-74.0113, 40.7069], prec: 'real', based: 'Bolsa de Nueva York', desc: 'Zona de la investigación de James Dragov.' }),
    P({ id: 'l-fed', city: 'ny', type: 'lugar', name: 'Federal Reserve Bank', at: [-74.0087, 40.7083], prec: 'real', based: 'Reserva Federal de Nueva York (33 Liberty St)', desc: 'Misiones secundarias.' }),
    P({ id: 'l-clinton', city: 'ny', type: 'lugar', name: 'Castle Clinton', at: [-74.0169, 40.7035], prec: 'real', based: 'Castle Clinton, Battery Park', desc: 'Misión secundaria en Battery Park.' }),
    P({ id: 'l-1pp', city: 'ny', type: 'lugar', name: 'Police Plaza', at: [-74.0018, 40.7120], prec: 'real', based: 'One Police Plaza', desc: 'Una de las pistas de Civic Center.' }),

    /* ===================== Coney Island ===================== */
    P({ id: 'm-ball', city: 'coney', type: 'mision', name: 'Coney Island Ballpark', at: [-73.9845, 40.5745], prec: 'real', based: 'Estadio de béisbol de Coney Island (Maimonides Park)', desc: 'Misión del año 1.' }),
    P({ id: 'm-amuse', city: 'coney', type: 'mision', name: 'Coney Island Amusement Park', at: [-73.9787, 40.5747], prec: 'aprox', based: 'Parque de diversiones de Coney Island (Luna Park)', desc: 'Misión del Manhunt de Schaeffer.' })
  ];

  return { FACCIONES, TIPOS, CIUDADES, LUGARES, WIKI, FUENTES };
})();
