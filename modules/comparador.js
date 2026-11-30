/* Módulo: Comparador — dos piezas o armas lado a lado.
   Elegís del catálogo, ajustás cada atributo con sliders y elegís talentos de un desplegable. */
App.register({
  id: 'comparador',
  name: 'Comparador',
  icon: '⚖',
  description: 'Compará dos piezas o armas: catálogo, sliders de stats y talentos',
  order: 30,

  render(container, { store, app }) {
    const el = app.el;
    const td2 = App.td2;
    let cat = null;
    let alive = true;

    const st = Object.assign({ mode: 'gear', slot: 'Chest', wtype: 'Assault Rifle', gear: {}, weapon: {} }, store.get('state', {}));
    let saved = store.get('saved', []);
    const save = () => store.set('state', st);
    // Contexto de daño: lo que aporta el resto de tu build (lo comparten A y B)
    const CTX_DEFAULT = { wd: 0, chc: 0, chd: 0, hsd: 0, toc: 0, dta: 0, dth: 0, twd: 0, amp: '', target: 'armor', outOfCover: false, open: false };
    st.ctx = Object.assign({}, CTX_DEFAULT, st.ctx || {});

    // Piezas guardadas antes de esta versión tenían un solo núcleo y un solo mod
    function upgradeGear(b) {
      if (!b || b.cores) return b;
      b.cores = b.core && b.core.stat !== undefined ? [Object.assign({ choice: !b.core.stat }, b.core)] : [];
      b.mods = b.mod ? [b.mod] : [];
      delete b.core; delete b.mod;
      return b;
    }
    for (const pair of Object.values(st.gear)) { upgradeGear(pair.A); upgradeGear(pair.B); }
    for (const sv of saved) if (sv.mode === 'gear') upgradeGear(sv.build);

    const pairFor = () => st.mode === 'gear'
      ? (st.gear[st.slot] = st.gear[st.slot] || { A: null, B: null })
      : (st.weapon[st.wtype] = st.weapon[st.wtype] || { A: null, B: null });

    /* ---------- Estructura ---------- */
    const infoBox = el('div', { class: 'card stack' }, el('p', { class: 'muted', style: { margin: 0 } }, 'Cargando catálogo de ítems…'));
    const toolbar = el('div', { class: 'card stack', style: { marginTop: '14px' } });
    // Pieza A | Comparación | Pieza B (en pantallas angostas se apilan)
    const colA = el('div', { class: 'card cmp-col cmp-a' });
    const summary = el('div', { class: 'card cmp-mid' });
    const colB = el('div', { class: 'card cmp-col cmp-b' });
    const grid = el('div', { class: 'cmp-grid' }, colA, summary, colB);
    const ctxBox = el('div', { class: 'card ctx-box', style: { marginTop: '14px' } });
    const savedBox = el('div', { class: 'card stack', style: { marginTop: '14px' } });
    container.classList.add('view-wide');
    container.append(infoBox, toolbar, ctxBox, grid, savedBox);

    /* ---------- Utilidades de UI ---------- */
    function selectEl(options, value, onchange, placeholder) {
      // Si el valor guardado ya no está en el catálogo (ej: un stat que el juego quitó), se muestra igual
      const has = options.some((o) => (typeof o === 'string' ? o : o.value) === value);
      if (value && !has) options = [...options, { value, label: value + ' (no está en el catálogo actual)' }];
      const s = el('select', { onchange: (e) => onchange(e.target.value) },
        placeholder !== undefined ? el('option', { value: '' }, placeholder) : null,
        options.map((o) => typeof o === 'string' ? el('option', { value: o }, o) : el('option', { value: o.value }, o.label)));
      s.value = value || '';
      return s;
    }

    const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    /**
     * Selector de ítems con buscador: escribís parte del nombre, la marca o el talento.
     * Flechas para moverte, Enter para elegir, Esc para cerrar.
     */
    function itemPicker(items, value, onchange, placeholder) {
      const order = [...td2.QUALITY_ORDER, ...new Set(items.map((i) => i.quality).filter((q) => !td2.QUALITY_ORDER.includes(q)))];
      const sorted = order.flatMap((q) => items.filter((i) => i.quality === q).sort((a, b) => a.name.localeCompare(b.name)));
      const label = (i) => i.name + (i.variant && i.variant !== i.name ? ' (' + i.variant + ')' : '');
      const meta = (i) => [
        td2.QUALITY_ES[i.quality] || i.quality,
        i.brand && i.brand !== 'Exotic' && i.brand !== i.name ? i.brand : '',
        i.talent && i.talent !== 'A' ? i.talent : ''
      ].filter(Boolean).join(' · ');
      const hay = new Map(sorted.map((i) => [i.key, norm([label(i), i.brand, i.talent, td2.QUALITY_ES[i.quality], i.quality].join(' '))]));
      const current = items.find((i) => i.key === value);
      const id = 'pk-' + Math.random().toString(36).slice(2, 8);

      const input = el('input', {
        type: 'text', class: 'picker-input', placeholder, autocomplete: 'off', spellcheck: 'false',
        role: 'combobox', 'aria-expanded': 'false', 'aria-controls': id, 'aria-autocomplete': 'list',
        'aria-label': placeholder
      });
      input.value = current ? label(current) : '';
      const list = el('div', { class: 'picker-list', id, role: 'listbox' });
      list.hidden = true;
      const icon = el('span', { class: 'picker-icon', 'aria-hidden': 'true' });
      icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
      const wrap = el('div', { class: 'picker' }, icon, input, list);

      let visible = [], active = -1, open = false;

      function highlight() {
        let activeNode = null;
        for (const n of list.querySelectorAll('.picker-opt')) {
          const on = Number(n.dataset.idx) === active;
          n.classList.toggle('is-active', on);
          n.setAttribute('aria-selected', on ? 'true' : 'false');
          if (on) activeNode = n;
        }
        if (activeNode) { activeNode.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', activeNode.id); }
        else input.removeAttribute('aria-activedescendant');
      }

      function render(q) {
        const words = norm(q).split(/\s+/).filter(Boolean);
        visible = sorted.filter((i) => words.every((w) => hay.get(i.key).includes(w)));
        const nodes = [];
        let lastQ = null;
        visible.forEach((i, idx) => {
          if (i.quality !== lastQ) {
            nodes.push(el('div', { class: 'picker-group', role: 'presentation' }, td2.QUALITY_ES[i.quality] || i.quality));
            lastQ = i.quality;
          }
          nodes.push(el('div', {
            class: 'picker-opt pq-' + i.quality.replace(/\s/g, '') + (i.key === value ? ' is-current' : ''),
            role: 'option', id: id + '-' + idx, 'data-idx': idx,
            onmousedown: (e) => { e.preventDefault(); choose(i); },
            onmousemove: () => { if (active !== idx) { active = idx; highlight(); } }
          }, el('span', { class: 'picker-name' }, label(i)), el('span', { class: 'picker-meta' }, meta(i))));
        });
        list.replaceChildren(...(nodes.length ? nodes : [el('div', { class: 'picker-empty' }, 'Nada coincide con "' + q + '".')]));
        const ci = words.length ? -1 : visible.findIndex((i) => i.key === value);
        active = ci >= 0 ? ci : (visible.length ? 0 : -1);
        highlight();
      }

      function openList() {
        if (open) return;
        open = true;
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        input.select();
        render('');
      }
      function closeList() {
        if (!open) return;
        open = false;
        list.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.value = current ? label(current) : '';
      }
      function choose(i) {
        closeList();
        if (i.key !== value) onchange(i.key);
      }

      input.addEventListener('focus', openList);
      input.addEventListener('click', openList);
      input.addEventListener('input', () => { if (!open) openList(); render(input.value); });
      input.addEventListener('blur', () => setTimeout(closeList, 120));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!open) openList();
          else if (visible.length) { active = (active + 1) % visible.length; highlight(); }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (visible.length) { active = (active - 1 + visible.length) % visible.length; highlight(); }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (open && visible[active]) choose(visible[active]);
        } else if (e.key === 'Escape') {
          closeList();
          input.blur();
        }
      });
      return wrap;
    }

    const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    const typeOf = (stat) => (cat && cat.attrType[stat]) || (/(Damage|Critical|Headshot|Rate of Fire|Handling|Accuracy|Stability)/.test(stat) ? 'O' : 'U');

    /**
     * Fila de atributo: nombre (fijo o desplegable) + slider + número + % del máximo.
     * onVal no redibuja la columna (para que el slider no se trabe), solo el resumen.
     */
    function statRow(o) {
      const { label, stat, options, max, val, onStat, onVal, placeholder } = o;
      const min = o.min || 0;
      const type = stat ? typeOf(stat) : '';
      const head = el('div', { class: 'stat-head' },
        el('span', { class: 'stat-label' }, label),
        options ? selectEl(options, stat, onStat, placeholder || '— Elegí atributo —') : el('span', { class: 'stat-name a-dot t-' + type }, stat || '—'),
        o.weakKey ? el('span', { class: 'weak-badge', title: 'La tirada más baja de la pieza: la candidata a recalibrar u optimizar' }, 'A mejorar') : null);
      if (!stat) return el('div', { class: 'stat-row' }, head);
      if (td2.FLAT.has(stat) && max <= 1) {
        return el('div', { class: 'stat-row' }, head, el('div', { class: 'muted small' }, 'Valor fijo: ' + td2.fmt(stat, max)));
      }
      const step = max > 100 ? 1 : 0.1;
      const pct = el('span', { class: 'pct' });
      const num = el('input', { type: 'number', class: 'num', min, max, step, value: val });
      const range = el('input', { type: 'range', class: 'range t-' + type + (o.proto ? ' range-proto' : ''), min, max, step, value: val });
      const sync = (v, from) => {
        v = Math.max(min, Math.min(max, Number(v) || 0));
        if (from !== range) range.value = v;
        if (from !== num) num.value = step === 1 ? Math.round(v) : Math.round(v * 10) / 10;
        const p = Math.round((v / max) * 100);
        pct.textContent = p + '%';
        pct.className = 'pct ' + (p >= 95 ? 'p-top' : p >= 80 ? 'p-good' : 'p-low');
        onVal(v);
      };
      range.addEventListener('input', () => sync(range.value, range));
      num.addEventListener('change', () => sync(num.value, num));
      const row = el('div', { class: 'stat-row' }, head,
        el('div', { class: 'slider-line' }, range, num,
          el('span', { class: 'muted small' }, (min ? td2.fmt(stat, min) + ' – ' : 'máx ') + td2.fmt(stat, max)), pct));
      if (o.weakKey && o.side) weakRows[o.side].set(o.weakKey, row);
      const p = Math.round((val / max) * 100);
      pct.textContent = p + '%';
      pct.className = 'pct ' + (p >= 95 ? 'p-top' : p >= 80 ? 'p-good' : 'p-low');
      return row;
    }

    function talentBlock(label, name, options, onChange, freeList) {
      const desc = cat.talentDesc(name);
      let control;
      if (freeList) {
        const id = 'tl-' + Math.random().toString(36).slice(2, 8);
        control = el('div', null,
          el('input', { type: 'text', list: id, value: name || '', placeholder: 'Escribí o elegí un talento',
            onchange: (e) => onChange(e.target.value.trim()) }),
          el('datalist', { id }, freeList.map((t) => el('option', { value: t }))));
      } else if (options) {
        control = selectEl(options, name, onChange, '— Elegí talento —');
      } else {
        control = el('strong', null, name || '—');
      }
      const tags = name ? cat.talentTags(name) : [];
      return el('div', { class: 'talent-box' },
        el('div', { class: 'stat-label' }, label), control,
        tags.length ? el('div', { class: 'tal-tags' }, tags.map((t) =>
          el('span', { class: 'tag tal-' + t, title: App.danio.TALENT_TAGS[t].help }, App.danio.TALENT_TAGS[t].label))) : null,
        desc ? el('p', { class: 'muted small', style: { margin: '6px 0 0' } }, desc)
          : name ? el('p', { class: 'muted small', style: { margin: '6px 0 0' } }, 'Sin descripción en el catálogo.') : null);
    }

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

    function upgradesBlock(b, item, kind) {
      b.expertise = b.expertise || 0;
      const effect = kind === 'weapon' ? 'daño del arma' : 'armadura de la pieza';
      const expText = el('span', { class: 'muted small' });
      const setExpText = () => { expText.textContent = b.expertise ? '+' + b.expertise + '% ' + effect : 'sin bono'; };
      setExpText();
      const expNum = el('input', { type: 'number', class: 'num', min: 0, max: td2.EXPERTISE_MAX, step: 1, value: b.expertise });
      const expRange = el('input', { type: 'range', class: 'range', min: 0, max: td2.EXPERTISE_MAX, step: 1, value: b.expertise });
      const setExp = (v, from) => {
        v = Math.max(0, Math.min(td2.EXPERTISE_MAX, Math.round(Number(v) || 0)));
        b.expertise = v;
        if (from !== expRange) expRange.value = v;
        if (from !== expNum) expNum.value = v;
        setExpText(); save(); drawSummary();
      };
      expRange.addEventListener('input', () => setExp(expRange.value, expRange));
      expNum.addEventListener('change', () => setExp(expNum.value, expNum));

      const box = el('div', { class: 'upgrades-box' },
        el('div', { class: 'stat-head' }, el('span', { class: 'stat-label' }, 'Expertise'), el('strong', null, 'Grado'), expText),
        el('div', { class: 'slider-line' }, expRange, expNum, el('span', { class: 'muted small' }, 'máx ' + td2.EXPERTISE_MAX)));

      if (!canProto(item)) {
        box.append(el('div', { class: 'muted small' }, 'Los exóticos no pueden ser Prototype.'));
        return box;
      }
      const check = el('input', { type: 'checkbox', checked: !!b.proto, onchange: (e) => {
        b.proto = e.target.checked;
        if (b.proto && !b.augment) b.augment = { id: '', level: 10 };
        clampAll(b, item, kind);
        save(); draw();
      } });
      box.append(el('label', { class: 'proto-toggle' }, check, el('span', null, 'Prototype'),
        el('span', { class: 'muted small' }, b.proto ? 'el máximo normal pasa a ser el mínimo; el nuevo máximo es ~1,5×' : 'activalo si la pieza es Prototype')));

      if (b.proto) {
        const aug = b.augment || (b.augment = { id: '', level: 10 });
        const augSel = el('select', { onchange: (e) => { aug.id = e.target.value; save(); draw(); } },
          el('option', { value: '' }, '— Elegí augment —'),
          td2.AUGMENTS.map((x) => el('option', { value: x.id }, x.id)));
        augSel.value = aug.id || '';
        const lvlText = el('span', { class: 'muted small' });
        const lvlRange = el('input', { type: 'range', class: 'range range-proto', min: 1, max: 10, step: 1, value: aug.level || 10 });
        const desc = el('div', { class: 'muted small' });
        const setLvl = () => {
          aug.level = Number(lvlRange.value);
          lvlText.textContent = 'nivel ' + aug.level;
          desc.textContent = aug.id ? td2.augmentText(aug.id, aug.level) : 'Cada pieza o arma Prototype lleva un augment, del nivel 1 al 10.';
        };
        lvlRange.addEventListener('input', () => { setLvl(); save(); drawSummary(); });
        setLvl();
        box.append(el('div', { class: 'stat-head' }, el('span', { class: 'stat-label' }, 'Augment'), augSel));
        if (aug.id) box.append(el('div', { class: 'slider-line' }, lvlRange, lvlText));
        box.append(desc);
      }
      return box;
    }

    /* ---------- Equipo ---------- */
    const gearItem = (key) => cat.gearItems.find((i) => i.key === key);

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

    function gearColumn(side) {
      const pair = pairFor();
      const b = pair[side];
      const item = b ? gearItem(b.key) : null;
      const body = el('div', { class: 'stack' });
      weakRows[side] = new Map(); weakBoxes[side] = null;

      body.append(itemPicker(cat.gearItems.filter((i) => i.slot === st.slot), b && b.key,
        (key) => { pair[side] = defaultGear(gearItem(key)); save(); draw(); },
        'Buscar ' + td2.SLOT_ES[st.slot].toLowerCase() + ': nombre, marca o talento'));

      if (!b || !item) {
        body.append(el('p', { class: 'muted small' }, 'Elegí una pieza del catálogo o "Pieza personalizada" para cargar una nueva.'));
        return body;
      }

      body.append(el('div', { class: 'row small' },
        el('span', { class: 'tag q-' + item.quality.replace(/\s/g, '') }, td2.QUALITY_ES[item.quality] || item.quality),
        isProto(b, item) ? el('span', { class: 'tag q-Prototype' }, 'Prototype') : null,
        item.brand && item.brand !== 'Exotic' ? el('span', { class: 'muted' }, item.brand) : null));

      if (item.custom) {
        body.append(el('input', { type: 'text', value: b.name, placeholder: 'Nombre (ej: Striker\'s Mask)',
          onchange: (e) => { b.name = e.target.value.trim() || b.name; save(); drawSummary(); } }));
      }
      body.append(upgradesBlock(b, item, 'gear'));

      // Núcleos (algunos exóticos traen varios)
      b.cores.forEach((c, i) => {
        body.append(statRow({
          label: b.cores.length > 1 ? 'Núcleo ' + (i + 1) : 'Núcleo', stat: c.stat,
          options: c.choice ? Object.keys(td2.CORE_MAX) : null,
          ...range(c.stat, td2.CORE_MAX[c.stat] || 1, b, item), val: c.val, side, weakKey: 'core' + i,
          onStat: (s) => { b.cores[i] = { stat: s, val: range(s, td2.CORE_MAX[s] || 0, b, item).max, choice: true }; save(); draw(); },
          onVal: (v) => { c.val = v; save(); drawSummary(); }
        }));
      });

      // Atributos
      b.attrs.forEach((a, i) => {
        const r = range(a.stat, a.stat ? cat.gearAttrMax(a.stat, item.quality) : 1, b, item);
        body.append(statRow({
          label: 'Atributo ' + (i + 1), stat: a.stat,
          options: a.choice ? cat.gearAttrOptions(a.choice) : null,
          ...r, val: a.val, side, weakKey: 'attr' + i,
          onStat: (s) => { b.attrs[i] = { stat: s, val: range(s, cat.gearAttrMax(s, item.quality), b, item).max, choice: a.choice }; save(); draw(); },
          onVal: (v) => { a.val = v; save(); drawSummary(); }
        }));
      });

      body.append(weakBoxes[side] = el('div', { class: 'weak-box', hidden: true }));

      // Mods (algunas máscaras traen dos ranuras)
      b.mods.forEach((m, i) => {
        body.append(statRow({
          label: b.mods.length > 1 ? 'Mod ' + (i + 1) : 'Mod', stat: m.stat, options: cat.gearModOptions(m.choice), placeholder: '— Elegí mod —',
          max: m.stat ? cat.gearModMax(m.stat) : 1, val: m.val,
          onStat: (s) => { b.mods[i] = { stat: s, val: cat.gearModMax(s), choice: m.choice }; save(); draw(); },
          onVal: (v) => { m.val = v; save(); drawSummary(); }
        }));
      });

      // Talento
      if (item.talent) {
        const choose = item.talent === 'A';
        body.append(talentBlock('Talento', b.talent,
          choose && !item.custom ? cat.gearTalentOptions(item.slot) : null,
          (t) => { b.talent = t; save(); draw(); },
          item.custom ? cat.allGearTalents : null));
      }

      // Bonos de marca / set
      const bonus = cat.brands[item.brand];
      if (bonus && bonus.length) {
        body.append(el('div', { class: 'small muted stack', style: { gap: '4px' } },
          el('div', { class: 'stat-label' }, item.quality === 'Gearset' ? 'Bonos del set' : 'Bonos de marca'),
          bonus.map((t) => el('div', null,
            el('strong', null, t.pieces + (t.pieces === 1 ? ' pieza: ' : ' piezas: ')),
            t.bonuses.map((x) => '+' + x.val.toLocaleString('es-AR') + '% ' + x.stat).join(' · '),
            t.talent ? el('div', { style: { whiteSpace: 'pre-wrap' } }, (t.bonuses.length ? '' : 'Talento: ') + t.talent) : null))));
      }
      return body;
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
    const weaponItem = (key) => cat.weapons.find((w) => w.key === key);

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
    function weaponEffective(b) {
      const base = Object.assign({}, b.base);
      const pct = { rpm: 0, reload: 0, range: 0, magPct: 0 };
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

    function weaponColumn(side) {
      const pair = pairFor();
      const b = pair[side];
      const w = b ? weaponItem(b.key) : null;
      const body = el('div', { class: 'stack' });
      weakRows[side] = new Map(); weakBoxes[side] = null;

      body.append(itemPicker(cat.weapons.filter((x) => x.type === st.wtype), b && b.key,
        (key) => { pair[side] = defaultWeapon(weaponItem(key)); save(); draw(); }, 'Buscar arma: nombre, modelo o talento'));

      if (!b || !w) {
        body.append(el('p', { class: 'muted small' }, 'Elegí un arma del catálogo o "Arma personalizada".'));
        return body;
      }

      body.append(el('div', { class: 'row small' },
        el('span', { class: 'tag q-' + w.quality.replace(/\s/g, '') }, td2.QUALITY_ES[w.quality] || w.quality),
        isProto(b, w) ? el('span', { class: 'tag q-Prototype' }, 'Prototype') : null,
        w.variant && w.variant !== w.name ? el('span', { class: 'muted' }, 'Modelo: ' + w.variant) : null));
      body.append(upgradesBlock(b, w, 'weapon'));

      // Stats base (editables en personalizada)
      const baseFields = [['dmg', 'Daño base'], ['rpm', 'RPM'], ['mag', 'Cargador'], ['reload', 'Recarga (ms)'], ['range', 'Alcance (m)'], ['hsd', 'Headshot %']];
      if (w.custom) {
        body.append(el('input', { type: 'text', value: b.name, placeholder: 'Nombre (ej: St. Elmo\'s Engine)',
          onchange: (e) => { b.name = e.target.value.trim() || b.name; save(); drawSummary(); } }));
        body.append(el('div', { class: 'base-grid' }, baseFields.map(([k, label]) =>
          el('label', { class: 'small' }, el('span', { class: 'muted' }, label),
            el('input', { type: 'number', value: b.base[k], min: 0, onchange: (e) => { b.base[k] = Number(e.target.value) || 0; save(); drawSummary(); } })))));
      } else {
        // la ficha se vuelve a dibujar al mover sliders o cambiar mods (ver drawSummary)
        const grid = el('div', { class: 'base-grid' });
        baseGrids[side] = grid;
        fillBaseGrid(grid, b);
        body.append(grid);
      }

      body.append(statRow({
        label: 'Núcleo 1', stat: b.core1.stat, ...range(b.core1.stat, w.core1Max, b, w), val: b.core1.val, side, weakKey: 'core1',
        onVal: (v) => { b.core1.val = v; save(); drawSummary(); }
      }));
      const core2Max = w.custom ? cat.weaponCore2Max(w.type, b.core2.stat) : w.core2Max;
      body.append(statRow({
        label: 'Núcleo 2', stat: b.core2.stat, options: w.custom ? cat.weaponCore2Options(w.type) : null,
        ...range(b.core2.stat, core2Max || 1, b, w), val: b.core2.val, side, weakKey: 'core2',
        onStat: (s) => { b.core2 = { stat: s, val: range(s, cat.weaponCore2Max(w.type, s), b, w).max }; save(); draw(); },
        onVal: (v) => { b.core2.val = v; save(); drawSummary(); }
      }));
      body.append(statRow({
        label: 'Atributo', stat: b.attr.stat, options: b.attr.choice ? cat.weaponAttrOptions(w.type) : null,
        ...range(b.attr.stat, b.attr.stat ? cat.weaponAttrMax(b.attr.stat) : 1, b, w), val: b.attr.val, side, weakKey: 'attr',
        onStat: (s) => { b.attr = { stat: s, val: range(s, cat.weaponAttrMax(s), b, w).max, choice: true }; save(); draw(); },
        onVal: (v) => { b.attr.val = v; save(); drawSummary(); }
      }));
      body.append(weakBoxes[side] = el('div', { class: 'weak-box', hidden: true }));
      body.append(talentBlock('Talento', b.talent,
        w.talent === 'A' && !w.custom ? cat.weaponTalentOptions(w.type) : null,
        (t) => { b.talent = t; save(); draw(); },
        w.custom ? cat.allWeaponTalents : null));
      body.append(weaponModsBlock(b, w));
      return body;
    }

    /** Ficha del arma: valor base → valor con mods y bonos (en verde si cambió) */
    const baseGrids = {};
    const BASE_FIELDS = [['dmg', 'Daño base'], ['rpm', 'RPM'], ['mag', 'Cargador'], ['reload', 'Recarga (ms)'], ['range', 'Alcance (m)'], ['hsd', 'Headshot %']];
    function fillBaseGrid(grid, b) {
      if (!grid || !b) return;
      const eff = weaponEffective(b).base;
      const show = (v) => Math.round(v).toLocaleString('es-AR');
      grid.replaceChildren(...BASE_FIELDS.map(([k, label]) => {
        const changed = Math.round(eff[k]) !== Math.round(b.base[k]);
        const better = k === 'reload' ? eff[k] < b.base[k] : eff[k] > b.base[k];
        return el('div', { class: 'small' }, el('div', { class: 'muted' }, label),
          !b.base[k] ? el('strong', null, '—')
            : changed ? el('span', { title: 'Con modificaciones y bonos' }, el('span', { class: 'muted' }, show(b.base[k]) + ' → '), el('strong', { class: better ? 'mod-up' : 'mod-down' }, show(eff[k])))
            : el('strong', null, show(b.base[k])));
      }));
    }

    /** Ranuras de modificaciones del arma: solo muestra los mods compatibles */
    function weaponModsBlock(b, w) {
      b.mods = b.mods || defaultWeaponMods(w);
      const rows = td2.MOD_SLOTS.map((slot) => {
        const label = el('span', { class: 'stat-label' }, td2.MOD_SLOT_ES[slot]);
        const opts = cat.weaponModOptions(w, slot);
        if (!opts.length) return el('div', { class: 'mod-row' }, label, el('span', { class: 'muted small' }, 'Sin ranura'));
        const current = b.mods[slot] ? cat.weaponModByName(slot, b.mods[slot]) : null;
        if (cat.isFixedModSlot(w, slot)) {
          const m = current || opts[0];
          return el('div', { class: 'mod-row' }, label,
            el('div', null, el('div', null, m.name, el('span', { class: 'tag', style: { marginLeft: '6px' } }, 'fijo')), el('div', { class: 'muted small' }, modText(m))));
        }
        const sel = el('select', { onchange: (e) => { b.mods[slot] = e.target.value; save(); draw(); } },
          el('option', { value: '' }, '— Sin mod —'),
          opts.map((m) => el('option', { value: m.name }, m.name + (m.spec ? ' [' + m.spec + ']' : '') + ' · ' + modText(m))));
        sel.value = b.mods[slot] || '';
        return el('div', { class: 'mod-row' }, label, el('div', { class: 'stack', style: { gap: '4px' } }, sel,
          current ? el('div', { class: 'muted small' }, modText(current) + (current.spec ? ' · requiere ' + current.spec : '')) : null));
      });
      const notes = weaponEffective(b).notes;
      return el('div', { class: 'mods-box' }, el('div', { class: 'stat-label' }, 'Modificaciones'), rows,
        notes.length ? el('div', { class: 'small', style: { color: 'var(--a-util)' } }, 'Efecto especial: ' + notes.join(' · ')) : null);
    }

    function weaponTotals(b) {
      const out = new Map();
      if (!b) return { totals: out, quality: null };
      const w = weaponItem(b.key);
      const entries = [
        [b.core1.stat, b.core1.val, range(b.core1.stat, w ? w.core1Max : 15, b, w).max],
        [b.core2.stat, b.core2.val, range(b.core2.stat, w && !w.custom ? w.core2Max : cat.weaponCore2Max(w ? w.type : '', b.core2.stat), b, w).max],
        [b.attr.stat, b.attr.val, b.attr.stat ? range(b.attr.stat, cat.weaponAttrMax(b.attr.stat), b, w).max : 1]
      ].filter(([s, , m]) => s && m);
      const eff = weaponEffective(b);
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

    /* ---------- Daño: lo que aporta el arma + el contexto de tu build ---------- */
    const D = App.danio;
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
    const ctxBonuses = () => ({ wd: st.ctx.wd, twd: st.ctx.twd, amp: D.parseAmp(st.ctx.amp), chc: st.ctx.chc, chd: st.ctx.chd, hsd: st.ctx.hsd, toc: st.ctx.toc, dta: st.ctx.dta, dth: st.ctx.dth });
    const situation = () => ({ target: st.ctx.target, outOfCover: !!st.ctx.outOfCover });

    function damageOf(b, T) {
      if (!b || !T.base || !T.base.dmg) return null;
      const r = D.bullet(T.base.dmg, D.merge(weaponBonuses(b), ctxBonuses()), situation());
      const infinite = (T.notes || []).some((n) => /infinito/i.test(n));
      return Object.assign(r, D.magazine(r.avg, T.base.rpm, T.base.mag, T.base.reload, infinite));
    }

    function damageRows(pair, A, B, int) {
      const dA = damageOf(pair.A, A), dB = damageOf(pair.B, B);
      if (!dA && !dB) return [];
      const v = (d, k) => d ? d[k] : undefined;
      const sec = (x) => x.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const pct1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-AR') + '%';
      const where = (st.ctx.target === 'armor' ? 'contra armadura' : 'contra salud') + (st.ctx.outOfCover ? ', fuera de cobertura' : '');
      const out = [cmpSep('Daño por bala · ' + where)];
      for (const [k, label] of [['body', 'Cuerpo'], ['crit', 'Crítico'], ['head', 'Headshot'], ['headCrit', 'Headshot crítico'], ['avg', 'Promedio por bala *']]) {
        out.push(...cmpRow(label, v(dA, k), v(dB, k), 'x', { format: int }));
      }
      out.push(...cmpRow('Prob. de crítico', v(dA, 'chc'), v(dB, 'chc'), 'x', { format: pct1 }));
      const over = [['A', dA], ['B', dB]].filter(([, d]) => d && d.chcExcess > 0);
      if (over.length) {
        out.push(el('div', { class: 'cr-warn' }, '⚠ Tope de crítico 60%: ' + over.map(([s, d]) =>
          s + ' llega a ' + pct1(d.chcRaw) + ' (sobran ' + pct1(d.chcExcess) + ')').join(' · ') + '. Lo que pasa de 60% no suma: conviene cambiarlo por daño crítico.'));
      }
      out.push(cmpSep('Cargador y DPS'));
      out.push(...cmpRow('Daño por cargador', v(dA, 'perMag'), v(dB, 'perMag'), 'x', { format: int }));
      out.push(...cmpRow('Vaciar cargador (s)', v(dA, 'emptyS'), v(dB, 'emptyS'), 'x', { format: sec, neutral: true }));
      out.push(...cmpRow('DPS en ráfaga', v(dA, 'burst'), v(dB, 'burst'), 'x', { format: int }));
      out.push(...cmpRow('DPS sostenido', v(dA, 'sustained'), v(dB, 'sustained'), 'x', { format: int }));
      return out;
    }

    /** Caja "Tu build": lo que suma el resto de tu equipo. Se usa para el daño de A y de B. */
    const CTX_FIELDS = [
      ['wd', 'Daño de arma', 'Núcleos rojos, marcas, sets, reloj SHD y especialización (sin esta arma)'],
      ['chc', 'Prob. de crítico', 'Lo que suman tus piezas, reloj y especialización (sin esta arma)'],
      ['chd', 'Daño crítico', 'Solo los bonos: el juego ya da 25% de base'],
      ['hsd', 'Daño headshot', 'Bonos de tus piezas (el headshot innato del arma ya está contado)'],
      ['toc', 'Fuera de cobertura', 'Daño a objetivos fuera de cobertura'],
      ['dta', 'A armadura', 'Daño a armadura'],
      ['dth', 'A salud', 'Daño a salud']
    ];
    function drawContext() {
      if (st.mode !== 'weapon') { ctxBox.hidden = true; return; }
      ctxBox.hidden = false;
      const c = st.ctx;
      const brief = el('span', { class: 'muted small' });
      const setBrief = () => {
        const parts = CTX_FIELDS.filter(([k]) => c[k]).map(([k, label]) => label.toLowerCase() + ' ' + c[k] + '%');
        if (c.twd) parts.push('total ' + c.twd + '%');
        if (D.parseAmp(c.amp).length) parts.push('amplificado ' + D.parseAmp(c.amp).join(' × ') + '%');
        brief.textContent = parts.length ? parts.join(' · ') : 'vacío: el daño solo cuenta los bonos de cada arma';
      };
      setBrief();
      const changed = () => { save(); setBrief(); drawSummary(); };
      const num = (k) => el('input', { type: 'number', class: 'num', min: 0, step: 0.1, value: c[k] || 0,
        onchange: (e) => { c[k] = Math.max(0, Number(e.target.value) || 0); e.target.value = c[k]; changed(); } });
      const field = ([k, label, help]) => el('label', { class: 'ctx-field', title: help },
        el('span', { class: 'stat-label' }, label), el('div', { class: 'row', style: { gap: '4px', flexWrap: 'nowrap' } }, num(k), el('span', { class: 'muted' }, '%')),
        el('span', { class: 'muted small' }, help));
      const target = el('select', { onchange: (e) => { c.target = e.target.value; changed(); } },
        el('option', { value: 'armor' }, 'Armadura'), el('option', { value: 'health' }, 'Salud'));
      target.value = c.target;
      const cover = el('input', { type: 'checkbox', checked: !!c.outOfCover, onchange: (e) => { c.outOfCover = e.target.checked; changed(); } });
      const amp = el('input', { type: 'text', value: c.amp, placeholder: 'ej: 20, 25',
        onchange: (e) => { c.amp = e.target.value; changed(); } });

      const details = el('details', { open: c.open, ontoggle: (e) => { c.open = e.target.open; save(); } },
        el('summary', null, el('strong', null, 'Tu build'), ' ', brief),
        el('p', { class: 'muted small' }, 'Cargá lo que suma el resto de tu equipo. Los números de cada arma (núcleos, atributo, mods y Expertise) ya se cuentan solos. Cuando exista el módulo de Builds, esto se va a poder tomar de un build guardado.'),
        el('div', { class: 'ctx-grid' }, CTX_FIELDS.map(field)),
        el('div', { class: 'ctx-grid' },
          el('label', { class: 'ctx-field', title: 'Talentos que dicen "increases total weapon damage"' },
            el('span', { class: 'stat-label' }, 'Daño total de arma'), el('div', { class: 'row', style: { gap: '4px', flexWrap: 'nowrap' } }, num('twd'), el('span', { class: 'muted' }, '%')),
            el('span', { class: 'muted small' }, 'Talentos "total weapon damage" activos, sumados')),
          el('label', { class: 'ctx-field', title: 'Talentos que dicen "amplifies": cada uno multiplica aparte' },
            el('span', { class: 'stat-label' }, 'Amplificados'), amp,
            el('span', { class: 'muted small' }, 'Uno por talento activo, separados por coma')),
          el('label', { class: 'ctx-field' }, el('span', { class: 'stat-label' }, 'Le pegás a'), target,
            el('span', { class: 'muted small' }, 'Usa daño a armadura o a salud')),
          el('label', { class: 'proto-toggle', style: { alignSelf: 'center' } }, cover, el('span', null, 'Objetivo fuera de cobertura'))),
        el('div', { class: 'row' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
          Object.assign(c, CTX_DEFAULT, { open: true }); save(); drawContext(); drawSummary();
        } }, 'Poner en cero')));
      ctxBox.replaceChildren(details);
    }

    /* ---------- Tirada a mejorar (recalibrar u optimizar) ---------- */
    const weakRows = { A: new Map(), B: new Map() };
    const weakBoxes = { A: null, B: null };

    /** La tirada más baja de la pieza (núcleos y atributos; los mods se cambian, no se recalibran) */
    function weakestRoll(b, isGear) {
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
      if (!isGear) low.gain = maxGain(b, low.key, low.max);
      return low;
    }

    /** Cuánto mejora el daño del arma si esa tirada llega al máximo (con "Tu build") */
    function maxGain(b, key, max) {
      const now = damageOf(b, weaponTotals(b));
      const copy = JSON.parse(JSON.stringify(b));
      copy[key].val = max;
      const best = damageOf(copy, weaponTotals(copy));
      if (!now || !best || !now.sustained) return null;
      const avg = (best.avg / now.avg - 1) * 100, sustained = (best.sustained / now.sustained - 1) * 100;
      return sustained >= 0.05 || avg >= 0.05 ? { avg, sustained } : null;
    }

    const WEAK_ACTION = {
      recal: 'Recalibrala si tu biblioteca tiene una mejor, u optimizala hasta el 100%.',
      golden: 'Es la parte dorada de la pieza nombrada: no se recalibra, solo se optimiza.',
      exotic: 'Los exóticos no se recalibran: lo que queda es optimizarla.',
      proto: 'Es Prototype: una tirada normal de la biblioteca queda por debajo de su mínimo, así que conviene optimizar.'
    };
    function showWeak(side, wk) {
      for (const [key, row] of weakRows[side]) row.classList.toggle('stat-weak', !!(wk && !wk.ok && wk.key === key));
      const box = weakBoxes[side];
      if (!box || !box.isConnected) return;
      box.hidden = !wk;
      if (!wk) return;
      if (wk.ok) { box.className = 'weak-box ok'; box.replaceChildren(el('strong', null, '✔ Todas las tiradas están al 95% o más.'), el('span', { class: 'muted small' }, ' No vale la pena gastar en recalibrar.')); return; }
      box.className = 'weak-box';
      app.fill(box,
        el('div', null, el('strong', null, 'A mejorar: '), wk.stat + ' al ' + Math.round(wk.pct * 100) + '% ',
          el('span', { class: 'muted' }, '(' + td2.fmt(wk.stat, wk.val) + ' de ' + td2.fmt(wk.stat, wk.max) + ')')),
        wk.gain ? el('div', { class: 'small' }, 'Al máximo: +' + (Math.round(wk.gain.avg * 10) / 10).toLocaleString('es-AR') + '% de daño promedio por bala y +' +
          (Math.round(wk.gain.sustained * 10) / 10).toLocaleString('es-AR') + '% de DPS sostenido.') : null,
        el('div', { class: 'muted small' }, WEAK_ACTION[wk.action] + (wk.action === 'recal' ? ' Ojo: cada pieza se recalibra en una sola ranura, y una tirada optimizada ya no se puede recalibrar.' : '')));
    }

    /* ---------- Columna del medio: comparación stat por stat ---------- */
    const qClass = (q) => 'pct ' + (q >= 95 ? 'p-top' : q >= 80 ? 'p-good' : 'p-low');

    /** Una fila: valor de A | nombre del stat (y diferencia) | valor de B. Gana el verde. */
    function cmpRow(label, a, b, fmtStat, opts) {
      const o = opts || {};
      const has = (v) => v !== undefined && v !== null && !isNaN(v);
      const both = has(a) && has(b);
      let win = null;
      if (both && !o.neutral && Math.abs(b - a) >= 0.05) win = (o.lower ? b < a : b > a) ? 'B' : 'A';
      const show = (v) => has(v) ? (o.format ? o.format(v) : td2.fmt(fmtStat, v)) : '—';
      let note;
      if (!both && (has(a) || has(b))) note = el('div', { class: 'cr-diff muted' }, 'solo en ' + (has(a) ? 'A' : 'B'));
      else if (both && o.neutral && Math.abs(b - a) >= 0.005) note = el('div', { class: 'cr-diff muted' }, 'B ' + (b > a ? '+' : '−') + (o.format ? o.format(Math.abs(b - a)) : td2.fmt(fmtStat, Math.abs(b - a))));
      else if (both && !win) note = el('div', { class: 'cr-diff muted' }, 'igual');
      else if (win) {
        const d = o.format ? o.format(Math.abs(b - a)) : td2.fmt(fmtStat, Math.abs(b - a));
        const sign = o.lower ? '−' : '+';   // en recarga, gana el que tarda menos
        note = el('div', { class: 'cr-diff' }, win === 'A' ? '◀ A ' + sign + d : 'B ' + sign + d + ' ▶');
      }
      return [
        el('div', { class: 'cr-a' + (win === 'A' ? ' win' : '') }, show(a)),
        el('div', { class: 'cr-mid' }, el('div', { class: 'cr-label' }, o.type ? el('span', { class: 'a-dot t-' + o.type }, label) : label), note),
        el('div', { class: 'cr-b' + (win === 'B' ? ' win' : '') }, show(b))
      ];
    }
    const cmpSep = (title) => el('div', { class: 'cr-sep' }, title || '');

    function drawSummary() {
      if (!cat) return;
      const pair = pairFor();
      const isGear = st.mode === 'gear';
      const calc = isGear ? gearTotals : weaponTotals;
      const A = calc(pair.A), B = calc(pair.B);

      if (!pair.A && !pair.B) {
        app.fill(summary,
          el('div', { class: 'cmp-mid-title' }, 'Comparación'),
          el('p', { class: 'muted cmp-empty' }, 'Elegí una pieza en A y otra en B. Acá vas a ver cada stat lado a lado, con la diferencia marcada en verde.'));
        return;
      }

      const weak = { A: weakestRoll(pair.A, isGear), B: weakestRoll(pair.B, isGear) };
      for (const side of ['A', 'B']) showWeak(side, weak[side]);

      const cells = [];
      if (!isGear) {
        // la ficha de cada columna también se actualiza en vivo
        for (const side of ['A', 'B']) if (pair[side] && baseGrids[side] && baseGrids[side].isConnected) fillBaseGrid(baseGrids[side], pair[side]);
        cells.push(cmpSep('Stats del arma'));
        const int = (v) => Math.round(v).toLocaleString('es-AR');
        const baseDefs = [['dmg', 'Daño base'], ['rpm', 'RPM'], ['mag', 'Cargador'], ['reload', 'Recarga (ms)', true], ['range', 'Alcance (m)'], ['hsd', 'Daño headshot', false, true]];
        // base con los mods aplicados (balas extra, cadencia, recarga, alcance)
        const pick = (T, x, k) => x && T.base && (T.base[k] || k !== 'hsd') ? T.base[k] : undefined;
        for (const [k, label, lower, pct] of baseDefs) {
          const a = pick(A, pair.A, k), bb = pick(B, pair.B, k);
          if (a === undefined && bb === undefined) continue;   // ej: el catálogo no trae el headshot base de los rifles de tirador
          cells.push(...cmpRow(label, a, bb, 'x', { lower, format: pct ? undefined : int }));
        }
        cells.push(...damageRows(pair, A, B, int));
      }

      const stats = [...new Set([...A.totals.keys(), ...B.totals.keys()])]
        .sort((x, y) => 'ODU'.indexOf(typeOf(x)) - 'ODU'.indexOf(typeOf(y)) || x.localeCompare(y));
      if (stats.length && isGear) cells.push(cmpSep('Atributos'));
      for (const s of stats) cells.push(...cmpRow(s, A.totals.get(s), B.totals.get(s), s, { type: typeOf(s) }));

      // Expertise y augment (Prototype)
      const exp = (x) => x ? (x.expertise || 0) : undefined;
      if ((pair.A && pair.A.expertise) || (pair.B && pair.B.expertise)) {
        cells.push(...cmpRow(isGear ? 'Expertise (armadura)' : 'Expertise (daño)', exp(pair.A), exp(pair.B), 'x', { format: (v) => Math.round(v) + '%' }));
      }
      const itemOf = (x) => x ? (isGear ? gearItem(x.key) : weaponItem(x.key)) : null;
      const protoA = isProto(pair.A, itemOf(pair.A)), protoB = isProto(pair.B, itemOf(pair.B));
      if (protoA || protoB) {
        const aug = (x, on) => on && x.augment && x.augment.id ? x.augment.id + ' ' + td2.augmentValue(x.augment.id, x.augment.level).toLocaleString('es-AR') + '%' : (on ? 'sin elegir' : '—');
        cells.push(el('div', { class: 'cr-a cr-text' }, aug(pair.A, protoA)), el('div', { class: 'cr-mid' }, el('div', { class: 'cr-label' }, 'Augment')), el('div', { class: 'cr-b cr-text' }, aug(pair.B, protoB)));
      }

      cells.push(cmpSep(''));
      const q = (v) => v === null ? el('span', { class: 'muted' }, '—') : el('span', { class: qClass(v) }, v + '%');
      cells.push(el('div', { class: 'cr-a' }, q(A.quality)), el('div', { class: 'cr-mid' }, el('div', { class: 'cr-label' }, 'Calidad de tiradas')), el('div', { class: 'cr-b' }, q(B.quality)));
      const weakText = (x, wk) => !x ? '—' : !wk ? 'Sin tiradas' : wk.ok ? 'Todo ≥95%' : wk.stat + ' ' + Math.round(wk.pct * 100) + '%';
      cells.push(el('div', { class: 'cr-a cr-text' }, weakText(pair.A, weak.A)), el('div', { class: 'cr-mid' }, el('div', { class: 'cr-label' }, 'Tirada a mejorar')), el('div', { class: 'cr-b cr-text' }, weakText(pair.B, weak.B)));
      if (!isGear && ((weak.A && weak.A.gain) || (weak.B && weak.B.gain))) {
        const g = (wk) => wk && wk.gain ? wk.gain.sustained : undefined;
        cells.push(...cmpRow('Al máximo: DPS sostenido', g(weak.A), g(weak.B), 'x', { neutral: true, format: (v) => '+' + (Math.round(v * 10) / 10).toLocaleString('es-AR') + '%' }));
      }
      const tal = (x) => x && x.talent ? x.talent : '—';
      cells.push(el('div', { class: 'cr-a cr-text' }, tal(pair.A)), el('div', { class: 'cr-mid' }, el('div', { class: 'cr-label' }, 'Talento')), el('div', { class: 'cr-b cr-text' }, tal(pair.B)));

      app.fill(summary,
        el('div', { class: 'cmp-mid-title' }, 'Comparación'),
        el('div', { class: 'cmp-rows cmp-names' },
          el('div', { class: 'cr-a cr-name', title: pair.A ? pair.A.name : '' }, pair.A ? pair.A.name : 'A'),
          el('div', { class: 'cr-mid muted small' }, 'vs'),
          el('div', { class: 'cr-b cr-name', title: pair.B ? pair.B.name : '' }, pair.B ? pair.B.name : 'B')),
        el('div', { class: 'cmp-rows' }, cells),
        el('p', { class: 'muted small cmp-foot' },
          'En verde, el valor que gana. Suma núcleos, atributos y mods; talentos y bonos de set no se puntúan porque dependen de tu build. ' +
          'La calidad de tiradas se mide contra el máximo vigente (el de Prototype si corresponde). ' +
          (isGear ? '' : 'Los stats incluyen los mods; el daño headshot suma la base del arma y todos sus bonos (los rifles de tirador no tienen headshot innato: es su núcleo 2). ' +
            'El daño suma esta arma (núcleos, atributo, mods, Expertise) más "Tu build". * Promedio al cuerpo con tu probabilidad de crítico; el DPS usa ese promedio y el sostenido incluye la recarga. ' +
            'Fórmula según las mediciones de la comunidad (The Gear Spreadsheet).')));
    }

    /* ---------- Mis piezas guardadas ---------- */
    function drawSaved() {
      const scope = (s) => s.mode === st.mode && (st.mode === 'gear' ? s.slot === st.slot : s.wtype === st.wtype);
      const list = saved.filter(scope);
      const where = st.mode === 'gear' ? td2.SLOT_ES[st.slot] : td2.WEAPON_ES[st.wtype];
      savedBox.replaceChildren(
        el('h2', null, 'Mis piezas guardadas · ' + where),
        list.length ? el('div', { class: 'stack' }, list.map((s) => el('div', { class: 'row saved-row' },
          el('strong', { style: { flex: 1 } }, s.build.name),
          el('span', { class: 'muted small' }, new Date(s.saved).toLocaleDateString('es-AR')),
          el('button', { class: 'btn btn-sm', onclick: () => { pairFor().A = JSON.parse(JSON.stringify(s.build)); save(); draw(); } }, '→ A'),
          el('button', { class: 'btn btn-sm', onclick: () => { pairFor().B = JSON.parse(JSON.stringify(s.build)); save(); draw(); } }, '→ B'),
          el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => {
            if (!confirm('¿Borrar "' + s.build.name + '"?')) return;
            saved = saved.filter((x) => x.id !== s.id); store.set('saved', saved); drawSaved();
          } }, 'Borrar'))))
          : el('p', { class: 'muted small', style: { margin: 0 } }, 'Usá "Guardar" en una columna para tener tus piezas reales a mano y compararlas después.'));
    }

    function saveSide(side) {
      const b = pairFor()[side];
      if (!b) { app.toast('No hay nada para guardar en ' + side + '.', 'error'); return; }
      const name = prompt('Nombre para guardarla:', b.name);
      if (name === null) return;
      const build = JSON.parse(JSON.stringify(b));
      build.name = name.trim() || b.name;
      saved.unshift({ id: app.uid(), mode: st.mode, slot: st.slot, wtype: st.wtype, saved: Date.now(), build });
      store.set('saved', saved);
      app.toast('Guardada en Mis piezas.', 'ok');
      drawSaved();
    }

    /* ---------- Dibujo general ---------- */
    function drawToolbar() {
      const modeTabs = el('div', { class: 'tabs' }, [['gear', 'Equipo'], ['weapon', 'Armas']].map(([m, label]) =>
        el('button', { class: 'tab' + (st.mode === m ? ' active' : ''), onclick: () => { st.mode = m; save(); draw(); } }, label)));
      const sub = st.mode === 'gear'
        ? el('div', { class: 'tabs' }, td2.SLOTS.map((s) =>
            el('button', { class: 'tab tab-sm' + (st.slot === s ? ' active' : ''), onclick: () => { st.slot = s; save(); draw(); } }, td2.SLOT_ES[s])))
        : el('div', { class: 'tabs' }, td2.WEAPON_TYPES.map((t) =>
            el('button', { class: 'tab tab-sm' + (st.wtype === t ? ' active' : ''), onclick: () => { st.wtype = t; save(); draw(); } }, td2.WEAPON_ES[t])));
      toolbar.replaceChildren(
        el('div', { class: 'row', style: { justifyContent: 'space-between' } }, modeTabs,
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-sm', onclick: () => { const p = pairFor(); [p.A, p.B] = [p.B, p.A]; save(); draw(); } }, '⇄ Intercambiar'),
            el('button', { class: 'btn btn-sm', onclick: () => { const p = pairFor(); p.B = p.A ? JSON.parse(JSON.stringify(p.A)) : null; save(); draw(); } }, 'Copiar A → B'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { const p = pairFor(); p.A = p.B = null; save(); draw(); } }, 'Vaciar'))),
        sub);
    }

    function drawColumns() {
      for (const [side, col] of [['A', colA], ['B', colB]]) {
        col.replaceChildren(
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('h2', { style: { margin: 0 } }, 'Pieza ' + side),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: () => saveSide(side) }, '💾 Guardar')),
          st.mode === 'gear' ? gearColumn(side) : weaponColumn(side));
      }
    }

    function draw() {
      if (!cat) return;
      drawToolbar();
      drawContext();
      drawColumns();
      drawSummary();
      drawSaved();
    }

    function drawInfo() {
      const i = cat.info;
      const src = i.sources || { buildstation: 0, total: 0 };
      const live = src.buildstation === src.total && src.total > 0;
      const partial = src.buildstation > 0 && !live;
      const when = (iso) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const sourceText = live && src.robot === src.total
        ? ' · datos de BuildStation traídos por el robot' + (i.updatedAt ? ' · último cambio ' + when(i.updatedAt) : '')
        : live ? ' · BuildStation' + (src.robot ? ' (robot + directo)' : ' (directo)')
        : partial ? ' · BuildStation en ' + src.buildstation + ' de ' + src.total + ' tablas, el resto del CSV viejo'
        : ' · CSV viejo de GitHub' + (i.updatedAt ? ' (último cambio ' + new Date(i.updatedAt).toLocaleDateString('es-AR') + ')' : '');
      infoBox.replaceChildren(...[
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('div', null,
            el('strong', null, 'Catálogo: ' + cat.gearItems.filter((x) => !x.custom).length + ' piezas · ' + cat.weapons.filter((x) => !x.custom).length + ' armas'),
            el('span', { class: 'muted small' }, sourceText, i.offline ? ' · sin conexión: copia guardada' : '')),
          el('button', { class: 'btn btn-sm', onclick: () => init(true) }, '↻ Actualizar catálogo')),
        live ? null : el('p', { class: 'small', style: { margin: 0, color: 'var(--a-util)' } },
          '⚠ No se pudo usar BuildStation' + (partial ? ' para todas las tablas' : '') + ': se usa el CSV viejo del repo, que no trae ítems recientes (St. Elmo\'s, Memento, Heartbreaker…). ' +
          (App.site.online ? 'Si recién publicaste la herramienta, corré el robot una vez desde la pestaña Actions de GitHub.' : 'Publicada en GitHub Pages, el robot trae los datos nuevos.') +
          ' Mientras tanto, usá "Pieza / Arma personalizada".'),
        i.checks ? el('details', { class: 'small' },
          el('summary', { class: 'muted', style: { cursor: 'pointer' } },
            'Diagnóstico del robot: ' + Object.values(i.checks).filter((w) => w.length).length + ' de ' + Object.keys(i.checks).length + ' ítems clave encontrados'),
          el('div', { class: 'row', style: { marginTop: '8px' } }, Object.entries(i.checks).map(([item, where]) => {
            const groups = [...new Set(where.map((w) => w.split('/')[0]))].map((g) => ({ buildstation: 'BuildStation', gearsheet: 'Gear Spreadsheet' })[g] || g);
            return el('span', { class: 'tag', title: where.join('\n') || 'No aparece en ninguna fuente', style: { color: where.length ? 'var(--ok)' : 'var(--danger)' } },
              (where.length ? '✔ ' : '✖ ') + item + (groups.length ? ' · ' + groups.join(', ') : ''));
          }))) : null,
      ].filter(Boolean));
    }

    async function init(force) {
      infoBox.replaceChildren(el('p', { class: 'muted', style: { margin: 0 } }, force ? 'Actualizando catálogo…' : 'Cargando catálogo de ítems…'));
      try {
        cat = await td2.loadCatalog(force);
        if (!alive) return;
        for (const pair of Object.values(st.weapon)) { upgradeWeapon(pair.A); upgradeWeapon(pair.B); }
        for (const sv of saved) if (sv.mode === 'weapon') upgradeWeapon(sv.build);
        drawInfo();
        draw();
        if (force) app.toast('Catálogo actualizado.', 'ok');
      } catch (e) {
        if (!alive) return;
        infoBox.replaceChildren(el('h2', null, 'No se pudo cargar el catálogo'),
          el('p', { class: 'muted' }, 'Revisá la conexión a internet y probá de nuevo. ' + e.message),
          el('button', { class: 'btn', onclick: () => init(true) }, 'Reintentar'));
      }
    }

    // Actualización automática: baja el catálogo de nuevo y solo redibuja si cambió
    async function refresh() {
      try {
        const next = await td2.loadCatalog(true);   // también vuelve a leer el estado del robot
        if (!alive) return;
        const changed = !cat || next.info.signature !== cat.info.signature;
        cat = next;
        drawInfo();
        if (changed) { draw(); app.toast('Catálogo: hay datos nuevos.', 'ok'); }
      } catch (e) { /* se reintenta en la próxima vuelta */ }
    }

    init(false);
    const off = app.on('refresh', refresh);
    return () => { alive = false; off(); container.classList.remove('view-wide'); };
  }
});
