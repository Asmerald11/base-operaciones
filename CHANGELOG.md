# Historial de cambios

Cada cambio a la herramienta se anota acá: qué cambió, por qué y cómo se probó.

**Numeración:** `0.M.x`. El número del medio (`M`) sube cuando se agrega o se quita un módulo; el último (`x`) sube con cada cambio dentro de un módulo existente.

## 0.9.6 — 01/12/2026
- Aviso de fuentes: cuando una fuente desaparece dice "ya no existe en esa dirección (¿la borraron o la movieron?)", sin nombrar un repo. Sirve para cualquier fuente (también la de Bungie en la herramienta de Destiny 2, que usa este mismo núcleo).

## 0.9.5 — 01/12/2026
- Inicio: los enlaces externos terminan su descripción con punto antes de "Se abre en una pestaña nueva." (antes quedaba "…(shd.gg) Se abre…").
- Inicio: el aviso de "todavía no se leyó ninguna fuente" ya no nombra módulos de TD2, porque el núcleo es el mismo para otros juegos.
- Cómo se probó: Inicio en escritorio y celular, y la herramienta de Destiny 2 (que usa este mismo núcleo).

## 0.9.4 — 01/12/2026
- **Separación entre núcleo y juego**, para poder armar la herramienta para otros juegos con la misma base. Para vos no cambia nada: mismos módulos, mismos datos guardados, misma página.
- `core/` y `modules/` quedan como núcleo genérico (menú, guardado, cargador de datos con avisos de fuentes, Inicio, Notas y Rutina). Todo lo de The Division 2 pasó a `juego/`: catálogo, daño, editor, Builds, Comparador, Lista de farmeo, Mapas y sus datos.
- `juego/juego.js` describe el juego: nombre, reinicios y tareas de la Rutina y enlaces del menú. La Rutina ahora es un motor que lee esa configuración (reinicios diarios o semanales y "ventanas" como la de Cassie y Danny).
- El robot de datos se dividió en un motor genérico (`scripts/actualizar-datos.mjs`, el que corre GitHub) y la lista de qué baja para TD2 (`juego/robot.mjs`).
- `config.js` define el nombre de la herramienta y el **prefijo de guardado** de cada juego (TD2 sigue con `bdo`, así que no se pierde nada): todos los sitios de un mismo usuario de GitHub comparten el almacenamiento del navegador, y con prefijos distintos no se mezclan.
- Estilos separados: `core/styles.css` (general) y `juego/estilos.css` (módulos de TD2).
- Nueva carpeta `plantilla/` con lo mínimo para arrancar otro juego (index.html, config.js, juego/ de ejemplo y pasos en LEEME.md). README con la estructura nueva y una sección "Otro juego".
- Notas tolera notas incompletas (por ejemplo, de una copia importada) en vez de fallar.
- Cómo se probó: los mismos tests de siempre pasan; capturas de cada módulo idénticas píxel por píxel antes y después (en escritorio y celular, salvo el texto de ayuda de Inicio que se actualizó); las 414 reglas de estilo están todas, sin duplicar; el robot nuevo da los mismos archivos, el mismo meta.json y la misma salida que el viejo contra un servidor de prueba (con un dato nuevo y una fuente caída); los datos guardados con la versión anterior se siguen leyendo; y la plantilla sola funciona como un juego vacío con su propio prefijo.

## 0.9.3 — 01/12/2026
- Mapas más rápido: los puntos del juego ahora los dibuja la placa de video, como capas del propio mapa, en vez de ser cientos de elementos de la página. Medido arrastrando D.C. con todas las capas prendidas y el procesador frenado 6 veces (como un celular): el trabajo del navegador bajó unas 13 veces en escritorio y 16 en celular, y el tiempo de recalcular la página pasó de casi todo el trabajo a cero.
- La causa: el control de superposición leía y modificaba cada marcador en cada cuadro, y eso obligaba al navegador a recalcular la página una y otra vez. Ahora MapLibre decide qué íconos entran sin pisarse (primero los más importantes) y los que no entran quedan como puntitos de color, que se pueden tocar igual.
- Los íconos y las etiquetas de zona se generan en la página, nítidos en pantallas de alta densidad. Los nombres aparecen al acercar (asentamientos y fortalezas antes), el seleccionado se resalta con un anillo y en escritorio se ve el nombre al pasar el mouse.
- Prender o apagar una capa solo cambia el filtro del mapa, sin rehacer los puntos. Tus marcadores siguen como antes (se pueden arrastrar).

