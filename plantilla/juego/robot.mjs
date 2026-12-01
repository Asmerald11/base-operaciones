/* =========================================================
   Robot de datos — qué baja para este juego (lo corre GitHub Actions cada 3 horas)
   h.save(archivo, [{ url, label }, …], validar, contarFilas) guarda en data/archivo solo si cambió.
   h.googleSheetTabs(id) ayuda con planillas públicas de Google. Ver juego/robot.mjs de The Division 2.
   ========================================================= */
export default async function robot(h) {
  // Ejemplo:
  // await h.save('mi-fuente/items.json', [{ url: 'https://…/items.json', label: 'Mi fuente' }], (t) => t.trim().startsWith('{'), () => 1);
  return { meta: {} };
}
