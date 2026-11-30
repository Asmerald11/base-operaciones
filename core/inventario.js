/* =========================================================
   Base de Operaciones — Inventario compartido de piezas y armas
   Lo que guardás desde el Comparador o desde Builds queda acá y aparece en los dos.
   Cada entrada: { id, mode: 'gear'|'weapon', slot, wtype, saved, build }
   ========================================================= */
(() => {
  const store = App.store('inventario');
  const OLD_KEY = 'bdo:comparador:saved';   // antes de la 0.6.0 vivía dentro del Comparador

  function migrate() {
    if (store.get('items', null) !== null) return;
    let old = [];
    try { old = JSON.parse(localStorage.getItem(OLD_KEY) || '[]') || []; } catch (e) { old = []; }
    for (const s of old) if (s && s.mode === 'gear') App.piezas.upgradeGear(s.build);
    store.set('items', Array.isArray(old) ? old : []);
    try { localStorage.removeItem(OLD_KEY); } catch (e) { /* nada */ }
  }

  const list = () => { migrate(); return store.get('items', []); };
  const write = (items) => { store.set('items', items); App.emit('inventario', items); };
  const copy = (b) => JSON.parse(JSON.stringify(b));

  App.inventario = {
    list,
    /** Piezas de una ranura de equipo, o armas (de un tipo o de varios) */
    forGear: (slot) => list().filter((s) => s.mode === 'gear' && s.slot === slot),
    forWeapons: (types) => list().filter((s) => s.mode === 'weapon' && (!types || [].concat(types).includes(s.wtype))),
    /** Guarda una copia; devuelve la entrada */
    add({ mode, slot, wtype, build, name }) {
      const b = copy(build);
      if (name) b.name = name;
      const entry = { id: App.uid(), mode, slot: slot || '', wtype: wtype || '', saved: Date.now(), build: b };
      write([entry, ...list()]);
      return entry;
    },
    remove(id) { write(list().filter((s) => s.id !== id)); },
    /** Copia lista para usar (no comparte el objeto guardado) */
    take: (entry) => copy(entry.build)
  };
})();

/* =========================================================
   Lista de farmeo (compartida): lo que estás buscando.
   Cada entrada: { id, kind: 'gear'|'weapon', key, name, reqs: [{ stat, min }], talent, priority, note, buildId, status, created, got }
   La usa el módulo Lista de farmeo; el Asesor de Builds agrega entradas.
   ========================================================= */
(() => {
  const store = App.store('farmeo');
  const list = () => store.get('list', []);
  const write = (items) => { store.set('list', items); App.emit('farmeo', items); };
  App.farmeo = {
    list,
    add(entry) {
      const e = Object.assign({ reqs: [], talent: '', priority: 'media', note: '', buildId: '', status: 'buscando' }, entry, { id: App.uid(), created: Date.now() });
      write([e, ...list()]);
      return e;
    },
    update(id, patch) { write(list().map((e) => e.id === id ? Object.assign({}, e, patch) : e)); },
    remove(id) { write(list().filter((e) => e.id !== id)); },
    has: (key) => list().some((e) => e.key === key && e.status === 'buscando')
  };
})();