## 0.9.2 — 01/12/2026
- **Aviso cuando falla una fuente** (en toda la herramienta): cada lectura de internet queda registrada (catálogo de BuildStation, robot del repo, The Gear Spreadsheet, GameStrafe, logos de marca). Si una fuente devuelve 404 (borraron o movieron el repo) o cambió de formato, aparece un aviso arriba con un botón "Ver fuentes". Si solo no responde, avisa recién cuando falla en dos aperturas seguidas y hay conexión, para no alarmar por un corte de internet. Mientras tanto se usa lo último guardado. El aviso se puede cerrar por la sesión y desaparece solo cuando la fuente vuelve.
- Inicio: nueva tarjeta **Fuentes de datos** con el estado de cada una (funciona, con problemas, falló una vez, límite de uso), cuándo anduvo bien por última vez y qué dirección falla.
- Mapas, D.C. completo desde **GameStrafe**: se lee en vivo de su GitHub cada vez (con copia de una semana en el navegador) y no se copia a este repo, porque no tiene licencia. Suma los 29 puntos de control con su facción y zona, 54 cachés SHD, 12 casas seguras (incluidas las salas de las 3 Zonas Oscuras), 22 misiones secundarias, 18 puntos de Hunters, 16 secretos, 219 comms, ECHO, artefactos y trofeos, 103 cajas y llaves, 49 entradas al subterráneo y 107 puntos de detalle de las Zonas Oscuras (checkpoints, extracciones, lugares, cajas y terminales). Cada ficha muestra la nota original de GameStrafe (en inglés).
- Conversión: ajuste con 14 edificios conocidos; error típico 40-50 m (se probó también una corrección local y no mejoraba). Cada ficha lo aclara.
- Comparando con GameStrafe, mis ubicaciones de Navy Hill y Ellipse Fuel Depot estaban corridas unos 200 m (las había puesto por el nombre del área real): ahora manda GameStrafe para esos dos y para Crash Site; los propios quedan de respaldo, marcados como aproximados.
- Capas nuevas: misiones secundarias, cajas y llaves, detalle de Zonas Oscuras. Comms, cajas, subterráneo y detalle de DZ arrancan apagadas (son cientos de puntos). Solo se crean los marcadores de las capas prendidas, para que el mapa vaya fluido.
- Si GameStrafe no se puede leer, el mapa sigue con los lugares propios, avisa en el mapa y la ficha de D.C. ofrece "Reintentar".
- Probado simulando cada falla: repo borrado con y sin copia guardada, formato cambiado, fuente caída una y dos veces, y recuperación.

