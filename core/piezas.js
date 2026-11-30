/* =========================================================
   Base de Operaciones — Modelo de piezas y armas (sin pantalla)
   Lo comparten el Comparador y Builds: valores por defecto, Prototype,
   totales, base efectiva del arma, bonos de daño y tirada a mejorar.
   Uso: const m = App.piezas.create(catalogo);
   ========================================================= */
(() => {
  // Piezas guardadas antes de la 0.5.0 tenían un solo núcleo y un solo mod (no necesita catálogo)
  function upgradeGear(b) {
    if (!b || b.cores) return b;
    b.cores = b.core && b.core.stat !== undefined ? [Object.assign({ choice: !b.core.stat }, b.core)] : [];
    b.mods = b.mod ? [b.mod] : [];
    delete b.core; delete b.mod;
    return b;
  }

  function create(cat) {
    const td2 = App.td2;
    const D = App.danio;

    const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    const typeOf = (stat) => (cat && cat.attrType[stat]) || (/(Damage|Critical|Headshot|Rate of Fire|Handling|Accuracy|Stability)/.test(stat) ? 'O' : 'U');

    /* ---------- Expertise y Prototype ---------- */
    const canProto = (item) => !!item && item.quality !== 'Exotic';
    const isProto = (b, item) => !!(b && b.proto && canProto(item));
    /** Rango de un stat: normal 0–máx; Prototype máx normal–máx Prototype (Skill Tier no cambia) */
    function range(stat, baseMax, b, item) {
      if (!isProto(b, item) || !stat || stat === 'Skill Tier') return { min: 0, max: baseMax };
      return { min: baseMax, max: td2.protoMax(stat, baseMax), proto: true };
    }
    /** Al activar o quitar Prototype, los valores se acomodan al nuevo rango */
    function clampAll(b, item, kind) {
      const fit = (x, baseMax) => {
        if (!x || !x.stat) return;
        const r = range(x.stat, baseMax, b, item);
        x.val = Math.max(r.min, Math.min(r.max, x.val || 0));
      };
      if (kind === 'gear') {
        for (const c of b.cores) fit(c, td2.CORE_MAX[c.stat] || 1);
        for (const a of b.attrs) fit(a, a.stat ? cat.gearAttrMax(a.stat, item.quality) : 1);
      } else {
        fit(b.core1, item.core1Max);
        fit(b.core2, item.custom ? cat.weaponCore2Max(item.type, b.core2.stat) : item.core2Max);
        fit(b.attr, b.attr.stat ? cat.weaponAttrMax(b.attr.stat) : 1);
      }
    }

    /* ---------- Equipo ---------- */
    const gearIndex = new Map(cat.gearItems.map((i) => [i.key, i]));   // búsqueda rápida (el Asesor la usa miles de veces)
    const gearItem = (key) => gearIndex.get(key);

    function defaultGear(item) {
      if (!item) return null;
      return {
        key: item.key,
        name: item.custom ? 'Mi ' + td2.SLOT_ES[item.slot].toLowerCase() : item.name,
        cores: item.cores.map((c) => td2.isChoice(c) ? { stat: '', val: 0, choice: true } : { stat: c, val: td2.CORE_MAX[c] }),
        attrs: item.attrs.map((a) => td2.isChoice(a) ? { stat: '', val: 0, choice: a } : { stat: a, val: cat.gearAttrMax(a, item.quality) }),
        mods: item.mods.map((m) => ({ stat: '', val: 0, choice: m })),
        talent: item.talent && item.talent !== 'A' ? item.talent : ''
      };
    }

    function gearTotals(b) {
      const out = new Map();
      if (!b) return { totals: out, quality: null };
      const item = gearItem(b.key);
      const entries = [];
      // la calidad de tiradas se mide contra el máximo vigente (el de Prototype si la pieza lo es)
      for (const c of b.cores) if (c.stat) entries.push([c.stat, c.val, range(c.stat, td2.CORE_MAX[c.stat] || 1, b, item).max]);
      for (const a of b.attrs) if (a.stat) entries.push([a.stat, a.val, range(a.stat, cat.gearAttrMax(a.stat, item ? item.quality : 'High End'), b, item).max]);
      for (const m of b.mods) if (m.stat) entries.push([m.stat, m.val, cat.gearModMax(m.stat), true]);
      for (const [s, v] of entries) out.set(s, (out.get(s) || 0) + v);
      const rolls = entries.filter(([s, , m]) => !(td2.FLAT.has(s) && m <= 1));
      const quality = rolls.length ? Math.round(rolls.reduce((acc, [, v, m]) => acc + v / m, 0) / rolls.length * 100) : null;
      return { totals: out, quality };
    }

    /* ---------- Armas ---------- */
    const weaponIndex = new Map(cat.weapons.map((w) => [w.key, w]));
    const weaponItem = (key) => weaponIndex.get(key);

    function defaultWeapon(w) {
      if (!w) return null;
      return {
        key: w.key,
        name: w.custom ? 'Mi ' + lowerFirst(td2.WEAPON_ES[w.type] || w.type) : w.name,
        base: Object.assign({}, w.base),
        core1: { stat: w.core1, val: w.core1Max },
        core2: { stat: w.core2, val: w.core2Max },
        attr: td2.isChoice(w.attr) ? { stat: '', val: 0, choice: true } : { stat: w.attr, val: cat.weaponAttrMax(w.attr) },
        talent: w.talent === 'A' ? '' : w.talent,
        mods: defaultWeaponMods(w)
      };
    }

    /** Mods iniciales: en las ranuras fijas (exóticos) va su mod propio; el resto, vacío */
    function defaultWeaponMods(w) {
      const mods = {};
      for (const slot of td2.MOD_SLOTS) {
        const opts = cat.weaponModOptions(w, slot);
        mods[slot] = cat.isFixedModSlot(w, slot) && opts[0] ? opts[0].name : '';
      }
      return mods;
    }

    /** Armas guardadas antes de la 0.7.0 no tenían mods */
    function upgradeWeapon(b) {
      if (!b || b.mods) return b;
      const w = weaponItem(b.key);
      b.mods = w ? defaultWeaponMods(w) : {};
      return b;
    }

    const MOD_BASE = { 'Extra Rounds': 'mag', 'Rate of Fire': 'rpm', 'Reload Speed': 'reload', 'Optimal Range': 'range' };
    const MOD_NOTE = new Set(['Infinite Mag', 'Technician Laser Pointer']);
    const modLabel = (e) => e.stat === 'Extra Rounds' ? (e.val > 0 ? '+' : '−') + Math.abs(e.val) + ' balas'
      : MOD_NOTE.has(e.stat) ? ({ 'Infinite Mag': 'Cargador infinito', 'Technician Laser Pointer': 'Puntero láser de Technician' })[e.stat]
      : (e.val > 0 ? '+' : '−') + (Math.round(Math.abs(e.val) * 10) / 10).toLocaleString('es-AR') + '% ' + e.stat;
    const modText = (m) => m.effects.length ? m.effects.map(modLabel).join(' · ') : 'Sin bonificación';

    /**
     * Aplica los mods al arma: lo que toca la base (balas extra, cadencia, recarga, alcance) cambia la base;
     * el resto se suma como stat. Devuelve la base efectiva, los stats de mods y las notas especiales.
     */
    // atributos y núcleos que también cambian la base (cadencia, recarga, cargador, alcance)
    const ATTR_BASE = { 'Rate of Fire %': 'rpm', 'Reload Speed %': 'reload', 'Reload Speed': 'reload', 'Optimal Range': 'range', 'Magazine Size %': 'magPct', 'Mag Size %': 'magPct' };
    /** extra: % que suma el resto del build a cadencia, recarga, cargador y alcance (se suman con los del arma) */
    function weaponEffective(b, extra) {
      const base = Object.assign({}, b.base);
      const x = extra || {};
      const pct = { rpm: x.rpm || 0, reload: x.reload || 0, range: x.range || 0, magPct: x.magPct || 0 };
      let extraRounds = 0;
      const stats = new Map();
      const notes = [];
      const w = weaponItem(b.key);
      for (const x of [b.core1, b.core2, b.attr]) if (x && ATTR_BASE[x.stat]) pct[ATTR_BASE[x.stat]] += x.val || 0;
      for (const slot of td2.MOD_SLOTS) {
        const name = b.mods && b.mods[slot];
        if (!name) continue;
        const m = cat.weaponModByName(slot, name);
        if (!m) continue;
        for (const e of m.effects) {
          const target = MOD_BASE[e.stat];
          if (target === 'mag') extraRounds += e.val;
          else if (target) pct[target] += e.val;
          else if (MOD_NOTE.has(e.stat)) notes.push(modLabel(e));
          else if (e.val) stats.set(e.stat, (stats.get(e.stat) || 0) + e.val);
        }
      }
      // cargador: el % se aplica al cargador base y después se suman las balas extra de los mods
      base.mag = Math.max(1, Math.round(base.mag * (1 + pct.magPct / 100)) + extraRounds);
      base.rpm = base.rpm * (1 + pct.rpm / 100);
      base.range = base.range * (1 + pct.range / 100);
      // velocidad de recarga +X% = el tiempo se divide por (1 + X/100)
      base.reload = pct.reload ? base.reload / (1 + pct.reload / 100) : base.reload;
      // Daño headshot del arma = base + todos los bonos de Headshot Damage (núcleo, atributo, mods),
      // como en la pantalla de stats del juego. Si el catálogo no trae la base, queda como stat aparte.
      const hsMerged = b.base.hsd > 0;
      if (hsMerged) {
        let bonus = stats.get('Headshot Damage') || 0;
        for (const x of [b.core1, b.core2, b.attr]) if (x && x.stat === 'Headshot Damage') bonus += x.val || 0;
        base.hsd += bonus;
        stats.delete('Headshot Damage');
      }
      return { base, stats, notes, w, hsMerged };
    }

    function weaponTotals(b, extra) {
      const out = new Map();
      if (!b) return { totals: out, quality: null };
      const w = weaponItem(b.key);
      const entries = [
        [b.core1.stat, b.core1.val, range(b.core1.stat, w ? w.core1Max : 15, b, w).max],
        [b.core2.stat, b.core2.val, range(b.core2.stat, w && !w.custom ? w.core2Max : cat.weaponCore2Max(w ? w.type : '', b.core2.stat), b, w).max],
        [b.attr.stat, b.attr.val, b.attr.stat ? range(b.attr.stat, cat.weaponAttrMax(b.attr.stat), b, w).max : 1]
      ].filter(([s, , m]) => s && m);
      const eff = weaponEffective(b, extra);
      for (const [s, v] of entries) {
        if (eff.hsMerged && s === 'Headshot Damage') continue;   // ya está en el daño headshot del arma
        if (ATTR_BASE[s]) continue;                              // ya está en cadencia, recarga, cargador o alcance
        out.set(s, (out.get(s) || 0) + v);
      }
      // la calidad de tiradas mide núcleos y atributo; los mods tienen valor fijo y no cuentan
      const quality = entries.length ? Math.round(entries.reduce((acc, [, v, m]) => acc + v / m, 0) / entries.length * 100) : null;
      for (const [s, v] of eff.stats) out.set(s, (out.get(s) || 0) + v);
      return { totals: out, quality, base: eff.base, notes: eff.notes };
    }

    /* ---------- Daño: lo que aporta el arma + el contexto (lo que suma el resto del build) ---------- */
    /** Bonos de daño de esta arma: núcleos, atributo, mods, Expertise y su headshot innato */
    function weaponBonuses(b) {
      const out = D.empty();
      for (const x of [b.core1, b.core2, b.attr]) if (x && x.stat) D.add(out, x.stat, x.val);
      for (const slot of td2.MOD_SLOTS) {
        const m = b.mods && b.mods[slot] ? cat.weaponModByName(slot, b.mods[slot]) : null;
        if (m) for (const e of m.effects) D.add(out, e.stat, e.val);
      }
      out.wd += b.expertise || 0;           // Expertise se suma al daño de arma
      out.hsd += b.base.hsd || 0;           // headshot innato del tipo de arma
      return out;
    }

    /** ctx: { bonuses, situation } — lo que suma el resto del build y contra qué le pegás */
    function damageOf(b, T, ctx) {
      if (!b || !T || !T.base || !T.base.dmg) return null;
      const c = ctx || {};
      const r = D.bullet(T.base.dmg, D.merge(weaponBonuses(b), c.bonuses), c.situation || {});
      const infinite = (T.notes || []).some((n) => /infinito/i.test(n));
      return Object.assign(r, D.magazine(r.avg, T.base.rpm, T.base.mag, T.base.reload, infinite));
    }

    /** La tirada más baja de la pieza (núcleos y atributos; los mods se cambian, no se recalibran) */
    function weakestRoll(b, isGear, ctx) {
      if (!b) return null;
      const item = isGear ? gearItem(b.key) : weaponItem(b.key);
      if (!item) return null;
      const list = [];
      const push = (key, x, baseMax, golden) => {
        if (!x || !x.stat || !baseMax) return;
        if (td2.FLAT.has(x.stat) && baseMax <= 1) return;           // Skill Tier: no tiene tirada
        const r = range(x.stat, baseMax, b, item);
        list.push({ key, stat: x.stat, val: x.val || 0, max: r.max, pct: (x.val || 0) / r.max, golden });
      };
      if (isGear) {
        b.cores.forEach((c, i) => push('core' + i, c, td2.CORE_MAX[c.stat]));
        b.attrs.forEach((a, i) => push('attr' + i, a, a.stat ? cat.gearAttrMax(a.stat, item.quality) : 0, item.quality === 'Named' && !a.choice));
      } else {
        push('core1', b.core1, item.core1Max);
        push('core2', b.core2, item.custom ? cat.weaponCore2Max(item.type, b.core2.stat) : item.core2Max);
        push('attr', b.attr, b.attr.stat ? cat.weaponAttrMax(b.attr.stat) : 0, item.quality === 'Named' && !b.attr.choice);
      }
      if (!list.length) return null;
      const low = list.reduce((m, x) => x.pct < m.pct ? x : m);
      if (low.pct >= 0.95) return { ok: true };
      low.action = item.quality === 'Exotic' ? 'exotic' : isProto(b, item) ? 'proto' : low.golden ? 'golden' : 'recal';
      if (!isGear) low.gain = maxGain(b, low.key, low.max, ctx);
      return low;
    }

    /** Cuánto mejora el daño del arma si esa tirada llega al máximo (con "Tu build") */
    function maxGain(b, key, max, ctx) {
      const extra = ctx && ctx.base;
      const now = damageOf(b, weaponTotals(b, extra), ctx);
      const copy = JSON.parse(JSON.stringify(b));
      copy[key].val = max;
      const best = damageOf(copy, weaponTotals(copy, extra), ctx);
      if (!now || !best || !now.sustained) return null;
      const avg = (best.avg / now.avg - 1) * 100, sustained = (best.sustained / now.sustained - 1) * 100;
      return sustained >= 0.05 || avg >= 0.05 ? { avg, sustained } : null;
    }

    /* ---------- Build completo: lo que suman las 6 piezas ---------- */
    /** Cuántas piezas hay de cada marca o set, y qué bonos están activos */
    function brandCounts(gearMap) {
      const count = new Map();
      for (const p of Object.values(gearMap || {})) {
        const item = p ? gearItem(p.key) : null;
        if (item && item.brand && item.brand !== 'Exotic' && !item.custom) count.set(item.brand, (count.get(item.brand) || 0) + 1);
      }
      return [...count.entries()].map(([brand, n]) => {
        const tiers = (cat.brands[brand] || []).map((t) => Object.assign({ on: n >= t.pieces }, t));
        return { brand, n, tiers, isSet: Object.values(gearMap).some((p) => p && gearItem(p.key) && gearItem(p.key).brand === brand && gearItem(p.key).quality === 'Gearset') };
      }).sort((x, y) => y.n - x.n || x.brand.localeCompare(y.brand));
    }

    /** Suma de stats del build: núcleos, atributos y mods de las piezas + bonos de marca y set activos */
    function buildStats(gearMap) {
      const stats = new Map();
      const addStat = (s, v) => stats.set(s, (stats.get(s) || 0) + (Number(v) || 0));
      for (const p of Object.values(gearMap || {})) if (p) for (const [s, v] of gearTotals(p).totals) addStat(s, v);
      for (const b of brandCounts(gearMap)) for (const t of b.tiers) if (t.on) for (const x of t.bonuses) addStat(x.stat, x.val);
      return stats;
    }

    // stats del equipo que cambian la base del arma
    const GEAR_BASE = { 'Rate of Fire %': 'rpm', 'Rate of Fire': 'rpm', 'Reload Speed %': 'reload', 'Reload Speed': 'reload', 'Magazine Size %': 'magPct' };
    const TYPE_DAMAGE = /^(Assault Rifle|SMG|LMG|Rifle|Marksman Rifle|Shotgun|Pistol) Damage$/;

    /**
     * Contexto de daño de un arma dentro de un build: lo que le suma el resto del equipo.
     * opts: { target, outOfCover, twd, amp } (situación y talentos activos que cargás a mano)
     *       extras: [{ stat, val, types? }] bonos fuera del equipo (reloj SHD, especialización);
     *       con types, el bono solo vale para esos tipos de arma
     * Devuelve { bonuses, situation, base } para damageOf / weaponTotals.
     */
    function buildContext(gearMap, weaponB, opts) {
      const o = opts || {};
      const w = weaponB ? weaponItem(weaponB.key) : null;
      const bonuses = D.empty();
      const base = { rpm: 0, reload: 0, magPct: 0 };
      const all = [...buildStats(gearMap)];
      for (const x of o.extras || []) if (!x.types || (w && x.types.includes(w.type))) all.push([x.stat, x.val]);
      for (const [s, v] of all) {
        if (GEAR_BASE[s]) { base[GEAR_BASE[s]] += v; continue; }
        // el daño de un tipo de arma solo cuenta si es el tipo de esta arma
        if (TYPE_DAMAGE.test(s) && (!w || s !== w.type + ' Damage')) continue;
        D.add(bonuses, s, v);
      }
      bonuses.twd += Number(o.twd) || 0;
      bonuses.amp.push(...D.parseAmp(o.amp));
      return { bonuses, base, situation: { target: o.target || 'armor', outOfCover: !!o.outOfCover } };
    }

    /** Daño completo de un arma en un build (por bala, cargador, DPS) */
    function buildDamage(gearMap, weaponB, opts) {
      if (!weaponB) return null;
      const ctx = buildContext(gearMap, weaponB, opts);
      const T = weaponTotals(weaponB, ctx.base);
      const d = damageOf(weaponB, T, ctx);
      return d ? Object.assign(d, { base: T.base, ctx }) : null;
    }

    const WEAK_ACTION = {
      recal: 'Recalibrala si tu biblioteca tiene una mejor, u optimizala hasta el 100%.',
      golden: 'Es la parte dorada de la pieza nombrada: no se recalibra, solo se optimiza.',
      exotic: 'Los exóticos no se recalibran: lo que queda es optimizarla.',
      proto: 'Es Prototype: una tirada normal de la biblioteca queda por debajo de su mínimo, así que conviene optimizar.'
    };

    return {
      cat, lowerFirst, typeOf, canProto, isProto, range, clampAll,
      gearItem, defaultGear, gearTotals, upgradeGear,
      weaponItem, defaultWeapon, defaultWeaponMods, upgradeWeapon,
      MOD_BASE, MOD_NOTE, ATTR_BASE, modLabel, modText, weaponEffective, weaponTotals,
      weaponBonuses, damageOf, weakestRoll, maxGain, WEAK_ACTION,
      brandCounts, buildStats, buildContext, buildDamage
    };
  }

  App.piezas = { create, upgradeGear };
})();
