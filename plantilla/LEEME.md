# Plantilla para otro juego

Punto de partida para armar la herramienta para otro juego con el mismo núcleo.

1. Creá un repo nuevo en GitHub y copiá a su raíz, desde este repo:
   - `core/`, `modules/`, `scripts/` y `.github/` (núcleo, módulos genéricos y robot: iguales para todos los juegos)
   - todo lo que hay dentro de `plantilla/` (index.html, config.js y la carpeta juego/)
2. En `config.js` poné el nombre del juego y **un prefijo propio** (ej: `bdo-d2`).
3. En `juego/juego.js` configurá los reinicios, las tareas de la rutina y los enlaces del menú.
4. En `juego/robot.mjs` decí qué fuentes tiene que bajar el robot (o dejalo vacío).
5. Los módulos propios del juego van en `juego/modules/` y su lógica compartida en `juego/core/`;
   sumá cada `<script>` en `index.html`.
6. Activá GitHub Pages (Settings → Pages → rama main, carpeta raíz).

Para traer mejoras del núcleo más adelante, se copian de nuevo `core/`, `modules/` y `scripts/`.
