/* =========================================================
   Base de Operaciones — Editor de piezas y armas (compartido)
   Buscador, sliders, Expertise/Prototype, mods, talentos y tirada a mejorar.
   Lo usan el Comparador y Builds.
   Uso: const ed = App.editor.create(modelo, { changed(full), context() });
        const h = ed.gear(pieza, { items, onReplace, placeholder }); contenedor.append(h.el); h.refresh();
   changed(true): hay que redibujar el editor; changed(false): solo cambió un valor (actualizar resúmenes).
   context(pieza): { bonuses, situation, base } para calcular el daño de esa arma (puede devolver null).
   ========================================================= */
(() => {
  function create(model, hooks) {
    const el = App.el;
    const app = App;
    const td2 = App.td2;
    const cat = model.cat;
    const { typeOf, canProto, isProto, range, clampAll, gearItem, defaultGear, weaponItem, defaultWeapon, defaultWeaponMods,
      modText, weaponEffective, WEAK_ACTION } = model;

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
    /** Logo de la marca o set del ítem (exóticos: logo de exótico). Sin logo disponible: iniciales. */
    function brandLogo(i) {
      const brand = i.quality === 'Exotic' ? 'Exotic' : i.brand;
      if (!brand || i.custom) return null;
      const initials = () => el('span', { class: 'brand-logo initials', title: brand },
        brand.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join(''));
      const url = cat.brandIcon ? cat.brandIcon(i.brand, i.quality) : null;
      if (!url) return i.quality === 'Exotic' ? null : initials();
      const img = el('img', { class: 'brand-logo', src: url, alt: '', title: brand, loading: 'lazy', decoding: 'async' });
      const base = url.replace(/[^/]*$/, '');
      img.addEventListener('load', () => App.sources.image('logos-mxswat', 'Logos de marca (mxswat)', base, true));
      img.addEventListener('error', () => { App.sources.image('logos-mxswat', 'Logos de marca (mxswat)', base, false); img.replaceWith(initials()); });
      return img;
    }

    /** disabled(item): devuelve el motivo si ese ítem no se puede elegir (ej: ya hay otro exótico), o null */
    function itemPicker(items, value, onchange, placeholder, disabled) {
      const why = (i) => (disabled ? disabled(i) : null);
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
      const chosenLogo = current ? brandLogo(current) : null;
      const wrap = el('div', { class: 'picker' + (chosenLogo ? ' has-logo' : '') }, icon, input,
        chosenLogo ? el('span', { class: 'picker-chosen-logo' }, chosenLogo) : null, list);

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
          const off = why(i);
          nodes.push(el('div', {
            class: 'picker-opt pq-' + i.quality.replace(/\s/g, '') + (i.key === value ? ' is-current' : '') + (off ? ' is-disabled' : ''),
            role: 'option', id: id + '-' + idx, 'data-idx': idx, 'aria-disabled': off ? 'true' : 'false', title: off || '',
            onmousedown: (e) => { e.preventDefault(); choose(i); },
            onmousemove: () => { if (active !== idx) { active = idx; highlight(); } }
          }, el('span', { class: 'picker-text' }, el('span', { class: 'picker-name' }, label(i)), el('span', { class: 'picker-meta' }, off ? '⛔ ' + off : meta(i))),
            brandLogo(i)));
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
        if (why(i)) return;     // no se puede elegir: el motivo ya se ve en la lista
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
      if (o.weakKey && o.reg) o.reg.set(o.weakKey, row);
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
        setExpText(); hooks.changed(false);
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
        hooks.changed(true);
      } });
      box.append(el('label', { class: 'proto-toggle' }, check, el('span', null, 'Prototype'),
        el('span', { class: 'muted small' }, b.proto ? 'el máximo normal pasa a ser el mínimo; el nuevo máximo es ~1,5×' : 'activalo si la pieza es Prototype')));

      if (b.proto) {
        const aug = b.augment || (b.augment = { id: '', level: 10 });
        const augSel = el('select', { onchange: (e) => { aug.id = e.target.value; hooks.changed(true); } },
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
        lvlRange.addEventListener('input', () => { setLvl(); hooks.changed(false); });
        setLvl();
        box.append(el('div', { class: 'stat-head' }, el('span', { class: 'stat-label' }, 'Augment'), augSel));
        if (aug.id) box.append(el('div', { class: 'slider-line' }, lvlRange, lvlText));
        box.append(desc);
      }
      return box;
    }

    /* ---------- Editor de pieza de equipo ---------- */
    /**
     * Editor de una pieza de equipo.
     * o: { items (ítems elegibles), onReplace(nuevaPieza), placeholder }
     * Devuelve { el, refresh() }: refresh actualiza lo que cambia en vivo (tirada a mejorar).
     */
    function gear(b, o) {
      const item = b ? gearItem(b.key) : null;
      const body = el('div', { class: 'stack' });
      const h = { el: body, b, isGear: true, rows: new Map(), weakBox: null, baseGrid: null };
      h.refresh = () => refreshHandle(h);

      body.append(itemPicker(o.items, b && b.key, (key) => o.onReplace(defaultGear(gearItem(key))), o.placeholder, o.disabled));

      if (!b || !item) {
        body.append(el('p', { class: 'muted small' }, 'Elegí una pieza del catálogo o "Pieza personalizada" para cargar una nueva.'));
        return h;
      }

      body.append(el('div', { class: 'row small' },
        el('span', { class: 'tag q-' + item.quality.replace(/\s/g, '') }, td2.QUALITY_ES[item.quality] || item.quality),
        isProto(b, item) ? el('span', { class: 'tag q-Prototype' }, 'Prototype') : null,
        item.brand && item.brand !== 'Exotic' ? el('span', { class: 'muted' }, item.brand) : null));

      if (item.custom) {
        body.append(el('input', { type: 'text', value: b.name, placeholder: 'Nombre (ej: Striker\'s Mask)',
          onchange: (e) => { b.name = e.target.value.trim() || b.name; hooks.changed(false); } }));
      }
      body.append(upgradesBlock(b, item, 'gear'));

      // Núcleos (algunos exóticos traen varios)
      b.cores.forEach((c, i) => {
        body.append(statRow({
          label: b.cores.length > 1 ? 'Núcleo ' + (i + 1) : 'Núcleo', stat: c.stat,
          options: c.choice ? Object.keys(td2.CORE_MAX) : null,
          ...range(c.stat, td2.CORE_MAX[c.stat] || 1, b, item), val: c.val, reg: h.rows, weakKey: 'core' + i,
          onStat: (s) => { b.cores[i] = { stat: s, val: range(s, td2.CORE_MAX[s] || 0, b, item).max, choice: true }; hooks.changed(true); },
          onVal: (v) => { c.val = v; hooks.changed(false); }
        }));
      });

      // Atributos
      b.attrs.forEach((a, i) => {
        const r = range(a.stat, a.stat ? cat.gearAttrMax(a.stat, item.quality) : 1, b, item);
        body.append(statRow({
          label: 'Atributo ' + (i + 1), stat: a.stat,
          options: a.choice ? cat.gearAttrOptions(a.choice) : null,
          ...r, val: a.val, reg: h.rows, weakKey: 'attr' + i,
          onStat: (s) => { b.attrs[i] = { stat: s, val: range(s, cat.gearAttrMax(s, item.quality), b, item).max, choice: a.choice }; hooks.changed(true); },
          onVal: (v) => { a.val = v; hooks.changed(false); }
        }));
      });

      body.append(h.weakBox = el('div', { class: 'weak-box', hidden: true }));

      // Mods (algunas máscaras traen dos ranuras)
      b.mods.forEach((m, i) => {
        body.append(statRow({
          label: b.mods.length > 1 ? 'Mod ' + (i + 1) : 'Mod', stat: m.stat, options: cat.gearModOptions(m.choice), placeholder: '— Elegí mod —',
          max: m.stat ? cat.gearModMax(m.stat) : 1, val: m.val,
          onStat: (s) => { b.mods[i] = { stat: s, val: cat.gearModMax(s), choice: m.choice }; hooks.changed(true); },
          onVal: (v) => { m.val = v; hooks.changed(false); }
        }));
      });

      // Talento
      if (item.talent) {
        const choose = item.talent === 'A';
        body.append(talentBlock('Talento', b.talent,
          choose && !item.custom ? cat.gearTalentOptions(item.slot) : null,
          (t) => { b.talent = t; hooks.changed(true); },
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
      return h;
    }

    /* ---------- Editor de arma ---------- */
    /** Editor de un arma. Mismos parámetros y resultado que gear(). */
    function weapon(b, o) {
      const w = b ? weaponItem(b.key) : null;
      const body = el('div', { class: 'stack' });
      const h = { el: body, b, isGear: false, rows: new Map(), weakBox: null, baseGrid: null };
      h.refresh = () => refreshHandle(h);

      body.append(itemPicker(o.items, b && b.key, (key) => o.onReplace(defaultWeapon(weaponItem(key))), o.placeholder || 'Buscar arma: nombre, modelo o talento', o.disabled));

      if (!b || !w) {
        body.append(el('p', { class: 'muted small' }, 'Elegí un arma del catálogo o "Arma personalizada".'));
        return h;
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
          onchange: (e) => { b.name = e.target.value.trim() || b.name; hooks.changed(false); } }));
        body.append(el('div', { class: 'base-grid' }, baseFields.map(([k, label]) =>
          el('label', { class: 'small' }, el('span', { class: 'muted' }, label),
            el('input', { type: 'number', value: b.base[k], min: 0, onchange: (e) => { b.base[k] = Number(e.target.value) || 0; hooks.changed(false); } })))));
      } else {
        // la ficha se vuelve a dibujar al mover sliders o cambiar mods (ver refresh)
        const grid = el('div', { class: 'base-grid' });
        h.baseGrid = grid;
        fillBaseGrid(grid, b);
        body.append(grid);
      }

      body.append(statRow({
        label: 'Núcleo 1', stat: b.core1.stat, ...range(b.core1.stat, w.core1Max, b, w), val: b.core1.val, reg: h.rows, weakKey: 'core1',
        onVal: (v) => { b.core1.val = v; hooks.changed(false); }
      }));
      const core2Max = w.custom ? cat.weaponCore2Max(w.type, b.core2.stat) : w.core2Max;
      body.append(statRow({
        label: 'Núcleo 2', stat: b.core2.stat, options: w.custom ? cat.weaponCore2Options(w.type) : null,
        ...range(b.core2.stat, core2Max || 1, b, w), val: b.core2.val, reg: h.rows, weakKey: 'core2',
        onStat: (s) => { b.core2 = { stat: s, val: range(s, cat.weaponCore2Max(w.type, s), b, w).max }; hooks.changed(true); },
        onVal: (v) => { b.core2.val = v; hooks.changed(false); }
      }));
      body.append(statRow({
        label: 'Atributo', stat: b.attr.stat, options: b.attr.choice ? cat.weaponAttrOptions(w.type) : null,
        ...range(b.attr.stat, b.attr.stat ? cat.weaponAttrMax(b.attr.stat) : 1, b, w), val: b.attr.val, reg: h.rows, weakKey: 'attr',
        onStat: (s) => { b.attr = { stat: s, val: range(s, cat.weaponAttrMax(s), b, w).max, choice: true }; hooks.changed(true); },
        onVal: (v) => { b.attr.val = v; hooks.changed(false); }
      }));
      body.append(h.weakBox = el('div', { class: 'weak-box', hidden: true }));
      body.append(talentBlock('Talento', b.talent,
        w.talent === 'A' && !w.custom ? cat.weaponTalentOptions(w.type) : null,
        (t) => { b.talent = t; hooks.changed(true); },
        w.custom ? cat.allWeaponTalents : null));
      body.append(weaponModsBlock(b, w));
      return h;
    }

    /** Ficha del arma: valor base → valor con mods y bonos (en verde si cambió) */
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
        const sel = el('select', { onchange: (e) => { b.mods[slot] = e.target.value; hooks.changed(true); } },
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

    /** Actualiza lo que cambia en vivo en un editor: ficha del arma y tirada a mejorar */
    function refreshHandle(h) {
      if (!h.b) return null;
      if (h.baseGrid && h.baseGrid.isConnected) fillBaseGrid(h.baseGrid, h.b);
      const wk = model.weakestRoll(h.b, h.isGear, hooks.context ? hooks.context(h.b) : null);
      for (const [key, row] of h.rows) row.classList.toggle('stat-weak', !!(wk && !wk.ok && wk.key === key));
      const box = h.weakBox;
      if (!box || !box.isConnected) return wk;
      box.hidden = !wk;
      if (!wk) return wk;
      if (wk.ok) { box.className = 'weak-box ok'; box.replaceChildren(el('strong', null, '✔ Todas las tiradas están al 95% o más.'), el('span', { class: 'muted small' }, ' No vale la pena gastar en recalibrar.')); return wk; }
      box.className = 'weak-box';
      app.fill(box,
        el('div', null, el('strong', null, 'A mejorar: '), wk.stat + ' al ' + Math.round(wk.pct * 100) + '% ',
          el('span', { class: 'muted' }, '(' + td2.fmt(wk.stat, wk.val) + ' de ' + td2.fmt(wk.stat, wk.max) + ')')),
        wk.gain ? el('div', { class: 'small' }, 'Al máximo: +' + (Math.round(wk.gain.avg * 10) / 10).toLocaleString('es-AR') + '% de daño promedio por bala y +' +
          (Math.round(wk.gain.sustained * 10) / 10).toLocaleString('es-AR') + '% de DPS sostenido.') : null,
        el('div', { class: 'muted small' }, WEAK_ACTION[wk.action] + (wk.action === 'recal' ? ' Ojo: cada pieza se recalibra en una sola ranura, y una tirada optimizada ya no se puede recalibrar.' : '')));
      return wk;
    }

    return { selectEl, itemPicker, statRow, talentBlock, upgradesBlock, gear, weapon, fillBaseGrid, brandLogo };
  }

  App.editor = { create };
})();
