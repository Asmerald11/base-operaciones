# Base de Operaciones

Herramienta web modular para The Division 2 (y lo que quieras sumarle): comparador de piezas y armas, notas y accesos directos (como los vendedores semanales en SHD Intel). Corre en el navegador, publicada gratis en GitHub Pages, y un **robot de GitHub** le trae los datos nuevos solo.

## Cómo funciona

```
BuildStation + Gear Spreadsheet ──(cada 3 h)──▶ robot de GitHub ──▶ carpeta data/ del repo
                                                                     │
                       la página lee data/ al abrirse y cada 15 min ◀┘
```

- El **robot** (`.github/workflows/actualizar-datos.yml`) corre cada 3 horas en los servidores de GitHub. Baja las tablas de BuildStation (la base que usa el constructor de mxswat), y las pestañas de **The Gear Spreadsheet** (la planilla del canal #build-advice del Discord), y los guarda en `data/`. Al final hace un diagnóstico: busca ítems clave (St. Elmo's Engine, Memento, Iron Will…) y anota en qué fuente aparece cada uno. Solo guarda si algo cambió. Si una fuente falla, conserva la última copia buena.
- La **página** pide los datos cada vez que se abre y después cada 15 minutos (se cambia abajo a la izquierda). Si hay datos nuevos, avisa y redibuja sin perder tus filtros.
- Si el robot todavía no corrió, la página prueba las fuentes directas y, como último recurso, los CSV viejos de mxswat. Cada módulo dice qué fuente está usando.

## Publicarla (una sola vez, ~10 minutos)

1. **Creá el repo.** En GitHub: botón **New repository** → nombre `base-operaciones` → **Public** (GitHub Pages gratis necesita repo público) → sin README → **Create repository**.
2. **Subí los archivos.** En el repo vacío, tocá **uploading an existing file**. Arrastrá **todo el contenido** de esta carpeta (no la carpeta en sí): `index.html`, `config.js`, `core/`, `modules/`, `juego/`, `scripts/`, `.github/` y este README. Abajo, **Commit changes**.
   - Revisá que exista `.github/workflows/actualizar-datos.yml` en el repo: es el robot.
3. **Activá GitHub Pages.** **Settings** → **Pages** → en *Build and deployment*, Source: **Deploy from a branch** → Branch: **main** y carpeta **/ (root)** → **Save**. En 1 o 2 minutos queda en `https://TU-USUARIO.github.io/base-operaciones/`.
4. **Corré el robot por primera vez.** Pestaña **Actions** → si pregunta, habilitá los workflows → **Actualizar datos** → **Run workflow**. Tarda menos de un minuto.
   - En el registro vas a ver una línea por archivo: `✔` bajó bien, `✖` falló. Si **todas** las de BuildStation fallan, avisame: significa que BuildStation también bloquea al robot.
5. **Abrí la página.** En el Comparador, arriba tiene que decir *"datos de BuildStation traídos por el robot"*.

Desde ahí no hay que hacer nada más: el robot sigue solo cada 3 horas.

### Pasar tus datos de la versión local a la online

Tus notas, alertas y piezas guardadas viven en cada navegador. En la versión local usá **Exportar datos**, y en la online, **Importar datos**. Lo mismo para pasarlos de la PC al celular.

### Bueno saber

- GitHub pausa los robots programados de un repo sin actividad durante 60 días. Los guardados del robot cuentan como actividad, pero si los datos no cambian en dos meses, entrá a **Actions** y reactivalo.
- Para un robot más o menos frecuente, cambiá la línea `cron` del workflow (`'17 */3 * * *'` = cada 3 horas).
- Si usás otro dominio o una rama distinta de `main`, completá `config.js`.

## Estructura

La herramienta está separada en dos partes: el **núcleo**, que sirve para cualquier juego, y el **juego** (todo lo de The Division 2, en `juego/`). Para armarla para otro juego solo cambia `config.js`, `index.html` y la carpeta `juego/` (ver **Otro juego**, más abajo).

```
base-operaciones/
├── index.html                ← página principal: carga el núcleo, después el juego y al final los módulos
├── config.js                 ← nombre, prefijo de guardado (bdo) y, si hace falta, repo y rama
│
├── core/                     ← NÚCLEO: igual para cualquier juego
│   ├── app.js                ← menú, guardado, datos online, avisos de fuentes, actualización automática
│   ├── site.js               ← detecta el repo y arma las direcciones de data/
│   ├── styles.css            ← estilos generales
│   └── vendor/maplibre/      ← librería de mapas (MapLibre GL JS, licencia BSD-3)
├── modules/                  ← MÓDULOS GENÉRICOS: iguales para cualquier juego
│   ├── inicio.js             ← panel principal y estado de las fuentes
│   ├── notas.js              ← notas rápidas con etiquetas
│   ├── rutina.js             ← rutina semanal (los reinicios y tareas los define el juego)
│   └── _plantilla.js         ← base para módulos nuevos
├── scripts/
│   └── actualizar-datos.mjs  ← motor del robot de datos (qué baja lo define juego/robot.mjs)
│
├── juego/                    ← THE DIVISION 2: lo único que cambia de un juego a otro
│   ├── juego.js              ← nombre del juego, reinicios y tareas de la rutina, enlaces del menú
│   ├── robot.mjs             ← qué baja el robot (BuildStation y The Gear Spreadsheet)
│   ├── estilos.css           ← estilos de los módulos del juego
│   ├── core/                 ← lógica compartida del juego
│   │   ├── td2.js            ← catálogo de ítems
│   │   ├── danio.js          ← fórmula de daño
│   │   ├── piezas.js         ← cálculos de piezas y armas: totales, Prototype, base efectiva, tirada a mejorar
│   │   ├── editor.js         ← editor de piezas y armas (lo usan Comparador y Builds)
│   │   ├── inventario.js     ← inventario y lista de farmeo
│   │   ├── especializaciones.js ← árbol de especializaciones
│   │   ├── mis-builds.js     ← builds guardados, reloj SHD y bonos fuera del equipo
│   │   ├── optimizador.js    ← Asesor: motor local de piezas óptimas
│   │   ├── fuentes.js        ← de dónde sale cada pieza (The Gear Spreadsheet)
│   │   ├── mapas-datos.js    ← lugares del juego para Mapas
│   │   ├── mapas-brooklyn.js ← puntos de Brooklyn (CC BY-SA 4.0, ver encabezado)
│   │   └── mapas-gamestrafe.js ← lee en vivo el mapa de D.C. de GameStrafe (no se copian sus datos)
│   └── modules/              ← módulos del juego
│       ├── comparador.js     ← comparador de piezas y armas
│       ├── builds.js         ← builds completos: 6 piezas, 3 armas, bonos de marca y set, Asesor
│       ├── farmeo.js         ← lista de farmeo: lo que buscás, con tiradas mínimas y dónde sale
│       └── mapas.js          ← mapas 3D de D.C., Nueva York y Brooklyn
│
├── plantilla/                ← punto de partida para armar la herramienta para otro juego
├── data/                     ← lo crea el robot: BuildStation, Gear Spreadsheet y meta.json
└── .github/workflows/        ← cada cuánto corre el robot
```

## Comparador

- 3 columnas: Pieza A | Comparación | Pieza B (en celular se apilan).
- Buscador de ítems por nombre, modelo, marca o talento.
- Sliders por atributo con número exacto y % de la tirada.
- Expertise (grado 0–30) y Prototype (rangos ~1,5× y augment con nivel) por pieza y arma.
- Mods de equipo (máscara, chaleco, mochila) con slider, y mods de arma por ranura (solo los compatibles; los exóticos traen los suyos fijos). Los mods de arma que tocan la base (balas, cadencia, recarga, alcance) se aplican a la base.
- Atributos de cadencia, recarga, cargador y alcance también se aplican a la base.
- Daño por bala (cuerpo, crítico, headshot, headshot crítico y promedio), daño por cargador, DPS en ráfaga y sostenido. Cuenta los bonos del arma más "Tu build" (lo que suma el resto de tu equipo), contra armadura o salud y con o sin objetivo fuera de cobertura. Avisa si pasás el tope de crítico (60%).
- Etiqueta en cada talento según cómo suma al daño: amplificado, daño total, daño de arma, crítico, headshot o habilidad.
- "A mejorar": marca la tirada más baja de cada pieza y dice si conviene recalibrarla u optimizarla; en armas, cuánto daño ganás al llevarla al máximo.
- "Tu build" puede salir de un build guardado: en armas, el daño es el mismo que en Builds; en equipo, muestra cómo cambia el daño del build con A o con B en esa ranura.
- "Guardar" manda la pieza al Inventario (compartido con Builds) para cargarla después en A o B.

## Lista de farmeo

- Anotá lo que buscás (pieza o arma) con la tirada mínima que te sirve, talento, prioridad y build.
- Te avisa cuando una pieza de tu Inventario ya cumple, o cuánto le falta a la más cercana.
- Muestra dónde se consigue cada nombrada, exótica, set y arma (The Gear Spreadsheet).
- El Asesor de Builds agrega sugerencias con el botón "Farmear".

## Rutina semanal

- Cuenta regresiva en tu hora a los reinicios: diario, semanal, Cassie Mendoza / Danny Weaver e Incursión.
- Checklist diaria y semanal que se desmarca sola en cada reinicio.
- Podés editar, quitar y agregar tus propias tareas.

## Mapas

- D.C., Lower Manhattan, Coney Island y Brooklyn sobre el mapa real (el juego las recrea a escala 1:1), en gris y con los edificios en relieve. Vista 3D o plana; se puede girar e inclinar.
- Capas: zonas con su nivel, Zonas Oscuras, asentamientos, fortalezas, misiones, puntos de control y lugares. Cada ficha dice en qué edificio real está y si la ubicación es aproximada.
- Lo que no tiene un punto confirmado (puntos de control con nombre inventado, casas seguras) figura en la ficha de su zona o de la ciudad, sin pin.
- Brooklyn completo (cachés SHD, Hunters, comms, Named Elites, recursos, subterráneo…), con "Ya lo encontré" para llevar la cuenta.
- D.C. completo desde GameStrafe (puntos de control, cachés SHD, casas seguras, Hunters, comms, cajas, subterráneo, Zonas Oscuras), leído en vivo de su GitHub.
- Tus marcadores: tocá "+ Marcador" y después el mapa. Nombre, categoría, nota y tilde de encontrado; se pueden arrastrar. Exportar e importar para compartirlos.
- La librería del mapa se carga solo al abrir el módulo.

## Builds

- Lista de builds: crear, duplicar, renombrar y borrar.
- 6 ranuras de equipo y 3 de armas (principal, secundaria, pistola), con el mismo editor del Comparador.
- Cargá cualquier ranura desde el Inventario o guardá lo que armaste.
- Resumen: núcleos por color, atributos sumados, tirada promedio, bonos de marca y set activos y talentos.
- Daño de cada arma con el build completo (piezas + bonos de marca y set activos), según la situación: armadura o salud, fuera de cobertura y talentos condicionales activos.
- Un solo exótico de armadura y un solo exótico de arma, como en el juego.
- Asesor: prueba todas las piezas del catálogo y de tu inventario en cada ranura y te dice cuáles suben más el daño, con un build sugerido. Botones para copiar un análisis o un pedido de combos raros y pegarlo en el chat de Claude.
- Reloj SHD (al máximo, personalizado o sin reloj).
- Especialización como ranura propia, con su árbol completo para activar nodo por nodo; los nodos que suman stats cambian el daño del build.

## En el celular

La herramienta se adapta al celular: el menú se abre con ☰ y se cierra con ✕ o tocando afuera, y los módulos con varias columnas (Comparador y Builds) muestran pestañas arriba para ver una parte por vez. Para un módulo nuevo con columnas, usá `App.mtabs(...)` y ocultá las partes con CSS dentro de `@media (max-width: 760px)`.

## Publicar una versión nueva

1. Cambiá el `?v=` en **todas** las líneas de `index.html` (estilos y scripts) por la versión nueva. Esa es la versión de la herramienta.
2. Anotá los cambios en `CHANGELOG.md`.
3. Al subirlo, las páginas abiertas muestran el aviso "Hay una versión nueva" con el botón Recargar.

## Agregar un módulo

1. Copiá `modules/_plantilla.js` → `juego/modules/mi-modulo.js` si es propio del juego, o `modules/mi-modulo.js` si sirve para cualquier juego.
2. Cambiá `id`, `name`, `icon`, `description`, `order` y el contenido de `render()`.
3. En `index.html`, sumá su `<script src="…"></script>` en la sección de módulos.
4. Para datos online usá `App.data.load(clave, fuentes, opciones)`; para el catálogo del juego, `App.td2.loadCatalog()`. Para actualizarte solo, escuchá `App.on('refresh', ...)` y devolvé en `render()` una función que corte la escucha.

## Fuentes de datos

Si una fuente desaparece (404), cambia de formato o deja de responder en dos aperturas seguidas, arriba aparece un aviso y en Inicio, la tarjeta **Fuentes de datos** muestra cuál y qué dirección falla. Para leer datos nuevos de internet usá siempre `App.data.load(...)` (con `id` y `label` en cada fuente): así entran solos en el aviso.

- **Catálogo** (armas, piezas, talentos, atributos, marcas): API de BuildStation, `buildstation.app/api/td2/v2/data/mx/…`. Respaldo: CSV del repo `mxswat/mx-division-builds` (versión vieja del juego).
- **The Gear Spreadsheet** (en `data/gearsheet/`): el robot la descarga; todavía no la usa ningún módulo.
- **Vendedores semanales**: enlace a [SHD Intel](https://shd.gg/vendors). Sus términos no permiten republicar su base de datos, así que la herramienta no copia esos datos: solo los abre en una pestaña nueva.
- Fórmula de daño: mediciones de la comunidad (The Gear Spreadsheet, r/thedivision); se verificó contra los DPS de la planilla.
- Reloj SHD y árbol de especializaciones: The Gear Spreadsheet.
- Logos de marca: repo `mxswat/mx-division-builds` (licencia CC BY-NC-SA 4.0). Los logos son marcas del juego, propiedad de Ubisoft.
- Rangos de Prototype: The Gear Spreadsheet. Augments: SHD Intel (shd.gg/prototype).
- Mapas: datos de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), teselas de [OpenFreeMap](https://openfreemap.org) (esquema OpenMapTiles), dibujados con MapLibre GL JS. Lugares, niveles y facciones: The Division Wiki (Fandom, CC BY-SA), NamuWiki y guías de la comunidad; las descripciones son propias. No se usan imágenes ni íconos del juego. Brooklyn: "TD2 Brooklyn Map" de Strappazzon (CC BY-SA 4.0); el archivo `juego/core/mapas-brooklyn.js` es una obra derivada (posiciones convertidas a coordenadas reales, textos traducidos) y se comparte con la misma licencia. Costa de referencia: contorno de los distritos de la ciudad de Nueva York (NYC Department of City Planning). D.C. ampliado: el mapa de [GameStrafe](https://github.com/gamestrafe/thedivision2), que no tiene licencia: por eso no se copia al repo y el navegador lo lee directo de su GitHub.

## Agregar un enlace al menú

En `juego/juego.js`, copiá un bloque `App.registerLink({...})` y cambiá `id`, `name`, `icon`, `url`, `description` y `order` (la posición entre los módulos).

## Otro juego

El núcleo (`core/`, `modules/` y `scripts/`) sirve para cualquier juego. Para armar la herramienta para otro:

1. Repo nuevo en GitHub: copiá `core/`, `modules/`, `scripts/` y `.github/`, y todo el contenido de `plantilla/` (index.html, config.js y la carpeta juego/).
2. En `config.js`, el nombre y **un prefijo de guardado propio** (ej: `bdo-d2`): todos tus sitios de GitHub Pages comparten el almacenamiento del navegador y con el mismo prefijo se pisarían los datos.
3. En `juego/juego.js`, los reinicios y tareas de la Rutina y los enlaces del menú. En `juego/robot.mjs`, qué fuentes baja el robot.
4. Los módulos del juego van en `juego/modules/` y su lógica compartida en `juego/core/`.

Para pasar una mejora del núcleo a otro juego, se copian de nuevo `core/`, `modules/` y `scripts/`. `plantilla/LEEME.md` tiene los mismos pasos.