## 0.9.1 — 01/12/2026
- Mapas, arreglo: los botones de capas no ocultaban nada. Los pines tenían un estilo que pisaba la orden de ocultar; ahora se ocultan con una clase propia. La prueba anterior no lo detectaba porque revisaba una propiedad que no refleja lo que se ve; ahora mira lo visible en pantalla en cada capa.
- Brooklyn completo: 115 puntos de "TD2 Brooklyn Map" de Strappazzon (licencia CC BY-SA 4.0), convertidos del mapa del juego a coordenadas reales. 10 cachés SHD con instrucciones paso a paso, los 8 Hunters y sus 13 pistas (bidones y antenas), 28 comms y 2 ECHO, 7 Named Elites (farmeo de tarjetas de la Danver's Network), 4 misiones de mundo con su jefe, los 4 puntos de control, el asentamiento The Bridge, 2 casas seguras, 12 nodos de recursos, 22 entradas al subterráneo, una llave y el Hoarder. Textos traducidos al castellano y links a las guías.
- Cómo se convirtieron: ajuste con el carrusel de Jane y la estación Clark Street (coordenadas de Wikipedia) más los centros de los puentes de Brooklyn y Manhattan; la costa real de Brooklyn (contorno oficial de la ciudad de Nueva York) coincide con la del juego. Error estimado: 10 a 25 m; cada ficha lo aclara.
- Las 3 misiones principales de Brooklyn (H5 Refinery, The Art Museum, Army Terminal) se juegan en instancias aparte: figuran en la ficha de la ciudad con sus jefes, sin pin.
- Capas nuevas cuando la ciudad las tiene: casas seguras, cachés SHD, Hunters, comms y ECHO, Named Elites, recursos, subterráneo y otros.
- "Ya lo encontré" en cachés, comms, Hunters y otros: el pin queda atenuado con un tilde y el botón de la capa muestra el avance (ej.: Cachés SHD 3/10). Se guarda en este navegador.
- Los puntos chicos ya no tapan las etiquetas de zona; asentamientos y fortalezas siempre se ven al menos como punto. Brooklyn arranca más cerca.

## 0.9.0 — 01/12/2026
- Nuevo módulo **Mapas**: D.C., Lower Manhattan, Coney Island y Brooklyn sobre el mapa real (el juego recrea las ciudades a escala 1:1). Ciudad en gris, sin texturas ni nombres, con los edificios en relieve según su altura. Vista 3D (inclinada, se puede girar) o plana.
- Mapa base abierto: datos de OpenStreetMap servidos por OpenFreeMap (gratis, sin claves ni límites), dibujados con MapLibre GL JS, que va incluido en el repo y se carga solo al abrir el módulo.
- Datos cargados: 12 zonas de D.C. con su nivel, puntos de control con su facción, casas seguras y misiones; las 3 Zonas Oscuras; los 4 asentamientos; las 4 fortalezas; misiones principales y secundarias ubicadas en su edificio real (Newseum, sede de la EPA, Kennedy Center, Ford's Theatre…); las afueras (Pentágono, zoológico, aeropuerto). Lower Manhattan con sus 4 zonas y 8 puntos de control, Coney Island y Brooklyn con sus 2 zonas y 4 puntos de control.
- Cada ficha dice en qué lugar real está y avisa cuando la ubicación es aproximada (borde punteado en el pin). Lo que no tiene un punto confirmado figura en la ficha de su zona o de la ciudad, sin pin. Fuentes: The Division Wiki (CC BY-SA), NamuWiki y guías; las descripciones son propias.
- Capas que se prenden y apagan, búsqueda (encuentra también los puntos de control por el nombre de su zona) y ficha de cada ciudad.
- Si dos marcadores se pisan, el menos importante queda como un punto de color que se puede tocar, y al acercar vuelve a verse completo. Cada ciudad arranca encuadrada según el tamaño de la pantalla, y recuerda dónde la dejaste.
- Tus marcadores: "+ Marcador" y tocar el mapa. Nombre, categoría (caché SHD, coleccionable, evento, farmeo, nota), nota y tilde de encontrado; se arrastran para moverlos. Exportar e importar en un archivo para compartirlos.
- En el celular: chips con desplazamiento lateral, ficha como panel inferior y menos inclinación para aprovechar la pantalla.
- Probado con teselas de prueba generadas (edificios, calles, agua) en escritorio y a 390 px: capas, fichas, búsqueda, cambio de ciudad, crear, editar, recargar, exportar, importar y borrar marcadores, y limpieza al salir del módulo. El mapa real de OpenFreeMap no se pudo cargar desde el entorno de prueba: se verifica en vivo.

## 0.8.0 — 01/12/2026
- Nuevo módulo **Rutina semanal**: cuentas regresivas en tu hora local al reinicio diario (08:00 UTC), al semanal (martes 08:00 UTC), a Cassie Mendoza y Danny Weaver (abren los miércoles cerca de las 08:00 UTC por unas 24 h; aproximado) y al cofre de la Incursión.
- Incursión: las guías no coinciden en la hora (lunes 00:00 o 08:00 UTC). Se usa 00:00 y la tarjeta lo aclara.
- Checklist con tareas diarias (proyectos, botín dirigido, Terminal Prometheus, Escalation) y semanales (proyectos, vendedores, raids, Summit, Countdown, Descent, legendarias, Manhunt, Incursión, Cassie/Danny), con barra de progreso.
- Cada tarea se desmarca sola cuando pasa su reinicio, aunque tengas la página cerrada. Si la tenés abierta, se actualiza en el momento y avisa.
- "Editar tareas": renombrar, cambiar el tipo de reinicio, quitar, agregar las tuyas (también "Sin reinicio") y "Restaurar" la lista original.
- Probado simulando el reloj: marcado a las 09:36 del martes, al pasar las 05:00 del miércoles se desmarcan las diarias y quedan las semanales. En celular, dos relojes por fila y listas en una columna.

## 0.7.1 — 01/12/2026
- Toda la herramienta responsive para celular (revisada a 390 px en todos los módulos; en escritorio no cambia nada).
- Menú en celular: botón ✕ para cerrarlo, y también se cierra tocando afuera, con Escape o al elegir un módulo (antes el panel tapaba el botón ☰ y no se podía cerrar).
- Comparador en celular: pestañas pegadas arriba con Pieza A · Comparación · Pieza B (con el nombre de cada una); se ve una por vez en lugar de las tres apiladas. Los números largos ya no se cortan.
- Builds en celular: pestañas Ranuras · Editor · Resumen · Asesor. Al tocar una ranura (o una tarjeta de arma, o "editar árbol") salta solo al Editor. La página pasa de unos 8.000 px de alto a una parte por vez.
- Asesor en celular: el nombre de cada pieza se ve completo, con el % y los botones abajo.
- Formularios en celular: campos en una columna y con letra de 16 px (en iPhone, una letra más chica hace zoom al tocar el campo).
- Pantallas táctiles: botones chicos, pestañas, sliders y opciones del buscador más altos para tocarlos con el dedo.
- Core: `App.mtabs` (pestañas de celular) y `App.scrollUnder` para que los módulos las usen.

## 0.7.0 — 30/11/2026
- Nuevo módulo **Lista de farmeo**: las piezas y armas que estás buscando, con las tiradas mínimas que te sirven (slider por stat, arranca en 90% del máximo), talento, prioridad, nota y para qué build.
- Cruza la lista con tu Inventario: avisa cuando ya tenés una que cumple ("¿La marcás como conseguida?") o te dice cuánto le falta a la más cercana. Pestañas Buscando / Conseguidas / Todas.
- Dónde se consigue cada cosa: nuevo `core/fuentes.js` lee de The Gear Spreadsheet el origen de nombradas, exóticas, sets y armas nombradas o exóticas (zona abierta, Zona Oscura, misiones, pases de temporada, eventos…), con las frases más comunes traducidas. Las piezas de marca y armas de catálogo indican el botín dirigido a buscar; lo que la planilla todavía no tiene, lo dice.
- Builds, Asesor: botón **Farmear** en cada sugerencia del catálogo. La agrega a la lista con sus atributos al 90% como mínimo, el talento que corresponda y una nota con la mejora que daba.
- Core: la Lista de farmeo vive en `core/inventario.js` (la usan el módulo y el Asesor). El editor comparte el logo de marca.
- Texto: los criterios del Asesor se leen bien dentro de las frases ("de DPS sostenido").

## 0.6.6 — 30/11/2026
- Builds: nuevo panel **Asesor** debajo del build. Elegís un arma del build y qué optimizar (DPS sostenido, promedio por bala o headshot crítico).
- Motor local (`core/optimizador.js`), gratis y en vivo: en cada ranura prueba todas las piezas del catálogo (tiradas perfectas; los atributos libres toman el stat que más daño suma, sin repetir atributos en la misma pieza) y las de tu inventario (tiradas reales), con todo tu build como contexto. Muestra las 5 mejores por ranura con su % de mejora, lo mejor de tu inventario y un botón "Poner".
- "Build sugerido": combina cambios de a uno y de a dos entre los mejores de cada ranura (así encuentra bonos de marca o set que una sola pieza no activa) y después reajusta los atributos libres mirando el conjunto, para no pasarse del tope de crítico. Botón "Aplicar todo". Es aproximado.
- Respeta la regla de un exótico de armadura. Al poner una pieza que no trae talento fijo, conserva el talento que tenías en esa ranura. Recalcula cuando dejás de tocar el build; mientras tanto las sugerencias viejas se ven atenuadas y sin botones.
- Claude: botones "Copiar análisis para Claude" y "Copiar combos raros para Claude". Arman un pedido con tu build completo, los números calculados y las sugerencias del motor, listo para pegar en el chat de Claude (que busca en internet el meta actual). El análisis compara con builds actuales y propone cambios por ranura; los combos piden combinaciones poco comunes pero fuertes, con escenario, riesgos y fuentes.
- Core: búsqueda de ítems por clave indexada (más rápida).

## 0.6.5 — 30/11/2026
- Comparador: "Tu build" se puede tomar de un build guardado en Builds (selector "Tomar de"). Usa sus 6 piezas, bonos de marca y set, reloj SHD, especialización y situación; lo cargado a mano queda como alternativa.
- Comparador, armas: con un build elegido, el daño de A y de B es el mismo que mostraría Builds con esa arma (también cadencia, recarga y cargador que suma el equipo, y "A mejorar").
- Comparador, equipo: con un build elegido aparece "En tu build": el daño de un arma del build (elegible) poniendo A o B en esa ranura, y cuánto cambia contra lo que tenés hoy. Avisa si la pieza te dejaría con dos exóticos de armadura o pasando el tope de crítico.
- Si el build elegido se borra, el Comparador vuelve solo a lo cargado a mano.
- Core: `core/mis-builds.js` (lista de builds, reloj SHD y suma de reloj + especialización), que usan Builds y el Comparador.
- Builds: los desplegables del resumen ("Situación", valores del reloj) ya no se cierran solos al cambiar algo apenas abiertos.

## 0.6.4 — 30/11/2026
- Cada archivo de la página se carga con la versión en la dirección (`?v=0.6.4`). Cuando sale una versión nueva, el navegador baja todos los archivos juntos y no mezcla viejos con nuevos.
- La versión de la herramienta sale de ese `?v=` de `index.html`: es la única fuente (la etiqueta de arriba a la izquierda la toma de ahí).
- Aviso de versión nueva: si la página está abierta y se publica otra versión, aparece arriba un aviso con el botón "Recargar". Se revisa al abrir y en cada actualización automática.

## 0.6.3 — 30/11/2026
- Builds: la especialización pasa a ser una ranura más (debajo de las armas). Al elegirla se abre su editor: pestañas con las 6 especializaciones (o ninguna) y el árbol completo para armar nodo por nodo: árbol universal, kit de armadura, talentos, pasivas, habilidad y mods, mod de arma, granada, pistola y arma de especialización. Botones "Árbol completo" y "Vaciar árbol".
- Cada nodo indica si "Suma al build" (cambia tus números), si es de "Grupo" o "Condicional" (quedan anotados, no se suman solos) y con qué nodo es excluyente (Overclocked CPU / Enhanced Diagnostics de Technician).
- Datos del árbol: nuevo `core/especializaciones.js`, armado a partir de The Gear Spreadsheet. Reemplaza la tabla de bonos fijos de especialización de BuildStation que usaba la 0.6.2.
- El resumen muestra qué suma la especialización y lleva a su editor; el reloj SHD queda ahí.
- Migración: los builds de la 0.6.2 conservan su especialización (con el árbol completo) y si tenían el universal apagado, sigue apagado.

## 0.6.2 — 30/11/2026
- Builds: reloj SHD (de la cuenta, vale para todos los builds): al máximo (nivel 1000), personalizado stat por stat o sin reloj. Valores máximos de The Gear Spreadsheet: daño de arma 10%, headshot 20%, probabilidad de crítico 10%, daño crítico 20% y velocidad de recarga 10% entran en el daño; los defensivos, de habilidades y de manejo se muestran.
- Builds: especialización por build, con sus bonos fijos del catálogo, y "Árbol universal completo" (+15% de daño a cada tipo de arma, activado por defecto). El +15% de headshot de Sharpshooter solo cuenta para rifles y rifles de tirador, como indica The Gear Spreadsheet.
- Buscadores (Comparador y Builds): logo de la marca o set a la derecha de cada pieza, y del ítem elegido. Los logos vienen del repo de mxswat (CC BY-NC-SA 4.0; son de Ubisoft). Las 7 marcas más nuevas no tienen logo ahí y muestran sus iniciales.
- Catálogo: suma las tablas de marcas (logos) y de especializaciones. La de marcas es opcional: si falla, el catálogo carga igual.
- Cambian los números de daño de los builds guardados: ahora incluyen reloj y árbol universal.

## 0.6.1 — 30/11/2026
- Builds: daño de cada arma con el build completo. Suma el arma (núcleos, atributo, mods, Expertise) más las 6 piezas y los bonos de marca y set activos. El daño de un tipo de arma (ej: "Assault Rifle Damage") solo cuenta para ese tipo, y la cadencia, recarga y cargador que dan las piezas o los sets cambian la base del arma.
- Builds: "Situación" por build (contra armadura o salud, objetivo fuera de cobertura y talentos condicionales activos: daño total y amplificados). En el resumen, una tarjeta por arma con promedio por bala, headshot crítico y DPS sostenido; al elegir un arma, el panel completo debajo del editor. Aviso si el crítico pasa el tope de 60%.
- Builds: "A mejorar" de las armas calcula la ganancia con el build como contexto.
- Builds: regla del juego de un solo exótico de armadura y un solo exótico de arma. En el buscador y en el inventario, el segundo exótico aparece bloqueado con el motivo. Si un build guardado antes ya tiene dos, el resumen lo avisa.
- Core: `piezas.js` suma `brandCounts`, `buildStats`, `buildContext` y `buildDamage` (los podrá usar el Comparador para tomar un build como "Tu build"). El buscador del editor acepta ítems bloqueados con motivo.
- Todavía no se cuentan reloj SHD, especialización ni manejo de arma.

## 0.6.0 — 30/11/2026
- Nuevo módulo **Builds** (esqueleto): lista de builds (crear, duplicar, renombrar, borrar); 6 ranuras de equipo y 3 de armas (principal, secundaria y pistola); el mismo editor del Comparador en cada ranura; resumen con núcleos por color, atributos sumados de las 6 piezas, tirada promedio, bonos de marca y set (activos según cuántas piezas tenés) y talentos con su etiqueta de daño.
- Editor de piezas compartido: el buscador, los sliders, Expertise/Prototype, mods, talentos y la tirada a mejorar pasaron del Comparador a `core/editor.js`; los cálculos (totales, base efectiva, bonos de daño, tirada a mejorar) a `core/piezas.js`. El Comparador funciona igual que en la 0.5.6 (se probó con todas sus pruebas).
- Inventario compartido (`core/inventario.js`): "Mis piezas guardadas" del Comparador pasa a ser el Inventario, y lo usan el Comparador y Builds. Las piezas guardadas antes se migran solas la primera vez.
- Próximas versiones de Builds: daño de cada arma con el build como contexto, reloj SHD, especialización y conexión con el Comparador; después, la IA para decisiones.

## 0.5.6 — 30/11/2026
- Comparador: marca en cada pieza y arma la tirada más baja (núcleos y atributos) con "A mejorar", y una caja que dice qué hacer con ella:
  - recalibrarla si tu biblioteca tiene una mejor, u optimizarla hasta el 100%;
  - si es la parte dorada de una pieza nombrada, solo optimizar;
  - si es exótica, solo optimizar;
  - si es Prototype, conviene optimizar (una tirada normal de la biblioteca queda debajo de su mínimo).
- En armas calcula cuánto ganás si esa tirada llega al máximo: % de daño promedio por bala y de DPS sostenido, con "Tu build".
- Si todas las tiradas están al 95% o más, avisa que no vale la pena gastar en recalibrar.
- Nuevas filas en la comparación: "Tirada a mejorar" y, en armas, "Al máximo: DPS sostenido".
- Los mods de equipo no se marcan: se cambian por otro, no se recalibran.

## 0.5.5 — 30/11/2026
- Nuevo `core/danio.js`: la fórmula de daño del juego, compartida para que la use también el futuro módulo de Builds. Grupos de bonos: daño de arma (suma), daño total de arma (multiplicador propio), cada amplificado por separado, fuera de cobertura, a armadura o a salud, y crítico + headshot sumados. Tope de crítico 60% y daño crítico base 25%. Los DPS coinciden con los de The Gear Spreadsheet.
- Comparador (armas): daño por bala de A y B (cuerpo, crítico, headshot, headshot crítico y promedio con tu % de crítico), daño por cargador, tiempo para vaciarlo, DPS en ráfaga y DPS sostenido con recarga. El cargador infinito no recarga.
- Comparador: caja "Tu build" para cargar lo que suma el resto de tu equipo (daño de arma, crítico, headshot, fuera de cobertura, armadura/salud, daño total y amplificados). Se guarda y la comparten A y B.
- Comparador: aviso cuando la probabilidad de crítico pasa el tope de 60%.
- Comparador: etiqueta en cada talento según cómo suma al daño (amplificado, daño total, daño de arma, crítico, headshot o habilidad).
- Los atributos de cadencia, recarga, tamaño de cargador y alcance ahora también modifican la base del arma, como ya hacían los mods.
- Se quitó la fila "Daño base / s" (la reemplaza el DPS en ráfaga) y un aviso viejo que decía que no se consideraba Expertise ni Prototype.

## 0.5.4 — 30/11/2026
- Comparador: Expertise por pieza y arma (grado 0–30). En armas suma +1% de daño por grado; en equipo, +1% de armadura de la pieza. Aparece como fila en la comparación.
- Comparador: Prototype. Al activarlo, cada atributo va del máximo normal al máximo Prototype (~1,5×, con las excepciones de The Gear Spreadsheet como Skill Haste 12% → 17% o el headshot de los rifles de tirador 111% → 166%). Skill Tier y los mods no cambian. Los exóticos no pueden ser Prototype.
- Comparador: augment de Prototype (Amalgam, Anomaly, Atomize, Echo, Entropy, Paradox, Quantum, Synesthesia, Trapper) con nivel 1–10 y su efecto calculado (valores de SHD Intel vigentes desde Y8S1.3).
- La calidad de tiradas se mide contra el máximo vigente (el de Prototype si corresponde).
- Al activar o quitar Prototype, los valores se acomodan solos al nuevo rango.

## 0.5.3 — 30/11/2026
- Comparador de armas: una sola lista de stats en la columna del medio (sin separar "base" y "atributos y mods"). Los mods modifican la base y todo se recalcula en vivo.
- Daño headshot = base del arma + todos los bonos de Headshot Damage (núcleo, atributo y mods), como en la pantalla de stats del juego.
- La ficha de cada arma se actualiza en vivo al mover sliders o cambiar mods: en verde si el valor mejora, en rojo si empeora (ej. recarga más lenta).
- Rifles de tirador: el catálogo no trae su headshot base, así que su Headshot Damage (núcleo, atributo y mods) se muestra como stat aparte y la fila de base se oculta.
- Numeración de versiones: cambios dentro de un módulo suben el último número; las versiones 0.6.0 y 0.7.0 se renumeran como 0.5.1 y 0.5.2.

## 0.5.2 — 30/11/2026 (publicada como 0.7.0)
- Comparador de armas: modificaciones (óptica, bajo cañón, cargador y boca). Cada ranura muestra solo los mods compatibles con esa arma, con su efecto; los de especialización llevan su etiqueta (ej. [Technician]).
- Los exóticos traen sus mods propios puestos y fijos (ej. St. Elmo's Engine: Conductor Rail, Insulated Grip, Insulated Magazine, Overcharged Muzzle).
- Los mods que tocan la base se aplican a la base: balas extra al cargador, cadencia a las RPM, velocidad de recarga al tiempo de recarga y alcance al alcance óptimo (la ficha muestra "30 → 50"). El resto suma a los stats de la comparación ("Atributos y mods").
- Efectos sin número (cargador infinito, puntero de Technician) se muestran como nota.
- En recarga, la diferencia se muestra con "−" porque gana el que tarda menos.
- Equipo: la fila de mod dice "Elegí mod" en lugar de "Elegí atributo".
- Las armas guardadas antes de esta versión reciben sus mods por defecto automáticamente.

## 0.5.1 — 30/11/2026 (publicada como 0.6.0)
- Comparador en 3 columnas: Pieza A | Comparación | Pieza B, centrado en la página.
- Columna del medio: cada stat lado a lado (A a la izquierda, B a la derecha), con el valor que gana en verde y la diferencia debajo; calidad de tiradas y talentos al final. Se mantiene a la vista al bajar (pantallas anchas).
- Selector de ítems con buscador: por nombre, modelo, marca o talento, sin importar tildes; resultados agrupados por rareza; flechas, Enter y Esc.
- Los sliders se mantienen (slider, número exacto y % de la tirada); el slider ocupa todo el ancho de la fila para ajustar con más precisión.
- Pantallas medianas: A y B lado a lado y la comparación abajo. Celular: A, comparación y B apilados.
- Todas las secciones quedan centradas en la página.

## 0.5.0 — 30/11/2026
- Se quita el módulo Vendedores semanales: su fuente (rubenalamina.mx) no se actualiza desde el 22/10/2026.
- En su lugar, un enlace en el menú lateral y en Inicio a los vendedores de esta semana en SHD Intel (shd.gg/vendors), que se abre en una pestaña nueva. No se copian sus datos porque sus términos no permiten republicar su base.
- Núcleo: soporte para enlaces externos en el menú (`App.registerLink`, archivo `modules/enlaces.js`).
- Robot: deja de bajar los vendedores; se borra `data/vendors`.
- Limpieza: se quitan los estilos que solo usaba Vendedores y la página borra del navegador su configuración y caché vieja.

## 0.4.1 — 29/11/2026
- Comparador: soporte para piezas con varios núcleos (Memento, NinjaBike, Harrier Pride, Core Strength, Sarru), tercer atributo (Claws Out, Ammo Dump) y segunda ranura de mod (Chill Out).
- Comparador: bonos de gear set corregidos (2/3/4 piezas) y talento del set visible.
- Comparador: las piezas guardadas en el formato anterior se adaptan solas.
- Comparador: el diagnóstico del robot queda plegado en una línea.

## 0.4.0 — 29/11/2026
- Publicada en GitHub Pages.
- Robot de datos (GitHub Actions, cada 3 h): BuildStation, The Gear Spreadsheet y vendedores semanales en `data/`, con diagnóstico de ítems clave.
- La página pide los datos al abrirse y cada 15 minutos (configurable).

## 0.3.x — 29/11/2026
- Comparador de piezas y armas: catálogo, sliders por atributo, talentos, piezas guardadas.
- Catálogo desde BuildStation con respaldo en los CSV de mxswat.

## 0.2.0 — 29/11/2026
- Capa de datos online con caché.
- Módulo Vendedores semanales con filtros y alertas.

## 0.1.0 — 29/11/2026
- Base modular: menú, Inicio, Notas rápidas, plantilla de módulos, exportar/importar datos.
