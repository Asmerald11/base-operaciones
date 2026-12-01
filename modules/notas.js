/* Módulo: Notas rápidas — ideas, pendientes y apuntes con etiquetas */
App.register({
  id: 'notas',
  name: 'Notas rápidas',
  icon: '✎',
  description: 'Ideas, pendientes y apuntes con etiquetas y búsqueda',
  order: 10,

  render(container, { store, app }) {
    const el = app.el;
    // tolera notas incompletas (ej: de una copia importada): les completa lo que falte
    let notes = (Array.isArray(store.get('items', [])) ? store.get('items', []) : []).filter((n) => n && typeof n === 'object')
      .map((n) => Object.assign({ id: App.uid(), title: '', body: '', created: Date.now() }, n, { tags: Array.isArray(n.tags) ? n.tags : [] }));
    let filter = '';
    let editingId = null;

    const save = () => store.set('items', notes);
    const parseTags = (s) => s.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);

    /* --- Formulario de alta --- */
    const title = el('input', { type: 'text', placeholder: 'Título' });
    const body = el('textarea', { placeholder: 'Escribí la idea… (Ctrl+Enter para guardar)' });
    const tags = el('input', { type: 'text', placeholder: 'Etiquetas separadas por coma (ej: builds, temporada)' });

    function add() {
      const t = title.value.trim();
      const b = body.value.trim();
      if (!t && !b) { app.toast('Escribí al menos un título o un texto.', 'error'); return; }
      notes.unshift({ id: app.uid(), title: t || 'Sin título', body: b, tags: parseTags(tags.value), pinned: false, created: Date.now() });
      save();
      title.value = body.value = tags.value = '';
      title.focus();
      draw();
    }
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.ctrlKey) add(); });

    const search = el('input', { type: 'search', placeholder: 'Buscar por texto o etiqueta…', oninput: (e) => { filter = e.target.value.toLowerCase(); draw(); } });
    const list = el('div', { class: 'grid', style: { marginTop: '14px' } });
    const counter = el('span', { class: 'muted small' });

    container.append(
      el('div', { class: 'card stack' },
        el('h2', null, 'Nueva nota'),
        title, body, tags,
        el('div', { class: 'row' }, el('button', { class: 'btn btn-primary', onclick: add }, 'Guardar nota'))),
      el('div', { class: 'row', style: { marginTop: '22px' } }, el('div', { style: { flex: 1 } }, search), counter),
      list
    );

    /* --- Tarjeta de nota (vista o edición) --- */
    function noteCard(n) {
      if (editingId === n.id) {
        const et = el('input', { type: 'text', value: n.title });
        const eb = el('textarea', null, n.body);
        const eg = el('input', { type: 'text', value: n.tags.join(', ') });
        return el('div', { class: 'card stack' }, et, eb, eg,
          el('div', { class: 'row' },
            el('button', { class: 'btn btn-primary btn-sm', onclick: () => {
              Object.assign(n, { title: et.value.trim() || 'Sin título', body: eb.value.trim(), tags: parseTags(eg.value) });
              editingId = null; save(); draw();
            } }, 'Guardar'),
            el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { editingId = null; draw(); } }, 'Cancelar')));
      }
      return el('div', { class: 'card stack', style: n.pinned ? { borderColor: 'var(--accent)' } : null },
        el('div', { class: 'row', style: { justifyContent: 'space-between' } },
          el('h3', { style: { margin: 0 } }, (n.pinned ? '📌 ' : '') + n.title),
          el('span', { class: 'muted small' }, new Date(n.created).toLocaleDateString('es-AR'))),
        n.body ? el('p', { style: { whiteSpace: 'pre-wrap', margin: 0 } }, n.body) : null,
        n.tags.length ? el('div', { class: 'row' }, n.tags.map((t) =>
          el('span', { class: 'tag', style: { cursor: 'pointer' }, onclick: () => { search.value = t; filter = t; draw(); } }, '#' + t))) : null,
        el('div', { class: 'row' },
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { n.pinned = !n.pinned; save(); draw(); } }, n.pinned ? 'Desfijar' : 'Fijar'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { editingId = n.id; draw(); } }, 'Editar'),
          el('button', { class: 'btn btn-ghost btn-sm btn-danger', onclick: () => {
            if (!confirm('¿Borrar "' + n.title + '"?')) return;
            notes = notes.filter((x) => x.id !== n.id); save(); draw();
          } }, 'Borrar')));
    }

    function draw() {
      const visible = notes
        .filter((n) => !filter || (n.title + ' ' + n.body + ' ' + n.tags.join(' ')).toLowerCase().includes(filter))
        .sort((a, b) => (b.pinned - a.pinned) || (b.created - a.created));
      counter.textContent = visible.length + ' de ' + notes.length + ' notas';
      list.replaceChildren(...(visible.length
        ? visible.map(noteCard)
        : [el('p', { class: 'muted' }, notes.length ? 'No hay notas que coincidan.' : 'Todavía no hay notas.')]));
    }

    draw();
  }
});
