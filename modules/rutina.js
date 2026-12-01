/* Módulo: Rutina semanal — cuentas regresivas a los reinicios y checklist diaria/semanal.
   Las tareas se desmarcan solas cuando pasa su reinicio. Horarios en UTC según guías de la comunidad,
   mostrados en tu hora local. */
App.register({
  id: 'rutina',
  name: 'Rutina semanal',
  icon: '🗓️',
  description: 'Cuenta regresiva a los reinicios y checklist diaria y semanal',
  order: 29,

  render(container, { store, app }) {
    const el = app.el;
    const H = 3600e3, D = 24 * H;

    /* ---------- Reinicios (UTC) ---------- */
    // Momento más reciente (≤ ahora) en que ocurrió un reinicio diario: todos los días 08:00 UTC
    function lastDaily(now) {
      const d = new Date(now);
      let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8);
      if (t > now) t -= D;
      return t;
    }
    // Reinicio semanal de un día de la semana (0 = domingo) a una hora UTC
    function lastWeekly(now, weekday, hour) {
      const d = new Date(now);
      let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour);
      t -= ((d.getUTCDay() - weekday + 7) % 7) * D;
      if (t > now) t -= 7 * D;
      return t;
    }
    const RESETS = {
      daily: { label: 'Reinicio diario', what: 'Botín dirigido, proyectos diarios, Terminal Prometheus', last: (n) => lastDaily(n), period: D },
      weekly: { label: 'Reinicio semanal', what: 'Vendedores, proyectos semanales, raids, invasiones, rotación de legendarias', last: (n) => lastWeekly(n, 2, 8), period: 7 * D },
      incursion: { label: 'Incursión', what: 'Cofre de la incursión', last: (n) => lastWeekly(n, 1, 0), period: 7 * D,
        note: 'Las guías no coinciden en la hora: lunes 00:00 o 08:00 UTC. Acá se usa 00:00.' }
    };
    // Cassie Mendoza y Danny Weaver: miércoles ~08:00 UTC, abiertos unas 24 h (aproximado)
    function specialVendors(now) {
      const open = lastWeekly(now, 3, 8);
      const isOpen = now < open + D;
      return { isOpen, until: isOpen ? open + D : open + 7 * D };
    }
    const nextOf = (key, now) => RESETS[key].last(now) + RESETS[key].period;

    /* ---------- Tareas ---------- */
    const DEFAULT_TASKS = [
      { id: 'd-projects', name: 'Proyectos diarios', reset: 'daily' },
      { id: 'd-target', name: 'Revisar el botín dirigido del día', reset: 'daily' },
      { id: 'd-prometheus', name: 'Terminal Prometheus (tienda diaria)', reset: 'daily' },
      { id: 'd-escalation', name: 'Botín dirigido de Escalation', reset: 'daily' },
      { id: 'w-projects', name: 'Proyectos semanales', reset: 'weekly' },
      { id: 'w-vendors', name: 'Revisar vendedores', reset: 'weekly', link: 'https://shd.gg/vendors' },
      { id: 'w-raids', name: 'Cajas semanales de raids', reset: 'weekly' },
      { id: 'w-summit', name: 'The Summit', reset: 'weekly' },
      { id: 'w-countdown', name: 'Countdown', reset: 'weekly' },
      { id: 'w-descent', name: 'Descent', reset: 'weekly' },
      { id: 'w-legendary', name: 'Misiones legendarias e invasiones', reset: 'weekly' },
      { id: 'w-manhunt', name: 'Manhunt: objetivos de la semana', reset: 'weekly' },
      { id: 'w-incursion', name: 'Incursión', reset: 'incursion' },
      { id: 'w-cassie', name: 'Cassie Mendoza / Danny Weaver', reset: 'weekly' }
    ];
    const RESET_ES = { daily: 'Diaria', weekly: 'Semanal', incursion: 'Incursión (lunes)', none: 'Sin reinicio' };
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
      'Horarios según guías de la comunidad (reinicio diario 08:00 UTC, semanal los martes 08:00 UTC), mostrados en tu hora' + (tzName ? ' (' + tzName + ')' : '') + '. Lo marcado se guarda en este navegador.');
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
      const timerCards = ['daily', 'weekly'].map((k) => card(RESETS[k].label, RESETS[k].what,
        (n) => fmtLeft(nextOf(k, n) - n), (n) => 'el ' + fmtWhen(nextOf(k, n))));
      timerCards.push(card('Cassie Mendoza y Danny Weaver', 'Vendedores especiales: armas y exóticos (Cassie) y textiles (Danny)',
        (n) => { const v = specialVendors(n); return (v.isOpen ? 'Abiertos · cierran en ' : 'Abren en ') + fmtLeft(v.until - n); },
        (n) => (specialVendors(n).isOpen ? 'cierran el ' : 'abren el ') + fmtWhen(specialVendors(n).until),
        'Aproximado: abren los miércoles cerca de las 08:00 UTC por unas 24 h. Confirmalo en el juego.'));
      timerCards.push(card(RESETS.incursion.label, RESETS.incursion.what,
        (n) => fmtLeft(nextOf('incursion', n) - n), (n) => 'el ' + fmtWhen(nextOf('incursion', n)), RESETS.incursion.note));
      app.fill(timersBox, timerCards);
      tick(now);
    }

    function drawLists() {
      const now = Date.now();
      const groups = [['daily', 'Diarias'], ['weekly', 'Semanales'], ['incursion', 'Incursión'], ['none', 'Sin reinicio']];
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

      const addName = el('input', { type: 'text', placeholder: 'Nueva tarea (ej: farmear Contractor\'s Gloves)' });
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
    let lastSeen = { daily: RESETS.daily.last(Date.now()), weekly: RESETS.weekly.last(Date.now()), incursion: RESETS.incursion.last(Date.now()) };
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
