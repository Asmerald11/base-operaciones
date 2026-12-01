/* =========================================================
   Qué hace a esta herramienta "de tu juego"
   El núcleo (core/) y los módulos genéricos (modules/) no se tocan: lo propio del juego va en juego/.
   Se carga después de core/app.js y antes de los módulos.
   ========================================================= */
App.juego = {
  id: 'mijuego',
  nombre: 'Mi juego',

  /* Rutina semanal. Horas en UTC; dia: 0 = domingo … 6 = sábado.
     - Un reinicio con "grupo" agrupa tareas en la checklist y las desmarca solo.
     - Una ventana (con "abiertoHoras") es algo que abre unas horas por semana. */
  rutina: {
    nota: 'Horarios oficiales del juego',
    ejemploTarea: 'farmear un arma',
    reinicios: [
      { id: 'daily', nombre: 'Reinicio diario', grupo: 'Diarias', opcion: 'Diaria', cada: 'dia', hora: 17, que: 'Qué se reinicia cada día' },
      { id: 'weekly', nombre: 'Reinicio semanal', grupo: 'Semanales', opcion: 'Semanal', cada: 'semana', dia: 2, hora: 17, que: 'Qué se reinicia cada semana' }
      // { id: 'vendedor', nombre: 'Vendedor especial', cada: 'semana', dia: 5, hora: 17, abiertoHoras: 96, que: 'Abre de viernes a martes' }
    ],
    tareas: [
      { id: 'd-1', name: 'Una tarea diaria', reset: 'daily' },
      { id: 'w-1', name: 'Una tarea semanal', reset: 'weekly' }
    ]
  }
};

/* Enlaces externos del menú (abren en otra pestaña) */
// App.registerLink({ id: 'wiki', name: 'Wiki', icon: '📖', url: 'https://…', description: 'Wiki del juego', order: 20 });
