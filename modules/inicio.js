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
    const links = app.links();
    // tarjetas de módulos y de enlaces externos, en el mismo orden que el menú
    const entries = [...others.map((m) => ({ m })), ...links.map((l) => ({ l }))]
      .sort((a, b) => ((a.m || a.l).order ?? 100) - ((b.m || b.l).order ?? 100));
    const icon = (txt) => el('div', { style: { fontSize: '1.6rem', marginBottom: '6px' } }, txt);

    container.append(
      el('p', { class: 'muted' }, 'Elegí una herramienta. Todo lo que cargues se guarda en este navegador.'),
      entries.length
        ? el('div', { class: 'grid' }, entries.map(({ m, l }) => m
            ? el('div', { class: 'card clickable', onclick: () => app.go(m.id) },
                icon(m.icon || '•'), el('h3', null, m.name), el('p', { class: 'muted small' }, m.description || ''))
            : el('a', { class: 'card clickable card-link', href: l.url, target: '_blank', rel: 'noopener noreferrer' },
                icon(l.icon || '↗'), el('h3', null, l.name, el('span', { class: 'nav-ext' }, ' ↗')),
                el('p', { class: 'muted small' }, (l.description || '') + ' Se abre en una pestaña nueva.'))))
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
