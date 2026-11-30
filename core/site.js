/* =========================================================
   Base de Operaciones — dónde está publicada la herramienta
   Detecta el repo de GitHub y arma las direcciones de los datos
   que deja el robot en la carpeta data/.
   ========================================================= */
(function () {
  'use strict';

  const cfg = window.BDO_CONFIG || {};
  const branch = cfg.branch || 'main';
  let repo = cfg.repo || '';

  // usuario.github.io/repo/  →  usuario/repo
  const host = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  if (!repo && host) {
    const seg = location.pathname.split('/').filter(Boolean)[0] || '';
    repo = host[1] + '/' + (seg && !/\.html?$/i.test(seg) ? seg : host[1] + '.github.io');
  }

  const raw = repo ? 'https://raw.githubusercontent.com/' + repo + '/' + branch + '/' : '';
  const isHttp = /^https?:$/.test(location.protocol);

  /**
   * Fuentes para un archivo de data/ (ej: 'buildstation/chest.csv').
   * 1) raw.githubusercontent.com del repo: ve los cambios del robot apenas los sube.
   * 2) la copia publicada junto a la página (GitHub Pages o servidor local).
   */
  function robotSources(path, validate, extra) {
    const out = [];
    if (raw) out.push(Object.assign({ label: 'Robot (repo)', url: raw + 'data/' + path, validate }, extra));
    if (isHttp) out.push(Object.assign({ label: 'Robot (sitio)', url: new URL('data/' + path, location.href).href, validate }, extra));
    return out;
  }

  /** Estado que deja el robot: fechas de cada archivo, errores, última corrida con cambios */
  async function robotMeta(force) {
    const src = robotSources('meta.json', (d) => d && typeof d === 'object' && d.files);
    if (!src.length) return null;
    try {
      return (await App.data.load('robot-meta', src, { ttlHours: 0.2, force })).data;
    } catch (e) {
      return null;
    }
  }

  /** Fecha del último cambio de un archivo según el robot */
  async function robotChangedAt(path) {
    const meta = await robotMeta(false);
    const f = meta && meta.files && meta.files[path];
    // preferimos la fecha de la fuente: si el robot recién empieza, changedAt sería 'hoy' aunque el dato sea viejo
    return f && (f.sourceUpdatedAt || f.changedAt) || null;
  }

  const isRobot = (label) => /^Robot/.test(label || '');

  App.site = { repo, branch, raw, isHttp, online: !!(raw || isHttp), robotSources, robotMeta, robotChangedAt, isRobot };
})();
