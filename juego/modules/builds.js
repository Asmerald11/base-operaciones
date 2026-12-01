/* Módulo: Builds — armá un build completo (6 piezas + 3 armas) con el mismo editor del Comparador.
   0.6.0: esqueleto. Lista de builds, ranuras, inventario compartido y resumen de núcleos, atributos y bonos.
   Próximas: daño por arma con el build como contexto, reloj SHD, especialización y conexión con el Comparador. */
App.register({
  id: 'builds',
  name: 'Builds',
  icon: '🧩',
  description: 'Armá builds completos: 6 piezas, 3 armas, bonos de marca y set',
  order: 25,

  render(container, { store, app }) {
    const el = app.el;
    const td2 = App.td2;
    let cat = null, model = null, ed = null, handle = null, opt = null;
    let alive = true;

    const MB = App.misBuilds;      // datos de builds compartidos (core/mis-builds.js)
    const WEAPON_SLOTS = MB.WEAPON_SLOTS;
    // contra qué le pegás y qué talentos condicionales contás como activos (se guarda por build)
    const SIT_DEFAULT = MB.SIT_DEFAULT;
    // especialización del build: cuál es y qué nodos del árbol están activos (por defecto, el universal completo)
    const SP = App.specs;
    const newSpec = () => ({ name: '', nodes: SP.fullTree('') });
    // el reloj SHD es de la cuenta: vale para todos los builds
    const watch = MB.watchGet();
    const saveWatch = () => store.set('watch', watch);
    const WEAPON_SLOT_ES = { primary: 'Arma principal', secondary: 'Arma secundaria', sidearm: 'Pistola' };
    const LONG_GUNS = td2.WEAPON_TYPES.filter((t) => t !== 'Pistol');
    const typesFor = (ws) => ws === 'sidearm' ? ['Pistol'] : LONG_GUNS;

    /* ---------- Estado ---------- */
    const emptyBuild = (name) => ({
      id: app.uid(), name, created: Date.now(), updated: Date.now(),
      gear: Object.fromEntries(td2.SLOTS.map((s) => [s, null])),
      weapons: Object.fromEntries(WEAPON_SLOTS.map((w) => [w, null])),
      situation: Object.assign({}, SIT_DEFAULT),
      spec: newSpec()
    });
    let builds = store.get('list', []);
    const st = Object.assign({ current: null, sel: 'gear:Chest' }, store.get('state', {}));
    for (const b of builds) MB.upgrade(b);

    /* ---------- Reloj SHD y especialización: bonos fuera del equipo ---------- */
    const watchVals = () => MB.watchVals(watch);
    const specBonuses = (b) => SP.bonuses(b.spec);
    const optsFor = (b) => MB.opts(b, watch);

    const current = () => builds.find((b) => b.id === st.current) || null;
    const saveAll = () => {
      const b = current();
      if (b) b.updated = Date.now();
      store.set('list', builds);
      store.set('state', st);
    };
    const selParts = () => { const [kind, key] = st.sel.split(':'); return { kind, key }; };
    const isSpecSel = () => st.sel === 'spec:main';
    const pieceAt = (b, kind, key) => kind === 'gear' ? b.gear[key] : b.weapons[key];
    const setPiece = (b, kind, key, v) => { if (kind === 'gear') b.gear[key] = v; else b.weapons[key] = v; };
    const itemOf = (kind, p) => p ? (kind === 'gear' ? model.gearItem(p.key) : model.weaponItem(p.key)) : null;
    const slotName = (kind, key) => kind === 'gear' ? td2.SLOT_ES[key] : WEAPON_SLOT_ES[key];

    /* ---------- Regla del juego: un exótico de armadura y un exótico de arma ---------- */
    function exoticsIn(b, kind) {
      return (kind === 'gear' ? td2.SLOTS : WEAPON_SLOTS)
        .map((k) => ({ key: k, piece: pieceAt(b, kind, k) }))
        .filter((x) => { const it = itemOf(kind, x.piece); return it && it.quality === 'Exotic'; });
    }
    /** Motivo por el que no se puede poner un exótico en esta ranura (o null) */
    function exoticBlock(b, kind, key) {
      const other = exoticsIn(b, kind).find((x) => x.key !== key);
      return other ? 'Ya tenés un exótico: ' + other.piece.name + ' (' + slotName(kind, other.key) + ')' : null;
    }

    /* ---------- Estructura ---------- */
    const infoBox = el('div', { class: 'card stack' }, el('p', { class: 'muted', style: { margin: 0 } }, 'Cargando catálogo de ítems…'));
    const header = el('div', { class: 'card stack', style: { marginTop: '14px' } });
    const slotsCol = el('div', { class: 'card bld-slots' });
    const editorCol = el('div', { class: 'card bld-editor' });
    const summaryCol = el('div', { class: 'card bld-summary' });
    const grid = el('div', { class: 'bld-grid' }, slotsCol, editorCol, summaryCol);
    const advisorBox = el('div', { class: 'card bld-advisor', style: { marginTop: '14px' } });
    container.classList.add('view-wide');
    // en el celular se ve una parte por vez: Ranuras · Editor · Resumen · Asesor
    const mTabsBox = el('div', { class: 'm-tabs-wrap' });
    const wrap = el('div', { class: 'bld-wrap' }, grid, advisorBox);
    container.append(infoBox, header, mTabsBox, wrap);
    st.mview = st.mview || 'slots';
    function drawMobileTabs() {
      wrap.dataset.mview = st.mview;
      const b = current();
      mTabsBox.hidden = !b;
      if (!b) return;
      const { kind, key } = selParts();
      const selName = isSpecSel() ? 'Especialización' : (kind === 'gear' ? td2.SLOT_ES[key] : WEAPON_SLOT_ES[key]);
      app.fill(mTabsBox, app.mtabs([['slots', 'Ranuras', ''], ['editor', 'Editor', selName], ['summary', 'Resumen', ''], ['advisor', 'Asesor', '']], st.mview, (k) => goView(k)));
    }
    /** Cambia de pestaña (solo se nota en el celular) */
    function goView(k) {
      st.mview = k; store.set('state', st); drawMobileTabs();
      app.scrollUnder(wrap, mTabsBox);
    }

    /* ---------- Lista de builds ---------- */
    function drawHeader() {
      const b = current();
      const sel = el('select', { onchange: (e) => { st.current = e.target.value; saveAll(); draw(); } },
        builds.map((x) => el('option', { value: x.id }, x.name)));
      sel.value = b ? b.id : '';
      const create = () => {
        const name = prompt('Nombre del build:', 'Build ' + (builds.length + 1));
        if (name === null) return;
        const nb = emptyBuild(name.trim() || 'Build ' + (builds.length + 1));
        builds.push(nb); st.current = nb.id; st.sel = 'gear:Chest'; saveAll(); draw();
      };
      app.fill(header,
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          b ? el('div', { class: 'row' }, el('strong', null, 'Build'), sel) : el('strong', null, 'Todavía no tenés builds'),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-sm', onclick: create }, '+ Nuevo'),
            b ? el('button', { class: 'btn btn-sm', onclick: () => {
              const copy = JSON.parse(JSON.stringify(b));
              Object.assign(copy, { id: app.uid(), name: b.name + ' (copia)', created: Date.now() });
              builds.push(copy); st.current = copy.id; saveAll(); draw(); app.toast('Build duplicado.', 'ok');
            } }, 'Duplicar') : null,
            b ? el('button', { class: 'btn btn-sm', onclick: () => {
              const name = prompt('Nuevo nombre:', b.name);
              if (name === null || !name.trim()) return;
              b.name = name.trim(); saveAll(); drawHeader();
            } }, 'Renombrar') : null,
            b ? el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => {
              if (!confirm('¿Borrar el build "' + b.name + '"? No se puede deshacer.')) return;
              builds = builds.filter((x) => x.id !== b.id);
              st.current = builds.length ? builds[0].id : null; saveAll(); draw();
            } }, 'Borrar') : null)),
        b ? null : el('p', { class: 'muted small', style: { margin: 0 } }, 'Creá un build y cargá cada ranura desde el catálogo o desde tu inventario (las piezas que guardaste en el Comparador).'));
    }

    /* ---------- Ranuras ---------- */
    function slotCard(b, kind, key) {
      const piece = pieceAt(b, kind, key);
      const item = piece ? (kind === 'gear' ? model.gearItem(piece.key) : model.weaponItem(piece.key)) : null;
      const label = kind === 'gear' ? td2.SLOT_ES[key] : WEAPON_SLOT_ES[key];
      const T = piece ? (kind === 'gear' ? model.gearTotals(piece) : model.weaponTotals(piece)) : null;
      const q = T ? T.quality : null;
      const selected = st.sel === kind + ':' + key;
      return el('button', {
        class: 'bld-slot' + (selected ? ' active' : '') + (piece ? '' : ' empty'),
        onclick: () => {
          st.sel = kind + ':' + key; saveAll(); drawSlots(); drawEditor();
          // en celular el editor queda debajo de la lista: lo traemos a la vista
          if (app.isNarrow()) goView('editor');
        }
      },
        el('span', { class: 'bld-slot-label' }, label),
        piece ? el('span', { class: 'bld-slot-name' }, piece.name) : el('span', { class: 'muted small' }, 'vacía'),
        piece && item ? el('span', { class: 'bld-slot-meta' },
          el('span', { class: 'tag q-' + item.quality.replace(/\s/g, '') }, td2.QUALITY_ES[item.quality] || item.quality),
          model.isProto(piece, item) ? el('span', { class: 'tag q-Prototype' }, 'Proto') : null,
          kind === 'gear' ? coreDots(piece) : el('span', { class: 'muted small' }, td2.WEAPON_ES[item.type] || item.type),
          q !== null ? el('span', { class: 'pct ' + (q >= 95 ? 'p-top' : q >= 80 ? 'p-good' : 'p-low') }, q + '%') : null) : null);
    }
    const coreDots = (piece) => el('span', { class: 'bld-cores' },
      piece.cores.filter((c) => c.stat).map((c) => el('span', { class: 'a-dot t-' + (td2.CORE_TYPE[c.stat] || model.typeOf(c.stat)), title: c.stat })));

    function drawSlots() {
      const b = current();
      if (!b) { app.fill(slotsCol, el('p', { class: 'muted small' }, 'Sin build.')); return; }
      app.fill(slotsCol,
        el('div', { class: 'stat-label' }, 'Equipo'),
        el('div', { class: 'bld-slot-list' }, td2.SLOTS.map((s) => slotCard(b, 'gear', s))),
        el('div', { class: 'stat-label', style: { marginTop: '12px' } }, 'Armas'),
        el('div', { class: 'bld-slot-list' }, WEAPON_SLOTS.map((w) => slotCard(b, 'weapon', w))),
        el('div', { class: 'stat-label', style: { marginTop: '12px' } }, 'Especialización'),
        el('div', { class: 'bld-slot-list' }, specCard(b)));
    }

    function specCard(b) {
      const sp = b.spec;
      const nodes = SP.allNodes(sp.name);
      const on = nodes.filter((n) => sp.nodes[n.id]).length;
      return el('button', {
        class: 'bld-slot' + (isSpecSel() ? ' active' : '') + (sp.name ? '' : ' empty'),
        onclick: () => {
          st.sel = 'spec:main'; saveAll(); drawSlots(); drawEditor();
          if (app.isNarrow()) goView('editor');
        }
      },
        el('span', { class: 'bld-slot-label' }, 'Especialización'),
        el('span', { class: 'bld-slot-name' }, sp.name || 'Ninguna'),
        el('span', { class: 'bld-slot-meta' }, el('span', { class: 'muted small' }, on + ' de ' + nodes.length + ' nodos activos')));
    }

    /* ---------- Editor de la ranura elegida ---------- */
    function drawEditor() {
      const b = current();
      handle = null;
      if (!b) { app.fill(editorCol, el('p', { class: 'muted' }, 'Creá un build para empezar.')); return; }
      if (isSpecSel()) { dmgBox = null; drawSpecEditor(b); return; }
      const { kind, key } = selParts();
      const piece = pieceAt(b, kind, key);
      const onReplace = (nb) => { setPiece(b, kind, key, nb); saveAll(); draw(); };
      const block = exoticBlock(b, kind, key);
      const disabled = (item) => item.quality === 'Exotic' && block ? block : null;
      handle = kind === 'gear'
        ? ed.gear(piece, { items: cat.gearItems.filter((i) => i.slot === key), onReplace, disabled,
            placeholder: 'Buscar ' + td2.SLOT_ES[key].toLowerCase() + ': nombre, marca o talento' })
        : ed.weapon(piece, { items: cat.weapons.filter((w) => typesFor(key).includes(w.type)), onReplace, disabled,
            placeholder: key === 'sidearm' ? 'Buscar pistola: nombre o talento' : 'Buscar arma: nombre, tipo, modelo o talento' });

      // inventario compartido
      const inv = kind === 'gear' ? App.inventario.forGear(key) : App.inventario.forWeapons(typesFor(key));
      const invSel = el('select', { onchange: (e) => {
        const entry = inv.find((x) => x.id === e.target.value);
        if (!entry) return;
        const nb = App.inventario.take(entry);
        if (kind === 'gear') App.piezas.upgradeGear(nb); else model.upgradeWeapon(nb);
        setPiece(b, kind, key, nb); saveAll(); draw(); app.toast('Cargada del inventario: ' + nb.name, 'ok');
      } }, el('option', { value: '' }, inv.length ? '— Cargar del inventario (' + inv.length + ') —' : 'Inventario vacío para esta ranura'),
        inv.map((x) => {
          const off = disabled(itemOf(kind, x.build) || { quality: '' });
          return el('option', { value: x.id, disabled: !!off, title: off || '' },
            x.build.name + (kind === 'weapon' ? ' · ' + (td2.WEAPON_ES[x.wtype] || x.wtype) : '') + (off ? ' — ya tenés un exótico' : ''));
        }));
      invSel.disabled = !inv.length;

      const item = piece ? (kind === 'gear' ? model.gearItem(piece.key) : model.weaponItem(piece.key)) : null;
      app.fill(editorCol,
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('h2', { style: { margin: 0 } }, kind === 'gear' ? td2.SLOT_ES[key] : WEAPON_SLOT_ES[key]),
          el('div', { class: 'row' },
            piece ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
              const name = prompt('Nombre para guardarla en el inventario:', piece.name);
              if (name === null) return;
              App.inventario.add({ mode: kind, slot: kind === 'gear' ? key : '', wtype: kind === 'weapon' && item ? item.type : '', build: piece, name: name.trim() || piece.name });
              app.toast('Guardada en el inventario.', 'ok');
            } }, '💾 Guardar en inventario') : null,
            piece ? el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => { setPiece(b, kind, key, null); saveAll(); draw(); } }, 'Quitar') : null)),
        invSel,
        handle.el,
        kind === 'weapon' && piece ? (dmgBox = el('div', { class: 'bld-dmg' })) : (dmgBox = null));
      handle.refresh();
      drawDamageBox();
    }

    /* ---------- Editor de la especialización: árbol de nodos ---------- */
    const TYPES_ES = (types) => types.map((t) => (td2.WEAPON_ES[t] || t).replace(/\s*\(.*\)/, '').toLowerCase() + 's').join(' y ');
    function specBonusText(list) {
      // agrupa iguales: los 7 "+15% daño de tipo" del universal se muestran juntos
      const types = list.filter((x) => /^(Assault Rifle|SMG|LMG|Rifle|Marksman Rifle|Shotgun|Pistol) Damage$/.test(x.stat) && !x.types);
      const rest = list.filter((x) => !types.includes(x));
      const out = [];
      if (types.length === 7 && types.every((x) => x.val === types[0].val)) out.push('+' + types[0].val + '% de daño a cada tipo de arma');
      else rest.unshift(...types);
      for (const x of rest) out.push('+' + x.val.toLocaleString('es-AR') + (td2.FLAT.has(x.stat) ? ' ' : '% ') + x.stat + (x.types ? ' (solo ' + TYPES_ES(x.types) + ')' : ''));
      return out;
    }

    function drawSpecEditor(b) {
      const sp = b.spec;
      const changed = (full) => { saveAll(); if (full) { drawSlots(); drawSpecEditor(b); drawSummary(); } else drawLive(); };
      const choose = (name) => {
        // conserva lo elegido en el universal; el árbol nuevo arranca completo
        const keep = Object.fromEntries(SP.UNIVERSAL.map((n) => [n.id, sp.nodes[n.id]]));
        sp.name = name;
        sp.nodes = Object.assign(SP.fullTree(name), keep);
        changed(true);
      };
      const nodeCard = (n) => {
        const on = !!sp.nodes[n.id];
        const other = (n.excl || []).map((x) => SP.allNodes(sp.name).find((m) => m.id === x)).filter(Boolean);
        return el('button', {
          class: 'spec-node' + (on ? ' on' : '') + (n.stats ? ' adds' : ''), 'aria-pressed': on ? 'true' : 'false',
          onclick: () => { SP.toggle(sp, n.id, !on); changed(true); }
        },
          el('span', { class: 'spec-check', 'aria-hidden': 'true' }, on ? '✓' : ''),
          el('span', { class: 'spec-body' },
            el('span', { class: 'spec-name' }, n.name),
            el('span', { class: 'muted small' }, n.desc),
            el('span', { class: 'spec-tags' },
              n.stats ? el('span', { class: 'tag spec-tag-adds' }, 'Suma al build') : null,
              n.note === 'grupo' ? el('span', { class: 'tag', title: 'Lo aprovecha el grupo; no cambia tus números' }, 'Grupo') : null,
              n.note === 'condicional' ? el('span', { class: 'tag', title: 'Depende de lo que hagas en combate; no se suma solo' }, 'Condicional') : null,
              other.length ? el('span', { class: 'tag', title: 'Solo uno de los dos puede estar activo' }, 'No va con ' + other.map((m) => m.name).join(', ')) : null)));
      };
      const section = (title, nodes) => nodes.length ? el('div', { class: 'spec-section' },
        el('div', { class: 'stat-label' }, title), el('div', { class: 'spec-grid' }, nodes.map(nodeCard))) : null;
      const tree = SP.TREES[sp.name] || [];
      const adds = specBonusText(specBonuses(b));
      app.fill(editorCol,
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('h2', { style: { margin: 0 } }, 'Especialización'),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-sm', onclick: () => { sp.nodes = SP.fullTree(sp.name); changed(true); } }, 'Árbol completo'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { sp.nodes = {}; changed(true); } }, 'Vaciar árbol'))),
        el('div', { class: 'tabs spec-tabs' },
          el('button', { class: 'tab tab-sm' + (!sp.name ? ' active' : ''), onclick: () => choose('') }, 'Ninguna'),
          SP.NAMES.map((n) => el('button', { class: 'tab tab-sm' + (sp.name === n ? ' active' : ''), onclick: () => choose(n) }, n))),
        el('div', { class: 'weak-box ok' }, el('strong', null, 'Suma al build: '), adds.length ? adds.join(' · ') : 'nada todavía'),
        section(SP.CAT_ES.universal, SP.UNIVERSAL),
        sp.name ? SP.CATS.map((c) => section(SP.CAT_ES[c], tree.filter((n) => n.cat === c))) : el('p', { class: 'muted small' }, 'Elegí una especialización para ver su árbol. El universal vale igual sin especialización.'),
        el('p', { class: 'muted small', style: { margin: 0 } }, 'Árbol según The Gear Spreadsheet. Solo los nodos marcados "Suma al build" cambian tus números; los de grupo y los condicionales quedan anotados.'));
    }

    /* ---------- Daño de las armas con este build ---------- */
    let dmgBox = null;
    const int = (v) => Math.round(v).toLocaleString('es-AR');
    const pct1 = (v) => (Math.round(v * 10) / 10).toLocaleString('es-AR') + '%';
    const damageFor = (b, ws) => model.buildDamage(b.gear, b.weapons[ws], optsFor(b));

    /** Panel completo del arma elegida, debajo del editor */
    function drawDamageBox() {
      if (!dmgBox) return;
      const b = current();
      const { key } = selParts();
      const d = damageFor(b, key);
      if (!d) { app.fill(dmgBox); return; }
      const row = (label, v, note) => el('div', { class: 'bld-dmg-row' }, el('span', null, label), el('strong', null, v), note ? el('span', { class: 'muted small' }, note) : null);
      app.fill(dmgBox,
        el('div', { class: 'stat-label' }, 'Daño con este build · ' + (b.situation.target === 'armor' ? 'contra armadura' : 'contra salud') + (b.situation.outOfCover ? ', fuera de cobertura' : '')),
        row('Cuerpo', int(d.body)), row('Crítico', int(d.crit)), row('Headshot', int(d.head)), row('Headshot crítico', int(d.headCrit)),
        row('Promedio por bala', int(d.avg), 'con ' + pct1(d.chc) + ' de crítico'),
        d.chcExcess > 0 ? el('div', { class: 'cr-warn' }, '⚠ Tu crítico llega a ' + pct1(d.chcRaw) + ': sobran ' + pct1(d.chcExcess) + ' por encima del tope de 60%. Conviene cambiarlo por daño crítico.') : null,
        row('Daño crítico total', pct1(d.chd)), row('Daño headshot total', pct1(d.hsd)),
        el('div', { class: 'cr-sep' }, 'Cargador y DPS'),
        row('Cargador', int(d.base.mag), 'balas'), row('RPM', int(d.base.rpm)), row('Recarga', (d.base.reload / 1000).toLocaleString('es-AR', { maximumFractionDigits: 2 }) + ' s'),
        row('Daño por cargador', int(d.perMag)), row('DPS en ráfaga', int(d.burst)), row('DPS sostenido', int(d.sustained), 'con recarga'),
        el('p', { class: 'muted small', style: { margin: 0 } }, 'Suma esta arma, las 6 piezas, los bonos de marca y set activos, el reloj SHD y la especialización. Los talentos condicionales cargalos en "Situación".'));
    }

    /* ---------- Resumen del build ---------- */
    function drawSummary() {
      // los desplegables conservan si estaban abiertos aunque el evento "toggle" todavía no haya llegado
      for (const d of summaryCol.querySelectorAll('details[data-k]')) st[d.dataset.k] = d.open;
      const b = current();
      if (!b) { app.fill(summaryCol, el('div', { class: 'cmp-mid-title' }, 'Resumen')); return; }
      const pieces = td2.SLOTS.map((s) => b.gear[s]).filter(Boolean);

      // núcleos por color
      const cores = { O: 0, D: 0, U: 0 };
      for (const p of pieces) for (const c of p.cores) if (c.stat) cores[td2.CORE_TYPE[c.stat] || model.typeOf(c.stat)]++;

      // atributos sumados (núcleos, atributos y mods de las 6 piezas)
      const totals = new Map();
      const qualities = [];
      for (const p of pieces) {
        const T = model.gearTotals(p);
        for (const [s, v] of T.totals) totals.set(s, (totals.get(s) || 0) + v);
        if (T.quality !== null) qualities.push(T.quality);
      }
      const order = (s) => 'ODU'.indexOf(td2.CORE_TYPE[s] || model.typeOf(s));
      const stats = [...totals.keys()].sort((x, y) => order(x) - order(y) || x.localeCompare(y));

      // marcas y sets: cuántas piezas de cada uno y qué bonos están activos
      const brandBlocks = model.brandCounts(b.gear).map(({ brand, n, tiers, isSet }) => {
        return el('div', { class: 'bld-brand' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('strong', null, brand), el('span', { class: 'muted small' }, n + ' pieza' + (n === 1 ? '' : 's') + (isSet ? ' · set' : ''))),
          tiers.length ? tiers.map((t) => el('div', { class: 'small bld-tier' + (t.on ? ' on' : '') },
            el('span', { class: 'bld-tier-n' }, t.pieces + (t.pieces === 1 ? ' pieza' : ' piezas')),
            el('span', null, t.bonuses.map((x) => '+' + x.val.toLocaleString('es-AR') + '% ' + x.stat).join(' · ') + (t.talent && !t.bonuses.length ? 'Talento: ' + t.talent.split('\n')[0] : '')))) : el('div', { class: 'muted small' }, 'Sin bonos en el catálogo.'));
      });

      // talentos
      const talents = [];
      for (const s of ['Chest', 'Backpack']) if (b.gear[s] && b.gear[s].talent) talents.push([td2.SLOT_ES[s], b.gear[s].talent]);
      for (const w of WEAPON_SLOTS) if (b.weapons[w] && b.weapons[w].talent) talents.push([WEAPON_SLOT_ES[w], b.weapons[w].talent]);

      const avg = qualities.length ? Math.round(qualities.reduce((a, x) => a + x, 0) / qualities.length) : null;

      // builds armados antes de la regla de exóticos
      const warns = [];
      for (const [kind, what] of [['gear', 'armadura'], ['weapon', 'arma']]) {
        const ex = exoticsIn(b, kind);
        if (ex.length > 1) warns.push('Tenés ' + ex.length + ' exóticos de ' + what + ' (' + ex.map((x) => x.piece.name).join(', ') + '). El juego deja equipar uno solo: quitá los que sobren.');
      }

      app.fill(summaryCol,
        el('div', { class: 'cmp-mid-title' }, 'Resumen'),
        warns.map((w) => el('div', { class: 'cr-warn bld-warn' }, '⚠ ' + w)),
        el('div', { class: 'bld-cores-row' },
          [['O', 'Daño de arma'], ['D', 'Armadura'], ['U', 'Skill Tier']].map(([t, label]) =>
            el('div', { class: 'bld-core-count' }, el('strong', null, String(cores[t])), el('span', { class: 'a-dot t-' + t + ' small' }, label)))),
        el('div', { class: 'small muted' }, pieces.length + ' de 6 piezas' + (avg !== null ? ' · tirada promedio ' + avg + '%' : '')),
        progressSection(b),
        damageSection(b),
        el('div', { class: 'cr-sep' }, 'Atributos sumados'),
        stats.length ? el('div', { class: 'bld-stats' }, stats.map((s) => el('div', { class: 'bld-stat' },
          el('span', { class: 'a-dot t-' + (td2.CORE_TYPE[s] || model.typeOf(s)) }, s), el('strong', null, td2.fmt(s, totals.get(s))))))
          : el('p', { class: 'muted small' }, 'Cargá piezas para ver la suma.'),
        el('div', { class: 'cr-sep' }, 'Marcas y sets'),
        brandBlocks.length ? brandBlocks : el('p', { class: 'muted small' }, 'Sin piezas de marca o set.'),
        el('div', { class: 'cr-sep' }, 'Talentos'),
        talents.length ? talents.map(([where, t]) => el('div', { class: 'bld-talent' }, el('span', { class: 'muted small' }, where), el('strong', null, t),
          el('span', { class: 'tal-tags' }, cat.talentTags(t).map((x) => el('span', { class: 'tag tal-' + x, title: App.danio.TALENT_TAGS[x].help }, App.danio.TALENT_TAGS[x].label)))))
          : el('p', { class: 'muted small' }, 'Sin talentos todavía.'),
        el('p', { class: 'muted small cmp-foot' }, 'Los atributos sumados son los de las piezas (núcleos, atributos y mods). Los bonos de marca y set se marcan activos según cuántas piezas tenés. Valores del reloj SHD: The Gear Spreadsheet.'));
    }

    /** Reloj SHD (de la cuenta) y especialización (del build) */
    function progressSection(b) {
      const changed = () => { saveAll(); saveWatch(); drawLive(); };
      const wSel = el('select', { onchange: (e) => { watch.mode = e.target.value; changed(); } },
        el('option', { value: 'max' }, 'Al máximo (nivel 1000)'), el('option', { value: 'custom' }, 'Personalizado'), el('option', { value: 'off' }, 'Sin reloj'));
      wSel.value = watch.mode;
      const custom = watch.mode === 'custom' ? el('details', { class: 'bld-sit', 'data-k': 'watchOpen', open: !!st.watchOpen, ontoggle: (e) => { st.watchOpen = e.target.open; store.set('state', st); } },
        el('summary', null, 'Ajustar valores del reloj'),
        el('div', { class: 'bld-watch' }, td2.WATCH.map((g) => el('div', { class: 'bld-watch-group' },
        el('div', { class: 'stat-label' }, g.group),
        g.stats.map(([stat, max]) => el('label', { class: 'bld-watch-row' }, el('span', { class: 'small' }, stat),
          el('input', { type: 'number', class: 'num', min: 0, max, step: 0.1, value: watch.vals[stat] !== undefined ? watch.vals[stat] : max,
            onchange: (e) => { watch.vals[stat] = Math.max(0, Math.min(max, Number(e.target.value) || 0)); e.target.value = watch.vals[stat]; changed(); } }),
          el('span', { class: 'muted small' }, '/ ' + max + '%'))))))) : null;

      const sp = b.spec;
      const specAdds = specBonusText(specBonuses(b));
      return [
        el('div', { class: 'cr-sep' }, 'Reloj SHD y especialización'),
        el('div', { class: 'bld-sit-grid' },
          el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Reloj SHD'), wSel),
          el('div', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Especialización'),
            el('button', { class: 'btn btn-sm', onclick: () => { st.sel = 'spec:main'; saveAll(); drawSlots(); drawEditor(); if (app.isNarrow()) goView('editor'); } }, (sp.name || 'Ninguna') + ' · editar árbol'))),
        custom,
        el('div', { class: 'muted small' }, specAdds.length ? 'Especialización: ' + specAdds.join(' · ') : 'La especialización no suma stats.'),
        el('div', { class: 'muted small' }, watch.mode === 'off' ? 'Sin bonos del reloj.' : 'Reloj: ' + Object.entries(watchVals()).filter(([s]) => /^(Weapon Damage|Headshot Damage|Critical|Reload)/.test(s)).map(([s, v]) => '+' + v + '% ' + s).join(' · ') + ' (y los defensivos, de habilidades y de manejo).')
      ];
    }

    /** Situación del build + daño resumido de cada arma */
    function damageSection(b) {
      const sit = b.situation;
      const changed = () => { saveAll(); drawLive(); };
      const target = el('select', { onchange: (e) => { sit.target = e.target.value; changed(); } },
        el('option', { value: 'armor' }, 'Armadura'), el('option', { value: 'health' }, 'Salud'));
      target.value = sit.target;
      const cover = el('input', { type: 'checkbox', checked: !!sit.outOfCover, onchange: (e) => { sit.outOfCover = e.target.checked; changed(); } });
      const twd = el('input', { type: 'number', class: 'num', min: 0, step: 0.1, value: sit.twd || 0, title: 'Talentos "total weapon damage" que contás como activos',
        onchange: (e) => { sit.twd = Math.max(0, Number(e.target.value) || 0); changed(); } });
      const amp = el('input', { type: 'text', value: sit.amp || '', placeholder: 'ej: 20, 25', title: 'Talentos "amplifies" activos: uno por talento, separados por coma',
        onchange: (e) => { sit.amp = e.target.value; changed(); } });
      const cards = WEAPON_SLOTS.filter((w) => b.weapons[w]).map((w) => {
        const d = damageFor(b, w);
        return el('button', { class: 'bld-wcard' + (st.sel === 'weapon:' + w ? ' active' : ''), onclick: () => { st.sel = 'weapon:' + w; saveAll(); drawSlots(); drawEditor(); drawSummary(); if (app.isNarrow()) goView('editor'); } },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('strong', null, b.weapons[w].name), el('span', { class: 'muted small' }, WEAPON_SLOT_ES[w])),
          d ? el('div', { class: 'bld-wnums' },
            el('div', null, el('span', { class: 'muted small' }, 'Promedio/bala'), el('strong', null, int(d.avg))),
            el('div', null, el('span', { class: 'muted small' }, 'HS crítico'), el('strong', null, int(d.headCrit))),
            el('div', null, el('span', { class: 'muted small' }, 'DPS sostenido'), el('strong', null, int(d.sustained)))) : el('span', { class: 'muted small' }, 'Sin datos de daño'),
          d && d.chcExcess > 0 ? el('div', { class: 'small', style: { color: 'var(--a-util)' } }, '⚠ crítico ' + pct1(d.chcRaw) + ' (tope 60%)') : null);
      });
      return [
        el('div', { class: 'cr-sep' }, 'Daño por arma'),
        el('details', { class: 'bld-sit', 'data-k': 'sitOpen', open: !!st.sitOpen, ontoggle: (e) => { st.sitOpen = e.target.open; store.set('state', st); } },
          el('summary', null, 'Situación: ' + (sit.target === 'armor' ? 'armadura' : 'salud') + (sit.outOfCover ? ', fuera de cobertura' : '') +
            (sit.twd ? ', total ' + sit.twd + '%' : '') + (App.danio.parseAmp(sit.amp).length ? ', amplificado ' + App.danio.parseAmp(sit.amp).join(' × ') + '%' : '')),
          el('div', { class: 'bld-sit-grid' },
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Le pegás a'), target),
            el('label', { class: 'proto-toggle' }, cover, el('span', null, 'Fuera de cobertura')),
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Daño total de arma %'), twd),
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Amplificados %'), amp))),
        cards.length ? cards : el('p', { class: 'muted small' }, 'Cargá un arma para ver su daño con este build.')
      ];
    }

    /* ---------- Asesor: motor local de piezas óptimas + pedidos para Claude ---------- */
    let advTask = null, advTimer = null, advResult = null, advKey = '';
    st.adv = Object.assign({ weapon: '', metric: 'sustained' }, st.adv || {});
    const pctTxt = (x) => (x >= 0 ? '+' : '−') + (Math.round(Math.abs(x) * 10) / 10).toLocaleString('es-AR') + '%';
    const advWeaponSlot = (b) => { const ws = WEAPON_SLOTS.filter((w) => b.weapons[w]); return ws.includes(st.adv.weapon) ? st.adv.weapon : ws[0] || ''; };

    // espera a que dejes de tocar el build y recalcula solo si algo cambió
    function scheduleAdvisor() {
      clearTimeout(advTimer);
      // mientras recalcula, las sugerencias viejas se ven atenuadas y sin botones (eran para el build anterior)
      advisorBox.classList.add('is-stale');
      const stEl = advisorBox.querySelector('.adv-status');
      if (stEl) stEl.textContent = 'Actualizando…';
      advTimer = setTimeout(runAdvisor, 600);
    }
    function runAdvisor() {
      const b = current();
      if (!b || !opt) { advisorBox.hidden = true; return; }
      advisorBox.hidden = false;
      const ws = advWeaponSlot(b);
      if (!ws) { advResult = null; drawAdvisor('Cargá un arma en el build para que el Asesor calcule qué piezas suben su daño.'); return; }
      const key = JSON.stringify([b.id, b.gear, b.weapons[ws], b.situation, b.spec, MB.watchVals(watch), st.adv.metric, App.inventario.list().length]);
      if (key === advKey && advResult) { drawAdvisor(); return; }
      if (advTask) advTask.cancel();
      const t0 = performance.now();
      drawAdvisor(null, true);
      advTask = opt.run({ gear: b.gear, weapon: b.weapons[ws], opts: optsFor(b), metric: st.adv.metric }, (res) => {
        advTask = null; advKey = key;
        advResult = Object.assign(res, { ws, ms: performance.now() - t0, buildId: b.id });
        if (alive) drawAdvisor();
      });
    }

    /** Copia la pieza sugerida; si no trae talento fijo, conserva el talento que tenías en esa ranura */
    function suggested(b, slot, piece) {
      const p = JSON.parse(JSON.stringify(piece));
      const cur = b.gear[slot];
      const item = model.gearItem(p.key), curItem = cur ? model.gearItem(cur.key) : null;
      if (!p.talent && cur && cur.talent && item && item.talent === 'A' && curItem && curItem.talent === 'A') p.talent = cur.talent;
      return p;
    }
    /** Agrega la sugerencia a la Lista de farmeo: sus atributos libres (los que elegiste o eligió el motor) al 90% como mínimo */
    function farmPiece(slot, c) {
      const b = current();
      const round = (v) => v > 100 ? Math.round(v * 0.9) : Math.round(v * 0.9 * 10) / 10;
      const reqs = [...c.piece.cores.filter((x) => x.choice && x.stat), ...c.piece.attrs.filter((x) => x.choice && x.stat)].map((x) => ({ stat: x.stat, min: round(x.val) }));
      const curTalent = b.gear[slot] && b.gear[slot].talent;
      const talent = c.piece.talent || (c.item.talent === 'A' && curTalent ? curTalent : '');
      if (App.farmeo.has(c.piece.key) && !confirm(c.piece.name + ' ya está en tu Lista de farmeo. ¿Agregarla igual?')) return;
      App.farmeo.add({ kind: 'gear', key: c.piece.key, name: c.piece.name, reqs, talent: c.item.talent === 'A' ? talent : '', priority: 'media',
        note: 'Sugerida por el Asesor: ' + pctTxt(c.delta) + ' de ' + App.optimizador.METRICS[advResult ? advResult.metric : 'sustained'], buildId: b.id });
      app.toast('Agregada a la Lista de farmeo: ' + c.piece.name, 'ok');
    }
    function applyPiece(slot, piece) {
      const b = current();
      setPiece(b, 'gear', slot, suggested(b, slot, piece));
      saveAll(); draw();
      app.toast(td2.SLOT_ES[slot] + ': ' + piece.name, 'ok');
    }

    function drawAdvisor(message, busy) {
      const b = current();
      if (!b) return;
      const ws = advWeaponSlot(b);
      const wSel = el('select', { onchange: (e) => { st.adv.weapon = e.target.value; store.set('state', st); runAdvisor(); } },
        WEAPON_SLOTS.filter((w) => b.weapons[w]).map((w) => el('option', { value: w }, b.weapons[w].name + ' (' + WEAPON_SLOT_ES[w].toLowerCase() + ')')));
      wSel.value = ws;
      const mSel = el('select', { onchange: (e) => { st.adv.metric = e.target.value; store.set('state', st); runAdvisor(); } },
        Object.entries(App.optimizador.METRICS).map(([k, v]) => el('option', { value: k }, v.charAt(0).toUpperCase() + v.slice(1))));
      mSel.value = st.adv.metric;
      const r = advResult && advResult.buildId === b.id && advResult.ws === ws ? advResult : null;
      advisorBox.classList.toggle('is-stale', !!busy);
      const status = busy ? 'Calculando…' : r ? 'Listo · ' + Math.round(r.ms) + ' ms' : '';

      const head = el('div', { class: 'row', style: { justifyContent: 'space-between' } },
        el('div', null, el('h2', { style: { margin: 0 } }, 'Asesor'),
          el('span', { class: 'muted small' }, 'Prueba cada pieza del catálogo (con tiradas perfectas) y de tu inventario (con sus tiradas reales) en cada ranura, y mide el daño del arma elegida con todo tu build.')),
        el('div', { class: 'row' },
          ws ? el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Arma'), wSel) : null,
          ws ? el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Optimizar'), mSel) : null,
          el('span', { class: 'muted small adv-status', style: { alignSelf: 'flex-end' } }, status)));

      const row = (slot, c) => el('div', { class: 'adv-row' },
        el('div', { class: 'adv-name' },
          el('strong', null, c.piece.name),
          el('span', { class: 'muted small' }, (c.source === 'inventario' ? 'tu inventario · ' : '') +
            (c.source !== 'inventario' && current().gear[slot] && current().gear[slot].key === c.piece.key ? 'la misma pieza con otros atributos · ' : '') +
            (td2.QUALITY_ES[c.item.quality] || c.item.quality) +
            (c.item.brand && c.item.brand !== c.piece.name && c.item.brand !== 'Exotic' ? ' · ' + c.item.brand : '') +
            (c.free.length ? ' · libre: ' + c.free.join(', ') : ''))),
        el('span', { class: 'adv-delta ' + (c.delta > 0.05 ? 'up' : c.delta < -0.05 ? 'down' : '') }, Math.abs(c.delta) < 0.05 ? 'igual' : pctTxt(c.delta)),
        el('div', { class: 'row', style: { gap: '4px', flexWrap: 'nowrap' } },
          c.source !== 'inventario' ? el('button', { class: 'btn btn-ghost btn-sm', title: 'Agregarla a la Lista de farmeo con estos atributos como mínimo (90% del valor)', onclick: () => farmPiece(slot, c) }, 'Farmear') : null,
          el('button', { class: 'btn btn-sm', title: 'Poner esta pieza en el build', onclick: () => applyPiece(slot, c.piece) }, 'Poner')));

      const slotCards = r ? td2.SLOTS.map((slot) => {
        const res = r.slots[slot];
        const best = res.list[0];
        return el('div', { class: 'adv-slot' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('span', { class: 'stat-label' }, td2.SLOT_ES[slot]),
            best && best.delta > 0.05 ? el('span', { class: 'tag spec-tag-adds' }, 'hasta ' + pctTxt(best.delta)) : el('span', { class: 'muted small' }, 'ya está bien')),
          el('div', { class: 'muted small' }, 'Hoy: ' + (res.current ? res.current.name : 'vacía')),
          res.list.map((c) => row(slot, c)),
          res.inv && !res.list.includes(res.inv) ? [el('div', { class: 'muted small', style: { marginTop: '4px' } }, 'Lo mejor de tu inventario:'), row(slot, res.inv)] : null);
      }) : null;

      const combo = r && r.combo && Object.keys(r.combo.changes).length ? el('div', { class: 'adv-combo' },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('strong', null, 'Build sugerido: ' + pctTxt(r.combo.delta) + ' de ' + App.optimizador.METRICS[r.metric]),
          el('button', { class: 'btn btn-sm', onclick: () => {
            const b2 = current();
            for (const [slot, c] of Object.entries(r.combo.changes)) setPiece(b2, 'gear', slot, suggested(b2, slot, c.piece));
            saveAll(); draw(); app.toast('Cambios del Asesor aplicados.', 'ok');
          } }, 'Aplicar todo')),
        el('div', { class: 'small' }, Object.entries(r.combo.changes).map(([slot, c]) => td2.SLOT_ES[slot] + ' → ' + c.piece.name + (c.source === 'inventario' ? ' (inventario)' : '')).join(' · ')),
        el('div', { class: 'muted small' }, 'Combina cambios de a uno y de a dos entre los mejores de cada ranura, así encuentra bonos de marca o set que una sola pieza no activa. Es una aproximación: no prueba todas las combinaciones.')) : null;

      app.fill(advisorBox, head,
        message ? el('p', { class: 'muted' }, message) : null,
        combo,
        slotCards ? el('div', { class: 'adv-grid' }, slotCards) : (busy ? el('p', { class: 'muted small' }, 'Probando piezas…') : null),
        r ? el('p', { class: 'muted small', style: { margin: 0 } }, 'Las del catálogo se miden con tiradas perfectas y cada atributo libre en el stat que más daño suma ("libre" = ese atributo no cambia el daño: elegilo para defensa o habilidades). No mide talentos de chaleco y mochila ni talentos condicionales: esos los evalúa Claude.') : null,
        aiBox(b, r));
    }

    /* --- Pedidos para Claude: análisis contra el meta y combos raros --- */
    function pieceLine(p, kind) {
      if (!p) return 'vacía';
      const item = kind === 'gear' ? model.gearItem(p.key) : model.weaponItem(p.key);
      const stat = (x) => x && x.stat ? x.stat + ' ' + td2.fmt(x.stat, x.val) : null;
      const parts = [p.name + (item ? ' (' + (td2.QUALITY_ES[item.quality] || item.quality) +
        (item.brand && item.brand !== 'Exotic' && item.brand !== p.name ? ', ' + item.brand : '') +
        (kind === 'weapon' ? ', ' + (td2.WEAPON_ES[item.type] || item.type) : '') + ')' : '')];
      if (kind === 'gear') {
        const c = p.cores.map(stat).filter(Boolean), a = p.attrs.map(stat).filter(Boolean), m = p.mods.map(stat).filter(Boolean);
        if (c.length) parts.push('núcleo: ' + c.join(', '));
        if (a.length) parts.push('atributos: ' + a.join(', '));
        if (m.length) parts.push('mod: ' + m.join(', '));
      } else {
        parts.push('núcleos: ' + [stat(p.core1), stat(p.core2)].filter(Boolean).join(', '));
        if (stat(p.attr)) parts.push('atributo: ' + stat(p.attr));
        const mods = Object.entries(p.mods || {}).filter(([, v]) => v).map(([k, v]) => td2.MOD_SLOT_ES[k] + ' ' + v);
        if (mods.length) parts.push('mods: ' + mods.join(', '));
      }
      if (p.talent) parts.push('talento: ' + p.talent);
      if (p.expertise) parts.push('Expertise ' + p.expertise);
      if (p.proto) parts.push('Prototype' + (p.augment && p.augment.id ? ' (augment ' + p.augment.id + ' nivel ' + p.augment.level + ')' : ''));
      return parts.join(' · ');
    }

    function buildReport(b, r, kind) {
      const n = (v) => Math.round(v).toLocaleString('es-AR');
      const sit = b.situation;
      const amps = App.danio.parseAmp(sit.amp);
      const specAdds = specBonusText(specBonuses(b));
      const L = [];
      L.push('Sos un experto en builds de The Division 2. Hoy es ' + new Date().toLocaleDateString('es-AR') + ': usá la búsqueda web para trabajar con el estado actual del juego (temporada, cambios de balance y meta vigentes) y citá tus fuentes.');
      L.push('');
      L.push('## Mi build: ' + b.name);
      L.push('Situación: ' + (sit.target === 'armor' ? 'contra armadura' : 'contra salud') + (sit.outOfCover ? ', objetivo fuera de cobertura' : '') +
        (sit.twd ? ', daño total de arma activo ' + sit.twd + '%' : '') + (amps.length ? ', amplificados activos ' + amps.join(' y ') + '%' : '') + '.');
      L.push('Reloj SHD: ' + (watch.mode === 'max' ? 'al máximo (nivel 1000)' : watch.mode === 'off' ? 'sin reloj' : 'personalizado') +
        '. Especialización: ' + (b.spec.name || 'ninguna') + (specAdds.length ? ' (suma: ' + specAdds.join(', ') + ')' : '') + '.');
      L.push('');
      L.push('### Equipo');
      for (const s of td2.SLOTS) L.push('- ' + td2.SLOT_ES[s] + ': ' + pieceLine(b.gear[s], 'gear'));
      L.push('');
      L.push('### Armas');
      for (const w of WEAPON_SLOTS) L.push('- ' + WEAPON_SLOT_ES[w] + ': ' + pieceLine(b.weapons[w], 'weapon'));
      L.push('');
      L.push('### Números calculados por mi herramienta (fórmula de la comunidad, The Gear Spreadsheet)');
      for (const w of WEAPON_SLOTS) {
        const d = damageFor(b, w);
        if (!d) continue;
        L.push('- ' + b.weapons[w].name + ': cuerpo ' + n(d.body) + ', crítico ' + n(d.crit) + ', headshot ' + n(d.head) + ', headshot crítico ' + n(d.headCrit) + ', promedio por bala ' + n(d.avg) +
          ' | prob. de crítico ' + d.chc.toFixed(1) + '%' + (d.chcExcess > 0 ? ' (pasa el tope de 60%: ' + d.chcRaw.toFixed(1) + '%)' : '') +
          ', daño crítico ' + d.chd.toFixed(1) + '%, headshot ' + d.hsd.toFixed(1) + '%' +
          ' | RPM ' + n(d.base.rpm) + ', cargador ' + n(d.base.mag) + ', recarga ' + (d.base.reload / 1000).toFixed(2) + ' s | DPS en ráfaga ' + n(d.burst) + ', DPS sostenido ' + n(d.sustained));
      }
      const totals = new Map();
      for (const s of td2.SLOTS) if (b.gear[s]) for (const [k, v] of model.gearTotals(b.gear[s]).totals) totals.set(k, (totals.get(k) || 0) + v);
      if (totals.size) L.push('Atributos sumados del equipo: ' + [...totals].map(([k, v]) => k + ' ' + td2.fmt(k, v)).join(', ') + '.');
      const brands = model.brandCounts(b.gear).map((x) => {
        const on = x.tiers.filter((t) => t.on).map((t) => t.bonuses.map((y) => '+' + y.val + '% ' + y.stat).join(' y ') || 'talento de set');
        return x.brand + ' ' + x.n + ' pieza' + (x.n === 1 ? '' : 's') + (on.length ? ' (activos: ' + on.join('; ') + ')' : '');
      });
      if (brands.length) L.push('Marcas y sets: ' + brands.join(' · ') + '.');
      if (r && r.slots) {
        L.push('');
        L.push('### Sugerencias de mi motor local (criterio: ' + App.optimizador.METRICS[r.metric] + ' de ' + b.weapons[r.ws].name + ')');
        for (const s of td2.SLOTS) {
          const top = r.slots[s].list.filter((c) => c.delta > 0.05).slice(0, 3);
          if (top.length) L.push('- ' + td2.SLOT_ES[s] + ': ' + top.map((c) => c.piece.name + ' ' + pctTxt(c.delta) + (c.source === 'inventario' ? ' (de mi inventario)' : '')).join(', '));
        }
        if (r.combo && Object.keys(r.combo.changes).length) L.push('- Build sugerido: ' + Object.entries(r.combo.changes).map(([s, c]) => td2.SLOT_ES[s] + ' → ' + c.piece.name).join(', ') + ' (' + pctTxt(r.combo.delta) + ').');
        L.push('El motor no evalúa talentos de chaleco y mochila ni talentos condicionales: eso te lo dejo a vos.');
      }
      L.push('');
      L.push('## Qué te pido');
      if (kind === 'analisis') {
        L.push('1. Buscá en internet builds actuales parecidos a este (mismo estilo de arma o mismas marcas/sets) y compará: qué tienen ellos que yo no, y si mi build está al día con los cambios recientes.');
        L.push('2. Decime qué piezas, talentos o atributos cambiarías, en orden de impacto, y por qué. Contrastalo con los números y las sugerencias del motor: si no coincidís con el motor, explicá la razón (por ejemplo, un talento que el motor no mide).');
        L.push('3. Revisá si me sobra crítico, si me falta headshot o si conviene otro reparto entre núcleos rojos, azules y amarillos para la actividad que corresponda.');
        L.push('4. Cerrá con una tabla por ranura: pieza actual → recomendada → motivo.');
      } else {
        L.push('Proponé entre 3 y 5 combinaciones poco comunes pero fuertes que partan de este build (o lo reemplacen en parte): cosas que en papel no parecen consistentes pero que en ciertos escenarios pueden ser divertidas y muy potentes. Evitá el meta obvio.');
        L.push('Para cada una: piezas y talentos exactos, la sinergia que la hace funcionar, en qué escenario brilla (solo, Legendario, raid, Incursión, Conflicto…), cómo se juega, sus riesgos y una estimación de su daño frente a mis números actuales.');
        L.push('Buscá en internet si alguien ya la probó y citá las fuentes; si es una idea propia sin pruebas, decilo.');
      }
      L.push('Respondé en español.');
      return L.join('\n');
    }

    async function copyText(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) {
        const ta = el('textarea', { style: { position: 'fixed', opacity: '0' } });
        ta.value = text; document.body.append(ta); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
        ta.remove();
        return ok;
      }
    }

    function aiBox(b, r) {
      const preview = el('textarea', { class: 'adv-preview', readonly: true, rows: 10 });
      const show = el('details', { class: 'bld-sit' }, el('summary', null, 'Ver el último pedido'), preview);
      const go = async (kind) => {
        const text = buildReport(b, r, kind);
        preview.value = text;
        const ok = await copyText(text);
        app.toast(ok ? 'Copiado. Pegalo en el chat de Claude.' : 'No se pudo copiar solo: abrí "Ver el último pedido" y copialo a mano.', ok ? 'ok' : 'error');
      };
      return el('div', { class: 'adv-ai' },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('div', null, el('strong', null, 'Claude'),
            el('div', { class: 'muted small' }, 'Arma un pedido con tu build, los números y las sugerencias del motor. Pegalo en el chat de Claude: busca en internet el meta actual, compara y te propone cambios.')),
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-sm', onclick: () => go('analisis') }, 'Copiar análisis para Claude'),
            el('button', { class: 'btn btn-sm', onclick: () => go('combos') }, 'Copiar combos raros para Claude'),
            el('a', { class: 'btn btn-ghost btn-sm', href: 'https://claude.ai/new', target: '_blank', rel: 'noopener' }, 'Abrir Claude ↗'))),
        show);
    }

    /* ---------- Dibujo ---------- */
    function draw() {
      if (!cat) return;
      if (!current() && builds.length) st.current = builds[0].id;
      drawHeader();
      grid.hidden = !current();
      drawMobileTabs();
      drawSlots();
      drawEditor();
      drawSummary();
      scheduleAdvisor();
    }
    // al mover un slider: solo lo que cambia en vivo (sin redibujar el editor)
    function drawLive() {
      drawSlots();
      drawSummary();
      if (handle) handle.refresh();
      drawDamageBox();
      scheduleAdvisor();
    }

    function setCatalog(next) {
      cat = next;
      model = App.piezas.create(cat);
      opt = App.optimizador.create(model);
      ed = App.editor.create(model, {
        changed: (full) => { saveAll(); full ? draw() : drawLive(); },
        // el resto del build como contexto de daño del arma elegida (para "A mejorar")
        context: () => {
          const b = current(); const { kind, key } = selParts();
          return b && kind === 'weapon' && b.weapons[key] ? model.buildContext(b.gear, b.weapons[key], optsFor(b)) : null;
        }
      });
      for (const b of builds) for (const w of WEAPON_SLOTS) model.upgradeWeapon(b.weapons[w]);
    }

    async function init(force) {
      try {
        const next = await td2.loadCatalog(force);
        if (!alive) return;
        setCatalog(next);
        app.fill(infoBox, el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('span', null, el('strong', null, 'Catálogo: ' + cat.gearItems.filter((x) => !x.custom).length + ' piezas · ' + cat.weapons.filter((x) => !x.custom).length + ' armas'),
            el('span', { class: 'muted small' }, ' · el mismo del Comparador')),
          el('button', { class: 'btn btn-sm', onclick: () => init(true) }, '↻ Actualizar catálogo')));
        draw();
      } catch (e) {
        if (!alive) return;
        app.fill(infoBox, el('h2', null, 'No se pudo cargar el catálogo'),
          el('p', { class: 'muted' }, 'Revisá la conexión a internet y probá de nuevo. ' + e.message),
          el('button', { class: 'btn', onclick: () => init(true) }, 'Reintentar'));
      }
    }

    async function refresh() {
      try {
        const next = await td2.loadCatalog(true);
        if (!alive) return;
        const changed = !cat || next.info.signature !== cat.info.signature;
        setCatalog(next);
        if (changed) { draw(); app.toast('Catálogo: hay datos nuevos.', 'ok'); }
      } catch (e) { /* se reintenta en la próxima vuelta */ }
    }

    init(false);
    const off = app.on('refresh', refresh);
    const offInv = app.on('inventario', () => { if (cat && current()) drawEditor(); });
    return () => { alive = false; off(); offInv(); if (advTask) advTask.cancel(); clearTimeout(advTimer); container.classList.remove('view-wide'); };
  }
});
