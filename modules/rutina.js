/* Módulo: Rutina semanal — cuentas regresivas a los reinicios y checklist diaria/semanal.
   Módulo genérico: los reinicios, las ventanas (vendedores que abren unas horas) y las tareas
   los define cada juego en juego/juego.js (App.juego.rutina). Las tareas se desmarcan solas
   cuando pasa su reinicio. Horarios en UTC, mostrados en tu hora local. */
App.register({
  id: 'rutina',
  name: 'Rutina semanal',
  icon: '🗓️',
  description: 'Cuenta regresiva a los reinicios y checklist diaria y semanal',
  order: 29,

  render(container, { store, app }) {
    const el = app.el;
    const H = 3600e3, D = 24 * H;

    /* ---------- Reinicios (UTC), definidos por cada juego en juego/juego.js ---------- */
    const CFG = (App.juego && App.juego.rutina) || null;
    if (!CFG || !(CFG.reinicios || []).length) {
      container.append(el('div', { class: 'card' }, el('h2', null, 'Sin relojes configurados'),
        el('p', { class: 'muted' }, 'Este juego todavía no definió sus reinicios. Se configuran en ', el('code', null, 'juego/juego.js'), ' (App.juego.rutina).')));
      return () => {};
    }
    // Momento más reciente (≤ ahora) de un reinicio diario o semanal (dia: 0 = domingo) a una hora UTC
    function lastOf(r, now) {
      const d = new Date(now);
      let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), r.hora || 0, r.minuto || 0);
      if (r.cada === 'semana') t -= ((d.getUTCDay() - r.dia + 7) % 7) * D;
      if (t > now) t -= r.cada === 'semana' ? 7 * D : D;
      return t;
    }
    const RESETS = {};
    const WINDOWS = [];
    for (const r of CFG.reinicios) {
      const o = Object.assign({ period: r.cada === 'semana' ? 7 * D : D, last: (n) => lastOf(r, n) }, r);
      if (r.abiertoHoras) WINDOWS.push(o); else RESETS[r.id] = o;
    }
    // Ventanas (ej: un vendedor que abre unas horas por semana): ¿está abierto y hasta cuándo?
    function windowState(w, now) {
      const open = w.last(now), len = w.abiertoHoras * H;
      const isOpen = now < open + len;
      return { isOpen, until: isOpen ? open + len : open + w.period };
    }
    const nextOf = (key, now) => RESETS[key].last(now) + RESETS[key].period;

    /* ---------- Tareas ---------- */
    const DEFAULT_TASKS = (CFG.tareas || []).map((t) => Object.assign({}, t));
    const RESET_ES = Object.assign(Object.fromEntries(Object.values(RESETS).map((r) => [r.id, r.opcion || r.nombre])), { none: 'Sin reinicio' });
    let tasks = store.get('tasks', null) || DEFAULT_TASKS.map((t) => Object.assign({}, t));
    let done = store.get('done', {});            // id → momento en que la marcaste
    const st = Object.assign({ editing: false }, store.get('state', {}));
    const saveTasks = () => store.set('tasks', tasks);
    const saveDone = () => store.set('done', done);
    const saveSt = () => store.set('state', st);

    // está hecha si la marcaste después del último reinicio de su tipo
    const isDone = (t, now) => {
      const at = done[t.id];
      if (!at) return false;
      if (t.reset === 'none' || !RESETS[t.reset]) return true;
      return at >= RESETS[t.reset].last(now);
    };

    /* ---------- Formato ---------- */
    const fmtLeft = (ms) => {
      const s = Math.max(0, Math.floor(ms / 1000));
      const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
      return (d ? d + 'd ' : '') + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    };
    const fmtWhen = (t) => new Date(t).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    const tzName = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })();

    /* ---------- Estructura ---------- */
    const timersBox = el('div', { class: 'rt-timers' });
    const listsBox = el('div', { class: 'rt-lists' });
    const footBox = el('p', { class: 'muted small', style: { marginTop: '14px' } },
      (CFG.nota || 'Horarios en UTC') + ', mostrados en tu hora' + (tzName ? ' (' + tzName + ')' : '') + '. Lo marcado se guarda en este navegador.');
    container.append(timersBox, listsBox, footBox);
    const live = [];          // { node, fn } textos que se actualizan cada segundo

    function drawTimers() {
      live.length = 0;
      const now = Date.now();
      const card = (title, what, fnLeft, fnWhen, extra) => {
        const left = el('div', { class: 'rt-left' });
        const when = el('div', { class: 'muted small' });
        live.push({ node: left, fn: fnLeft }, { node: when, fn: fnWhen });
        return el('div', { class: 'card rt-timer' }, el('div', { class: 'stat-label' }, title), left, when,
          el('div', { class: 'small' }, what), extra ? el('div', { class: 'muted small' }, extra) : null);
      };
      // un reloj por reinicio o ventana, en el orden en que los define el juego
      const timerCards = CFG.reinicios.map((r) => {
        if (r.abiertoHoras) {
          const w = WINDOWS.find((x) => x.id === r.id);
          const tx = Object.assign({ abierto: 'Abierto · cierra en ', cerrado: 'Abre en ', cierraEl: 'cierra el ', abreEl: 'abre el ' }, r.textos || {});
          return card(r.nombre, r.que,
            (n) => { const v = windowState(w, n); return (v.isOpen ? tx.abierto : tx.cerrado) + fmtLeft(v.until - n); },
            (n) => { const v = windowState(w, n); return (v.isOpen ? tx.cierraEl : tx.abreEl) + fmtWhen(v.until); }, r.nota);
        }
        return card(r.nombre, r.que, (n) => fmtLeft(nextOf(r.id, n) - n), (n) => 'el ' + fmtWhen(nextOf(r.id, n)), r.nota);
      });
      app.fill(timersBox, timerCards);
      tick(now);
    }

    function drawLists() {
      const now = Date.now();
      const groups = Object.values(RESETS).map((r) => [r.id, r.grupo || r.nombre]).concat([['none', 'Sin reinicio']]);
      const section = ([key, title]) => {
        const list = tasks.filter((t) => (t.reset || 'none') === key);
        if (!list.length && !st.editing) return null;
        const doneN = list.filter((t) => isDone(t, now)).length;
        const row = (t) => {
          const ok = isDone(t, now);
          const nameEl = st.editing
            ? el('input', { type: 'text', value: t.name, 'aria-label': 'Nombre de la tarea', onchange: (e) => { t.name = e.target.value.trim() || t.name; saveTasks(); } })
            : el('span', { class: 'rt-name' }, t.name);
          return el('div', { class: 'rt-task' + (ok ? ' done' : '') },
            st.editing ? null : el('input', { type: 'checkbox', checked: ok, 'aria-label': t.name, onchange: (e) => {
              if (e.target.checked) done[t.id] = Date.now(); else delete done[t.id];
              saveDone(); drawLists();
            } }),
            nameEl,
            !st.editing && t.link ? el('a', { href: t.link, target: '_blank', rel: 'noopener', class: 'small' }, 'abrir ↗') : null,
            st.editing ? el('select', { 'aria-label': 'Reinicio', onchange: (e) => { t.reset = e.target.value; saveTasks(); drawLists(); } },
              Object.entries(RESET_ES).map(([k, v]) => el('option', { value: k, selected: (t.reset || 'none') === k }, v))) : null,
            st.editing ? el('button', { class: 'btn btn-ghost btn-sm btn-danger', title: 'Quitar', onclick: () => {
              tasks = tasks.filter((x) => x.id !== t.id); delete done[t.id]; saveTasks(); saveDone(); drawLists();
            } }, '✕') : null);
        };
        return el('div', { class: 'card rt-group' },
          el('div', { class: 'row', style: { justifyContent: 'space-between' } },
            el('h2', { style: { margin: 0 } }, title),
            list.length ? el('span', { class: 'muted small' }, doneN + ' de ' + list.length) : null),
          list.length ? el('div', { class: 'rt-bar' }, el('span', { style: { width: (doneN / list.length * 100) + '%' } })) : null,
          list.map(row),
          key !== 'none' && list.length && !st.editing ? el('div', { class: 'muted small' }, 'Se desmarca sola el ' + fmtWhen(nextOf(key, now))) : null);
      };

      const addName = el('input', { type: 'text', placeholder: 'Nueva tarea' + (CFG.ejemploTarea ? ' (ej: ' + CFG.ejemploTarea + ')' : '') });
      const addReset = el('select', null, Object.entries(RESET_ES).map(([k, v]) => el('option', { value: k }, v)));
      const add = () => {
        const name = addName.value.trim();
        if (!name) return;
        tasks.push({ id: app.uid(), name, reset: addReset.value });
        saveTasks(); addName.value = ''; drawLists();
      };
      addName.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

      app.fill(listsBox,
        el('div', { class: 'row', style: { justifyContent: 'space-between', margin: '18px 0 10px' } },
          el('strong', null, 'Checklist'),
          el('div', { class: 'row' },
            st.editing ? el('button', { class: 'btn btn-ghost btn-sm', onclick: () => {
              if (!confirm('¿Volver a la lista de tareas original? Se pierden las que agregaste.')) return;
              tasks = DEFAULT_TASKS.map((t) => Object.assign({}, t)); done = {}; saveTasks(); saveDone(); drawLists();
            } }, 'Restaurar') : null,
            el('button', { class: 'btn btn-sm', onclick: () => { st.editing = !st.editing; saveSt(); drawLists(); } }, st.editing ? 'Listo' : 'Editar tareas'))),
        st.editing ? el('div', { class: 'card rt-add' }, addName, addReset, el('button', { class: 'btn btn-sm', onclick: add }, '+ Agregar')) : null,
        el('div', { class: 'rt-groups' }, groups.map(section)));
    }

    // cada segundo: actualiza las cuentas regresivas; si pasó un reinicio, redibuja la checklist
    let lastSeen = Object.fromEntries(Object.keys(RESETS).map((k) => [k, RESETS[k].last(Date.now())]));
    function tick(now) {
      for (const { node, fn } of live) node.textContent = fn(now);
      const changed = Object.keys(lastSeen).some((k) => RESETS[k].last(now) !== lastSeen[k]);
      if (changed) {
        lastSeen = Object.fromEntries(Object.keys(lastSeen).map((k) => [k, RESETS[k].last(now)]));
        drawTimers(); drawLists();
        app.toast('Hubo un reinicio: la checklist se actualizó.', 'ok');
      }
    }
    const timer = setInterval(() => tick(Date.now()), 1000);

    drawTimers();
    drawLists();
    return () => clearInterval(timer);
  }
});
