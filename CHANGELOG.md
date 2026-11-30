# Historial de cambios

Cada cambio a la herramienta se anota acá: qué cambió, por qué y cómo se probó.

## 0.7.0 — 30/11/2026
- Comparador de armas: modificaciones (óptica, bajo cañón, cargador y boca). Cada ranura muestra solo los mods compatibles con esa arma, con su efecto; los de especialización llevan su etiqueta (ej. [Technician]).
- Los exóticos traen sus mods propios puestos y fijos (ej. St. Elmo's Engine: Conductor Rail, Insulated Grip, Insulated Magazine, Overcharged Muzzle).
- Los mods que tocan la base se aplican a la base: balas extra al cargador, cadencia a las RPM, velocidad de recarga al tiempo de recarga y alcance al alcance óptimo (la ficha muestra "30 → 50"). El resto suma a los stats de la comparación ("Atributos y mods").
- Efectos sin número (cargador infinito, puntero de Technician) se muestran como nota.
- En recarga, la diferencia se muestra con "−" porque gana el que tarda menos.
- Equipo: la fila de mod dice "Elegí mod" en lugar de "Elegí atributo".
- Las armas guardadas antes de esta versión reciben sus mods por defecto automáticamente.

## 0.6.0 — 30/11/2026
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
