/* =========================================================
   Base de Operaciones — catálogo de The Division 2
   Baja y ordena la base de ítems de la comunidad (CSV de mxswat
   en GitHub) para que cualquier módulo la use: App.td2.loadCatalog()
   ========================================================= */
(function () {
  'use strict';

  const REPO = 'mxswat/mx-division-builds';
  const RAW = 'https://raw.githubusercontent.com/' + REPO + '/master/public/csv/';
  const BS = 'https://buildstation.app/api/td2/v2/data/mx/';
  // Cada tabla: nombre en la API de BuildStation (la que usa hoy el constructor de mxswat)
  // y el CSV viejo del repo como respaldo.
  const TABLES = {
    weapons: ['weapon', 'weapons/Weapons.csv'],
    weaponAttrs: ['weaponAttributes', 'weapons/WeaponAttributes.csv'],
    weaponTalents: ['weaponTalents', 'weapons/WeaponTalents.csv'],
    weaponMods: ['weaponMods', 'weapons/WeaponMods.csv'],
    mask: ['mask', 'gear/Mask.csv'],
    chest: ['chest', 'gear/Chest.csv'],
    backpack: ['backpack', 'gear/Backpack.csv'],
    gloves: ['gloves', 'gear/Gloves.csv'],
    holster: ['holster', 'gear/Holster.csv'],
    kneepads: ['kneepads', 'gear/Kneepads.csv'],
    gearAttrs: ['gearAttributes', 'gear/Attributes.csv'],
    gearMods: ['gearMods', 'gear/GearMods.csv'],
    gearTalents: ['gearTalents', 'gear/GearTalents.csv'],
    brands: ['brandsetBonuses', 'gear/BrandSetBonuses.csv'],
    specs: ['specialization', 'general/Specialization.csv']
  };
  // Tablas que suman pero no son imprescindibles: si fallan, el catálogo carga igual
  const EXTRA = {
    brandList: 'brands'     // marca → archivo de logo (BuildStation; no existe en el CSV viejo)
  };
  // Logos de marca: repo de mxswat (licencia CC BY-NC-SA 4.0). Los logos son de Ubisoft.
  const BRAND_ICONS = 'https://raw.githubusercontent.com/' + REPO + '/master/public/icons/brands/';
  const looksLikeCsv = (t) => typeof t === 'string' && !/^\s*</.test(t) && App.csv(t).length > 2;

  /* Claves de columna normalizadas: "Item Name" → "itemname", "reload speed (ms)" → "reloadspeedms" */
  const nk = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
  const normRows = (rows) => rows.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) if (k) o[nk(k)] = v;
    return o;
  });

  const SLOTS = ['Mask', 'Chest', 'Backpack', 'Gloves', 'Holster', 'Kneepads'];
  const SLOT_ES = { Mask: 'Máscara', Chest: 'Chaleco', Backpack: 'Mochila', Gloves: 'Guantes', Holster: 'Funda', Kneepads: 'Rodilleras' };
  const WEAPON_TYPES = ['Assault Rifle', 'SMG', 'LMG', 'Rifle', 'Marksman Rifle', 'Shotgun', 'Pistol'];
  const WEAPON_ES = { 'Assault Rifle': 'Rifle de asalto', SMG: 'Subfusil (SMG)', LMG: 'Ametralladora (LMG)', Rifle: 'Rifle', 'Marksman Rifle': 'Rifle de tirador (MMR)', Shotgun: 'Escopeta', Pistol: 'Pistola' };
  const QUALITY_ES = { Exotic: 'Exótico', Named: 'Named', Gearset: 'Gear Set', 'High End': 'High End', Custom: 'Personalizada' };
  const QUALITY_ORDER = ['Custom', 'Exotic', 'Named', 'Gearset', 'High End'];
  // Ranuras de mods de arma
  const MOD_SLOTS = ['Optic', 'Under Barrel', 'Magazine', 'Muzzle'];
  const MOD_SLOT_ES = { Optic: 'Óptica', 'Under Barrel': 'Bajo cañón', Magazine: 'Cargador', Muzzle: 'Boca' };

  // Máximos de los núcleos de equipo (sin Expertise)
  const CORE_MAX = { 'Weapon Damage': 15, Armor: 170375, 'Skill Tier': 1 };
  const CORE_TYPE = { 'Weapon Damage': 'O', Armor: 'D', 'Skill Tier': 'U' };

  /* Reloj SHD (Keener's Watch) al máximo, nivel 1000. Fuente: The Gear Spreadsheet (pestaña Attribute Info). */
  const WATCH = [
    { group: 'Ofensivo', stats: [['Weapon Damage', 10], ['Headshot Damage', 20], ['Critical Hit Chance', 10], ['Critical Hit Damage', 20]] },
    { group: 'Defensivo', stats: [['Total Armor', 10], ['Health', 10], ['Hazard Protection', 10], ['Explosive Resistance', 10]] },
    { group: 'Habilidades', stats: [['Skill Damage', 10], ['Repair Skills', 10], ['Skill Haste', 10], ['Skill Duration', 20]] },
    { group: 'Manejo', stats: [['Reload Speed %', 10], ['Accuracy', 10], ['Ammo Capacity', 20], ['Stability', 10]] }
  ];
  /* Especialización: el árbol universal (presente en todas) da +15% de daño a cada tipo de arma.
     Algunos bonos de especialización solo valen para ciertas armas (The Gear Spreadsheet). */
  const SPEC_UNIVERSAL = 15;
  const SPEC_ONLY = { 'Sharpshooter|Headshot Damage': ['Rifle', 'Marksman Rifle'] };
  const FLAT = new Set(['Armor', 'Health', 'Armor Regeneration', 'Armor on Kill', 'Skill Tier']);

  /* --- Expertise y Prototype ---
     Expertise: grado 0–30; +1% por grado al daño del arma (se suma al daño de arma) o a la armadura de la pieza.
     Prototype: el máximo normal pasa a ser el mínimo y el nuevo máximo es ~1,5× (The Gear Spreadsheet).
     Skill Tier no cambia; los exóticos no pueden ser Prototype; los mods no cambian. */
  const EXPERTISE_MAX = 30;
  function protoMax(stat, max) {
    if (stat === 'Skill Tier') return max;
    // excepciones de la planilla: los que tienen máximo 12% en estos stats llegan a 17%, no a 18%
    if (max === 12 && /Skill Haste|Damage to TOC|Target Out of Cover/i.test(stat)) return 17;
    if (max === 111 && stat === 'Headshot Damage') return 166;   // núcleo 2 de los rifles de tirador
    return max > 100 ? Math.round(max * 1.5) : Math.round(max * 1.5 * 10) / 10;
  }

  /* Augments de Prototype: valor en nivel 1 y nivel 10 (crece parejo entre medio).
     Fuente: SHD Intel (shd.gg/prototype), valores vigentes desde Y8S1.3. */
  const AUGMENTS = [
    { id: 'Amalgam', l1: 1.6, l10: 4.3, text: 'cada impacto tiene {v}% de probabilidad de aplicar un efecto de estado al azar (enfriamiento: 5 s)' },
    { id: 'Anomaly', l1: 4, l10: 8.5, text: 'te curás {v}% del daño que hacen tus habilidades' },
    { id: 'Atomize', l1: 12.5, l10: 21.5, text: '+{v}% radio y daño de granadas' },
    { id: 'Echo', l1: 1.2, l10: 3, text: 'cada bala tiene {v}% de probabilidad de hacer su daño dos veces' },
    { id: 'Entropy', l1: 5, l10: 14, text: 'la salud sube {v}% de tu armadura total base' },
    { id: 'Paradox', l1: 1.5, l10: 6, text: 'cada bala tiene {v}% de probabilidad de devolver 2 balas al cargador' },
    { id: 'Quantum', l1: 1, l10: 4.6, text: '{v}% de probabilidad de volverte inmune al daño por 2 s' },
    { id: 'Synesthesia', l1: 5, l10: 14, text: 'cada impacto tiene {v}% de probabilidad de bajar 0,2 s el enfriamiento de tus habilidades' },
    { id: 'Trapper', l1: 5, l10: 14, text: '+{v}% duración de los efectos de estado que aplicás' }
  ];
  function augmentValue(id, level) {
    const a = AUGMENTS.find((x) => x.id === id);
    if (!a) return 0;
    const l = Math.max(1, Math.min(10, Number(level) || 1));
    return Math.round((a.l1 + (a.l10 - a.l1) * (l - 1) / 9) * 100) / 100;
  }
  function augmentText(id, level) {
    const a = AUGMENTS.find((x) => x.id === id);
    return a ? a.text.replace('{v}', augmentValue(id, level).toLocaleString('es-AR')) : '';
  }

  const isChoice = (v) => typeof v === 'string' && v.length === 1;   // A / O / D / U = elegir

  function fmt(stat, val) {
    if (val === null || val === undefined || isNaN(val)) return '—';
    if (FLAT.has(stat)) return Math.round(val).toLocaleString('es-AR');
    return (Math.round(val * 10) / 10).toLocaleString('es-AR') + '%';
  }

  let pending = null;

  async function loadCatalog(force) {
    if (pending && !force) return pending;
    pending = (async () => {
      const meta = await App.site.robotMeta(force);
      const results = await Promise.all(Object.entries(TABLES).map(async ([k, [bsName, csvPath]]) => {
        const res = await App.data.load('td2-tabla-' + k, [
          ...App.site.robotSources('buildstation/' + bsName + '.csv', looksLikeCsv),
          { label: 'BuildStation', url: BS + bsName, validate: looksLikeCsv, timeout: 10000 },
          { label: 'GitHub (CSV viejo)', url: RAW + csvPath, validate: looksLikeCsv }
        ], { format: 'text', ttlHours: 24, force });
        return [k, normRows(App.csv(res.data)), res];
      }));
      const raw = Object.fromEntries(results.map(([k, rows]) => [k, rows]));
      for (const [k, bsName] of Object.entries(EXTRA)) {
        try {
          const res = await App.data.load('td2-tabla-' + k, [
            ...App.site.robotSources('buildstation/' + bsName + '.csv', looksLikeCsv),
            { label: 'BuildStation', url: BS + bsName, validate: looksLikeCsv, timeout: 10000 }
          ], { format: 'text', ttlHours: 24, force });
          raw[k] = normRows(App.csv(res.data));
        } catch (e) { raw[k] = []; }
      }
      const offline = results.some(([, , res]) => res.offline);
      const robot = results.filter(([, , res]) => App.site.isRobot(res.source)).length;
      const direct = results.filter(([, , res]) => res.source === 'BuildStation').length;
      const fromBS = robot + direct;
      const sources = { robot, direct, buildstation: fromBS, total: results.length };
      // fecha del último cambio de las tablas según el robot
      let robotChanged = null;
      if (meta && meta.files) {
        for (const [, [bsName]] of Object.entries(TABLES)) {
          const f = meta.files['buildstation/' + bsName + '.csv'];
          if (f && f.changedAt && (!robotChanged || f.changedAt > robotChanged)) robotChanged = f.changedAt;
        }
      }

      let updatedAt = null;
      try {
        if (fromBS === results.length) throw new Error('no hace falta');
        const d = await App.data.load('td2-csv-date', [{
          label: 'GitHub API',
          url: 'https://api.github.com/repos/' + REPO + '/commits?per_page=1&path=public/csv',
          validate: Array.isArray
        }], { ttlHours: 24, force });
        updatedAt = d.data[0] && d.data[0].commit.committer.date;
      } catch (e) { /* sin fecha */ }

      // Huella de los datos: permite saber si una actualización trajo algo nuevo
      let h = 0;
      for (const [, , res] of results) {
        const t = String(res.data);
        for (let i = 0; i < t.length; i += 7) h = (h * 31 + t.charCodeAt(i)) | 0;
        h = (h * 31 + t.length) | 0;
      }
      return build(raw, {
        updatedAt: robot ? robotChanged : fromBS ? null : updatedAt,
        robotRun: meta && meta.lastRun, checks: meta && meta.checks, offline, sources, signature: h
      });
    })();
    pending.catch(() => { pending = null; });
    return pending;
  }

  const num = (v) => Number(String(v || '').replace(/[^0-9.\-]/g, '')) || 0;

  function build(raw, info) {
    /* --- Equipo --- */
    const gearItems = [];
    for (const slot of SLOTS) {
      for (const r of raw[slot.toLowerCase()] || []) {
        const name = r.itemname || r.name;
        if (!name) continue;
        gearItems.push({
          key: slot + '|' + name + '|' + r.quality,
          slot, name, quality: r.quality, brand: r.brand,
          // varios núcleos (ej: Memento = Weapon Damage + Armor + Skill Tier); 'A' = elegir
          cores: [r.core, r.core2, r.core3].filter(Boolean).map((c) => CORE_MAX[c] !== undefined ? c : 'A'),
          attrs: [r.attribute1, r.attribute2, r.attribute3].filter(Boolean),
          mods: [r.mod, r.mod2].filter(Boolean),
          talent: r.talent || ''
        });
      }
      gearItems.push({
        key: slot + '|__custom__', slot, name: 'Pieza personalizada', quality: 'Custom', brand: '', custom: true,
        cores: ['A'], attrs: ['A', 'A'], mods: ['Mask', 'Chest', 'Backpack'].includes(slot) ? ['A'] : [],
        talent: slot === 'Chest' || slot === 'Backpack' ? 'A' : ''
      });
    }

    const gearAttrs = raw.gearAttrs.filter((r) => r.stat);
    const attrType = {};
    for (const r of [...gearAttrs, ...raw.gearMods]) if (r.stat && !attrType[r.stat]) attrType[r.stat] = r.type;
    Object.assign(attrType, CORE_TYPE);

    const qLetter = (quality) => ({ Named: 'N', Exotic: 'E' })[quality] || 'A';
    function gearAttrMax(stat, quality) {
      const q = qLetter(quality);
      const row = gearAttrs.find((r) => r.stat === stat && r.quality === q) || gearAttrs.find((r) => r.stat === stat && r.quality === 'A') || gearAttrs.find((r) => r.stat === stat);
      if (row) return Number(row.max) || 10;
      if (CORE_MAX[stat] !== undefined) return CORE_MAX[stat];
      return 10;
    }
    const uniqStats = (rows) => [...new Map(rows.map((r) => [r.stat, r])).values()];
    function gearAttrOptions(letter) {
      const base = uniqStats(gearAttrs.filter((r) => r.quality === 'A'));
      return (letter === 'A' ? base : base.filter((r) => r.type === letter)).map((r) => r.stat);
    }
    function gearModOptions(letter) {
      const base = uniqStats(raw.gearMods.filter((r) => r.stat));
      const list = letter === 'A' || !letter ? base : base.filter((r) => r.type === letter);
      return (list.length ? list : base).map((r) => r.stat);
    }
    function gearModMax(stat) {
      const row = raw.gearMods.find((r) => r.stat === stat);
      return row ? Number(row.max) || 10 : 10;
    }
    function gearTalentOptions(slot) {
      return raw.gearTalents.filter((r) => r.slot === slot && r.quality === 'A').map((r) => r.talent).sort();
    }

    /* --- Marcas y sets: bonos por cantidad de piezas ---
       "Marca0" = bono de 1 pieza, "Marca1" = 2 piezas… Los sets arrancan en 1 (2 piezas)
       y el último suele ser el talento del set (stat = "Talent"). */
    const brands = {};
    for (const r of raw.brands) {
      const m = (r.brand || '').match(/^(.*?)(\d+)$/);
      if (!m) continue;
      const bonuses = [];
      if (r.stat && r.stat !== 'Talent') bonuses.push({ stat: r.stat, val: num(r.val) });
      if (r.stat1) bonuses.push({ stat: r.stat1, val: num(r.val1) });
      const talent = (r.talent || '').trim();
      if (!bonuses.length && !talent) continue;
      (brands[m[1]] = brands[m[1]] || []).push({ pieces: Number(m[2]) + 1, bonuses, talent });
    }
    for (const list of Object.values(brands)) list.sort((a, b) => a.pieces - b.pieces);

    /* --- Mods de arma: lista normalizada (antes que las armas, que la usan) --- */
    const splitTypes = (t) => String(t || '').split('/').map((x) => x.trim()).filter(Boolean);
    const weaponMods = (raw.weaponMods || []).filter((r) => r.slot && r.name).map((r) => {
      const effects = [];
      const posStat = (r.pos || '').trim(), negStat = (r.neg || '').trim();
      if (posStat) effects.push({ stat: posStat, val: num(r.valpos) });
      if (negStat) effects.push({ stat: negStat, val: -Math.abs(num(r.valneg)) });
      const spec = (r.spec || '').trim();
      return { slot: r.slot.trim(), type: (r.type || '').trim(), name: r.name.trim(), effects, spec: spec === 'A' || spec === '-' ? '' : spec, generic: spec !== '' && spec !== '-' };
    });
    // algunos nombres vienen con variantes o errores de tipeo en la fuente
    const MOD_STAT_FIX = { 'Rafe of Fire': 'Rate of Fire', 'Weapon Stability': 'Stability', 'Reload Speed %': 'Reload Speed' };
    for (const m of weaponMods) for (const e of m.effects) e.stat = MOD_STAT_FIX[e.stat] || e.stat;
    // tipos "genéricos" (los usa cualquier arma compatible); los demás son exclusivos de un exótico
    const genericTypes = new Set(weaponMods.filter((m) => m.generic).map((m) => m.slot + '|' + m.type));

    /* --- Armas --- */
    const weapons = raw.weapons.filter((r) => r.name && r.weapontype).map((r) => ({
      key: r.weapontype + '|' + r.variant + '|' + r.name,
      type: r.weapontype, variant: r.variant || '', name: r.name, quality: r.quality,
      base: {
        dmg: num(r.basedamage), rpm: num(r.rpm), mag: num(r.magsize),
        reload: num(r.reloadspeedms), range: num(r.optimalrange), hsd: num(r.hsd)
      },
      core1: r.core1, core1Max: num(r.core1max) || 15,
      core2: r.core2, core2Max: num(r.core2max),
      attr: r.attribute1 || 'A',
      talent: r.talent || 'A',
      // tipos de mod que acepta cada ranura (ej: "Neutral / Short / Long"); vacío = sin ranura
      modSlots: {
        Optic: splitTypes(r.optics), 'Under Barrel': splitTypes(r.underbarrel),
        Magazine: splitTypes(r.magazine), Muzzle: splitTypes(r.muzzle)
      }
    }));
    for (const type of WEAPON_TYPES) {
      const sample = weapons.find((w) => w.type === type && w.quality === 'High End') || weapons.find((w) => w.type === type);
      // el arma personalizada acepta cualquier tipo de mod que use su clase de arma (sin los exclusivos de exóticos)
      const modSlots = {};
      for (const slot of MOD_SLOTS) {
        modSlots[slot] = [...new Set(weapons.filter((w) => w.type === type).flatMap((w) => w.modSlots[slot]))].filter((t) => genericTypes.has(slot + '|' + t));
      }
      weapons.push({
        key: type + '|__custom__', type, variant: '', name: 'Arma personalizada', quality: 'Custom', custom: true, modSlots,
        base: Object.assign({}, sample ? sample.base : { dmg: 0, rpm: 0, mag: 0, reload: 0, range: 0, hsd: 0 }),
        core1: sample ? sample.core1 : type + ' Damage', core1Max: sample ? sample.core1Max : 15,
        core2: sample ? sample.core2 : '', core2Max: sample ? sample.core2Max : 0,
        attr: 'A', talent: 'A'
      });
    }

    /* --- Mods de arma --- */
    function weaponModByName(slot, name) {
      return weaponMods.find((m) => m.slot === slot && m.name === name) || null;
    }
    function weaponModOptions(w, slot) {
      const types = (w && w.modSlots && w.modSlots[slot]) || [];
      return weaponMods.filter((m) => m.slot === slot && types.includes(m.type));
    }
    /** Ranura fija: el arma solo acepta sus mods propios (exóticos) → vienen puestos y no se cambian */
    function isFixedModSlot(w, slot) {
      const types = (w && w.modSlots && w.modSlots[slot]) || [];
      return types.length > 0 && types.every((t) => !genericTypes.has(slot + '|' + t));
    }

    const weaponAttrs = raw.weaponAttrs.filter((r) => r.stat);
    function weaponAttrOptions(type) {
      return [...new Set(weaponAttrs.filter((r) => r.quality === 'A' && (!r.weapontype || r.weapontype === type)).map((r) => r.stat))];
    }
    function weaponAttrMax(stat) {
      const row = weaponAttrs.find((r) => r.stat === stat);
      return row ? Number(row.max) || 10 : 10;
    }
    function weaponCore2Options(type) {
      return [...new Set(weapons.filter((w) => w.type === type && w.core2).map((w) => w.core2))];
    }
    function weaponCore2Max(type, stat) {
      const w = weapons.find((x) => x.type === type && x.core2 === stat);
      return w ? w.core2Max : 10;
    }
    function weaponTalentOptions(type) {
      return raw.weaponTalents.filter((r) => r.quality === 'A' && /x/i.test(r[nk(type)] || '')).map((r) => r.name).sort();
    }

    /* --- Descripción de cualquier talento por nombre --- */
    const talentIndex = new Map();
    for (const r of raw.gearTalents) if (r.talent) talentIndex.set(r.talent.toLowerCase(), r.desc || r.description || '');
    for (const r of raw.weaponTalents) if (r.name) talentIndex.set(r.name.toLowerCase(), r.desc || r.description || '');
    function talentDesc(name) {
      if (!name) return '';
      const n = name.toLowerCase().trim();
      return talentIndex.get(n) || talentIndex.get(n.replace(/^perfect(ly)?\s+/, '')) || '';
    }
    const allGearTalents = [...new Set(raw.gearTalents.map((r) => r.talent).filter(Boolean))].sort();
    const allWeaponTalents = [...new Set(raw.weaponTalents.map((r) => r.name).filter(Boolean))].sort();

    /* --- Logos de marca --- */
    // Archivos que no están en el repo de mxswat (marcas nuevas): se muestran las iniciales
    const iconFile = new Map();
    for (const r of raw.brandList || []) if (r.brand && r.icon) iconFile.set(r.brand.trim(), r.icon.trim());
    const MISSING = new Set(['apex_protocol.png', 'core-strength.png', 'edelweiss_gpz.png', 'ember_engine.png', 'field_general.png', 'ortiz_reficere.png', 'royal-works.png']);
    function brandIcon(brand, quality) {
      const key = quality === 'Exotic' ? 'Exotic' : brand;
      const f = iconFile.get(key) || (key === 'Exotic' ? 'exotic.png' : null);
      return f && !MISSING.has(f) ? BRAND_ICONS + f : null;
    }

    /* --- Especializaciones: bonos fijos de cada una --- */
    const specs = {};
    for (const r of raw.specs || []) {
      const name = (r.name || '').trim();
      if (!name || !r.stat) continue;
      (specs[name] = specs[name] || []).push({ stat: r.stat.trim(), val: num(r.val) });
    }

    return {
      info, gearItems, weapons, brands, attrType,
      gearAttrMax, gearAttrOptions, gearModOptions, gearModMax, gearTalentOptions,
      weaponAttrOptions, weaponAttrMax, weaponCore2Options, weaponCore2Max, weaponTalentOptions,
      weaponMods, weaponModOptions, weaponModByName, isFixedModSlot,
      talentDesc, allGearTalents, allWeaponTalents, brandIcon, specs,
      // grupo de daño de cada talento según su redacción (ver core/danio.js)
      talentTags: (name) => App.danio ? App.danio.talentTags(talentDesc(name)) : []
    };
  }

  App.td2 = {
    loadCatalog, WATCH, SPEC_UNIVERSAL, SPEC_ONLY, SLOTS, SLOT_ES, WEAPON_TYPES, WEAPON_ES, QUALITY_ES, QUALITY_ORDER, MOD_SLOTS, MOD_SLOT_ES, CORE_MAX, CORE_TYPE, FLAT, isChoice, fmt,
    EXPERTISE_MAX, protoMax, AUGMENTS, augmentValue, augmentText
  };
})();
