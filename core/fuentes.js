/* =========================================================
   Base de Operaciones — De dónde sale cada pieza
   Fuente: The Gear Spreadsheet (pestañas de nombradas/exóticas de equipo, sets y
   armas nombradas/exóticas), que el robot baja a data/gearsheet/.
   Uso: const f = await App.fuentes.load(); f.of(item, 'gear' | 'weapon') → { text, exact }
   ========================================================= */
(() => {
  const TABS = { gear: 'gear-named-exotics', sets: 'gearsets', weapons: 'weapons-named-exotics' };
  const looksLikeCsv = (t) => typeof t === 'string' && t.length > 50 && t.includes(',');
  // nombres comparables: sin tildes, sin signos y sin "The" adelante ("The Bighorn" = "Bighorn")
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');

  // Frases que se repiten en la planilla → español (lo demás queda en inglés, como lo escribió la comunidad)
  const PHRASES = [
    [/^LZ and DZ$/i, 'Zona abierta y Zona Oscura'], [/^LZ\/DZ$/i, 'Zona abierta y Zona Oscura'], [/^LZ, DZ$/i, 'Zona abierta y Zona Oscura'],
    [/^LZ only$/i, 'Solo zona abierta'], [/^LZ$/i, 'Zona abierta'], [/^DZ$/i, 'Zona Oscura'],
    [/Special Event (Reward|Hoarder)/gi, 'Evento especial'], [/^Crafted$/i, 'Fabricación'],
    [/Target loot/gi, 'botín dirigido'], [/Exotic Caches/gi, 'cachés exóticos'],
    [/After acquiring blueprint/gi, 'Después de conseguir el plano:'],
    [/Year (\d+) Season (\d+) track/gi, 'pase de la temporada Y$1S$2'], [/Season (\d+) track/gi, 'pase de la temporada $1'],
    [/Season pass/gi, 'pase de temporada'], [/Warlords Campaign/gi, 'campaña Warlords of New York'],
    [/classified mission completion reward/gi, '(recompensa de la misión clasificada)'],
    [/Specialization/gi, 'especialización'], [/Field Research/gi, 'investigación de campo'], [/crafting blueprint/gi, 'plano de fabricación'],
    [/Legendary bosses/gi, 'jefes en Legendario'], [/Extremely Low chance from DZ/gi, 'muy baja probabilidad en Zona Oscura'],
    [/Low Chance per boss/gi, 'baja probabilidad por jefe'], [/End cache/gi, 'caché final'], [/\(Normal ONLY\)/gi, '(solo Normal)'],
    [/Guaranteed reward for first completion of (\S+) Climax mission on master difficulty/gi, 'recompensa garantizada la primera vez que completás la misión clímax de $1 en Maestro'],
    [/Drop chance from boss of (\S+) Climax mission on any difficulty \(Difficulty affects droprate\)/gi, 'puede salir del jefe de la misión clímax de $1 en cualquier dificultad (más dificultad, más chances)'],
    [/Pre-Order( Only)?/gi, 'reserva del juego']
  ];
  const translate = (txt) => {
    const lines = String(txt || '').split('\n').map((l) => l.replace(/^[-\s]+/, '').trim()).filter(Boolean);
    return lines.map((l) => PHRASES.reduce((s, [re, to]) => s.replace(re, to), l)).join(' · ');
  };

  let loading = null;
  function load(force) {
    if (loading && !force) return loading;
    loading = (async () => {
      const rows = {};
      for (const [k, tab] of Object.entries(TABS)) {
        try {
          const res = await App.data.load('gs-' + tab, App.site.robotSources('gearsheet/' + tab + '.csv', looksLikeCsv), { format: 'text', ttlHours: 24, force });
          rows[k] = App.csv(res.data);
        } catch (e) { rows[k] = []; }
      }
      const gear = new Map(), sets = new Map(), weapons = new Map();
      // App.csv devuelve filas con el nombre de cada columna
      const col = (r, name) => { const k = Object.keys(r).find((x) => x.toLowerCase() === name.toLowerCase()); return k ? r[k] : ''; };
      // nombre + origen; en los exóticos el origen está en la fila de arriba del nombre (celdas combinadas)
      const pairs = (list, srcCol) => {
        const out = [];
        list.forEach((r, i) => {
          const name = col(r, 'Name');
          if (!name) return;
          const prev = list[i - 1];
          const src = col(r, srcCol) || (prev && !col(prev, 'Name') ? col(prev, srcCol) : '');
          if (src) out.push([name, src]);
        });
        return out;
      };
      // nombradas y exóticas de equipo: columnas "Name" y "Source"
      for (const [n, src] of pairs(rows.gear || [], 'Source')) gear.set(norm(n), translate(src));
      // sets: la fila con el origen va antes de la fila con el nombre del set (primera columna, sin título)
      const s = rows.sets || [];
      for (let i = 1; i < s.length; i++) if (s[i][''] && col(s[i - 1], 'Drop location')) sets.set(norm(s[i]['']), translate(col(s[i - 1], 'Drop location')));
      // armas nombradas y exóticas: columnas "Name" y "Drop Location"
      for (const [n, src] of pairs(rows.weapons || [], 'Drop Location')) weapons.set(norm(n), translate(src));

      const of = (item, kind) => {
        if (!item || item.custom) return { text: '', exact: false };
        if (kind === 'weapon') {
          // algunas armas traen el modo en el nombre ("The Bighorn - Semi-Auto Mode")
          const t = weapons.get(norm(item.name)) || weapons.get(norm(item.name.replace(/\s*-?\s*(full|semi)-auto mode$/i, '')));
          if (t) return { text: t, exact: true };
          if (item.quality === 'Exotic' || item.quality === 'Named') return { text: (item.quality === 'Exotic' ? 'Exótica' : 'Nombrada') + ': todavía no figura en The Gear Spreadsheet.', exact: false };
          return { text: 'Arma de catálogo: sale en cualquier actividad. Para farmearla, buscá botín dirigido de ' + (App.td2.WEAPON_ES[item.type] || item.type).toLowerCase() + '.', exact: false };
        }
        const t = gear.get(norm(item.name));
        if (t) return { text: t, exact: true };
        if (item.quality === 'Exotic') return { text: 'Exótico: todavía no figura en The Gear Spreadsheet.', exact: false };
        if (item.quality === 'Gearset') {
          const st = sets.get(norm(item.brand)) || sets.get(norm(item.name));
          if (st) return { text: st + ' (set: botín dirigido del set)', exact: true };
        }
        return { text: 'Pieza de marca: sale en cualquier actividad. Para farmearla, buscá botín dirigido de ' + item.brand + ' o de ' + String(App.td2.SLOT_ES[item.slot] || item.slot || 'esa ranura').toLowerCase() + '.', exact: false };
      };
      return { of, counts: { gear: gear.size, sets: sets.size, weapons: weapons.size } };
    })();
    return loading;
  }

  App.fuentes = { load };
})();
