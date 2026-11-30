/* =========================================================
   Base de Operaciones — Asesor: motor local de piezas óptimas
   Prueba, ranura por ranura, cada pieza del catálogo (con tiradas perfectas y los
   atributos libres elegidos para el daño) y las de tu inventario (con sus tiradas reales),
   y mide cuánto cambia el daño de un arma del build. Respeta la regla de un exótico.
   Corre en segundo plano, de a pedacitos, para no trabar la página.
   Uso: const opt = App.optimizador.create(modelo);
        const tarea = opt.run({ gear, weapon, opts, metric }, (resultado) => …);  tarea.cancel();
   ========================================================= */
(() => {
  // en minúscula para usarlas dentro de frases ("+5% de DPS sostenido"); los selectores ponen la mayúscula
  const METRICS = { sustained: 'DPS sostenido', avg: 'promedio por bala', headCrit: 'headshot crítico' };
  const TYPE_DAMAGE = /^(Assault Rifle|SMG|LMG|Rifle|Marksman Rifle|Shotgun|Pistol) Damage$/;
  const TOP = 5;         // mejores por ranura que se muestran
  const KEEP = 8;        // mejores por ranura que entran a la búsqueda combinada

  function create(model) {
    const cat = model.cat;
    const td2 = App.td2;
    const D = App.danio;
    // stats que pueden cambiar el daño de un arma (los demás se dejan "libres")
    const affectsDamage = (s) => !!(D.statGroup(s) || TYPE_DAMAGE.test(s) || /^(Rate of Fire|Reload Speed|Magazine Size)/.test(s));
    const isExotic = (p) => { const it = p ? model.gearItem(p.key) : null; return !!it && it.quality === 'Exotic'; };

    function score(gear, weapon, opts, metric) {
      const d = model.buildDamage(gear, weapon, opts);
      return d ? d[metric] || 0 : 0;
    }

    /** Pieza del catálogo con tiradas perfectas; cada atributo libre toma el stat que más daño suma */
    function bestPiece(item, gear, slot, weapon, opts, metric) {
      const p = model.defaultGear(item);
      const free = [];
      const evalWith = () => score(Object.assign({}, gear, { [slot]: p }), weapon, opts, metric);
      const fill = (arr, i, options, maxOf, label) => {
        const keepChoice = arr[i].choice;
        arr[i] = { stat: '', val: 0, choice: keepChoice };
        const empty = evalWith();
        let best = null, bestScore = empty;
        for (const s of options.filter(affectsDamage)) {
          arr[i] = { stat: s, val: maxOf(s), choice: keepChoice };
          const sc = evalWith();
          if (sc > bestScore + 1e-6) { bestScore = sc; best = arr[i]; }
        }
        // ninguno suma daño: queda libre para lo que quieras (armadura, habilidades…)
        arr[i] = best || { stat: '', val: 0, choice: keepChoice };
        if (!best) free.push(label);
      };
      p.cores.forEach((c, i) => { if (c.choice) fill(p.cores, i, Object.keys(td2.CORE_MAX), (s) => td2.CORE_MAX[s], 'núcleo'); });
      // una pieza no puede repetir un atributo
      p.attrs.forEach((a, i) => {
        if (!a.choice) return;
        const used = (st) => p.attrs.some((x, j) => j !== i && x.stat === st);
        fill(p.attrs, i, cat.gearAttrOptions(a.choice).filter((st) => !used(st)), (st) => cat.gearAttrMax(st, item.quality), 'atributo ' + (i + 1));
      });
      p.mods.forEach((m, i) => { if (m.choice) fill(p.mods, i, cat.gearModOptions(m.choice), (s) => cat.gearModMax(s), 'mod'); });
      return { piece: p, free };
    }

    /** ¿Se puede poner esta pieza en la ranura sin pasar de un exótico de armadura? */
    const exoticOk = (gear, slot, piece) => !isExotic(piece) || !td2.SLOTS.some((s) => s !== slot && isExotic(gear[s]));

    /**
     * Corre el análisis completo en segundo plano.
     * input: { gear, weapon, opts, metric }; done(resultado) se llama al terminar.
     * resultado: { base, metric, slots: { Slot: { current, list: [...], inv } }, combo: { gear, score, delta, changes } }
     */
    function run(input, done) {
      const { gear, weapon, opts } = input;
      const metric = METRICS[input.metric] ? input.metric : 'sustained';
      let cancelled = false;
      const base = score(gear, weapon, opts, metric);
      const out = { base, metric, slots: {}, combo: null };
      const pool = {};          // candidatos para la búsqueda combinada
      // trabajo dividido en pasos chicos
      const steps = [];
      for (const slot of td2.SLOTS) {
        const res = { current: gear[slot], list: [], inv: null };
        out.slots[slot] = res;
        const items = cat.gearItems.filter((i) => i.slot === slot && !i.custom);
        for (const item of items) {
          steps.push(() => {
            const { piece, free } = bestPiece(item, gear, slot, weapon, opts, metric);
            if (!exoticOk(gear, slot, piece)) return;
            const sc = score(Object.assign({}, gear, { [slot]: piece }), weapon, opts, metric);
            res.list.push({ source: 'catálogo', item, piece, free, score: sc });
          });
        }
        steps.push(() => {
          for (const entry of App.inventario.forGear(slot)) {
            const piece = App.piezas.upgradeGear(App.inventario.take(entry));
            const item = model.gearItem(piece.key);
            if (!item || !exoticOk(gear, slot, piece)) continue;
            const sc = score(Object.assign({}, gear, { [slot]: piece }), weapon, opts, metric);
            const cand = { source: 'inventario', item, piece, free: [], score: sc };
            res.list.push(cand);
            if (!res.inv || sc > res.inv.score) res.inv = cand;
          }
          res.list.sort((a, b) => b.score - a.score);
          pool[slot] = res.list.slice(0, KEEP);
          if (res.inv && !pool[slot].includes(res.inv)) pool[slot].push(res.inv);
          res.list = res.list.slice(0, TOP);
          for (const c of [...res.list, res.inv].filter(Boolean)) c.delta = base ? (c.score / base - 1) * 100 : 0;
        });
      }
      steps.push(() => { out.combo = climb(gear, weapon, opts, metric, pool, base); });

      let i = 0;
      function tick() {
        if (cancelled) return;
        const t0 = performance.now();
        while (i < steps.length && performance.now() - t0 < 12) steps[i++]();
        if (i < steps.length) setTimeout(tick, 0);
        else done(out);
      }
      setTimeout(tick, 0);
      return { cancel: () => { cancelled = true; } };
    }

    /**
     * Mejora combinada: desde tu build, aplica de a uno o de a dos cambios entre los mejores
     * candidatos de cada ranura mientras sume daño. Con cambios de a dos encuentra bonos de
     * marca o set que una sola pieza no activa. Es aproximado: no prueba todas las combinaciones.
     */
    function climb(gear, weapon, opts, metric, pool, base) {
      let cur = Object.assign({}, gear);
      let curScore = base;
      const changes = {};
      const slots = td2.SLOTS.filter((s) => pool[s] && pool[s].length);
      const valid = (g) => td2.SLOTS.filter((s) => isExotic(g[s])).length <= 1;
      for (let pass = 0; pass < 8; pass++) {
        let best = null;
        for (const s of slots) for (const c of pool[s]) {
          if (cur[s] === c.piece) continue;
          const g = Object.assign({}, cur, { [s]: c.piece });
          if (!valid(g)) continue;
          const sc = score(g, weapon, opts, metric);
          if (sc > curScore * 1.0005 && (!best || sc > best.score)) best = { g, score: sc, moves: [[s, c]] };
        }
        for (let a = 0; a < slots.length; a++) for (let b = a + 1; b < slots.length; b++) {
          const sa = slots[a], sb = slots[b];
          for (const ca of pool[sa].slice(0, 5)) for (const cb of pool[sb].slice(0, 5)) {
            if (cur[sa] === ca.piece && cur[sb] === cb.piece) continue;
            const g = Object.assign({}, cur, { [sa]: ca.piece, [sb]: cb.piece });
            if (!valid(g)) continue;
            const sc = score(g, weapon, opts, metric);
            if (sc > curScore * 1.0005 && (!best || sc > best.score)) best = { g, score: sc, moves: [[sa, ca], [sb, cb]] };
          }
        }
        if (!best) break;
        cur = best.g; curScore = best.score;
        for (const [s, c] of best.moves) changes[s] = c;
      }
      // reajuste: con el build armado, vuelve a elegir los atributos libres de las piezas del catálogo
      // (cada una se había elegido sola; juntas pueden pasarse del tope de crítico, por ejemplo)
      for (let pass = 0; pass < 2; pass++) {
        for (const [s, c] of Object.entries(changes)) {
          if (c.source !== 'catálogo') continue;
          const { piece, free } = bestPiece(c.item, cur, s, weapon, opts, metric);
          const g = Object.assign({}, cur, { [s]: piece });
          const sc = score(g, weapon, opts, metric);
          if (sc >= curScore - 1e-6) { cur = g; curScore = sc; changes[s] = Object.assign({}, c, { piece, free, score: sc }); }
        }
      }
      return { gear: cur, score: curScore, delta: base ? (curScore / base - 1) * 100 : 0, changes };
    }

    return { run, bestPiece, score, METRICS };
  }

  App.optimizador = { create, METRICS };
})();
