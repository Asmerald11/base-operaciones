/* =========================================================
   Base de Operaciones — Árbol de especializaciones de The Division 2
   Fuente: The Gear Spreadsheet (pestaña Specializations), que el robot baja a data/gearsheet/.
   Cada nodo: { id, name, cat, desc, stats?: [{ stat, val, types? }], excl?, note? }
     stats: lo que suma al build (types = solo para esos tipos de arma)
     excl:  nodos que no pueden estar activos juntos
     note:  'grupo' (efecto para el grupo), 'condicional' (depende de lo que hagas)
   Uso: App.specs.UNIVERSAL, App.specs.TREES, App.specs.bonuses(spec)
   ========================================================= */
(() => {
  const CATS = ['kit', 'talento', 'pasiva', 'habilidad', 'mod', 'granada', 'pistola', 'arma'];
  const CAT_ES = {
    universal: 'Árbol universal', kit: 'Kit de armadura', talento: 'Talentos', pasiva: 'Pasivas', habilidad: 'Habilidad y mods',
    mod: 'Mod de arma', granada: 'Granada', pistola: 'Pistola', arma: 'Arma de especialización'
  };

  const UNIVERSAL = [
    { id: 'u-vital', name: 'Vital Protection', desc: '50% de resistencia a pulso.', stats: [{ stat: 'Pulse Resistance', val: 50 }] },
    { id: 'u-sig', name: 'Signature Weapon Damage', desc: '+40% de daño del arma de especialización.', stats: [{ stat: 'Signature Weapon Damage', val: 40 }] },
    { id: 'u-ar', name: 'E.M.I', desc: '+15% de daño de rifles de asalto.', stats: [{ stat: 'Assault Rifle Damage', val: 15 }] },
    { id: 'u-lmg', name: 'Onslaught', desc: '+15% de daño de ametralladoras.', stats: [{ stat: 'LMG Damage', val: 15 }] },
    { id: 'u-sg', name: 'Running the Gun', desc: '+15% de daño de escopetas.', stats: [{ stat: 'Shotgun Damage', val: 15 }] },
    { id: 'u-smg', name: 'Spray and Pray', desc: '+15% de daño de subfusiles.', stats: [{ stat: 'SMG Damage', val: 15 }] },
    { id: 'u-pis', name: 'Gunslinger', desc: '+15% de daño de pistolas.', stats: [{ stat: 'Pistol Damage', val: 15 }] },
    { id: 'u-mmr', name: 'Depleted Rounds', desc: '+15% de daño de rifles de tirador.', stats: [{ stat: 'Marksman Rifle Damage', val: 15 }] },
    { id: 'u-rif', name: 'This is my Rifle', desc: '+15% de daño de rifles.', stats: [{ stat: 'Rifle Damage', val: 15 }] }
  ];

  const RIFLES = ['Rifle', 'Marksman Rifle'];
  const TREES = {
    Sharpshooter: [
      { id: 'ss-kit', cat: 'kit', name: 'Emergency Cleanse', desc: 'Los kits de armadura reparan 100%, quitan estados y suben la resistencia a sangrado, veneno y fuego por 20 s.' },
      { id: 'ss-link', cat: 'talento', name: 'Sharpshooter Tactical Link', note: 'grupo', desc: 'Los compañeros más cerca de los enemigos que vos ganan +10% de daño headshot.' },
      { id: 'ss-rar', cat: 'talento', name: 'Round After Round', note: 'condicional', desc: 'Tras 20 s en cobertura generás 5 balas de tirador y 5 de rifle cada 10 s.' },
      { id: 'ss-home', cat: 'talento', name: 'My Home is My Castle', note: 'condicional', desc: 'Armadura extra mientras estás en cobertura.' },
      { id: 'ss-head', cat: 'pasiva', name: 'One in the Head', desc: '+15% de daño headshot con rifles y rifles de tirador.', stats: [{ stat: 'Headshot Damage', val: 15, types: RIFLES }] },
      { id: 'ss-breath', cat: 'pasiva', name: 'Breath Control', desc: '+15% de estabilidad, menos retroceso.', stats: [{ stat: 'Stability', val: 15 }] },
      { id: 'ss-ammo', cat: 'pasiva', name: '.50 Caliber Ammo Acquisition', desc: 'Matar con headshot suma 2 a la barra de munición especial.' },
      { id: 'ss-gammo', cat: 'pasiva', name: 'Group Signature Ammo Supply', note: 'grupo', desc: 'Matar con headshot suma 1 a la barra de munición del grupo.' },
      { id: 'ss-skill', cat: 'habilidad', name: 'Tactician (dron)', desc: 'Dron que explora y marca enemigos. Mods: Graphene Battery (+15% duración) y Carbon Fiber Frame (+20% alcance de escaneo).' },
      { id: 'ss-mod', cat: 'mod', name: 'Digital Scope', desc: 'Mira para rifles: +45% de daño headshot y −5% de daño crítico.' },
      { id: 'ss-gren', cat: 'granada', name: 'Flashbang Grenade', desc: 'Ciega a todos los objetivos en un área grande.' },
      { id: 'ss-side', cat: 'pistola', name: "Sharpshooter's 93R", desc: 'Pistola de ráfaga de 3 balas.' },
      { id: 'ss-weap', cat: 'arma', name: 'TAC-50 C Rifle', desc: 'Rifle antimaterial de la especialización.' }
    ],
    Survivalist: [
      { id: 'sv-kit', cat: 'kit', name: 'Distributed Repair', desc: 'Los kits reparan en 5 s en vez de al instante, y también al grupo a 20 m.' },
      { id: 'sv-link', cat: 'talento', name: 'Survivalist Tactical Link', note: 'grupo', desc: 'El grupo hace +10% de daño a objetivos con efectos de estado.' },
      { id: 'sv-scrap', cat: 'talento', name: 'Scraping By', note: 'condicional', desc: 'Ganás 5 balas por segundo del arma actual al moverte de cobertura a cobertura en combate.' },
      { id: 'sv-crunch', cat: 'talento', name: 'Crunch Time', note: 'condicional', desc: 'En cobertura ganás +10% de velocidad de habilidades.' },
      { id: 'sv-triage', cat: 'pasiva', name: 'Triage Specialist', desc: '+15% de curación saliente.', stats: [{ stat: 'Outgoing Healing', val: 15 }] },
      { id: 'sv-elite', cat: 'pasiva', name: 'Elite Defense', desc: '+10% de protección contra élites.', stats: [{ stat: 'Protection from Elites', val: 10 }] },
      { id: 'sv-ammo', cat: 'pasiva', name: 'Explosive Bolt Acquisition', desc: 'Matar enemigos con efectos de estado suma 3 a la barra de munición especial.' },
      { id: 'sv-gammo', cat: 'pasiva', name: 'Group Signature Ammo Supply', note: 'grupo', desc: 'Matar enemigos con efectos de estado suma 3 a la barra del grupo.' },
      { id: 'sv-skill', cat: 'habilidad', name: 'Mender (mina buscadora)', desc: 'Mina que sigue a los aliados y les repara la armadura. Mods: Magnetic Disc (+15% vida) y Larrea tridentata Infusion (+15% curación).' },
      { id: 'sv-mod', cat: 'mod', name: 'Infantry 5.56 Mag', desc: 'Cargador para rifles de asalto: +70% de alcance óptimo.' },
      { id: 'sv-gren', cat: 'granada', name: 'Incendiary Grenade', desc: 'Prende fuego a los objetivos en el radio.' },
      { id: 'sv-side', cat: 'pistola', name: 'Survivalist D50', desc: 'Pistola .44 Magnum con ranura de mira.' },
      { id: 'sv-weap', cat: 'arma', name: 'Crossbow', desc: 'Ballesta de la especialización.' }
    ],
    Technician: [
      { id: 'te-kit', cat: 'kit', name: 'Emergency Patch', desc: 'El kit de armadura también repara tus habilidades desplegadas a 10 m.' },
      { id: 'te-faraday', cat: 'talento', name: 'Faraday Field', note: 'grupo', desc: 'El grupo a 5 m de tus habilidades es inmune a shock y disrupción.' },
      { id: 'te-techno', cat: 'talento', name: 'Technomancy', note: 'condicional', desc: '+15% de armadura extra mientras apuntás una habilidad.' },
      { id: 'te-cpu', cat: 'pasiva', name: 'Overclocked CPU', excl: ['te-diag'], desc: '+10% de daño de habilidades (no va junto con Enhanced Diagnostics).', stats: [{ stat: 'Skill Damage', val: 10 }] },
      { id: 'te-diag', cat: 'pasiva', name: 'Enhanced Diagnostics', excl: ['te-cpu'], desc: '+10% de curación de habilidades (no va junto con Overclocked CPU).', stats: [{ stat: 'Repair Skills', val: 10 }] },
      { id: 'te-amped', cat: 'pasiva', name: 'Amped', desc: '+1 Skill Tier.', stats: [{ stat: 'Skill Tier', val: 1 }] },
      { id: 'te-dism', cat: 'pasiva', name: 'Dismantling', desc: '+12% de daño a drones, habilidades enemigas y robots.', stats: [{ stat: 'Damage to Electronics', val: 12 }] },
      { id: 'te-ammo', cat: 'pasiva', name: 'Micro-Missile Ammo Acquisition', desc: 'Destruir drones, habilidades o robots enemigos suma 3 a la barra de munición especial.' },
      { id: 'te-gammo', cat: 'pasiva', name: 'Group Signature Ammo Acquisition', note: 'grupo', desc: 'Destruir drones, habilidades o robots enemigos suma 1 a la barra del grupo.' },
      { id: 'te-skill', cat: 'habilidad', name: 'Artificer (colmena)', desc: 'Drones que potencian las habilidades aliadas. Mods: Upgraded Sensor Package (+10% alcance) y Liquid Cooling (+10% duración).' },
      { id: 'te-mod', cat: 'mod', name: 'Linked Laser Pointer', desc: 'Puntero láser para rifles que marca con pulso a quien apuntás.' },
      { id: 'te-gren', cat: 'granada', name: 'EMP Grenade', desc: 'Aplica disrupción a todo lo electrónico en el área.' },
      { id: 'te-side', cat: 'pistola', name: 'Maxim 9', desc: 'Pistola 9 mm con silenciador integrado.' },
      { id: 'te-weap', cat: 'arma', name: 'P-017 Launcher', desc: 'Lanzamisiles de la especialización.' }
    ],
    Gunner: [
      { id: 'gu-kit', cat: 'kit', name: 'Hardened Armor Kits', desc: 'Los kits reparan 100% y dan 30% de armadura extra por 10 s.' },
      { id: 'gu-supply', cat: 'talento', name: 'Supply Line', note: 'grupo', desc: 'Generás 10% de tu munición total cada 60 s; el grupo recupera 5%.' },
      { id: 'gu-empl', cat: 'talento', name: 'Emplacement', note: 'condicional', desc: '+10% de manejo de arma si estás quieto 1 s.' },
      { id: 'gu-barrage', cat: 'pasiva', name: 'Barrage', note: 'condicional', desc: '+5% de cadencia por 5 s al matar.' },
      { id: 'gu-incess', cat: 'pasiva', name: 'Incessant', desc: 'Matar enemigos te da 10% de armadura.', stats: [{ stat: 'Armor on Kill %', val: 10 }] },
      { id: 'gu-coupler', cat: 'pasiva', name: 'Coupler', note: 'condicional', desc: 'Una de cada 3 recargas es 50% más rápida.' },
      { id: 'gu-ammo', cat: 'pasiva', name: '7.62 Minigun Ammo Acquisition', desc: 'Matar varios enemigos sin soltar el gatillo suma 3 a la barra de munición especial.' },
      { id: 'gu-gammo', cat: 'pasiva', name: 'Group Signature Ammo Acquisition', note: 'grupo', desc: 'Matar varios enemigos sin soltar el gatillo suma 1 a la barra del grupo.' },
      { id: 'gu-skill', cat: 'habilidad', name: 'Banshee (pulso)', desc: 'Onda de pulso que desorienta enemigos y atraviesa cobertura. Mods: Microwave Amplifier (+15% duración del efecto) y Directional Transmitter (+15% radio).' },
      { id: 'gu-mod', cat: 'mod', name: 'Large Pouch (LMGs)', desc: 'Para ametralladoras de cinta: +50 balas.' },
      { id: 'gu-gren', cat: 'granada', name: 'Riot Foam Grenade', desc: 'Inmoviliza a los enemigos con espuma.' },
      { id: 'gu-side', cat: 'pistola', name: 'P320 XCompact', desc: 'Pistola 9 mm compacta.' },
      { id: 'gu-weap', cat: 'arma', name: 'Minigun', desc: 'Minigun de la especialización.' }
    ],
    Demolitionist: [
      { id: 'de-kit', cat: 'kit', name: 'Stimulant Patch', desc: 'Los kits reparan 100% y dan +30% de manejo de arma por 15 s.' },
      { id: 'de-link', cat: 'talento', name: 'Demolitionist Tactical Link', note: 'grupo', desc: 'El grupo gana +5% de daño a objetivos fuera de cobertura.' },
      { id: 'de-braced', cat: 'talento', name: 'Braced for Impact', note: 'condicional', desc: 'Ignorás una explosión; una vez cada 60 s.' },
      { id: 'de-crisis', cat: 'talento', name: 'Crisis Response', note: 'condicional', desc: 'Cuando la armadura llega a cero, recarga el cargador del arma principal.' },
      { id: 'de-ord', cat: 'pasiva', name: 'Explosive Ordnance', desc: '+10% de daño explosivo (granadas, habilidades y efectos).', stats: [{ stat: 'Explosive Damage', val: 10 }] },
      { id: 'de-incomb', cat: 'pasiva', name: 'Incombustible', desc: '+20% de resistencia al fuego.', stats: [{ stat: 'Burn Resistance', val: 20 }] },
      { id: 'de-ammo', cat: 'pasiva', name: '40mm Ammo Acquisition', desc: 'Matar con explosivos suma 3 a la barra de munición especial.' },
      { id: 'de-gammo', cat: 'pasiva', name: 'Group Signature Ammo Supply', note: 'grupo', desc: 'Matar varios enemigos con explosiones suma 2 a la barra del grupo.' },
      { id: 'de-skill', cat: 'habilidad', name: 'Artillery Turret', desc: 'Torreta que lanza artillería. Mods: Cyclone Magazine (+1 mortero) y SHD CPU V.2 (+10% daño).' },
      { id: 'de-mod', cat: 'mod', name: 'Small Laser Pointer', desc: 'Puntero para subfusiles: +7% de probabilidad de crítico.' },
      { id: 'de-gren', cat: 'granada', name: 'Fragmentation Grenade', desc: 'Hace daño y aplica sangrado.' },
      { id: 'de-side', cat: 'pistola', name: 'Diceros Special', desc: 'Revólver .357 Magnum.' },
      { id: 'de-weap', cat: 'arma', name: 'M32A1 Multi-shot Grenade Launcher', desc: 'Lanzagranadas de la especialización.' }
    ],
    Firewall: [
      { id: 'fw-kit', cat: 'kit', name: 'Extracellular Matrix Mesh', desc: 'El kit recupera 200% de armadura y 200% de vida en 10 s.' },
      { id: 'fw-link', cat: 'talento', name: 'Firewall Tactical Link', note: 'grupo', desc: 'Los aliados hacen +10% de daño a enemigos a 10 m de vos.' },
      { id: 'fw-fiery', cat: 'talento', name: 'Fiery Response', note: 'condicional', desc: 'Al romperse tu armadura, prende fuego a los enemigos a 5 m.' },
      { id: 'fw-bull', cat: 'talento', name: 'Bull Rush', note: 'condicional', desc: '+30% de armadura extra al moverte de cobertura a cobertura.' },
      { id: 'fw-mag', cat: 'pasiva', name: 'Enriched Magnesium Formula', desc: '+20% de duración del fuego.', stats: [{ stat: 'Burn Duration', val: 20 }] },
      { id: 'fw-front', cat: 'pasiva', name: 'Frontline Recovery', desc: '+30% de vida al matar.', stats: [{ stat: 'Health on Kill %', val: 30 }] },
      { id: 'fw-ammo', cat: 'pasiva', name: 'Firewall Ammo Acquisition', desc: 'Matar enemigos a menos de 10 m suma 3 a la barra de munición especial.' },
      { id: 'fw-gammo', cat: 'pasiva', name: 'Group Signature Ammo Acquisition', note: 'grupo', desc: 'Matar enemigos a menos de 10 m suma 1 a la barra del grupo.' },
      { id: 'fw-skill', cat: 'habilidad', name: 'Striker Shield', desc: 'Escudo que permite usar el lanzallamas. Mods: Shock Hardened Frame (+8% vida del escudo) y Macromolecular Coverings (+8% regeneración).' },
      { id: 'fw-mod', cat: 'mod', name: 'Tactical Short Grip', desc: 'Empuñadura para escopetas: +15% de daño crítico.' },
      { id: 'fw-gren', cat: 'granada', name: 'Cluster Grenade', desc: 'Suelta minigranadas en un área grande.' },
      { id: 'fw-side', cat: 'pistola', name: 'Firestarter Sawed-Off Shotgun', desc: 'Escopeta recortada que aumenta la inflamabilidad de los objetivos.' },
      { id: 'fw-weap', cat: 'arma', name: 'K8-JetStream Flamethrower', desc: 'Lanzallamas de la especialización.' }
    ]
  };

  const allNodes = (name) => [...UNIVERSAL, ...(TREES[name] || [])];

  /** Árbol completo (como al máximo): todo activo, salvo un nodo de cada par excluyente */
  function fullTree(name) {
    const on = {};
    for (const n of allNodes(name)) if (!(n.excl || []).some((x) => on[x])) on[n.id] = true;
    return on;
  }

  /** Activa o desactiva un nodo respetando los excluyentes */
  function toggle(spec, id, value) {
    const node = allNodes(spec.name).find((n) => n.id === id);
    if (!node) return;
    spec.nodes[id] = value;
    if (value) for (const x of node.excl || []) spec.nodes[x] = false;
  }

  /** Bonos que suma la especialización al build: [{ stat, val, types?, src }] */
  function bonuses(spec) {
    if (!spec) return [];
    const out = [];
    for (const n of allNodes(spec.name)) {
      if (!spec.nodes || !spec.nodes[n.id]) continue;
      for (const s of n.stats || []) out.push(Object.assign({ src: n.name }, s));
    }
    return out;
  }

  App.specs = { CATS, CAT_ES, UNIVERSAL, TREES, NAMES: Object.keys(TREES), allNodes, fullTree, toggle, bonuses };
})();
