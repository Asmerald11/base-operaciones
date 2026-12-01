/* =========================================================
   The Division 2 — qué hace a esta herramienta "de TD2"
   El núcleo (core/) y los módulos genéricos (modules/) son iguales para cualquier juego.
   Este archivo y el resto de juego/ son lo único que cambia de un juego a otro:
   - App.juego: nombre y configuración que leen los módulos genéricos (por ahora, la Rutina)
   - enlaces externos del menú
   - limpieza de datos de versiones viejas de esta herramienta
   Se carga después de core/app.js y antes de los módulos.
   ========================================================= */
App.juego = {
  id: 'td2',
  nombre: 'The Division 2',

  /* Rutina semanal: relojes y checklist. Horas en UTC; dia: 0 = domingo … 6 = sábado.
     - Un reinicio con "grupo" agrupa tareas en la checklist y las desmarca solo.
     - Una ventana (con "abiertoHoras") es algo que abre unas horas por semana: muestra si está abierto. */
  rutina: {
    nota: 'Horarios según guías de la comunidad (reinicio diario 08:00 UTC, semanal los martes 08:00 UTC)',
    ejemploTarea: "farmear Contractor's Gloves",
    reinicios: [
      { id: 'daily', nombre: 'Reinicio diario', grupo: 'Diarias', opcion: 'Diaria', cada: 'dia', hora: 8,
        que: 'Botín dirigido, proyectos diarios, Terminal Prometheus' },
      { id: 'weekly', nombre: 'Reinicio semanal', grupo: 'Semanales', opcion: 'Semanal', cada: 'semana', dia: 2, hora: 8,
        que: 'Vendedores, proyectos semanales, raids, invasiones, rotación de legendarias' },
      { id: 'cassie', nombre: 'Cassie Mendoza y Danny Weaver', cada: 'semana', dia: 3, hora: 8, abiertoHoras: 24,
        que: 'Vendedores especiales: armas y exóticos (Cassie) y textiles (Danny)',
        textos: { abierto: 'Abiertos · cierran en ', cerrado: 'Abren en ', cierraEl: 'cierran el ', abreEl: 'abren el ' },
        nota: 'Aproximado: abren los miércoles cerca de las 08:00 UTC por unas 24 h. Confirmalo en el juego.' },
      { id: 'incursion', nombre: 'Incursión', grupo: 'Incursión', opcion: 'Incursión (lunes)', cada: 'semana', dia: 1, hora: 0,
        que: 'Cofre de la incursión',
        nota: 'Las guías no coinciden en la hora: lunes 00:00 o 08:00 UTC. Acá se usa 00:00.' }
    ],
    tareas: [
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
    ]
  }
};

/* Enlaces externos del menú lateral: cada uno abre en una pestaña nueva.
   "order" lo ubica entre los módulos (menor = más arriba). */
App.registerLink({
  id: 'vendedores-shd',
  name: 'Vendedores',
  icon: '🛒',
  url: 'https://shd.gg/vendors',
  description: 'Stock semanal de los vendedores en SHD Intel (shd.gg)',
  order: 20
});

/* Limpieza de versiones anteriores: el módulo Vendedores se quitó en la 0.5.0 (su configuración y su caché). */
(function () {
  try {
    const p = App.prefix;
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(p + 'vendedores:') || k.startsWith(p + '_cache:vendors-')) localStorage.removeItem(k);
    }
  } catch (e) { /* sin acceso al almacenamiento: no pasa nada */ }
})();
