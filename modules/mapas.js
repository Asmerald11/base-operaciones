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
    const tip = el('div', { class: 'mp-tip', hidden: true });
    const stage = el('div', { class: 'mp-stage' }, mapEl, ficha, notice, tip);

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
          onclick: () => { st.layers[k] = !st.layers[k]; saveSt(); drawLayers(); if (k === 'mios') drawMarkers(); else applyVisibility(); }   // prender o apagar una capa solo cambia el filtro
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

    /* ---------- Puntos del juego: dibujados por la placa de video (WebGL) ----------
       Con cientos de puntos, los marcadores HTML obligaban al navegador a recalcular la página en cada cuadro.
       Ahora son capas del mapa: los íconos se generan acá en un canvas, MapLibre decide cuáles entran sin pisarse
       (los de más prioridad primero) y una capa de puntitos de color muestra el resto, que se puede tocar igual.
       Solo tus marcadores siguen siendo HTML, porque se pueden arrastrar. */
    const PRIO = { dz: 1, zona: 2, fortaleza: 3, asentamiento: 4, casa: 5, mision: 6, control: 7, secundaria: 8, shd: 9, hunter: 10, colec: 11, elite: 12, lugar: 13, llave: 14, recurso: 15, sub: 16, dzx: 17, otro: 18 };
    const RATIO = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
    const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    const placeById = new Map();
    let glReady = false;
    const colorOf = (p) => p.faction && D.FACCIONES[p.faction] ? D.FACCIONES[p.faction].color : (D.TIPOS[p.type] || {}).color || '#cfd5dc';

    function canvas(w, h) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * RATIO); c.height = Math.ceil(h * RATIO);
      const g = c.getContext('2d'); g.scale(RATIO, RATIO);
      return [c, g];
    }
    const imageOf = ([c, g]) => g.getImageData(0, 0, c.width, c.height);
    function roundRect(g, x, y, w, h, r) {
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    }
    // pin con la punta en (15, alto-2); el ícono del tipo adentro
    function drawPin(g, color, glyph, dashed, small) {
      const r = small ? 8.5 : 11, cx = 15, cy = r + 2, tip = small ? 25 : 31;
      g.beginPath(); g.moveTo(cx, tip);
      g.bezierCurveTo(cx - r * 0.55, tip - r * 0.8, cx - r, cy + r * 0.7, cx - r, cy);
      g.arc(cx, cy, r, Math.PI, 0);
      g.bezierCurveTo(cx + r, cy + r * 0.7, cx + r * 0.55, tip - r * 0.8, cx, tip);
      g.closePath();
      g.fillStyle = '#111418'; g.fill();
      g.lineWidth = 2; g.strokeStyle = color; g.setLineDash(dashed ? [3, 2] : []); g.stroke(); g.setLineDash([]);
      g.fillStyle = color; g.font = '700 ' + (small ? 10 : 13) + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(glyph, cx, cy + 0.5);
      return tip + 2;
    }
    function measure(text, font) { const g = canvas(1, 1)[1]; g.font = font; return Math.ceil(g.measureText(text).width); }
    /** Genera el ícono que pide el mapa: 'p|tipo|color|punteado|chico', 'l|id' (pin con nombre), 'z|id|grande' (etiqueta de zona) */
    function makeImage(key) {
      const parts = key.split('|');
      if (parts[0] === 'p') {
        const small = parts[4] === '1', cv = canvas(30, small ? 27 : 33);
        drawPin(cv[1], parts[2], (D.TIPOS[parts[1]] || {}).icon || '•', parts[3] === '1', small);
        return imageOf(cv);
      }
      const p = placeById.get(parts[1]);
      if (!p) return null;
      if (parts[0] === 'l') {
        const font = '600 11px ' + FONT, name = p.name.length > 34 ? p.name.slice(0, 33) + '…' : p.name;
        const tw = measure(name, font), small = !!p.clue, h = small ? 27 : 33;
        const cv = canvas(30 + 4 + tw + 12, h), g = cv[1];
        drawPin(g, colorOf(p), (D.TIPOS[p.type] || {}).icon || '•', p.prec === 'aprox', small);
        const cy = (small ? 8.5 : 11) + 2;
        roundRect(g, 32, cy - 9, tw + 12, 18, 4); g.fillStyle = 'rgba(15,17,20,.86)'; g.fill();
        g.fillStyle = '#e7e9ec'; g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name, 38, cy + 0.5);
        return imageOf(cv);
      }
      if (parts[0] === 'z') {
        const big = parts[2] === '1', dz = p.type === 'dz';
        const title = (dz ? '☣ ' : '') + p.name.toUpperCase(), sub = big && p.level ? 'Nv ' + p.level : '';
        const tf = '700 ' + (big ? 12 : 10) + 'px ' + FONT, sf = '500 10px ' + FONT;
        const w = Math.max(measure(title, tf) + (big ? 1.2 : 1) * title.length * 0.6, sub ? measure(sub, sf) : 0) + 16, h = sub ? 34 : (big ? 22 : 18);
        const cv = canvas(w, h), g = cv[1];
        roundRect(g, 0.5, 0.5, w - 1, h - 1, 5);
        g.fillStyle = dz ? 'rgba(60,10,12,.78)' : 'rgba(15,17,20,.62)'; g.fill();
        g.lineWidth = 1; g.strokeStyle = dz ? '#e5484d' : 'rgba(207,213,220,.3)'; g.stroke();
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = tf; g.fillStyle = dz ? '#ff9a9d' : '#e3e7eb';
        if ('letterSpacing' in g) g.letterSpacing = '0.6px';
        g.fillText(title, w / 2, sub ? 12 : h / 2 + 0.5);
        if (sub) { g.letterSpacing = '0px'; g.font = sf; g.fillStyle = '#8d97a3'; g.fillText(sub, w / 2, 25); }
        return imageOf(cv);
      }
      return null;
    }

    function featureOf(p) {
      const zone = p.type === 'zona' || p.type === 'dz';
      const color = colorOf(p);
      return {
        type: 'Feature', geometry: { type: 'Point', coordinates: p.at },
        properties: {
          id: p.id, type: p.type, color, zone, big: p.type === 'asentamiento' || p.type === 'fortaleza',
          icon: zone ? 'z|' + p.id + '|0' : 'p|' + p.type + '|' + color + '|' + (p.prec === 'aprox' ? 1 : 0) + '|' + (p.clue ? 1 : 0),
          iconL: zone ? 'z|' + p.id + '|1' : 'l|' + p.id,
          prio: PRIO[p.type] || 20, done: !!found[p.id]
        }
      };
    }
    const activeTypes = () => LAYERS.filter((k) => k !== 'mios' && st.layers[k]);
    function setupGL() {
      if (!map || glReady) return;
      map.addSource('pts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const anchor = ['case', ['get', 'zone'], 'center', 'bottom-left'];
      const offset = ['case', ['get', 'zone'], ['literal', [0, 0]], ['literal', [-15, 2]]];
      map.addLayer({ id: 'pts-dots', type: 'circle', source: 'pts', filter: ['!', ['get', 'zone']],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.4, 16, 4.2],
          'circle-color': ['get', 'color'], 'circle-stroke-color': '#0b0d10', 'circle-stroke-width': 1,
          'circle-opacity': ['case', ['get', 'done'], 0.35, 0.95], 'circle-stroke-opacity': ['case', ['get', 'done'], 0.35, 0.9]
        } });
      map.addLayer({ id: 'pts-pins', type: 'symbol', source: 'pts', filter: ['!', ['get', 'zone']],
        layout: {
          'icon-image': ['step', ['zoom'], ['get', 'icon'], 14.6, ['case', ['get', 'big'], ['get', 'iconL'], ['get', 'icon']], 16, ['get', 'iconL']],
          'icon-anchor': anchor, 'icon-offset': offset, 'icon-allow-overlap': false, 'icon-padding': 1, 'symbol-sort-key': ['get', 'prio']
        },
        paint: { 'icon-opacity': ['case', ['get', 'done'], 0.45, 1] } });
      map.addLayer({ id: 'pts-zones', type: 'symbol', source: 'pts', filter: ['get', 'zone'],
        layout: { 'icon-image': ['step', ['zoom'], ['get', 'icon'], 14.6, ['get', 'iconL']], 'icon-anchor': 'center', 'icon-allow-overlap': false, 'icon-padding': 2, 'symbol-sort-key': ['get', 'prio'] },
        paint: { 'icon-opacity': ['interpolate', ['linear'], ['zoom'], 15.5, 1, 16.5, 0.6] } });
      map.addLayer({ id: 'pts-sel-ring', type: 'circle', source: 'pts', filter: ['==', ['get', 'id'], ''],
        paint: { 'circle-radius': 8, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ff7a1a', 'circle-stroke-width': 2.5 } });
      map.addLayer({ id: 'pts-sel', type: 'symbol', source: 'pts', filter: ['==', ['get', 'id'], ''],
        layout: { 'icon-image': ['get', 'iconL'], 'icon-anchor': anchor, 'icon-offset': offset, 'icon-allow-overlap': true, 'icon-ignore-placement': true } });
      glReady = true;
    }
    function clearMarkers() { while (markerObjs.length) markerObjs.pop().marker.remove(); }
    // tus marcadores: HTML, arrastrables
    function addMarker(item) {
      const c = CAT[item.cat] || CAT.nota;
      const node = el('button', { class: 'mp-pin mp-mine' + (item.done ? ' done' : ''), title: item.name, 'aria-label': item.name }, el('span', null, el('i', null, c.icon)));
      const marker = new window.maplibregl.Marker({ element: node, anchor: 'bottom', draggable: true }).setLngLat(item.at).addTo(map);
      node.addEventListener('click', (e) => { e.stopPropagation(); if (!adding) openMark(item.id); });
      marker.on('dragend', () => {
        const m = marks.find((x) => x.id === item.id); if (!m) return;
        const ll = marker.getLngLat(); m.at = [+ll.lng.toFixed(6), +ll.lat.toFixed(6)]; saveMarks();
      });
      markerObjs.push({ marker, item, node });
    }
    function drawMarkers() {
      if (!map) return;
      placeById.clear();
      const list = allPlaces().filter((p) => p.city === st.city);
      list.forEach((p) => placeById.set(p.id, p));
      if (glReady) map.getSource('pts').setData({ type: 'FeatureCollection', features: list.map(featureOf) });
      clearMarkers();
      if (st.layers.mios) marks.filter((m) => m.city === st.city).forEach((m) => addMarker(Object.assign({ mine: true, type: 'mios' }, m)));
      applyVisibility();
    }
    function applyVisibility() {
      for (const o of markerObjs) o.node.classList.toggle('sel', o.item.id === selectedId);
      if (!glReady) return;
      const types = ['in', ['get', 'type'], ['literal', activeTypes()]];
      map.setFilter('pts-dots', ['all', ['!', ['get', 'zone']], types]);
      map.setFilter('pts-pins', ['all', ['!', ['get', 'zone']], types]);
      map.setFilter('pts-zones', ['all', ['get', 'zone'], types]);
      const sel = ['all', ['==', ['get', 'id'], placeById.has(selectedId) ? selectedId : ''], types];
      map.setFilter('pts-sel', sel);
      map.setFilter('pts-sel-ring', ['all', sel, ['!', ['get', 'zone']]]);
    }
    /** Lugar bajo un punto de la pantalla (primero el seleccionado, después etiquetas, pines y puntitos) */
    function placeAt(point) {
      if (!glReady) return null;
      const pad = app.isNarrow() ? 12 : 5;
      const bbox = [[point.x - pad, point.y - pad], [point.x + pad, point.y + pad]];
      for (const lid of ['pts-sel', 'pts-zones', 'pts-pins', 'pts-dots']) {
        const f = map.queryRenderedFeatures(bbox, { layers: [lid] });
        if (f.length) return placeById.get(f[0].properties.id) || null;
      }
      return null;
    }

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
        saveFound(); drawLayers(); drawMarkers();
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
      // para pruebas automáticas: acceso al mapa y a los lugares cargados
      mapEl.bdo = { map: () => map, place: (id) => placeById.get(id), open: (id) => { const p = placeById.get(id); if (p) openPlace(p); }, ids: () => [...placeById.keys()] };
      if (!st.cam[st.city]) map.jumpTo(camFor(st.city));
      map.on('styleimagemissing', (e) => {
        if (map.hasImage(e.id)) return;
        const img = makeImage(e.id);
        if (img) map.addImage(e.id, img, { pixelRatio: RATIO });
      });
      map.on('load', () => { if (!alive) return; setupGL(); drawMarkers(); });
      map.on('moveend', rememberCam);
      // escritorio: nombre al pasar el mouse y cursor de mano sobre los puntos
      let hoverPt = null, hoverRaf = false;
      map.on('mousemove', (e) => {
        hoverPt = e.point;
        if (hoverRaf) return;
        hoverRaf = true;
        requestAnimationFrame(() => {
          hoverRaf = false;
          const pt = hoverPt;
          if (!alive || !map || !pt) return;
          const p = placeAt(pt);
          map.getCanvas().style.cursor = p ? 'pointer' : (adding ? 'crosshair' : '');
          if (p && p.type !== 'zona' && p.type !== 'dz') { tip.hidden = false; tip.textContent = p.name; tip.style.left = pt.x + 'px'; tip.style.top = pt.y + 'px'; }
          else tip.hidden = true;
        });
      });
      map.on('mouseout', () => { tip.hidden = true; });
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
        const hit = placeAt(e.point);
        if (hit) { openPlace(hit); return; }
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
