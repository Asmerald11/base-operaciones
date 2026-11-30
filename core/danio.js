/* =========================================================
   Base de Operaciones — Motor de daño de The Division 2
   Cálculo compartido: lo usa el Comparador y lo va a usar el módulo de Builds.

   Modelo (mediciones de la comunidad, The Gear Spreadsheet / r/thedivision):
     Daño = base
       × (1 + daño de arma)        ← un solo grupo: "Weapon Damage", daño del tipo de arma, Expertise, marcas, reloj...
       × (1 + daño total de arma)  ← talentos "total weapon damage", se suman entre sí
       × (1 + amp1) × (1 + amp2)…  ← cada talento "amplifies" multiplica por separado
       × (1 + fuera de cobertura)  ← solo si el objetivo está fuera de cobertura
       × (1 + a armadura | a salud)← según qué le estés pegando
       × (1 + crítico + headshot)  ← daño crítico y headshot se suman entre sí
   La probabilidad de crítico tiene tope de 60%. El daño crítico arranca en 25%.
   ========================================================= */
(() => {
  const CRIT_CAP = 60;
  const BASE_CHD = 25;
  const WEAPON_TYPE_DAMAGE = /^(Assault Rifle|SMG|LMG|Rifle|Marksman Rifle|Shotgun|Pistol) Damage$/;

  /** A qué grupo pertenece un stat (o null si no afecta el daño por bala) */
  function statGroup(stat) {
    if (!stat) return null;
    if (stat === 'Weapon Damage' || stat === 'All Weapon Damage' || WEAPON_TYPE_DAMAGE.test(stat)) return 'wd';
    if (stat === 'Critical Hit Chance') return 'chc';
    if (stat === 'Critical Hit Damage') return 'chd';
    if (stat === 'Headshot Damage') return 'hsd';
    if (stat === 'Damage to TOC' || /Targets? Out of Cover/i.test(stat)) return 'toc';
    if (stat === 'Damage to Armor') return 'dta';
    if (stat === 'Health Damage' || stat === 'Damage to Health') return 'dth';
    return null;
  }

  const empty = () => ({ wd: 0, twd: 0, amp: [], chc: 0, chd: 0, hsd: 0, toc: 0, dta: 0, dth: 0 });

  /** Suma un stat a sus bonos; devuelve el grupo usado */
  function add(bonuses, stat, val) {
    const g = statGroup(stat);
    if (g && val) bonuses[g] += Number(val) || 0;
    return g;
  }

  /** Une varios juegos de bonos (los amplificados se concatenan) */
  function merge(...list) {
    const out = empty();
    for (const b of list) {
      if (!b) continue;
      for (const k of Object.keys(out)) {
        if (k === 'amp') out.amp.push(...(b.amp || []).filter((x) => x));
        else out[k] += Number(b[k]) || 0;
      }
    }
    return out;
  }

  /** "20, 25" → [20, 25] (para cargar varios amplificados) */
  function parseAmp(text) {
    return String(text || '').split(/[,;\s]+/).map((x) => Number(x.replace(',', '.'))).filter((x) => x && isFinite(x));
  }

  /**
   * Daño por bala.
   * situation: { target: 'armor' | 'health' | '', outOfCover: bool }
   */
  function bullet(base, b, situation) {
    const s = situation || {};
    const ampMul = b.amp.reduce((m, a) => m * (1 + a / 100), 1);
    const targetMul = s.target === 'armor' ? 1 + b.dta / 100 : s.target === 'health' ? 1 + b.dth / 100 : 1;
    const core = base
      * (1 + b.wd / 100)
      * (1 + b.twd / 100)
      * ampMul
      * (s.outOfCover ? 1 + b.toc / 100 : 1)
      * targetMul;
    const chcRaw = Math.max(0, b.chc);
    const chc = Math.min(CRIT_CAP, chcRaw);
    const chd = BASE_CHD + b.chd;
    const hsd = b.hsd;
    return {
      body: core,
      crit: core * (1 + chd / 100),
      head: core * (1 + hsd / 100),
      headCrit: core * (1 + (chd + hsd) / 100),
      // promedio al cuerpo con tu probabilidad de crítico
      avg: core * (1 + (chc / 100) * (chd / 100)),
      chc, chcRaw, chcExcess: Math.max(0, chcRaw - CRIT_CAP), chd, hsd
    };
  }

  /**
   * Cargador y DPS (misma cuenta que The Gear Spreadsheet: balas ÷ balas por segundo, más la recarga vacía).
   * infinite: cargador infinito (no recarga)
   */
  function magazine(perBullet, rpm, mag, reloadMs, infinite) {
    if (!rpm || !mag) return { perMag: undefined, emptyS: undefined, burst: undefined, sustained: undefined };
    const emptyS = mag / (rpm / 60);
    const perMag = perBullet * mag;
    const burst = perBullet * rpm / 60;
    const sustained = infinite ? burst : perMag / (emptyS + (reloadMs || 0) / 1000);
    return { perMag, emptyS, burst, sustained };
  }

  /* --- Talentos: en qué grupo cae cada uno, según cómo está redactado --- */
  const TALENT_TAGS = {
    amp: { label: 'Amplificado', help: 'Multiplica por separado: cada amplificado se aplica encima de todo lo demás.' },
    total: { label: 'Daño total', help: 'Multiplicador propio; se suma solo con otros bonos de "daño total de arma".' },
    wd: { label: 'Daño de arma', help: 'Se suma al resto del daño de arma (núcleos rojos, marcas, reloj, Expertise).' },
    crit: { label: 'Crítico', help: 'Suma probabilidad o daño crítico.' },
    hs: { label: 'Headshot', help: 'Suma daño headshot (se suma con el daño crítico).' },
    skill: { label: 'Habilidad', help: 'Afecta el daño de habilidades, no el de las armas.' }
  };

  function talentTags(desc) {
    if (!desc) return [];
    let d = String(desc).replace(/\[[^\]]*\]/g, '');   // fuera los valores de PvP entre corchetes
    const tags = [];
    if (/amplif/i.test(d)) {
      tags.push('amp');
      d = d.replace(/amplif\w*\s+(total\s+)?(weapon\s+)?damage/gi, '');
    }
    if (/total\s+(weapon\s+)?damage/i.test(d)) tags.push('total');
    if (/weapon damage/i.test(d.replace(/total\s+weapon\s+damage/gi, ''))) tags.push('wd');
    if (/critical hit (chance|damage)/i.test(d)) tags.push('crit');
    if (/headshot damage/i.test(d)) tags.push('hs');
    if (/skill damage/i.test(d)) tags.push('skill');
    return tags;
  }

  App.danio = { CRIT_CAP, BASE_CHD, statGroup, empty, add, merge, parseAmp, bullet, magazine, TALENT_TAGS, talentTags };
})();
