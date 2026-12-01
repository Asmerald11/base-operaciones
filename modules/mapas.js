/* Módulo: Mapas — las ciudades reales del juego en 3D (gris, edificios en relieve, sin texturas ni nombres),
   con zonas, asentamientos, fortalezas, misiones y puntos de control, más tus propios marcadores.
   Mapa base: datos de OpenStreetMap servidos por OpenFreeMap (teselas vectoriales abiertas), dibujado con MapLibre GL. */
App.register({
  id: 'mapas',
  name: 'Mapas',
  icon: '🗺️',
  description: 'D.C., Nueva York y Brooklyn en 3D con zonas, misiones y tus marcadores',
  order: 31,

  render(container, { store, app }) {
    const el = app.el;
    const D = App.mapasDatos;
    const TILES = (window.BDO_CONFIG && window.BDO_CONFIG.mapTiles) || 'https://tiles.openfreemap.org/planet';
    const CAT = {
      shd: { name: 'Caché SHD', icon: '▣' },
      colec: { name: 'Coleccionable', icon: '✦' },
      evento: { name: 'Evento', icon: '❄' },
      farmeo: { name: 'Farmeo', icon: '⌖' },
      nota: { name: 'Nota', icon: '✎' }
    };
    const LAYERS = ['zona', 'dz', 'asentamiento', 'casa', 'fortaleza', 'mision', 'secundaria', 'control', 'lugar', 'shd', 'hunter', 'colec', 'llave', 'elite', 'recurso', 'sub', 'dzx', 'otro', 'mios'];
    const DEFAULT_OFF = ['colec', 'llave', 'sub', 'dzx'];   // muchos puntos: se prenden a pedido

    const st = Object.assign({ city: 'dc', d3: true, cam: {} }, store.get('state', {}));
    st.layers = Object.assign(Object.fromEntries(LAYERS.map((k) => [k, !DEFAULT_OFF.includes(k)])), st.layers || {});
    if (st.layersV !== 2) { DEFAULT_OFF.forEach((k) => { st.layers[k] = false; }); st.layersV = 2; }   // con D.C. completo, las capas grandes arrancan apagadas
    let marks = store.get('marks', []);
    let found = store.get('found', {});          // id → true: cachés, comms, Hunters que ya encontraste
    const saveFound = () => store.set('found', found);
    const saveSt = () => store.set('state', st);
    const saveMarks = () => store.set('marks', marks);

    container.classList.add('view-wide');
    let alive = true, map = null, adding = false, selectedId = null;
    const markerObjs = [];          // { marker, item, el }
    const cityOf = (id) => D.CIUDADES.find((c) => c.id === id) || D.CIUDADES[0];

    /* ---------- Capa de GameStrafe (D.C., lectura en vivo) ---------- */
    const gs = { state: 'idle', points: [], error: '', fromCache: false };
    const normName = (n) => String(n).toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');
    // facción y zona de cada punto de control, según las fichas de zona
    const CP_INFO = {};
    for (const z of D.LUGARES) for (const [n, f] of z.controls || []) CP_INFO[z.city + ':' + normName(n)] = { faction: f, zone: z.name };
    function allPlaces() {
      if (gs.state !== 'ok') return D.LUGARES;
      const curated = D.LUGARES.filter((p) => !p.gsReplace);
      const taken = new Set(curated.filter((p) => p.city === 'dc' && p.type !== 'zona').map((p) => normName(p.name)));
      const extra = gs.points.filter((p) => !taken.has(normName(p.name))).map((p) => p.type === 'control' ? Object.assign({}, CP_INFO['dc:' + normName(p.name)] || {}, p) : p);
      return curated.concat(extra);
    }
    function loadGS(force) {
      if (!App.mapasGS) return;
      gs.state = 'loading';
      App.mapasGS.load(force).then((r) => {
        if (!alive) return;
        Object.assign(gs, { state: 'ok', points: r.points, error: '', fromCache: r.fromCache, offline: r.offline });
        if (st.city === 'dc') { drawLayers(); drawMarkers(); }
      }).catch((e) => {
        if (!alive) return;
        Object.assign(gs, { state: 'error', error: e.message });
        if (st.city === 'dc') { notice.hidden = false; app.fill(notice, 'No se pudo leer la capa de GameStrafe. Se muestran solo los lugares propios.'); setTimeout(() => { if (!adding) notice.hidden = true; }, 6000); }
      });
    }
    const withVar = (node, name, value) => { node.style.setProperty(name, value); return node; };

    /* ---------- Estructura ---------- */
    const cityBox = el('div', { class: 'mp-cities', role: 'tablist' });
    const searchIn = el('input', { type: 'search', placeholder: 'Buscar lugar…', 'aria-label': 'Buscar lugar' });
    const searchList = el('div', { class: 'mp-search-list', hidden: true });
    const layersBox = el('div', { class: 'mp-layers' });
    const btn3d = el('button', { class: 'btn btn-sm', title: 'Cambiar entre vista 3D y plana' });
    const btnAdd = el('button', { class: 'btn btn-sm btn-primary' }, '+ Marcador');
    const btnMore = el('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Más opciones', 'aria-expanded': 'false' }, '⋯');
    const moreMenu = el('div', { class: 'mp-menu', hidden: true });
    const mapEl = el('div', { class: 'mp-map', 'aria-label': 'Mapa' });
    const ficha = el('aside', { class: 'mp-ficha', hidden: true, 'aria-live': 'polite' });
    const notice = el('div', { class: 'mp-notice', hidden: true });
    const stage = el('div', { class: 'mp-stage' }, mapEl, ficha, notice);

    container.append(
      el('div', { class: 'mp-top' },
        cityBox,
        el('div', { class: 'mp-search' }, searchIn, searchList)),
      el('div', { class: 'mp-tools' }, layersBox,
        el('div', { class: 'mp-actions' }, btn3d, btnAdd, el('div', { class: 'mp-more' }, btnMore, moreMenu))),
      stage,
      el('p', { class: 'muted small mp-credits' },
        'Mapa base: datos de ', el('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap'),
        ' (ODbL) servidos por ', el('a', { href: 'https://openfreemap.org', target: '_blank', rel: 'noopener' }, 'OpenFreeMap'),
        '. Lugares del juego recopilados de ', el('a', { href: 'https://thedivision.fandom.com/', target: '_blank', rel: 'noopener' }, 'The Division Wiki'),
        ' (CC BY-SA) y guías de la comunidad. El juego recrea las ciudades a escala 1:1, pero con algunas licencias: tomalo como guía. Tus marcadores se guardan en este navegador.'));

    /* ---------- Ciudades y capas ---------- */
    function drawCities() {
      app.fill(cityBox, D.CIUDADES.map((c) => el('button', {
        class: 'mp-city' + (c.id === st.city ? ' active' : ''), role: 'tab', 'aria-selected': c.id === st.city ? 'true' : 'false',
        onclick: () => goCity(c.id)
      }, c.short)), el('button', { class: 'btn btn-ghost btn-sm mp-info', title: 'Información de la ciudad', 'aria-label': 'Información de la ciudad', onclick: () => openCity() }, 'ℹ'));
    }
    function countOf(type) {
      if (type === 'mios') return marks.filter((m) => m.city === st.city).length;
      return allPlaces().filter((p) => p.city === st.city && p.type === type).length;
    }
    const foundOf = (type) => allPlaces().filter((p) => p.city === st.city && p.type === type && found[p.id]).length;
    function drawLayers() {
      app.fill(layersBox, LAYERS.map((k) => {
        const n = countOf(k);
        if (!n && k !== 'mios') return null;
        const label = k === 'mios' ? 'Mis marcadores' : D.TIPOS[k].name;
        const icon = k === 'mios' ? '✎' : (D.TIPOS[k].icon || 'Aa');
        return withVar(el('button', {
          class: 'mp-chip' + (st.layers[k] ? ' on' : ''), 'aria-pressed': st.layers[k] ? 'true' : 'false',
          onclick: () => { st.layers[k] = !st.layers[k]; saveSt(); drawLayers(); drawMarkers(); }
        }, el('span', { class: 'mp-chip-ic' }, icon), label, el('small', null, k !== 'mios' && D.TIPOS[k].collect ? foundOf(k) + '/' + n : String(n))), '--chip', k === 'mios' ? 'var(--accent)' : D.TIPOS[k].color);
      }));
    }
    function draw3d() { btn3d.textContent = st.d3 ? 'Vista plana' : 'Vista 3D'; }

    /* ---------- Carga de MapLibre (solo cuando se abre el módulo) ---------- */
    function loadLib() {
      if (window.maplibregl) return Promise.resolve();
      if (window.__bdoMapLib) return window.__bdoMapLib;
      const v = '?v=' + (app.version || '');
      window.__bdoMapLib = new Promise((res, rej) => {
        if (!document.querySelector('link[data-maplibre]')) {
          document.head.append(el('link', { rel: 'stylesheet', href: 'core/vendor/maplibre/maplibre-gl.css' + v, 'data-maplibre': '1' }));
        }
        const s = el('script', { src: 'core/vendor/maplibre/maplibre-gl.js' + v });
        s.onload = () => res(); s.onerror = () => { window.__bdoMapLib = null; rej(new Error('No se pudo cargar la librería del mapa.')); };
        document.head.append(s);
      });
      return window.__bdoMapLib;
    }

    /* ---------- Estilo: ciudad gris en relieve ---------- */
    function style() {
      const major = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
      return {
        version: 8,
        sources: {
          omt: {
            type: 'vector', url: TILES,
            attribution: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Datos de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
          }
        },
        light: { anchor: 'viewport', color: '#ffffff', intensity: 0.38, position: [1.4, 210, 35] },
        layers: [
          { id: 'fondo', type: 'background', paint: { 'background-color': '#16191d' } },
          { id: 'parques', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#1b1f23' } },
          { id: 'verde', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood']]], paint: { 'fill-color': '#1a1e21' } },
          { id: 'agua', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#0c0e11' } },
          { id: 'rios', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#0c0e11', 'line-width': 1.2 } },
          { id: 'calles', type: 'line', source: 'omt', 'source-layer': 'transportation',
            filter: ['all', ['==', ['geometry-type'], 'LineString'], ['in', ['get', 'class'], ['literal', ['minor', 'service', 'street', 'residential']]]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#2a2f35', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.4, 15, 3, 18, 14] } },
          { id: 'avenidas', type: 'line', source: 'omt', 'source-layer': 'transportation',
            filter: ['all', ['==', ['geometry-type'], 'LineString'], ['in', ['get', 'class'], ['literal', major]]],
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': '#363c43', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 0.8, 15, 6, 18, 26] } },
          { id: 'edificios', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 11.5,
            filter: ['!=', ['get', 'hide_3d'], true],
            paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#3a3f46', 25, '#4f555c', 70, '#666c73', 180, '#868c93'],
              'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.6, ['coalesce', ['get', 'render_height'], 8]],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': 0.94,
              'fill-extrusion-vertical-gradient': true
            } }
        ]
      };
    }

    /* ---------- Marcadores ---------- */
    function pinEl(item) {
      if (item.type === 'zona') {
        return el('button', { class: 'mp-zone', 'aria-label': 'Zona ' + item.name }, item.name, item.level ? el('small', null, 'Nv ' + item.level) : null);
      }
      if (item.type === 'dz') {
        return el('button', { class: 'mp-dz', 'aria-label': item.name }, '☣ ', item.name);
      }
      if (item.mine) {
        const c = CAT[item.cat] || CAT.nota;
        return el('button', { class: 'mp-pin mp-mine' + (item.done ? ' done' : ''), title: item.name, 'aria-label': item.name }, el('span', null, el('i', null, c.icon)));
      }
      const t = D.TIPOS[item.type];
      const color = item.faction && D.FACCIONES[item.faction] ? D.FACCIONES[item.faction].color : t.color;
      return withVar(el('button', { class: 'mp-pin mp-' + item.type + (item.prec === 'aprox' ? ' aprox' : '') + (found[item.id] ? ' done' : '') + (item.clue ? ' clue' : ''), title: item.name, 'aria-label': item.name },
        el('span', null, el('i', null, t.icon)), el('em', null, item.name)), '--pin', color);
    }
    function clearMarkers() { while (markerObjs.length) markerObjs.pop().marker.remove(); }
    function addMarker(item) {
      const node = pinEl(item);
      const marker = new window.maplibregl.Marker({ element: node, anchor: item.type === 'zona' || item.type === 'dz' ? 'center' : 'bottom', draggable: !!item.mine })
        .setLngLat(item.at).addTo(map);
      node.addEventListener('click', (e) => { e.stopPropagation(); if (adding) return; item.mine ? openMark(item.id) : openPlace(item); });
      if (item.mine) {
        marker.on('dragend', () => {
          const m = marks.find((x) => x.id === item.id); if (!m) return;
          const ll = marker.getLngLat(); m.at = [+ll.lng.toFixed(6), +ll.lat.toFixed(6)]; saveMarks();
        });
      }
      markerObjs.push({ marker, item, node });
    }
    function drawMarkers() {
      if (!map) return;
      clearMarkers();
      // solo se crean los marcadores de las capas prendidas (con cientos de puntos, el mapa va más fluido)
      allPlaces().filter((p) => p.city === st.city && st.layers[p.type]).forEach(addMarker);
      if (st.layers.mios) marks.filter((m) => m.city === st.city).forEach((m) => addMarker(Object.assign({ mine: true, type: 'mios' }, m)));
      applyVisibility();
    }
    function applyVisibility() {
      for (const o of markerObjs) {
        const k = o.item.mine ? 'mios' : o.item.type;
        o.node.classList.toggle('off', !st.layers[k]);
        o.node.classList.toggle('sel', o.item.id === selectedId);
      }
      declutter();
    }
    /* Si dos marcadores se pisan en pantalla, el de menor importancia se achica a un punto (o se oculta, si es una etiqueta);
       al acercar vuelven a verse completos. Tus marcadores y el seleccionado siempre se ven enteros. */
    const PRIO = { mios: 0, dz: 1, zona: 2, fortaleza: 3, asentamiento: 4, casa: 5, mision: 6, control: 7, secundaria: 8, shd: 9, hunter: 10, colec: 11, elite: 12, lugar: 13, llave: 14, recurso: 15, sub: 16, dzx: 17, otro: 18 };
    function declutter() {
      if (!map) return;
      const z = map.getZoom();
      stage.classList.toggle('z-hi', z >= 14.6);
      stage.classList.toggle('z-max', z >= 16);
      const list = markerObjs.filter((o) => !o.node.classList.contains('off'))
        .sort((a, b) => (a.item.id === selectedId ? -1 : 0) - (b.item.id === selectedId ? -1 : 0) || PRIO[a.item.mine ? 'mios' : a.item.type] - PRIO[b.item.mine ? 'mios' : b.item.type]);
      const placed = [];
      const over = (r, q) => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 2 && r.bottom > q.top - 2;
      for (const o of list) o.node.classList.remove('clash', 'dot');
      const box = mapEl.getBoundingClientRect();
      for (const o of list) {
        const r = o.node.getBoundingClientRect();
        if (!r.width || r.right < box.left || r.left > box.right || r.bottom < box.top || r.top > box.bottom) continue;
        const isLabel = o.item.type === 'zona' || o.item.type === 'dz';
        const keep = o.item.mine || o.item.id === selectedId;
        const hits = placed.filter((q) => over(r, q));
        if (!hits.length || keep) { placed.push(Object.assign({ label: isLabel }, r.toJSON())); continue; }
        // las etiquetas se ocultan; los pines quedan como un punto chico (se pueden tocar igual),
        // salvo que el punto quede encima de una etiqueta de zona
        if (isLabel) { o.node.classList.add('clash'); continue; }
        const cx = (r.left + r.right) / 2, by = r.bottom;
        const dotR = { left: cx - 6, right: cx + 6, top: by - 12, bottom: by };
        const minor = PRIO[o.item.type] > PRIO.casa;   // asentamientos y fortalezas siempre quedan al menos como punto
        o.node.classList.add(minor && placed.some((q) => q.label && over(dotR, q)) ? 'clash' : 'dot');
      }
    }
    let dcPending = false;
    const declutterSoon = () => { if (dcPending) return; dcPending = true; requestAnimationFrame(() => { dcPending = false; if (alive) declutter(); }); };

    /* ---------- Fichas ---------- */
    function openFicha(...content) {
      ficha.hidden = false;
      app.fill(ficha, el('button', { class: 'btn btn-ghost btn-sm mp-close', 'aria-label': 'Cerrar ficha', onclick: closeFicha }, '✕'), ...content);
    }
    function closeFicha() { ficha.hidden = true; selectedId = null; applyVisibility(); }
    const facBadge = (f) => f && D.FACCIONES[f] ? withVar(el('span', { class: 'mp-fac' }, D.FACCIONES[f].name), '--fac', D.FACCIONES[f].color) : null;
    const precLine = (p) => p.prec === 'real'
      ? el('p', { class: 'small mp-prec ok' }, '✓ En el lugar real que recrea el juego.')
      : p.prec === 'conv'
        ? el('p', { class: 'small mp-prec' }, '≈ Convertido del mapa del juego (error estimado 10-25 m).')
        : p.prec === 'gs'
          ? el('p', { class: 'small mp-prec' }, '≈ Convertido del mapa de GameStrafe (error típico 40-50 m).')
        : el('p', { class: 'small mp-prec' }, p.type === 'zona' ? 'La etiqueta marca el centro aproximado de la zona.' : '≈ Ubicación aproximada.');
    const wikiLink = (p) => p.wiki ? el('a', { href: D.WIKI + p.wiki, target: '_blank', rel: 'noopener', class: 'small' }, 'Ver en The Division Wiki ↗') : null;
    const srcLine = (p) => p.src && D.FUENTES[p.src] ? el('p', { class: 'muted small' }, 'Fuente: ', el('a', { href: D.FUENTES[p.src].url, target: '_blank', rel: 'noopener' }, D.FUENTES[p.src].name)) : null;
    function foundBox(p) {
      if (!D.TIPOS[p.type] || !D.TIPOS[p.type].collect) return null;
      return el('label', { class: 'mp-check mp-found' }, el('input', { type: 'checkbox', checked: !!found[p.id], onchange: (e) => {
        if (e.target.checked) found[p.id] = true; else delete found[p.id];
        saveFound(); drawLayers();
        const o = markerObjs.find((x) => x.item.id === p.id); if (o) o.node.classList.toggle('done', !!found[p.id]);
      } }), 'Ya lo encontré');
    }

    function openPlace(p) {
      selectedId = p.id; applyVisibility();
      const SING = { asentamiento: 'Asentamiento', fortaleza: 'Fortaleza', mision: 'Misión', secundaria: 'Misión secundaria', control: 'Punto de control', lugar: 'Lugar', casa: 'Casa segura', shd: 'Caché SHD', hunter: 'Hunter', colec: 'Coleccionable', llave: 'Caja / llave', elite: 'Named Elite', recurso: 'Recurso', sub: 'Subterráneo', dzx: 'Zona Oscura', otro: 'Otro' };
      const typeName = p.type === 'zona' ? 'Zona' : p.type === 'dz' ? 'Zona Oscura' : SING[p.type] || D.TIPOS[p.type].name;
      const list = (title, items, render) => items && items.length
        ? el('div', { class: 'mp-sec' }, el('div', { class: 'stat-label' }, title), el('ul', null, items.map((x) => el('li', null, render ? render(x) : x))))
        : null;
      openFicha(
        el('div', { class: 'stat-label' }, typeName + (p.zone ? ' · ' + p.zone : '')),
        el('h2', null, p.name),
        el('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap' } },
          p.level ? el('span', { class: 'tag' }, 'Nivel ' + p.level) : null, facBadge(p.faction)),
        p.desc ? el('p', null, p.desc) : null,
        p.based ? el('p', { class: 'small' }, el('span', { class: 'muted' }, 'En la vida real: '), p.based) : null,
        p.safehouse ? el('p', { class: 'small' }, el('span', { class: 'muted' }, p.safehouse.startsWith('Asentamiento') || p.safehouse.startsWith('Base') ? 'Refugio: ' : 'Casa segura: '), p.safehouse) : null,
        list('Puntos de control', p.controls, ([n, f]) => el('span', null, n, ' ', facBadge(f))),
        list('Misiones', p.missions),
        list('Misiones secundarias', p.side),
        p.z ? el('p', { class: 'small' }, el('span', { class: 'muted' }, 'Nivel: '), p.z) : null,
        p.note ? el('p', { class: 'small mp-note' }, el('span', { class: 'muted' }, 'Nota de GameStrafe (en inglés): '), p.note) : null,
        foundBox(p),
        p.guide ? el('p', null, el('a', { href: p.guide, target: '_blank', rel: 'noopener' }, 'Ver guía ↗')) : null,
        precLine(p), srcLine(p), wikiLink(p));
    }
    function openCity() {
      const c = cityOf(st.city);
      selectedId = null; applyVisibility();
      const zonas = allPlaces().filter((p) => p.city === c.id && p.type === 'zona');
      openFicha(
        el('div', { class: 'stat-label' }, 'Ciudad'),
        el('h2', null, c.name),
        el('p', null, c.intro),
        zonas.length ? el('div', { class: 'mp-sec' }, el('div', { class: 'stat-label' }, 'Zonas'),
          el('ul', null, zonas.map((z) => el('li', null, el('a', { href: '#', onclick: (e) => { e.preventDefault(); flyTo(z); openPlace(z); } }, z.name), z.level ? ' · Nv ' + z.level : '')))) : null,
        c.extra.map((x) => el('div', { class: 'mp-sec' }, el('div', { class: 'stat-label' }, x.title), el('ul', null, x.items.map((i) => el('li', null, i))))),
        c.id === 'dc' ? el('div', { class: 'mp-sec' }, el('div', { class: 'stat-label' }, 'Capa de GameStrafe'),
          el('p', { class: 'small' }, gs.state === 'ok' ? gs.points.length + ' puntos leídos de su GitHub' + (gs.offline ? ' (copia guardada: la fuente no respondió)' : '') + '. Puntos de control, cachés SHD, casas seguras, Hunters, comms, cajas, subterráneo y detalle de Zonas Oscuras.'
            : gs.state === 'error' ? 'No se pudo leer: ' + gs.error : 'Cargando…'),
          gs.state === 'error' ? el('button', { class: 'btn btn-sm', onclick: () => { loadGS(true); openCity(); } }, 'Reintentar') : null) : null,
        el('p', { class: 'muted small' }, 'Lo que no tiene un punto confirmado va en estas listas en lugar de un pin en un lugar dudoso. Podés marcarlo vos con "+ Marcador".'));
    }
    function openMark(id) {
      const m = marks.find((x) => x.id === id); if (!m) return;
      selectedId = id; applyVisibility();
      const save = () => { saveMarks(); drawLayers(); const o = markerObjs.find((x) => x.item.mine && x.item.id === id); if (o) { o.marker.remove(); markerObjs.splice(markerObjs.indexOf(o), 1); addMarker(Object.assign({ mine: true, type: 'mios' }, m)); applyVisibility(); } };
      const name = el('input', { type: 'text', value: m.name, 'aria-label': 'Nombre', onchange: (e) => { m.name = e.target.value.trim() || 'Marcador'; save(); } });
      const cat = el('select', { 'aria-label': 'Categoría', onchange: (e) => { m.cat = e.target.value; save(); } },
        Object.entries(CAT).map(([k, c]) => el('option', { value: k, selected: m.cat === k }, c.icon + ' ' + c.name)));
      const note = el('textarea', { rows: 3, placeholder: 'Nota (ej: subir por el andamio del lado norte)', 'aria-label': 'Nota', onchange: (e) => { m.note = e.target.value; save(); } }, m.note || '');
      openFicha(
        el('div', { class: 'stat-label' }, 'Mi marcador'),
        el('div', { class: 'mp-form' },
          el('label', null, el('span', { class: 'muted small' }, 'Nombre'), name),
          el('label', null, el('span', { class: 'muted small' }, 'Categoría'), cat),
          el('label', null, el('span', { class: 'muted small' }, 'Nota'), note),
          el('label', { class: 'mp-check' }, el('input', { type: 'checkbox', checked: !!m.done, onchange: (e) => { m.done = e.target.checked; save(); } }), 'Encontrado / hecho')),
        el('p', { class: 'muted small' }, 'Arrastrá el pin para moverlo. Se guarda solo.'),
        el('div', { class: 'row' },
          el('button', { class: 'btn btn-sm', onclick: () => { save(); closeFicha(); app.toast('Marcador guardado.', 'ok'); } }, 'Listo'),
          el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => {
            if (!confirm('¿Borrar este marcador?')) return;
            marks = marks.filter((x) => x.id !== id); saveMarks(); closeFicha(); drawMarkers(); drawLayers();
          } }, 'Borrar')));
      if (!m.name || m.name === 'Marcador') setTimeout(() => { name.focus(); name.select(); }, 50);
    }

    /* ---------- Cámara ---------- */
    // vista inicial de cada ciudad: encuadra la zona jugable completa según el tamaño de la pantalla
    function baseView(c) {
      const v = Object.assign({}, c.view);
      if (map && c.core) {
        const fit = map.cameraForBounds(c.core, { padding: app.isNarrow() ? 24 : 50, bearing: c.view.bearing });
        if (fit) { v.center = fit.center; v.zoom = Math.min(fit.zoom + (app.isNarrow() ? 0.85 : 0.35) + (c.fitBoost || 0), 17); }   // + algo: la perspectiva 3D muestra más
      }
      if (app.isNarrow()) v.pitch = Math.min(v.pitch, 45);   // pantalla angosta y alta: menos inclinación para aprovecharla
      return v;
    }
    function camFor(id) { const v = baseView(cityOf(id)); return Object.assign(v, st.cam[id] || {}, { pitch: st.d3 ? (st.cam[id] && st.cam[id].pitch) || v.pitch : 0 }); }
    function goCity(id) {
      if (id === st.city && map) { const v = baseView(cityOf(id)); map.flyTo(Object.assign(v, { pitch: st.d3 ? v.pitch : 0, duration: 900 })); return; }
      st.city = id; saveSt(); closeFicha(); drawCities(); drawLayers();
      if (map) { map.jumpTo(camFor(id)); drawMarkers(); }
    }
    function flyTo(p) {
      if (!map) return;
      if (p.city !== st.city) goCity(p.city);
      map.flyTo({ center: p.at, zoom: Math.max(map.getZoom(), p.type === 'zona' ? 15 : 16), duration: 800 });
    }
    let camTimer = null;
    function rememberCam() {
      clearTimeout(camTimer);
      camTimer = setTimeout(() => {
        if (!map || !alive) return;
        const c = map.getCenter();
        st.cam[st.city] = { center: [+c.lng.toFixed(5), +c.lat.toFixed(5)], zoom: +map.getZoom().toFixed(2), bearing: +map.getBearing().toFixed(1), pitch: +map.getPitch().toFixed(0) };
        saveSt();
      }, 400);
    }

    /* ---------- Búsqueda ---------- */
    const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    function doSearch() {
      const q = norm(searchIn.value.trim());
      if (!q) { searchList.hidden = true; return; }
      const pool = allPlaces().map((p) => ({ p, text: [p.name, p.based, p.zone, ...(p.controls || []).map((c) => c[0])].filter(Boolean).join(' ') }))
        .concat(marks.map((m) => ({ p: Object.assign({ mine: true, type: 'mios' }, m), text: m.name + ' ' + (m.note || '') })));
      const hits = pool.filter((x) => norm(x.text).includes(q)).slice(0, 8);
      app.fill(searchList, hits.length ? hits.map(({ p }) => el('button', { class: 'mp-hit', onclick: () => {
        searchList.hidden = true; searchIn.value = '';
        flyTo(p); p.mine ? openMark(p.id) : openPlace(p);
      } }, el('span', null, p.name), el('small', { class: 'muted' }, (p.mine ? 'Mi marcador' : p.type === 'zona' ? 'Zona' : D.TIPOS[p.type].name) + ' · ' + cityOf(p.city).short)))
        : el('div', { class: 'muted small', style: { padding: '8px 10px' } }, 'Sin resultados. Los puntos de control con nombre inventado figuran en la ficha de su zona.'));
      searchList.hidden = false;
    }
    searchIn.addEventListener('input', doSearch);
    searchIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { searchIn.value = ''; searchList.hidden = true; } if (e.key === 'Enter') { const b = searchList.querySelector('.mp-hit'); if (b) b.click(); } });
    const outside = (e) => {
      if (!e.target.closest('.mp-search')) searchList.hidden = true;
      if (!e.target.closest('.mp-more')) { moreMenu.hidden = true; btnMore.setAttribute('aria-expanded', 'false'); }
    };
    document.addEventListener('click', outside);

    /* ---------- Acciones ---------- */
    btn3d.onclick = () => {
      st.d3 = !st.d3; saveSt(); draw3d();
      if (map) map.easeTo({ pitch: st.d3 ? baseView(cityOf(st.city)).pitch : 0, duration: 600 });
    };
    function setAdding(on) {
      adding = on;
      stage.classList.toggle('adding', on);
      btnAdd.textContent = on ? 'Cancelar' : '+ Marcador';
      if (on) { notice.hidden = false; app.fill(notice, 'Tocá el mapa donde querés poner el marcador.'); }
      else notice.hidden = true;
    }
    btnAdd.onclick = () => { if (!map) return; setAdding(!adding); };
    btnMore.onclick = () => { moreMenu.hidden = !moreMenu.hidden; btnMore.setAttribute('aria-expanded', moreMenu.hidden ? 'false' : 'true'); };
    const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const list = Array.isArray(data) ? data : data.marks;
        if (!Array.isArray(list)) throw new Error('formato');
        let n = 0;
        for (const m of list) {
          if (!m || !Array.isArray(m.at) || m.at.length !== 2 || !D.CIUDADES.some((c) => c.id === m.city)) continue;
          const clean = { id: app.uid(), city: m.city, at: [+m.at[0], +m.at[1]], name: String(m.name || 'Marcador').slice(0, 80), cat: CAT[m.cat] ? m.cat : 'nota', note: String(m.note || '').slice(0, 500), done: !!m.done };
          if (marks.some((x) => x.city === clean.city && x.name === clean.name && Math.abs(x.at[0] - clean.at[0]) < 1e-5 && Math.abs(x.at[1] - clean.at[1]) < 1e-5)) continue;
          marks.push(clean); n++;
        }
        saveMarks(); drawMarkers(); drawLayers();
        app.toast(n ? 'Se importaron ' + n + ' marcadores.' : 'No había marcadores nuevos en el archivo.', n ? 'ok' : 'info');
      } catch (err) { app.toast('El archivo no es una lista de marcadores válida.', 'error'); }
    } });
    app.fill(moreMenu,
      el('button', { onclick: () => {
        moreMenu.hidden = true;
        if (!marks.length) { app.toast('Todavía no tenés marcadores.', 'info'); return; }
        const blob = new Blob([JSON.stringify({ type: 'bdo-marcadores', version: 1, marks }, null, 2)], { type: 'application/json' });
        const a = el('a', { href: URL.createObjectURL(blob), download: 'marcadores-mapas.json' }); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } }, 'Exportar mis marcadores'),
      el('button', { onclick: () => { moreMenu.hidden = true; fileIn.click(); } }, 'Importar marcadores'),
      el('button', { onclick: () => { moreMenu.hidden = true; if (map) map.easeTo({ bearing: 0, duration: 500 }); } }, 'Apuntar al norte'),
      fileIn);

    /* ---------- Arranque ---------- */
    drawCities(); drawLayers(); draw3d();
    loadGS(false);
    app.fill(mapEl, el('div', { class: 'mp-loading muted' }, 'Cargando mapa…'));
    let tileErrorShown = false;
    loadLib().then(() => {
      if (!alive) return;
      const gl = window.maplibregl;
      if (gl.supported && !gl.supported()) throw new Error('Tu navegador no tiene WebGL, que el mapa necesita.');
      mapEl.replaceChildren();
      map = new gl.Map(Object.assign({
        container: mapEl, style: style(), attributionControl: { compact: true },
        maxPitch: 70, minZoom: 10, maxZoom: 19, dragRotate: true, touchPitch: true
      }, camFor(st.city)));
      map.addControl(new gl.NavigationControl({ visualizePitch: true }), 'top-right');
      if (!st.cam[st.city]) map.jumpTo(camFor(st.city));
      map.on('load', () => { if (alive) drawMarkers(); });
      map.on('moveend', () => { rememberCam(); declutter(); });
      map.on('move', declutterSoon);
      map.on('error', (e) => {
        const msg = String((e && e.error && e.error.message) || '');
        if (tileErrorShown || !/tile|source|fetch|Failed|load/i.test(msg + (e.sourceId || ''))) return;
        tileErrorShown = true;
        notice.hidden = false; app.fill(notice, 'No se pudo cargar el mapa base. Los lugares se muestran igual; revisá tu conexión.');
        setTimeout(() => { if (!adding) notice.hidden = true; }, 6000);
      });
      map.on('click', (e) => {
        if (adding) {
          const m = { id: app.uid(), city: st.city, at: [+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)], name: 'Marcador', cat: 'shd', note: '', done: false };
          marks.push(m); saveMarks(); setAdding(false);
          addMarker(Object.assign({ mine: true, type: 'mios' }, m)); drawLayers(); openMark(m.id);
          return;
        }
        if (!ficha.hidden) closeFicha();
      });
    }).catch((err) => {
      if (!alive) return;
      app.fill(mapEl, el('div', { class: 'mp-loading' }, el('strong', null, 'No se pudo mostrar el mapa.'), el('p', { class: 'muted small' }, err.message)));
    });

    const onKey = (e) => { if (e.key === 'Escape') { if (adding) setAdding(false); else if (!ficha.hidden) closeFicha(); } };
    document.addEventListener('keydown', onKey);

    return () => {
      alive = false; clearTimeout(camTimer);
      document.removeEventListener('click', outside); document.removeEventListener('keydown', onKey);
      clearMarkers(); if (map) { map.remove(); map = null; }
      container.classList.remove('view-wide');
    };
  }
});
