/* Módulo: Lista de farmeo — lo que estás buscando, con las tiradas mínimas que te sirven.
   Te avisa si tu inventario ya tiene una que cumple (o cuánto le falta a la más cercana)
   y te dice dónde se consigue (The Gear Spreadsheet). */
App.register({
  id: 'farmeo',
  name: 'Lista de farmeo',
  icon: '🎯',
  description: 'Las piezas que buscás, con tiradas mínimas y dónde conseguirlas',
  order: 28,

  render(container, { store, app }) {
    const el = app.el;
    const td2 = App.td2;
    let cat = null, model = null, ed = null, fuentes = null;
    let alive = true;
    const st = Object.assign({ filter: 'buscando', formOpen: false, kind: 'gear' }, store.get('state', {}));
    const saveSt = () => store.set('state', st);
    let draft = null;          // entrada que se está armando o editando
    let editing = null;        // id de la entrada en edición

    const PRIORITY = { alta: 'Alta', media: 'Media', baja: 'Baja' };
    const PRI_ORDER = { alta: 0, media: 1, baja: 2 };

    const infoBox = el('div', { class: 'card stack' }, el('p', { class: 'muted', style: { margin: 0 } }, 'Cargando catálogo de ítems…'));
    const formBox = el('div', { class: 'card stack', style: { marginTop: '14px' } });
    const listBox = el('div', { style: { marginTop: '14px' } });
    container.classList.add('view-wide');
    container.append(infoBox, formBox, listBox);

    const itemOf = (e) => e.kind === 'gear' ? model.gearItem(e.key) : model.weaponItem(e.key);
    const fmtReq = (r) => r.stat + ' ≥ ' + td2.fmt(r.stat, r.min);

    /* ---------- Stats que se pueden pedir para un ítem, con su máximo ---------- */
    function statOptions(kind, item) {
      const out = new Map();
      if (kind === 'gear') {
        const p = model.defaultGear(item);
        p.cores.forEach((c) => { if (c.choice) for (const s of Object.keys(td2.CORE_MAX)) out.set(s, td2.CORE_MAX[s]); else if (c.stat) out.set(c.stat, td2.CORE_MAX[c.stat]); });
        p.attrs.forEach((a) => {
          if (a.choice) for (const s of cat.gearAttrOptions(a.choice)) out.set(s, cat.gearAttrMax(s, item.quality));
          else if (a.stat) out.set(a.stat, cat.gearAttrMax(a.stat, item.quality));
        });
      } else {
        const w = model.defaultWeapon(item);
        if (w.core1.stat) out.set(w.core1.stat, item.core1Max);
        if (w.core2 && w.core2.stat) out.set(w.core2.stat, item.core2Max);
        if (w.attr.choice) for (const s of cat.weaponAttrOptions(item.type)) out.set(s, cat.weaponAttrMax(s));
        else if (w.attr.stat) out.set(w.attr.stat, cat.weaponAttrMax(w.attr.stat));
      }
      return out;
    }

    /* ---------- Inventario: ¿ya tenés una que cumple? ---------- */
    function pieceStats(kind, p) {
      const m = new Map();
      const add = (x) => { if (x && x.stat) m.set(x.stat, (m.get(x.stat) || 0) + (x.val || 0)); };
      if (kind === 'gear') { (p.cores || []).forEach(add); (p.attrs || []).forEach(add); } else { add(p.core1); add(p.core2); add(p.attr); }
      return m;
    }
    function inventoryCheck(e) {
      const inv = App.inventario.list().filter((x) => x.mode === e.kind && x.build && x.build.key === e.key);
      let best = null;
      for (const x of inv) {
        const stats = pieceStats(e.kind, x.build);
        const missing = e.reqs.filter((r) => (stats.get(r.stat) || 0) < r.min - 1e-9).map((r) => ({ stat: r.stat, falta: r.min - (stats.get(r.stat) || 0), min: r.min }));
        const talentOk = !e.talent || x.build.talent === e.talent;
        const gap = missing.reduce((a, m) => a + m.falta / (m.min || 1), 0) + (talentOk ? 0 : 1);
        const res = { entry: x, missing, talentOk, ok: !missing.length && talentOk, gap };
        if (!best || res.gap < best.gap) best = res;
      }
      return { count: inv.length, best };
    }

    /* ---------- Formulario: agregar o editar ---------- */
    function newDraft(kind) { return { kind, key: '', name: '', reqs: [], talent: '', priority: 'media', note: '', buildId: '' }; }

    function drawForm() {
      if (!st.formOpen) {
        app.fill(formBox, el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('div', null, el('strong', null, 'Lista de farmeo'),
            el('div', { class: 'muted small' }, 'Anotá lo que buscás con la tirada mínima que te sirve. Si guardás en el inventario una pieza que la cumple, te avisa.')),
          el('button', { class: 'btn', onclick: () => { st.formOpen = true; editing = null; draft = newDraft(st.kind); saveSt(); drawForm(); } }, '+ Agregar')));
        return;
      }
      if (!draft) draft = newDraft(st.kind);
      const kindTabs = el('div', { class: 'tabs' },
        [['gear', 'Equipo'], ['weapon', 'Armas']].map(([k, label]) => el('button', {
          class: 'tab' + (draft.kind === k ? ' active' : ''), disabled: !!editing,
          onclick: () => { st.kind = k; draft = newDraft(k); saveSt(); drawForm(); }
        }, label)));
      const items = draft.kind === 'gear' ? cat.gearItems.filter((i) => !i.custom) : cat.weapons.filter((w) => !w.custom);
      const picker = ed.itemPicker(items, draft.key, (key) => {
        const it = draft.kind === 'gear' ? model.gearItem(key) : model.weaponItem(key);
        Object.assign(draft, { key, name: it.name, reqs: [], talent: '' });
        drawForm();
      }, draft.kind === 'gear' ? 'Buscar pieza: nombre, marca, set o talento' : 'Buscar arma: nombre, modelo, tipo o talento');

      const item = draft.key ? itemOf(draft) : null;
      let body = null;
      if (item) {
        const opts = statOptions(draft.kind, item);
        const reqRow = (r, i) => {
          const max = opts.get(r.stat) || 1;
          const num = el('input', { type: 'number', class: 'num', min: 0, max, step: max > 100 ? 1 : 0.1, value: r.min });
          const range = el('input', { type: 'range', class: 'range', min: 0, max, step: max > 100 ? 1 : 0.1, value: r.min });
          const pct = el('span', { class: 'muted small' }, Math.round(r.min / max * 100) + '% del máximo');
          const set = (v, from) => {
            r.min = Math.max(0, Math.min(max, Number(v) || 0));
            if (from !== num) num.value = r.min;
            if (from !== range) range.value = r.min;
            pct.textContent = Math.round(r.min / max * 100) + '% del máximo';
          };
          num.addEventListener('change', () => set(num.value, num));
          range.addEventListener('input', () => set(range.value, range));
          const sel = el('select', { onchange: (e) => { r.stat = e.target.value; r.min = Math.round((opts.get(r.stat) || 0) * 0.9 * 10) / 10; drawForm(); } },
            [...opts.keys()].map((s) => el('option', { value: s }, s)));
          sel.value = r.stat;
          return el('div', { class: 'stat-row' },
            el('div', { class: 'stat-head' }, el('span', { class: 'stat-label' }, 'Mínimo ' + (i + 1)), sel,
              el('button', { class: 'btn btn-ghost btn-sm', title: 'Quitar', onclick: () => { draft.reqs.splice(i, 1); drawForm(); } }, '✕')),
            el('div', { class: 'slider-line' }, range, num, el('span', { class: 'muted small' }, 'máx ' + td2.fmt(r.stat, max)), pct));
        };
        const talentOpts = draft.kind === 'gear'
          ? (item.talent === 'A' ? cat.gearTalentOptions(item.slot) : [])
          : (item.talent === 'A' ? cat.weaponTalentOptions(item.type) : []);
        const fixedTalent = item.talent && item.talent !== 'A' ? item.talent : '';
        const talentSel = talentOpts.length ? el('select', { onchange: (e) => { draft.talent = e.target.value; } },
          el('option', { value: '' }, 'Cualquiera'), talentOpts.map((t) => el('option', { value: t }, t))) : null;
        if (talentSel) talentSel.value = draft.talent;
        const priSel = el('select', { onchange: (e) => { draft.priority = e.target.value; } },
          Object.entries(PRIORITY).map(([k, v]) => el('option', { value: k }, v)));
        priSel.value = draft.priority;
        const builds = App.misBuilds.list();
        const buildSel = el('select', { onchange: (e) => { draft.buildId = e.target.value; } },
          el('option', { value: '' }, 'Ninguno'), builds.map((b) => el('option', { value: b.id }, b.name)));
        buildSel.value = draft.buildId;
        const note = el('input', { type: 'text', value: draft.note, placeholder: 'Ej: para reemplazar los guantes del build de rifle', oninput: (e) => { draft.note = e.target.value; } });
        const src = fuentes ? fuentes.of(item, draft.kind) : null;
        body = el('div', { class: 'stack' },
          src && src.text ? el('div', { class: 'weak-box ok' }, el('strong', null, 'Dónde se consigue: '), src.text) : null,
          el('div', { class: 'stat-label' }, 'Tiradas mínimas que te sirven'),
          draft.reqs.length ? draft.reqs.map(reqRow) : el('p', { class: 'muted small', style: { margin: 0 } }, 'Sin mínimos: cualquiera de esta pieza te sirve.'),
          el('div', null, el('button', { class: 'btn btn-sm', disabled: !opts.size, onclick: () => {
            const used = new Set(draft.reqs.map((r) => r.stat));
            const s = [...opts.keys()].find((x) => !used.has(x)) || [...opts.keys()][0];
            draft.reqs.push({ stat: s, min: Math.round((opts.get(s) || 0) * 0.9 * 10) / 10 });
            drawForm();
          } }, '+ Mínimo')),
          el('div', { class: 'bld-sit-grid fm-grid' },
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Talento'),
              talentSel || el('span', { class: 'small' }, fixedTalent || 'No tiene')),
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Prioridad'), priSel),
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Para el build'), buildSel),
            el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Nota'), note)));
      }
      app.fill(formBox,
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('h2', { style: { margin: 0 } }, editing ? 'Editar' : 'Agregar a la lista'), kindTabs),
        picker, body,
        el('div', { class: 'row' },
          el('button', { class: 'btn', disabled: !item, onclick: () => {
            const data = { kind: draft.kind, key: draft.key, name: draft.name, reqs: draft.reqs.map((r) => ({ stat: r.stat, min: r.min })), talent: draft.talent, priority: draft.priority, note: draft.note.trim(), buildId: draft.buildId };
            if (editing) App.farmeo.update(editing, data); else App.farmeo.add(data);
            app.toast(editing ? 'Cambios guardados.' : 'Agregada a la lista.', 'ok');
            st.formOpen = false; draft = null; editing = null; saveSt(); draw();
          } }, editing ? 'Guardar cambios' : 'Agregar a la lista'),
          el('button', { class: 'btn btn-ghost', onclick: () => { st.formOpen = false; draft = null; editing = null; saveSt(); drawForm(); } }, 'Cancelar')));
    }

    /* ---------- Lista ---------- */
    function card(e) {
      const item = itemOf(e);
      const chk = inventoryCheck(e);
      const src = item && fuentes ? fuentes.of(item, e.kind) : null;
      const build = e.buildId ? App.misBuilds.get(e.buildId) : null;
      const where = e.kind === 'gear' ? (item ? td2.SLOT_ES[item.slot] : '') : (item ? td2.WEAPON_ES[item.type] || item.type : '');
      const logo = item ? ed.brandLogo(item) : null;
      let invLine;
      if (!chk.count) invLine = el('div', { class: 'small muted' }, 'Tu inventario no tiene ninguna de esta pieza.');
      else if (chk.best.ok) invLine = el('div', { class: 'small fm-ok' }, '✔ Ya tenés una que cumple: ' + chk.best.entry.build.name + (e.status === 'buscando' ? '. ¿La marcás como conseguida?' : ''));
      else invLine = el('div', { class: 'small fm-near' }, 'La más cercana de tu inventario (' + chk.best.entry.build.name + ') ' +
        [...chk.best.missing.map((m) => 'le falta ' + td2.fmt(m.stat, m.falta) + ' de ' + m.stat), chk.best.talentOk ? null : 'no tiene el talento ' + e.talent].filter(Boolean).join(', ') + '.');
      return el('div', { class: 'fm-card' + (e.status === 'conseguida' ? ' done' : '') + (chk.best && chk.best.ok && e.status === 'buscando' ? ' ready' : '') },
        el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' } },
          el('div', { class: 'fm-title' },
            el('strong', null, e.name),
            el('span', { class: 'muted small' }, [where, item ? td2.QUALITY_ES[item.quality] || item.quality : 'ya no está en el catálogo', item && item.brand && item.brand !== e.name && item.brand !== 'Exotic' ? item.brand : null].filter(Boolean).join(' · '))),
          el('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } }, el('span', { class: 'tag fm-pri-' + e.priority }, PRIORITY[e.priority]), logo)),
        e.reqs.length ? el('div', { class: 'fm-reqs' }, e.reqs.map((r) => el('span', { class: 'tag' }, fmtReq(r)))) : el('div', { class: 'muted small' }, 'Cualquier tirada'),
        e.talent ? el('div', { class: 'small' }, 'Talento: ' + e.talent) : null,
        e.note || build ? el('div', { class: 'small muted' }, [build ? 'Para ' + build.name : null, e.note || null].filter(Boolean).join(' · ')) : null,
        src && src.text ? el('div', { class: 'small fm-src' }, el('span', { class: 'stat-label' }, 'Dónde: '), src.text) : null,
        invLine,
        el('div', { class: 'row', style: { gap: '6px' } },
          e.status === 'buscando'
            ? el('button', { class: 'btn btn-sm', onclick: () => { App.farmeo.update(e.id, { status: 'conseguida', got: Date.now() }); app.toast('¡Conseguida!', 'ok'); } }, '✔ La conseguí')
            : el('button', { class: 'btn btn-sm', onclick: () => App.farmeo.update(e.id, { status: 'buscando', got: null }) }, 'Volver a buscar'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
            editing = e.id; draft = JSON.parse(JSON.stringify(e)); st.formOpen = true; saveSt(); drawForm();
            formBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } }, 'Editar'),
          el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => { if (confirm('¿Borrar "' + e.name + '" de la lista?')) App.farmeo.remove(e.id); } }, 'Borrar')));
    }

    function drawList() {
      const all = App.farmeo.list();
      const counts = { buscando: all.filter((e) => e.status === 'buscando').length, conseguida: all.filter((e) => e.status === 'conseguida').length };
      const shown = all.filter((e) => st.filter === 'todas' || e.status === st.filter)
        .sort((a, b) => (a.status === b.status ? 0 : a.status === 'buscando' ? -1 : 1) || PRI_ORDER[a.priority] - PRI_ORDER[b.priority] || b.created - a.created);
      const ready = all.filter((e) => e.status === 'buscando' && (inventoryCheck(e).best || {}).ok).length;
      app.fill(listBox,
        el('div', { class: 'row', style: { justifyContent: 'space-between', marginBottom: '10px' } },
          el('div', { class: 'tabs' }, [['buscando', 'Buscando (' + counts.buscando + ')'], ['conseguida', 'Conseguidas (' + counts.conseguida + ')'], ['todas', 'Todas']].map(([k, label]) =>
            el('button', { class: 'tab' + (st.filter === k ? ' active' : ''), onclick: () => { st.filter = k; saveSt(); drawList(); } }, label))),
          ready ? el('span', { class: 'tag fm-ready-tag' }, '✔ ' + ready + (ready === 1 ? ' ya está' : ' ya están') + ' en tu inventario') : null),
        shown.length ? el('div', { class: 'fm-grid-cards' }, shown.map(card))
          : el('div', { class: 'card' }, el('p', { class: 'muted', style: { margin: 0 } },
            st.filter === 'conseguida' ? 'Todavía no marcaste ninguna como conseguida.' : 'La lista está vacía. Usá "+ Agregar" o el botón "Farmear" del Asesor en Builds.')));
    }

    function draw() { if (!cat) return; drawForm(); drawList(); }

    function setCatalog(next) {
      cat = next;
      model = App.piezas.create(cat);
      ed = App.editor.create(model, { changed: () => {}, context: () => null });
    }

    async function init(force) {
      try {
        const next = await td2.loadCatalog(force);
        if (!alive) return;
        setCatalog(next);
        app.fill(infoBox, el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('span', null, el('strong', null, 'Catálogo: ' + cat.gearItems.filter((x) => !x.custom).length + ' piezas · ' + cat.weapons.filter((x) => !x.custom).length + ' armas'),
            el('span', { class: 'muted small' }, ' · orígenes: The Gear Spreadsheet')),
          el('button', { class: 'btn btn-sm', onclick: () => init(true) }, '↻ Actualizar catálogo')));
        draw();
        fuentes = await App.fuentes.load(force);
        if (alive) draw();
      } catch (e) {
        if (!alive) return;
        app.fill(infoBox, el('h2', null, 'No se pudo cargar el catálogo'),
          el('p', { class: 'muted' }, 'Revisá la conexión a internet y probá de nuevo. ' + e.message),
          el('button', { class: 'btn', onclick: () => init(true) }, 'Reintentar'));
      }
    }

    init(false);
    const offs = [
      app.on('farmeo', () => { if (cat) drawList(); }),
      app.on('inventario', () => { if (cat) drawList(); }),
      app.on('refresh', async () => {
        try { const next = await td2.loadCatalog(true); if (!alive) return; if (next.info.signature !== cat.info.signature) { setCatalog(next); draw(); } } catch (e) { /* próxima vuelta */ }
      })
    ];
    return () => { alive = false; offs.forEach((f) => f()); container.classList.remove('view-wide'); };
  }
});
