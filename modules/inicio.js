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

    // Estado de las fuentes externas que lee la herramienta
    const fuentesCard = el('div', { class: 'card', id: 'fuentes-estado', style: { marginTop: '24px' } });
    function drawFuentes() {
      const list = Object.entries(app.sources.list()).sort((a, b) => a[1].label.localeCompare(b[1].label));
      const probs = app.sources.problems();
      const rows = list.map(([id, s]) => {
        const urls = Object.entries(s.urls || {});
        const bad = urls.filter(([, u]) => u.kind && !(u.lastOk && u.lastOk > u.lastFail));
        const alert = probs.some((p) => p.id === id);
        const kinds = [...new Set(bad.map(([, u]) => u.kind))];
        const label = !bad.length ? 'Funciona' : alert ? 'Con problemas' : kinds.includes('limit') ? 'Límite de uso' : 'Falló una vez';
        return el('div', { class: 'fuente' },
          el('span', { class: 'fuente-name' }, s.label),
          el('span', { class: 'fuente-st ' + (!bad.length ? 'ok' : alert ? 'bad' : 'warn') }, label),
          el('span', { class: 'muted small' }, s.lastOk ? 'última vez bien ' + app.data.ago(new Date(s.lastOk).toISOString()) : 'nunca respondió bien'),
          bad.length ? el('ul', { class: 'fuente-urls muted small' }, bad.map(([url, u]) => el('li', null, app.sources.KIND_ES[u.kind] + ' — ', el('a', { href: url, target: '_blank', rel: 'noopener' }, url)))) : null);
      });
      app.fill(fuentesCard,
        el('h2', null, 'Fuentes de datos'),
        el('p', { class: 'muted small' }, 'Lo que la herramienta lee de internet. Si una fuente desaparece o cambia de formato, arriba aparece un aviso para buscar otra.'),
        rows.length ? el('div', { class: 'fuentes-list' }, rows) : el('p', { class: 'muted small' }, 'Todavía no se leyó ninguna fuente en este navegador. Aparecen acá cuando abrís un módulo que lee datos de internet.'));
    }
    drawFuentes();
    const offSources = app.on('sources', drawFuentes);

    container.append(
      el('p', { class: 'muted' }, 'Elegí una herramienta. Todo lo que cargues se guarda en este navegador.'),
      entries.length
        ? el('div', { class: 'grid' }, entries.map(({ m, l }) => m
            ? el('div', { class: 'card clickable', onclick: () => app.go(m.id) },
                icon(m.icon || '•'), el('h3', null, m.name), el('p', { class: 'muted small' }, m.description || ''))
            : el('a', { class: 'card clickable card-link', href: l.url, target: '_blank', rel: 'noopener noreferrer' },
                icon(l.icon || '↗'), el('h3', null, l.name, el('span', { class: 'nav-ext' }, ' ↗')),
                el('p', { class: 'muted small' }, (l.description ? l.description.replace(/([^.!?])$/, '$1.') + ' ' : '') + 'Se abre en una pestaña nueva.'))))
        : el('div', { class: 'card' }, 'Todavía no hay módulos cargados.'),

      fuentesCard,

      el('div', { class: 'card', style: { marginTop: '24px' } },
        el('h2', null, 'Cómo agregar un módulo'),
        el('ol', { class: 'muted' },
          el('li', null, 'Copiá ', el('code', null, 'modules/_plantilla.js'), ' y renombralo. Si es propio del juego, guardalo en ', el('code', null, 'juego/modules/'), '; si sirve para cualquier juego, en ', el('code', null, 'modules/'), '.'),
          el('li', null, 'Cambiá el ', el('code', null, 'id'), ', el nombre, el ícono y el contenido de ', el('code', null, 'render()'), '.'),
          el('li', null, 'Sumá su ', el('code', null, '<script src="…"></script>'), ' al final de ', el('code', null, 'index.html'), '.'),
          el('li', null, 'Recargá la página. Aparece solo en el menú.')),
        el('p', { class: 'muted small' }, 'Tip: usá "Exportar datos" de vez en cuando para tener una copia de seguridad.'))
    );
    return () => offSources();
  }
});
