/* Módulo: Inicio — panel con accesos a todos los módulos */
App.register({
  id: 'inicio',
  name: 'Inicio',
  icon: '⌂',
  description: 'Panel principal con acceso a todos los módulos',
  order: 0,

  render(container, { app }) {
    const el = app.el;
    const others = app.modules().filter((m) => m.id !== 'inicio');

    container.append(
      el('p', { class: 'muted' }, 'Elegí una herramienta. Todo lo que cargues se guarda en este navegador.'),
      others.length
        ? el('div', { class: 'grid' }, others.map((m) =>
            el('div', { class: 'card clickable', onclick: () => app.go(m.id) },
              el('div', { style: { fontSize: '1.6rem', marginBottom: '6px' } }, m.icon || '•'),
              el('h3', null, m.name),
              el('p', { class: 'muted small' }, m.description || ''))))
        : el('div', { class: 'card' }, 'Todavía no hay módulos cargados.'),

      el('div', { class: 'card', style: { marginTop: '24px' } },
        el('h2', null, 'Cómo agregar un módulo'),
        el('ol', { class: 'muted' },
          el('li', null, 'Copiá ', el('code', null, 'modules/_plantilla.js'), ' y renombralo, por ejemplo ', el('code', null, 'modules/builds.js'), '.'),
          el('li', null, 'Cambiá el ', el('code', null, 'id'), ', el nombre, el ícono y el contenido de ', el('code', null, 'render()'), '.'),
          el('li', null, 'Sumá ', el('code', null, '<script src="modules/builds.js"></script>'), ' al final de ', el('code', null, 'index.html'), '.'),
          el('li', null, 'Recargá la página. Aparece solo en el menú.')),
        el('p', { class: 'muted small' }, 'Tip: usá "Exportar datos" de vez en cuando para tener una copia de seguridad.'))
    );
  }
});
