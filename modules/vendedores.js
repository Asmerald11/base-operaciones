/* Módulo: Vendedores semanales — lo que venden los vendedores esta semana, con filtros y alertas.
   Datos: recopilados por Ruben Alamina (rubenalamina.mx) y espejados en GitHub por mxswat. */
(function () {
  const REPO = 'mxswat/mx-division-builds';
  const RAW = 'https://raw.githubusercontent.com/' + REPO + '/master/public/vendors/';
  const isList = (p) => Array.isArray(p) && p.length > 0;

  // Fuentes por conjunto de datos, en orden de preferencia
  function sourcesFor(file) {
    const github = {
      label: 'GitHub (espejo de mxswat)',
      url: RAW + file + '.json',
      validate: isList,
      updatedAt: () => App.data.githubFileDate(REPO, 'public/vendors/' + file + '.json')
    };
    const pages = {
      label: 'Sitio de mxswat',
      url: 'https://mxswat.github.io/mx-division-builds/vendors/' + file + '.json',
      validate: isList,
      updatedAt: () => App.data.githubFileDate(REPO, 'vendors/' + file + '.json', 'gh-pages')
    };
    const ruben = [
      { label: 'rubenalamina.mx', url: 'https://rubenalamina.mx/division/' + file + '.json', validate: isList, timeout: 5000 },
      { label: 'rubenalamina.mx', url: 'http://rubenalamina.mx/division/' + file + '.json', validate: isList, timeout: 5000 }
    ];
    // 1° lo que dejó el robot en data/ (sin bloqueos del navegador). Después, las fuentes directas.
    const robot = App.site.robotSources('vendors/' + file + '.json', isList, { updatedAt: () => App.site.robotChangedAt('vendors/' + file + '.json') });
    // Los mods solo se mantienen al día en el sitio publicado (no en el repo): se prueba primero la fuente original
    return [...robot, ...(file === 'mods' ? [...ruben, pages, github] : [github, pages, ...ruben])];
  }

  const DATASETS = [
    { key: 'vendors-weapons', file: 'weapons', label: 'Armas' },
    { key: 'vendors-gear', file: 'gear', label: 'Equipo' },
    { key: 'vendors-mods', file: 'mods', label: 'Mods' }
  ];

  const RARITY = {
    'header-he': { label: 'High End', cls: 'r-he' },
    'header-named': { label: 'Named', cls: 'r-named' },
    'header-gs': { label: 'Gear Set', cls: 'r-gs' },
    'header-exotic': { label: 'Exótico', cls: 'r-exotic' },
    'header-offensive': { label: 'Mod ofensivo', cls: 'r-off' },
    'header-defensive': { label: 'Mod defensivo', cls: 'r-def' },
    'header-utility': { label: 'Mod utilidad', cls: 'r-util' }
  };

  const SLOT_ES = { Mask: 'Máscara', Chest: 'Chaleco', Backpack: 'Mochila', Gloves: 'Guantes', Holster: 'Funda', Kneepads: 'Rodilleras' };

  /* --- Limpieza de los textos con HTML que trae la fuente --- */
  const parser = new DOMParser();
  const plain = (html) => (parser.parseFromString(String(html || ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
  function parseAttrs(html) {
    return String(html || '').split(/<br\s*\/?>/i).map((part) => {
      const m = part.match(/icon-(offensive|defensive|utility|weapons)/);
      return { cat: m ? m[1] : 'neutral', text: plain(part) };
    }).filter((a) => a.text && a.text !== '-');
  }
  const weaponType = (attr) => {
    const m = attr.match(/(Assault Rifle|Rifle|MMR|SMG|LMG|Shotgun|Pistol) Damage/);
    return m ? m[1] : 'Otra';
  };

  function normalize(kind, raw) {
    const r = RARITY[raw.rarity] || { label: plain(raw.rarity) || '—', cls: 'r-he' };
    const base = { kind, name: plain(raw.name), vendor: plain(raw.vendor), rarity: r.label, rarityCls: r.cls, stats: [], attrs: [], talent: '', mods: '', slot: '', brand: '', wtype: '' };
    if (kind === 'weapon') {
      base.attrs = [raw.attribute1, raw.attribute2, raw.attribute3].flatMap(parseAttrs);
      base.wtype = base.attrs[0] ? weaponType(base.attrs[0].text) : 'Otra';
      base.stats = [['Daño', plain(raw.dmg)], ['RPM', plain(raw.rpm)], ['Cargador', plain(raw.mag)]];
      base.talent = plain(raw.talent);
    } else if (kind === 'gear') {
      base.slot = plain(raw.slot);
      base.brand = plain(raw.brand);
      base.attrs = [...parseAttrs(raw.core).map((a) => Object.assign(a, { core: true })), ...parseAttrs(raw.attributes)];
      base.stats = [['Armadura', plain(raw.armor)]];
      base.talent = plain(raw.talents) === '-' ? '' : plain(raw.talents);
      base.mods = plain(raw.mods) === '-' ? '' : plain(raw.mods);
    } else {
      base.attrs = parseAttrs(raw.attributes);
    }
    base.search = [base.name, base.vendor, base.rarity, base.slot, SLOT_ES[base.slot] || '', base.brand, base.wtype, base.talent, ...base.attrs.map((a) => a.text)].join(' ').toLowerCase();
    return base;
  }

  App.register({
    id: 'vendedores',
    name: 'Vendedores semanales',
    icon: '🛒',
    description: 'Lo que venden los vendedores esta semana, con filtros y alertas',
    order: 20,

    render(container, { store, app }) {
      const el = app.el;
      const state = Object.assign({ tab: 'all', q: '', vendor: '', rarity: '', slot: '', wtype: '', onlyAlerts: false }, store.get('filters', {}));
      let alerts = store.get('alerts', ['Striker', 'Obliterate', 'Determined']);
      let items = [];
      let meta = [];
      let alive = true;

      const saveFilters = () => store.set('filters', state);
      const matchesAlert = (it) => alerts.some((a) => it.search.includes(a.toLowerCase()));

      /* --- Estructura --- */
      const statusBox = el('div', { class: 'card stack' });
      const tabs = el('div', { class: 'tabs' });
      const filtersRow = el('div', { class: 'filters' });
      const alertsBox = el('div', { class: 'card stack' });
      const summary = el('div', { class: 'muted small', style: { margin: '14px 0 8px' } });
      const list = el('div', { class: 'grid vendor-grid' });

      container.append(statusBox, alertsBox,
        el('div', { class: 'card stack', style: { marginTop: '14px' } }, tabs, filtersRow),
        summary, list);

      /* --- Carga de datos --- */
      async function load(force, silent) {
        if (!silent) statusBox.replaceChildren(el('p', { class: 'muted', style: { margin: 0 } }, force ? 'Actualizando…' : 'Cargando datos de vendedores…'));
        await App.site.robotMeta(force);
        const results = await Promise.all(DATASETS.map((ds) =>
          app.data.load(ds.key, sourcesFor(ds.file), { force, ttlHours: 6 })
            .then((res) => ({ ds, res }))
            .catch((error) => ({ ds, error }))));
        if (!alive) return;
        // En la actualización automática solo se redibuja si algo cambió (así no te mueve los filtros)
        const changed = !silent || results.some((r) => r.res && r.res.changed) || results.some((r) => r.error);
        meta = results;
        if (!changed) { drawStatus(); return; }

        items = [];
        for (const { ds, res } of results) {
          if (!res) continue;
          const kind = ds.file === 'weapons' ? 'weapon' : ds.file === 'gear' ? 'gear' : 'mod';
          for (const raw of res.data) {
            try { items.push(normalize(kind, raw)); } catch (e) { /* fila rara: se ignora */ }
          }
        }
        drawStatus();
        drawFilters();
        draw();
        if (force && !silent) app.toast('Datos actualizados.', 'ok');
        if (silent) app.toast('Vendedores: hay datos nuevos.', 'ok');
      }

      function drawStatus() {
        let anyOld = false;
        const rows = meta.map(({ ds, res, error }) => {
          if (error) return el('div', { class: 'status-row bad' }, el('strong', null, ds.label), ' — no se pudo descargar. ', el('span', { class: 'muted small' }, error.message));
          const old = app.data.daysSince(res.updatedAt) > 8;
          anyOld = anyOld || old;
          return el('div', { class: 'status-row' + (old ? ' warn' : ' good') },
            el('strong', null, ds.label + ': ' + res.data.length), ' · ',
            res.updatedAt ? new Date(res.updatedAt).toLocaleDateString('es-AR') + ' (' + app.data.ago(res.updatedAt) + ')' : 'fecha desconocida',
            el('span', { class: 'muted small' }, ' · ' + res.source),
            res.offline ? el('span', { class: 'tag', style: { marginLeft: '6px' } }, 'sin conexión: copia guardada') : null);
        });
        app.fill(statusBox, 
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('h2', { style: { margin: 0 } }, 'Estado de los datos'),
            el('button', { class: 'btn btn-sm', onclick: () => load(true) }, '↻ Actualizar ahora')),
          el('div', { class: 'status-grid' }, rows),
          anyOld ? el('p', { class: 'small', style: { margin: 0, color: 'var(--a-util)' } },
            '⚠ Los datos en amarillo tienen más de una semana. El reset es los martes y la fuente la carga la comunidad a mano: puede venir atrasada. Tomalos como referencia.') : null,
          el('p', { class: 'muted small', style: { margin: 0 } }, 'Fuente: Ruben Alamina (rubenalamina.mx), espejada por mxswat. Publicada en GitHub, el robot la trae cada 3 horas y la página la vuelve a leer al abrirse y cada tanto.'));
      }

      /* --- Alertas: palabras que te interesan (sets, talentos, atributos) --- */
      function drawAlerts() {
        const input = el('input', { type: 'text', placeholder: 'Agregar alerta: set, marca, talento o atributo (ej: Critical Hit Chance)' });
        const add = () => {
          const v = input.value.trim();
          if (!v || alerts.some((a) => a.toLowerCase() === v.toLowerCase())) return;
          alerts.push(v); store.set('alerts', alerts); drawAlerts(); draw();
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
        const hits = items.filter(matchesAlert).length;
        alertsBox.replaceChildren(
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('h2', { style: { margin: 0 } }, '★ Alertas'),
            el('span', { class: hits ? 'tag tag-hot' : 'tag' }, hits + ' coincidencias esta semana')),
          el('div', { class: 'row' }, alerts.length ? alerts.map((a) =>
            el('span', { class: 'chip' }, a,
              el('button', { class: 'chip-x', title: 'Quitar', onclick: () => { alerts = alerts.filter((x) => x !== a); store.set('alerts', alerts); drawAlerts(); draw(); } }, '×')))
            : el('span', { class: 'muted small' }, 'Sin alertas. Agregá palabras para marcar lo que te interesa.')),
          el('div', { class: 'row' }, el('div', { style: { flex: 1 } }, input), el('button', { class: 'btn', onclick: add }, 'Agregar')));
      }

      /* --- Filtros --- */
      function select(label, key, options) {
        const s = el('select', { 'aria-label': label, onchange: (e) => { state[key] = e.target.value; saveFilters(); draw(); } },
          el('option', { value: '' }, label + ': todos'),
          options.map((o) => el('option', { value: o, selected: state[key] === o }, SLOT_ES[o] || o)));
        return s;
      }
      const uniq = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b));

      function drawFilters() {
        const tabDefs = [['all', 'Todo'], ['weapon', 'Armas'], ['gear', 'Equipo'], ['mod', 'Mods']];
        tabs.replaceChildren(...tabDefs.map(([id, label]) =>
          el('button', { class: 'tab' + (state.tab === id ? ' active' : ''), onclick: () => { state.tab = id; saveFilters(); drawFilters(); draw(); } },
            label + ' (' + (id === 'all' ? items.length : items.filter((i) => i.kind === id).length) + ')')));

        const pool = items.filter((i) => state.tab === 'all' || i.kind === state.tab);
        const search = el('input', { type: 'search', placeholder: 'Buscar nombre, talento, marca, atributo…', value: state.q,
          oninput: (e) => { state.q = e.target.value; saveFilters(); draw(); } });
        const onlyAlerts = el('label', { class: 'check' },
          el('input', { type: 'checkbox', checked: state.onlyAlerts, onchange: (e) => { state.onlyAlerts = e.target.checked; saveFilters(); draw(); } }),
          ' Solo alertas');

        app.fill(filtersRow, 
          el('div', { class: 'f-search' }, search),
          select('Vendedor', 'vendor', uniq(pool.map((i) => i.vendor))),
          select('Rareza', 'rarity', uniq(pool.map((i) => i.rarity))),
          state.tab !== 'weapon' && state.tab !== 'mod' ? select('Pieza', 'slot', uniq(pool.map((i) => i.slot))) : null,
          state.tab !== 'gear' && state.tab !== 'mod' ? select('Tipo de arma', 'wtype', uniq(pool.map((i) => i.wtype))) : null,
          onlyAlerts,
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
            Object.assign(state, { q: '', vendor: '', rarity: '', slot: '', wtype: '', onlyAlerts: false });
            saveFilters(); drawFilters(); draw();
          } }, 'Limpiar filtros'));
      }

      /* --- Tarjetas --- */
      function card(it) {
        const hot = matchesAlert(it);
        return el('div', { class: 'card vcard ' + it.rarityCls + (hot ? ' hot' : '') },
          el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' } },
            el('div', { style: { minWidth: 0 } },
              el('h3', { style: { margin: 0 } }, (hot ? '★ ' : '') + it.name),
              el('div', { class: 'muted small' }, [it.rarity, SLOT_ES[it.slot] || it.slot, it.brand, it.kind === 'weapon' ? it.wtype : ''].filter(Boolean).join(' · '))),
            el('button', { class: 'tag vendor-tag', title: 'Filtrar por este vendedor', onclick: () => { state.vendor = it.vendor; saveFilters(); drawFilters(); draw(); } }, it.vendor)),
          it.stats.length ? el('div', { class: 'row small' }, it.stats.filter((s) => s[1]).map(([k, v]) => el('span', null, el('span', { class: 'muted' }, k + ' '), v))) : null,
          el('ul', { class: 'attrs' }, it.attrs.map((a) => el('li', { class: 'attr a-' + a.cat }, (a.core ? 'Núcleo: ' : '') + a.text))),
          it.talent ? el('div', { class: 'small' }, el('span', { class: 'muted' }, 'Talento: '), el('strong', null, it.talent)) : null,
          it.mods ? el('div', { class: 'small muted' }, 'Ranura de mod: ' + it.mods) : null);
      }

      function draw() {
        drawAlerts();
        const q = state.q.trim().toLowerCase();
        const visible = items.filter((i) =>
          (state.tab === 'all' || i.kind === state.tab) &&
          (!state.vendor || i.vendor === state.vendor) &&
          (!state.rarity || i.rarity === state.rarity) &&
          (!state.slot || i.slot === state.slot) &&
          (!state.wtype || i.wtype === state.wtype) &&
          (!state.onlyAlerts || matchesAlert(i)) &&
          (!q || q.split(/\s+/).every((w) => i.search.includes(w))));
        visible.sort((a, b) => (matchesAlert(b) - matchesAlert(a)) || a.vendor.localeCompare(b.vendor) || a.name.localeCompare(b.name));
        summary.textContent = 'Mostrando ' + visible.length + ' de ' + items.length + ' ítems';
        list.replaceChildren(...(visible.length ? visible.map(card)
          : [el('p', { class: 'muted' }, items.length ? 'Nada coincide con esos filtros.' : 'No hay datos cargados.')]));
      }

      load(false);
      const off = app.on('refresh', () => load(true, true));
      return () => { alive = false; off(); };
    }
  });
})();
