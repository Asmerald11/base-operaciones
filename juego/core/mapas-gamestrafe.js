/* =========================================================
   Capa de D.C. leída en vivo del mapa de GameStrafe (github.com/gamestrafe/thedivision2).
   Ese proyecto no tiene licencia, así que sus datos NO se copian a este repo: el navegador lee su
   archivo cada vez (con caché de una semana) y se queda solo con los marcadores útiles.
   Si el archivo desaparece o cambia de formato, App.sources muestra un aviso para buscar otra fuente.

   Sus coordenadas son de su propio dibujo del mapa (Leaflet, proyección Mercator). Se pasan a coordenadas
   reales con un ajuste afín calculado con 14 edificios conocidos (Casa Blanca, Ford's Theatre, Capital One
   Arena, Newseum, sede de la EPA, Archivos Nacionales…). Error típico: ~40-50 m.
   ========================================================= */
App.mapasGS = (function () {
  const URL = 'https://raw.githubusercontent.com/gamestrafe/thedivision2/master/source/map.html';
  const FIT = { P: [[521.042007, 11.802924], [-20.093678, -530.643113], [-372.088977, 166.38488]], lat0: 38.893, lng0: -77.03, kx: 86642.567, ky: 110574 };

  function toReal(lat, lng) {
    const mx = lng * Math.PI / 180;
    const my = -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
    const P = FIT.P;
    const x = mx * P[0][0] + my * P[1][0] + P[2][0];
    const y = mx * P[0][1] + my * P[1][1] + P[2][1];
    return [+(x / FIT.kx + FIT.lng0).toFixed(6), +(y / FIT.ky + FIT.lat0).toFixed(6)];
  }

  const unq = (s) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');
  const strOf = (line, key) => { const m = line.match(new RegExp('\\b' + key + ":\\s*'((?:[^'\\\\]|\\\\.)*)'")); return m ? unq(m[1]) : ''; };
  const keyOf = (line, key) => { const m = line.match(new RegExp('\\b' + key + ':\\s*types\\.(\\w+)\\.(\\w+)')); return m ? [m[1], m[2]] : null; };
  const textOf = (html) => unq(html).replace(/<h5>[\s\S]*?<\/h5>/gi, ' ').replace(/<a[^>]*>\s*<img[^>]*>\s*<\/a>/gi, ' ').replace(/<img[^>]*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

  function block(src, name) {
    const i = src.indexOf('var ' + name + ' = [');
    if (i < 0) return null;
    const j = src.indexOf('\n    ];', i);
    return src.slice(i, j < 0 ? undefined : j).split('\n').filter((l) => !/^\s*\/\//.test(l));
  }
  // diccionarios "types" del archivo (categorías de comms, nivel: subterráneo / techo)
  function typesOf(src) {
    const out = {};
    const m = src.match(/var types = \{([\s\S]*?)\n {4}\};/);
    if (!m) return out;
    const re = /(\w+):\s*\{([^{}]*)\}/g;
    let g;
    while ((g = re.exec(m[1]))) {
      out[g[1]] = {};
      for (const kv of g[2].matchAll(/(\w+):\s*'([^']*)'/g)) out[g[1]][kv[1]] = kv[2];
    }
    return out;
  }
  const Z_ES = { Underground: 'subterráneo', 'Above ground level': 'en altura' };

  const MK = /L\.marker\(\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]\s*,\s*\{\s*title:\s*'((?:[^'\\]|\\.)*)'\s*,\s*icon:\s*(icon\w+)\s*\}\s*\)(?:\.bindPopup\('((?:[^'\\]|\\.)*)'\))?/;
  const LL = /latlng:\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/;

  // [lista del archivo, tipo nuestro, nombre(título, línea), filtro de ícono]
  const DIRECT = [
    ['controlpointMarkers', 'control', (t) => t],
    ['safehouseMarkers', 'casa', (t) => t.replace(/ Saferoom$/, ' (sala segura)'), (icon) => icon === 'iconSafehouse'],
    ['shdtechMarkers', 'shd', () => 'Caché SHD'],
    ['sideMissionMarkers', 'secundaria', (t) => t],
    ['hunterMarkers', 'hunter', (t) => t.replace(/^Hunter: /, 'Hunter ').replace(/ Location$/, ' (aparición)').replace(/ Grave (\d)/, ' (tumba $1)')],
    ['secretMarkers', 'otro', (t) => t],
    ['checkpointMarkers', 'dzx', (t) => t.replace(/ CP$/, ' (checkpoint)')],
    ['extractionareaMarkers', 'dzx', (t) => 'Extracción: ' + t.replace(' Extraction', '')],
    ['dzlandmarkMarkers', 'dzx', (t) => 'Lugar DZ: ' + t],
    ['dzcrateMarkers', 'dzx', () => 'Caja cerrada de DZ'],
    ['shdterminalMarkers', 'dzx', () => 'Terminal SHD']
  ];
  const DATA = [
    ['markersEcho', 'colec', (l) => 'ECHO: ' + (strOf(l, 'title') || '?')],
    ['markersComm', 'colec', (l, T) => { const c = keyOf(l, 'type'); return 'Comm: ' + strOf(l, 'title') + (c && T[c[0]] && T[c[0]][c[1]] ? ' (' + T[c[0]][c[1]] + ')' : ''); }],
    ['markersArtifacts', 'colec', (l) => 'Artefacto: ' + strOf(l, 'title')],
    ['markersBackpacktrophies', 'colec', (l) => 'Trofeo de mochila: ' + strOf(l, 'title')],
    ['markersKey', 'llave', () => 'Caja de llave'],
    ['markersLockedbox', 'llave', (l) => 'Caja cerrada ' + (strOf(l, 'faction') || '')],
    ['markersUnderground', 'sub', () => 'Entrada al subterráneo'],
    ['markersClassifiedAssignments', 'secundaria', (l) => 'Asignación clasificada: ' + strOf(l, 'title')],
    ['markersMissiongivers', 'secundaria', (l) => 'Da una misión: ' + strOf(l, 'person')]
  ];

  /** Del HTML de GameStrafe a nuestra lista de puntos. Lanza un error si el formato ya no es el esperado. */
  function parse(src) {
    if (typeof src !== 'string' || src.indexOf('L.marker(') < 0) throw new Error('el archivo ya no tiene marcadores');
    const T = typesOf(src);
    const out = [];
    let missing = 0;
    for (const [name, type, nameFn, iconOk] of DIRECT) {
      const lines = block(src, name);
      if (!lines) { missing++; continue; }
      lines.forEach((l, i) => {
        const m = l.match(MK);
        if (!m || (iconOk && !iconOk(m[4]))) return;
        const note = m[5] ? textOf(m[5]) : '';
        out.push({ id: 'gs-' + name + '-' + i, type, name: nameFn(unq(m[3])), at: toReal(+m[1], +m[2]), note: note && note !== 'Debug' ? note : '' });
      });
    }
    for (const [name, type, nameFn] of DATA) {
      const lines = block(src, name);
      if (!lines) { missing++; continue; }
      lines.forEach((l, i) => {
        const m = l.match(LL);
        if (!m) return;
        const z = keyOf(l, 'z');
        const zText = z && T[z[0]] ? Z_ES[T[z[0]][z[1]]] : '';
        const note = [strOf(l, 'description'), strOf(l, 'info'), strOf(l, 'mission') && 'Misión: ' + strOf(l, 'mission'), strOf(l, 'contains') && 'Contiene: ' + strOf(l, 'contains')].filter(Boolean).join(' ');
        out.push({ id: 'gs-' + name + '-' + i, type, name: nameFn(l, T).trim(), at: toReal(+m[1], +m[2]), note, z: zText || undefined });
      });
    }
    const controls = out.filter((p) => p.type === 'control').length;
    if (missing > 4 || controls < 20 || out.length < 200) throw new Error('el formato cambió (' + out.length + ' puntos, ' + controls + ' puntos de control)');
    return out;
  }

  let pending = null;
  /** Devuelve { points, fromCache, offline } o lanza un error si no hay datos ni guardados */
  function load(force) {
    if (pending && !force) return pending;
    pending = App.data.load('mapas-gamestrafe', [{
      id: 'gamestrafe', label: 'GameStrafe (mapa de D.C.)', url: URL, timeout: 20000
    }], { format: 'text', ttlHours: 24 * 7, force, transform: parse }).then((res) => ({
      points: res.data.map((p) => Object.assign({ city: 'dc', prec: 'gs', src: 'gs' }, p)),
      fromCache: res.fromCache, offline: !!res.offline
    }));
    pending.catch(() => { pending = null; });
    return pending;
  }

  return { load, parse, toReal, URL };
})();
