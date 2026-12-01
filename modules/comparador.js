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
    const save = () => store.set('state', st);
    let model = null;      // modelo de piezas (core/piezas.js), se arma al cargar el catálogo
    let ed = null;         // editor compartido (core/editor.js)
    const handles = { A: null, B: null };
    for (const pair of Object.values(st.gear)) { App.piezas.upgradeGear(pair.A); App.piezas.upgradeGear(pair.B); }
    // Contexto de daño: lo que aporta el resto de tu build (lo comparten A y B)
    // buildId: si está, "Tu build" sale de un build guardado en Builds; weaponSlot: arma del build para comparar equipo
    const CTX_DEFAULT = { wd: 0, chc: 0, chd: 0, hsd: 0, toc: 0, dta: 0, dth: 0, twd: 0, amp: '', target: 'armor', outOfCover: false, open: false, buildId: '', weaponSlot: '' };
    st.ctx = Object.assign({}, CTX_DEFAULT, st.ctx || {});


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
    // en el celular se ve una columna por vez: Pieza A · Comparación · Pieza B
    const mTabsBox = el('div', { class: 'm-tabs-wrap' });
    const ctxBox = el('div', { class: 'card ctx-box', style: { marginTop: '14px' } });
    const savedBox = el('div', { class: 'card stack', style: { marginTop: '14px' } });
    container.classList.add('view-wide');
    container.append(infoBox, toolbar, ctxBox, mTabsBox, grid, savedBox);



    const D = App.danio;
    const ctxBonuses = () => ({ wd: st.ctx.wd, twd: st.ctx.twd, amp: D.parseAmp(st.ctx.amp), chc: st.ctx.chc, chd: st.ctx.chd, hsd: st.ctx.hsd, toc: st.ctx.toc, dta: st.ctx.dta, dth: st.ctx.dth });
    const situation = () => ({ target: st.ctx.target, outOfCover: !!st.ctx.outOfCover });
    const manualCtx = () => ({ bonuses: ctxBonuses(), situation: situation() });
    const MB = App.misBuilds;
    /** El build elegido como "Tu build" (o null si es manual o si se borró) */
    const linkedBuild = () => st.ctx.buildId ? MB.get(st.ctx.buildId) : null;
    /** Contexto de daño para un arma: el resto del build elegido, o lo cargado a mano */
    function ctxFor(weaponB) {
      const lb = linkedBuild();
      if (!lb) return manualCtx();
      return weaponB ? model.buildContext(lb.gear, weaponB, MB.opts(lb)) : null;
    }
    const sitNow = () => { const lb = linkedBuild(); return lb ? lb.situation : st.ctx; };


    function damageRows(pair, A, B, int) {
      const dA = model.damageOf(pair.A, A, ctxFor(pair.A)), dB = model.damageOf(pair.B, B, ctxFor(pair.B));
      if (!dA && !dB) return [];
      const v = (d, k) => d ? d[k] : undefined;
      const sec = (x) => x.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const pct1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-AR') + '%';
      const sit = sitNow();
      const where = (sit.target === 'armor' ? 'contra armadura' : 'contra salud') + (sit.outOfCover ? ', fuera de cobertura' : '');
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

    /** Equipo con un build elegido: daño de un arma del build poniendo A o B en esta ranura */
    function gearInBuildRows(pair) {
      const lb = linkedBuild();
      if (!lb) return [];
      const weapons = MB.WEAPON_SLOTS.filter((w) => lb.weapons[w]);
      if (!weapons.length) return [];
      const ws = weapons.includes(st.ctx.weaponSlot) ? st.ctx.weaponSlot : weapons[0];
      const weapon = model.upgradeWeapon(lb.weapons[ws]);
      const opts = MB.opts(lb);
      const withPiece = (p) => p ? Object.assign({}, lb.gear, { [st.slot]: p }) : null;
      const dA = pair.A ? model.buildDamage(withPiece(pair.A), weapon, opts) : null;
      const dB = pair.B ? model.buildDamage(withPiece(pair.B), weapon, opts) : null;
      const now = model.buildDamage(lb.gear, weapon, opts);
      const int = (v) => Math.round(v).toLocaleString('es-AR');
      const pct1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-AR') + '%';
      const v = (d, k) => d ? d[k] : undefined;
      const WS_ES = { primary: 'arma principal', secondary: 'arma secundaria', sidearm: 'pistola' };
      const wSel = el('select', { class: 'ctx-weapon', onchange: (e) => { st.ctx.weaponSlot = e.target.value; save(); drawSummary(); } },
        weapons.map((w) => el('option', { value: w }, lb.weapons[w].name + ' (' + WS_ES[w] + ')')));
      wSel.value = ws;
      const cur = lb.gear[st.slot];
      const out = [
        cmpSep('En tu build: ' + lb.name),
        el('div', { class: 'cr-full' }, el('span', { class: 'muted small' }, 'Daño con '), wSel,
          el('div', { class: 'muted small', style: { marginTop: '4px' } }, 'Hoy en ' + td2.SLOT_ES[st.slot].toLowerCase() + ': ' + (cur ? cur.name : 'nada') +
            (now ? ' · promedio por bala ' + int(now.avg) + ' · DPS sostenido ' + int(now.sustained) : '')))
      ];
      out.push(...cmpRow('Promedio por bala', v(dA, 'avg'), v(dB, 'avg'), 'x', { format: int }));
      out.push(...cmpRow('Headshot crítico', v(dA, 'headCrit'), v(dB, 'headCrit'), 'x', { format: int }));
      out.push(...cmpRow('DPS sostenido', v(dA, 'sustained'), v(dB, 'sustained'), 'x', { format: int }));
      out.push(...cmpRow('Prob. de crítico', v(dA, 'chc'), v(dB, 'chc'), 'x', { format: pct1 }));
      // cambios contra lo que tenés hoy
      const delta = (d) => d && now && now.sustained ? (d.sustained / now.sustained - 1) * 100 : undefined;
      out.push(...cmpRow('Contra lo que tenés hoy', delta(dA), delta(dB), 'x', { format: (x) => (x >= 0 ? '+' : '−') + pct1(Math.abs(x)), diffFormat: pct1 }));
      const warn = [];
      for (const [side, d] of [['A', dA], ['B', dB]]) if (d && d.chcExcess > 0) warn.push(side + ' lleva el crítico a ' + pct1(d.chcRaw) + ' (tope 60%)');
      // regla de exóticos: si la pieza es exótica y el build ya tiene otro exótico de armadura
      const otherExotic = td2.SLOTS.filter((s) => s !== st.slot && lb.gear[s]).map((s) => lb.gear[s]).find((p) => { const it = model.gearItem(p.key); return it && it.quality === 'Exotic'; });
      for (const side of ['A', 'B']) {
        const it = pair[side] ? model.gearItem(pair[side].key) : null;
        if (it && it.quality === 'Exotic' && otherExotic) warn.push('con ' + side + ' tendrías 2 exóticos de armadura (ya tenés ' + otherExotic.name + ')');
      }
      if (warn.length) out.push(el('div', { class: 'cr-warn' }, '⚠ ' + warn.join(' · ') + '.'));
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
      const c = st.ctx;
      const builds = MB.list();
      if (c.buildId && !builds.some((x) => x.id === c.buildId)) { c.buildId = ''; save(); }   // el build se borró
      ctxBox.hidden = false;
      const source = el('select', { class: 'ctx-source', onchange: (e) => { c.buildId = e.target.value; c.weaponSlot = ''; save(); draw(); } },
        el('option', { value: '' }, st.mode === 'gear' ? '— Elegí un build —' : 'Cargado a mano'),
        builds.map((x) => el('option', { value: x.id }, x.name)));
      source.value = c.buildId;
      const lb = linkedBuild();
      if (lb || st.mode === 'gear') {
        const head = el('div', { class: 'row', style: { gap: '10px' } }, el('strong', null, 'Tu build'), source);
        if (!lb) {
          ctxBox.replaceChildren(head, el('p', { class: 'muted small', style: { margin: '8px 0 0' } },
            builds.length ? 'Elegí uno de tus builds para ver cómo cambia su daño si ponés la pieza A o la B en esa ranura.'
              : 'Todavía no tenés builds. Armá uno en el módulo Builds para comparar piezas dentro de tu build real.'));
          return;
        }
        const sit = lb.situation;
        const weapons = MB.WEAPON_SLOTS.filter((w) => lb.weapons[w]);
        ctxBox.replaceChildren(head, el('p', { class: 'muted small', style: { margin: '8px 0 0' } },
          'Usa sus 6 piezas, bonos de marca y set, reloj SHD, especialización (' + (lb.spec.name || 'ninguna') + ') y su situación: ' +
          (sit.target === 'armor' ? 'contra armadura' : 'contra salud') + (sit.outOfCover ? ', fuera de cobertura' : '') +
          (sit.twd ? ', daño total ' + sit.twd + '%' : '') + (D.parseAmp(sit.amp).length ? ', amplificado ' + D.parseAmp(sit.amp).join(' × ') + '%' : '') +
          '. Para cambiar algo, editá el build en Builds.' + (st.mode === 'gear' && !weapons.length ? ' Este build no tiene armas: cargale una para ver el daño.' : '')));
        return;
      }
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
        el('div', { class: 'row', style: { gap: '10px', marginBottom: '8px' } }, el('span', { class: 'stat-label' }, 'Tomar de'), source),
        el('p', { class: 'muted small' }, 'Cargá lo que suma el resto de tu equipo, o elegí arriba uno de tus builds guardados. Los números de cada arma (núcleos, atributo, mods y Expertise) ya se cuentan solos.'),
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
      const fd = o.diffFormat || o.format;   // formato de la diferencia (si los valores ya llevan signo)
      if (!note && both && o.neutral && Math.abs(b - a) >= 0.005) note = el('div', { class: 'cr-diff muted' }, 'B ' + (b > a ? '+' : '−') + (fd ? fd(Math.abs(b - a)) : td2.fmt(fmtStat, Math.abs(b - a))));
      else if (both && !win) note = el('div', { class: 'cr-diff muted' }, 'igual');
      else if (win) {
        const d = fd ? fd(Math.abs(b - a)) : td2.fmt(fmtStat, Math.abs(b - a));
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
      // en armas con un build elegido, cadencia/recarga/cargador incluyen lo que suma el equipo del build
      const calc = isGear ? model.gearTotals : (x) => model.weaponTotals(x, x && linkedBuild() ? (ctxFor(x) || {}).base : null);
      const A = calc(pair.A), B = calc(pair.B);

      if (!pair.A && !pair.B) {
        app.fill(summary,
          el('div', { class: 'cmp-mid-title' }, 'Comparación'),
          el('p', { class: 'muted cmp-empty' }, 'Elegí una pieza en A y otra en B. Acá vas a ver cada stat lado a lado, con la diferencia marcada en verde.'));
        return;
      }

      // lo que cambia en vivo dentro de cada columna (ficha del arma, tirada a mejorar)
      for (const side of ['A', 'B']) if (handles[side] && handles[side].b === pair[side]) handles[side].refresh();
      const weak = { A: model.weakestRoll(pair.A, isGear, isGear ? null : ctxFor(pair.A)), B: model.weakestRoll(pair.B, isGear, isGear ? null : ctxFor(pair.B)) };

      const cells = [];
      if (!isGear) {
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

      if (isGear) cells.push(...gearInBuildRows(pair));

      const stats = [...new Set([...A.totals.keys(), ...B.totals.keys()])]
        .sort((x, y) => 'ODU'.indexOf(model.typeOf(x)) - 'ODU'.indexOf(model.typeOf(y)) || x.localeCompare(y));
      if (stats.length && isGear) cells.push(cmpSep('Atributos'));
      for (const s of stats) cells.push(...cmpRow(s, A.totals.get(s), B.totals.get(s), s, { type: model.typeOf(s) }));

      // Expertise y augment (Prototype)
      const exp = (x) => x ? (x.expertise || 0) : undefined;
      if ((pair.A && pair.A.expertise) || (pair.B && pair.B.expertise)) {
        cells.push(...cmpRow(isGear ? 'Expertise (armadura)' : 'Expertise (daño)', exp(pair.A), exp(pair.B), 'x', { format: (v) => Math.round(v) + '%' }));
      }
      const itemOf = (x) => x ? (isGear ? model.gearItem(x.key) : model.weaponItem(x.key)) : null;
      const protoA = model.isProto(pair.A, itemOf(pair.A)), protoB = model.isProto(pair.B, itemOf(pair.B));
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
      const list = st.mode === 'gear' ? App.inventario.forGear(st.slot) : App.inventario.forWeapons(st.wtype);
      const where = st.mode === 'gear' ? td2.SLOT_ES[st.slot] : td2.WEAPON_ES[st.wtype];
      savedBox.replaceChildren(
        el('h2', null, 'Inventario · ' + where),
        list.length ? el('div', { class: 'stack' }, list.map((s) => el('div', { class: 'row saved-row' },
          el('strong', { style: { flex: 1 } }, s.build.name),
          el('span', { class: 'muted small' }, new Date(s.saved).toLocaleDateString('es-AR')),
          el('button', { class: 'btn btn-sm', onclick: () => { pairFor().A = model.upgradeWeapon(App.inventario.take(s)); save(); draw(); } }, '→ A'),
          el('button', { class: 'btn btn-sm', onclick: () => { pairFor().B = model.upgradeWeapon(App.inventario.take(s)); save(); draw(); } }, '→ B'),
          el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => {
            if (!confirm('¿Borrar "' + s.build.name + '"?')) return;
            App.inventario.remove(s.id);
          } }, 'Borrar'))))
          : el('p', { class: 'muted small', style: { margin: 0 } }, 'Usá "Guardar" en una columna para tener tus piezas reales a mano. El inventario lo comparten el Comparador y Builds.'));
    }

    function saveSide(side) {
      const b = pairFor()[side];
      if (!b) { app.toast('No hay nada para guardar en ' + side + '.', 'error'); return; }
      const name = prompt('Nombre para guardarla:', b.name);
      if (name === null) return;
      App.inventario.add({ mode: st.mode, slot: st.mode === 'gear' ? st.slot : '', wtype: st.mode === 'weapon' ? st.wtype : '', build: b, name: name.trim() || b.name });
      app.toast('Guardada en el inventario.', 'ok');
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
          (handles[side] = editorFor(side)).el);
      }
    }

    /** Editor compartido para una columna */
    function editorFor(side) {
      const pair = pairFor();
      const onReplace = (nb) => { pair[side] = nb; save(); draw(); };
      return st.mode === 'gear'
        ? ed.gear(pair[side], { items: model.cat.gearItems.filter((i) => i.slot === st.slot), onReplace,
            placeholder: 'Buscar ' + td2.SLOT_ES[st.slot].toLowerCase() + ': nombre, marca o talento' })
        : ed.weapon(pair[side], { items: model.cat.weapons.filter((x) => x.type === st.wtype), onReplace });
    }

    /** Arma el modelo y el editor con el catálogo cargado */
    function setCatalog(next) {
      cat = next;
      model = App.piezas.create(cat);
      ed = App.editor.create(model, { changed: (full) => { save(); full ? draw() : drawSummary(); }, context: (b) => st.mode === 'weapon' ? ctxFor(b) : null });
      for (const pair of Object.values(st.weapon)) { model.upgradeWeapon(pair.A); model.upgradeWeapon(pair.B); }
    }

    function drawMobileTabs() {
      st.mview = st.mview || 'a';
      grid.dataset.mview = st.mview;
      const pair = pairFor();
      const word = st.mode === 'gear' ? 'Pieza' : 'Arma';
      const sub = (x) => x ? x.name : 'vacía';
      mTabsBox.replaceChildren(app.mtabs([['a', word + ' A', sub(pair.A)], ['mid', 'Comparación', ''], ['b', word + ' B', sub(pair.B)]], st.mview, (k) => {
        st.mview = k; save(); drawMobileTabs();
        app.scrollUnder(grid, mTabsBox);
      }));
    }

    function draw() {
      if (!cat) return;
      drawToolbar();
      drawContext();
      drawColumns();
      drawSummary();
      drawSaved();
      drawMobileTabs();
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
        const next = await td2.loadCatalog(force);
        if (!alive) return;
        setCatalog(next);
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
        setCatalog(next);
        drawInfo();
        if (changed) { draw(); app.toast('Catálogo: hay datos nuevos.', 'ok'); }
      } catch (e) { /* se reintenta en la próxima vuelta */ }
    }

    init(false);
    const off = app.on('refresh', refresh);
    const offInv = app.on('inventario', () => { if (cat) drawSaved(); });
    return () => { alive = false; off(); offInv(); container.classList.remove('view-wide'); };
  }
});
