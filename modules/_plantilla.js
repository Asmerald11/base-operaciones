/* =========================================================
   PLANTILLA DE MÓDULO
   1. Copiá este archivo con otro nombre: en juego/modules/ si es propio del juego (ej: juego/modules/builds.js)
      o en modules/ si sirve para cualquier juego
   2. Cambiá id, name, icon, description y order
   3. Escribí tu herramienta dentro de render()
   4. Sumá su <script src="…"></script> en index.html, en la sección de módulos
   ========================================================= */
App.register({
  id: 'plantilla',             // único, sin espacios: se usa en la URL (#/plantilla) y para guardar datos
  name: 'Mi módulo',           // nombre visible en el menú
  icon: '★',                   // un emoji o símbolo
  description: 'Qué hace este módulo en una línea',
  order: 50,                   // posición en el menú (menor = más arriba)

  /**
   * container: el <section> donde dibujás tu módulo
   * ctx.store: guardado propio del módulo → store.get('clave', valorPorDefecto) / store.set('clave', valor)
   * ctx.app:   utilidades → app.el(), app.toast(), app.go('id'), app.uid(), app.on()/app.emit()
   * Si devolvés una función, se ejecuta al salir del módulo (para limpiar timers, etc.)
   */
  render(container, { store, app }) {
    const el = app.el;
    let clicks = store.get('clicks', 0);

    const label = el('p', null, 'Clicks guardados: ' + clicks);

    container.append(
      el('div', { class: 'card stack' },
        el('h2', null, 'Hola desde la plantilla'),
        label,
        el('button', {
          class: 'btn btn-primary',
          onclick: () => {
            clicks += 1;
            store.set('clicks', clicks);
            label.textContent = 'Clicks guardados: ' + clicks;
          }
        }, 'Sumar click'))
    );

    // return () => { /* limpieza al salir del módulo */ };
  }
});
