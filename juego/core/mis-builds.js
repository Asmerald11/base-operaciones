/* =========================================================
   Base de Operaciones — Mis builds (datos compartidos)
   Lo que guarda el módulo Builds, para que otros módulos lo lean (ej: el Comparador
   usa un build como "Tu build"). También el reloj SHD (de la cuenta) y la suma
   de reloj + especialización que entra en el daño.
   ========================================================= */
(() => {
  const store = App.store('builds');
  const SIT_DEFAULT = { target: 'armor', outOfCover: false, twd: 0, amp: '' };
  const WEAPON_SLOTS = ['primary', 'secondary', 'sidearm'];

  /** Especialización de la 0.6.2 ({ name, universal }) → árbol con nodos */
  function upgradeSpec(sp) {
    const SP = App.specs;
    if (sp && sp.nodes) return sp;
    const old = sp || {};
    const name = SP.NAMES.find((n) => (old.name || '').startsWith(n)) || '';
    const out = { name, nodes: SP.fullTree(name) };
    if (old.universal === false) for (const n of SP.UNIVERSAL) out.nodes[n.id] = false;
    if (/Heals/.test(old.name || '')) SP.toggle(out, 'te-diag', true);
    return out;
  }

  /** Pone al día un build guardado con versiones anteriores */
  function upgrade(b) {
    if (!b) return b;
    for (const s of App.td2.SLOTS) App.piezas.upgradeGear(b.gear && b.gear[s]);
    b.weapons = Object.assign(Object.fromEntries(WEAPON_SLOTS.map((w) => [w, null])), b.weapons || {});
    b.situation = Object.assign({}, SIT_DEFAULT, b.situation || {});
    b.spec = upgradeSpec(b.spec);
    return b;
  }

  /* ---------- Reloj SHD ---------- */
  const watchGet = () => Object.assign({ mode: 'max', vals: {} }, store.get('watch', {}));
  const WATCH_MAX = () => Object.fromEntries(App.td2.WATCH.flatMap((g) => g.stats));
  function watchVals(watch) {
    const w = watch || watchGet();
    if (w.mode === 'off') return {};
    if (w.mode === 'max') return WATCH_MAX();
    return Object.assign(WATCH_MAX(), w.vals);
  }

  /** Todo lo que suma fuera de las piezas (reloj + especialización), para el daño */
  const extras = (b, watch) => [
    ...Object.entries(watchVals(watch)).filter(([, v]) => v).map(([stat, val]) => ({ stat, val, src: 'Reloj SHD' })),
    ...App.specs.bonuses(b.spec)
  ];
  /** Opciones para piezas.buildContext / buildDamage: situación del build + extras */
  const opts = (b, watch) => Object.assign({}, b.situation, { extras: extras(b, watch) });

  /* ---------- Lista guardada (solo lectura para otros módulos) ---------- */
  const list = () => store.get('list', []).map(upgrade);
  const get = (id) => list().find((b) => b.id === id) || null;

  App.misBuilds = { SIT_DEFAULT, WEAPON_SLOTS, upgrade, upgradeSpec, watchGet, watchVals, extras, opts, list, get };
})();
