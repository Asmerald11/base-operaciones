/* =========================================================
   Base de Operaciones — núcleo (igual para cualquier juego)
   Registra módulos, maneja la navegación, el guardado local,
   la exportación/importación de datos y el estado de las fuentes.
   No hace falta tocar este archivo para agregar módulos ni para otro juego:
   lo propio de cada juego va en config.js y en la carpeta juego/.
   ========================================================= */
(function () {
  'use strict';

  const CONFIG = window.BDO_CONFIG || {};
  // Prefijo de todas las claves en localStorage. Cada juego usa el suyo (config.js): los sitios de un mismo
  // usuario de GitHub comparten el almacenamiento del navegador y así no se mezclan sus datos.
  const PREFIX = (CONFIG.prefijo || 'bdo') + ':';
  const APP_NAME = CONFIG.nombre || 'Base de Operaciones';
  const APP_ID = CONFIG.appId || 'base-operaciones';     // marca de las copias exportadas
  // La versión sale del "?v=" con que index.html carga este archivo (única fuente)
  const VERSION = (() => {
    try { return new URL(document.currentScript.src).searchParams.get('v') || 'dev'; } catch (e) { return 'dev'; }
  })();
  const modules = [];
  const links = [];               // enlaces externos del menú (abren en otra pestaña)
  const listeners = {};
  let current = null;             // { mod, cleanup }
  let started = false;

  /* ---------- Guardado local por módulo ---------- */
  function store(ns) {
    const key = (k) => PREFIX + ns + ':' + k;
    return {
      get(k, fallback) {
        try {
          const raw = localStorage.getItem(key(k));
          return raw === null ? fallback : JSON.parse(raw);
        } catch (e) {
          return fallback;
        }
      },
      set(k, value) {
        try {
          localStorage.setItem(key(k), JSON.stringify(value));
          return true;
        } catch (e) {
          App.toast('No se pudo guardar: el almacenamiento está lleno o bloqueado.', 'error');
          return false;
        }
      },
      remove(k) {
        try { localStorage.removeItem(key(k)); } catch (e) { /* nada */ }
      }
    };
  }

  /* ---------- Helper para crear elementos sin innerHTML ---------- */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'value') node.value = v;
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  /* ---------- Avisos ---------- */
  function toast(message, type) {
    const box = document.getElementById('toasts');
    if (!box) return;
    const t = el('div', { class: 'toast ' + (type || 'info') }, message);
    box.append(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  }

  /* ---------- Datos online con caché ----------
     App.data.load('clave', [fuente1, fuente2...], { ttlHours, force, timeout })
     Cada fuente: { label, url, validate(payload)?, updatedAt()? }
     Prueba las fuentes en orden; si todas fallan, devuelve lo último guardado. */
  const cache = store('_cache');

  async function fetchWithTimeout(url, ms) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) { const e = new Error('HTTP ' + res.status); e.status = res.status; throw e; }
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  function toIso(value) {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d) ? null : d.toISOString();
  }

  // Claves ya pedidas a internet en esta apertura de la página: cada vez que abrís la
  // herramienta, el primer pedido de cada dato va a la fuente (la caché queda de respaldo).
  const askedThisSession = new Set();

  const data = {
    async load(key, sources, opts) {
      const o = Object.assign({ ttlHours: 6, force: false, timeout: 8000, format: 'json', freshOnOpen: true }, opts);
      const cached = cache.get(key, null);
      const fresh = cached && Date.now() - cached.fetchedAt < o.ttlHours * 3600e3;
      const firstThisSession = o.freshOnOpen && !askedThisSession.has(key);
      askedThisSession.add(key);
      if (cached && fresh && !o.force && !firstThisSession) return Object.assign({}, cached, { fromCache: true });

      const errors = [];
      for (const src of sources) {
        const sid = src.id || src.label;
        let stage = 'fetch';
        try {
          const res = await fetchWithTimeout(src.url, src.timeout || o.timeout);
          stage = 'format';
          let payload = o.format === 'text' ? await res.text() : await res.json();
          if (src.validate && !src.validate(payload)) throw new Error('formato inesperado');
          if (o.transform) payload = o.transform(payload);   // ej: extraer solo lo que sirve de un archivo grande
          sources_.ok(sid, src.label, src.url, key);
          let updated = toIso(res.headers.get('last-modified'));
          if (src.updatedAt) {
            try { updated = toIso(await src.updatedAt()) || updated; } catch (e) { /* sin fecha */ }
          }
          const changed = !cached || JSON.stringify(cached.data) !== JSON.stringify(payload);
          const entry = { data: payload, source: src.label, url: src.url, fetchedAt: Date.now(), updatedAt: updated };
          cache.set(key, entry);
          lastSync = Date.now();
          App.emit('data:updated', { key, changed });
          return Object.assign({}, entry, { fromCache: false, changed });
        } catch (e) {
          errors.push(src.label + ': ' + (e.name === 'AbortError' ? 'tiempo agotado' : e.message));
          sources_.fail(sid, src.label, src.url, key, sources_.classify(e, stage), e.message);
        }
      }
      if (cached) return Object.assign({}, cached, { fromCache: true, offline: true, errors });
      const err = new Error('No se pudo descargar "' + key + '". ' + errors.join(' · '));
      err.errors = errors;
      throw err;
    },

    /** Lee de GitHub la fecha del último cambio de un archivo de un repo público */
    async githubFileDate(repo, path, branch) {
      const res = await fetchWithTimeout('https://api.github.com/repos/' + repo + '/commits?per_page=1&path=' + encodeURIComponent(path) + (branch ? '&sha=' + encodeURIComponent(branch) : ''), 6000);
      const list = await res.json();
      return list && list[0] && list[0].commit && list[0].commit.committer.date;
    },

    clear(key) { cache.remove(key); },

    /** "hace 3 días", "hace 5 horas"… */
    ago(iso) {
      if (!iso) return 'fecha desconocida';
      const mins = Math.round((Date.now() - new Date(iso)) / 60000);
      if (mins < 60) return 'hace ' + Math.max(mins, 1) + ' min';
      const hrs = Math.round(mins / 60);
      if (hrs < 48) return 'hace ' + hrs + ' h';
      return 'hace ' + Math.round(hrs / 24) + ' días';
    },
    daysSince(iso) { return iso ? (Date.now() - new Date(iso)) / 86400000 : Infinity; }
  };

  /* ---------- Estado de las fuentes externas ----------
     Cada lectura (catálogo, planilla, mapas, logos…) se anota acá. Si una fuente desaparece (404), cambia de
     formato o deja de responder en dos aperturas seguidas, se muestra un aviso para buscar otra fuente. */
  const srcStore = store('_fuentes');
  const failedThisSession = new Set();
  const okThisSession = new Set();
  const KIND_ES = { removed: 'ya no existe en esa dirección (¿borraron o movieron el repo?)', format: 'cambió de formato y no se pudo leer', down: 'el servidor da error', timeout: 'no responde (tiempo agotado)', network: 'no responde', limit: 'límite de uso alcanzado (se reintenta solo)' };
  const sources_ = {
    KIND_ES,
    classify(e, stage) {
      if (stage === 'format') return 'format';
      if (e && (e.status === 404 || e.status === 410 || e.status === 451)) return 'removed';
      if (e && (e.status === 403 || e.status === 429)) return 'limit';
      if (e && e.status >= 500) return 'down';
      if (e && e.name === 'AbortError') return 'timeout';
      return 'network';
    },
    list() { return srcStore.get('list', {}); },
    _save(list) { srcStore.set('list', list); sources_.drawBar(); App.emit('sources', list); },
    ok(id, label, url, usedBy) {
      const list = sources_.list();
      const s = list[id] || (list[id] = { label, urls: {} });
      s.label = label; s.lastOk = Date.now();
      s.urls[url] = Object.assign(s.urls[url] || {}, { lastOk: Date.now(), kind: null, detail: null, streak: 0, usedBy: usedBy || (s.urls[url] || {}).usedBy });
      okThisSession.add(id + ' ' + url);
      sources_._save(list);
    },
    fail(id, label, url, usedBy, kind, detail) {
      const list = sources_.list();
      const s = list[id] || (list[id] = { label, urls: {} });
      s.label = label;
      const u = s.urls[url] || (s.urls[url] = { streak: 0 });
      const k = id + ' ' + url;
      if (!failedThisSession.has(k)) { u.streak = (u.streak || 0) + 1; failedThisSession.add(k); }
      Object.assign(u, { lastFail: Date.now(), kind, detail, usedBy: usedBy || u.usedBy });
      sources_._save(list);
    },
    /** Problemas que merecen aviso: [{ id, label, url, kind, usedBy }] */
    problems() {
      const out = [];
      for (const [id, s] of Object.entries(sources_.list())) {
        for (const [url, u] of Object.entries(s.urls || {})) {
          if (!u.kind || (u.lastOk && u.lastOk > u.lastFail)) continue;
          const serious = u.kind === 'removed' || u.kind === 'format';
          const flaky = (u.kind === 'down' || u.kind === 'timeout' || u.kind === 'network') && u.streak >= 2 && navigator.onLine !== false;
          if (serious || flaky) out.push({ id, label: s.label, url, kind: u.kind, usedBy: u.usedBy });
        }
      }
      return out;
    },
    /** Imágenes (logos): si en esta apertura no cargó ninguna y fallaron varias, cuenta como fuente caída */
    _img: {},
    image(id, label, base, ok) {
      const st = sources_._img[id] || (sources_._img[id] = { ok: 0, fail: 0, reported: false });
      if (ok) { st.ok++; if (!okThisSession.has(id + ' ' + base)) sources_.ok(id, label, base, 'logos'); return; }
      st.fail++;
      if (!st.ok && st.fail >= 4 && !st.reported && navigator.onLine !== false) { st.reported = true; sources_.fail(id, label, base, 'logos', 'network', 'no cargó ningún logo'); }
    },
    drawBar() {
      const main = document.querySelector('.main');
      if (!main) return;
      let bar = document.getElementById('source-bar');
      const probs = sources_.problems();
      const sig = probs.map((p) => p.id + p.url + p.kind).sort().join('|');
      let dismissed = '';
      try { dismissed = sessionStorage.getItem(PREFIX + 'fuentes-cerrado') || ''; } catch (e) { /* sin sessionStorage */ }
      if (!probs.length || sig === dismissed) { if (bar) bar.remove(); return; }
      const byId = {};
      for (const p of probs) (byId[p.id] = byId[p.id] || []).push(p);
      const lines = Object.values(byId).map((ps) => el('li', null, el('strong', null, ps[0].label), ': ', KIND_ES[ps[0].kind] + (ps.length > 1 ? ' (' + ps.length + ' archivos)' : '') + '.'));
      const content = [
        el('div', { class: 'source-bar-text' },
          el('strong', null, '⚠ Una fuente de datos dejó de funcionar'),
          el('ul', null, lines),
          el('span', { class: 'small' }, 'Mientras tanto se usa lo último guardado, si hay. Conviene buscar otra fuente.')),
        el('button', { class: 'btn btn-sm', onclick: () => { App.go('inicio'); setTimeout(() => { const c = document.getElementById('fuentes-estado'); if (c) c.scrollIntoView({ behavior: 'smooth' }); }, 150); } }, 'Ver fuentes'),
        el('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Cerrar aviso', onclick: () => { try { sessionStorage.setItem(PREFIX + 'fuentes-cerrado', sig); } catch (e) { /* nada */ } bar.remove(); } }, '✕')];
      if (!bar) { bar = el('div', { class: 'source-bar', id: 'source-bar', role: 'alert' }); main.prepend(bar); }
      bar.replaceChildren(...content);
    }
  };

  /* ---------- CSV → lista de objetos (respeta comillas) ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
        } else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    const head = (rows.shift() || []).map((h) => h.trim());
    return rows
      .filter((r) => r.some((v) => v.trim()))
      .map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }

  /* ---------- Exportar / importar ---------- */
  function exportAll() {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      // los datos descargados (caché) no se exportan: se vuelven a bajar solos
      if (k && k.startsWith(PREFIX) && !k.startsWith(PREFIX + '_cache:')) data[k] = localStorage.getItem(k);
    }
    const payload = { app: APP_ID, version: App.version, exported: new Date().toISOString(), data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: APP_ID + '-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Copia descargada.', 'ok');
  }

  function importAll(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(reader.result);
        if (!payload || payload.app !== APP_ID || typeof payload.data !== 'object') {
          throw new Error('formato');
        }
        if (!confirm('Esto reemplaza los datos actuales por los de la copia. ¿Seguir?')) return;
        for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
        for (const [k, v] of Object.entries(payload.data)) if (k.startsWith(PREFIX)) localStorage.setItem(k, v);
        toast('Datos importados.', 'ok');
        route();
      } catch (e) {
        toast('El archivo no es una copia válida de ' + APP_NAME + '.', 'error');
      }
    };
    reader.readAsText(file);
  }

  /* ---------- Navegación ---------- */
  function sorted() {
    return modules.slice().sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name));
  }

  function renderNav() {
    const nav = document.getElementById('nav');
    if (!nav) return;
    const q = (document.getElementById('nav-search').value || '').trim().toLowerCase();
    const matches = (x) => !q || (x.name + ' ' + (x.description || '')).toLowerCase().includes(q);
    nav.replaceChildren();
    // módulos y enlaces externos, juntos y ordenados por "order"
    const entries = [...sorted().map((m) => ({ type: 'module', item: m })), ...links.map((l) => ({ type: 'link', item: l }))]
      .sort((a, b) => (a.item.order ?? 100) - (b.item.order ?? 100) || a.item.name.localeCompare(b.item.name));
    for (const { type, item } of entries) {
      if (!matches(item)) continue;
      if (type === 'module') {
        nav.append(el('a', {
          href: '#/' + item.id,
          class: 'nav-item' + (current && current.mod.id === item.id ? ' active' : ''),
          title: item.description || item.name
        }, el('span', { class: 'nav-icon' }, item.icon || '•'), el('span', null, item.name)));
      } else {
        nav.append(el('a', {
          href: item.url, target: '_blank', rel: 'noopener noreferrer',
          class: 'nav-item nav-external',
          title: (item.description ? item.description + ' — ' : '') + 'Se abre en una pestaña nueva'
        }, el('span', { class: 'nav-icon' }, item.icon || '↗'), el('span', null, item.name), el('span', { class: 'nav-ext', 'aria-hidden': 'true' }, '↗')));
      }
    }
  }

  function route() {
    const id = decodeURIComponent(location.hash.replace(/^#\/?/, '')) || (sorted()[0] && sorted()[0].id);
    const mod = modules.find((m) => m.id === id) || sorted()[0];
    if (!mod) return;

    if (current && typeof current.cleanup === 'function') {
      try { current.cleanup(); } catch (e) { console.error(e); }
    }

    const view = document.getElementById('view');
    view.replaceChildren();
    document.getElementById('view-title').textContent = mod.name;
    document.title = mod.name + ' · ' + APP_NAME;
    current = { mod, cleanup: null };

    try {
      current.cleanup = mod.render(view, { store: store(mod.id), app: App }) || null;
    } catch (e) {
      console.error(e);
      view.replaceChildren(el('div', { class: 'card error-card' },
        el('h2', null, 'Este módulo falló al cargar'),
        el('p', null, String(e && e.message ? e.message : e))));
    }

    renderNav();
    document.body.classList.remove('nav-open');
  }

  /* ---------- Actualización automática ----------
     Cada N minutos (si la pestaña está visible) emite 'refresh'.
     Los módulos que bajan datos escuchan: App.on('refresh', () => recargar(true)). */
  const settings = store('_settings');
  const REFRESH_OPTIONS = [0, 5, 15, 30, 60];
  let refreshMinutes = settings.get('refreshMinutes', 15);
  let lastSync = null;
  let lastRefresh = Date.now();

  function triggerRefresh(reason) {
    lastRefresh = Date.now();
    App.emit('refresh', { reason });
    drawSyncStatus();
    checkNewVersion();
  }

  /* ---------- Pestañas de celular ----------
     En pantallas angostas, los módulos con varias columnas muestran una a la vez.
     items: [[clave, etiqueta, subtítulo?]]; en escritorio el CSS las oculta. */
  function mtabs(items, active, onSelect) {
    return el('div', { class: 'm-tabs', role: 'tablist' }, items.map(([k, label, sub]) => el('button', {
      class: 'm-tab' + (k === active ? ' active' : ''), role: 'tab', 'aria-selected': k === active ? 'true' : 'false',
      onclick: () => onSelect(k)
    }, el('span', null, label), sub ? el('small', null, sub) : null)));
  }

  /** Si bajaste más allá de "target", sube hasta dejarlo justo debajo de la barra y de las pestañas pegadas */
  function scrollUnder(target, sticky) {
    const bar = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h'), 10) || 0;
    const y = target.getBoundingClientRect().top + window.scrollY - bar - (sticky ? sticky.offsetHeight : 0) - 8;
    if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) });
  }

  /* ---------- Aviso de versión nueva ----------
     Lee index.html sin caché y compara su "?v=" con la versión cargada. Si se publicó otra, ofrece recargar. */
  let newVersionShown = false;
  async function checkNewVersion() {
    if (newVersionShown || VERSION === 'dev' || location.protocol === 'file:') return;
    try {
      const res = await fetch('index.html?_=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const m = (await res.text()).match(/core\/app\.js\?v=([^"'&\s]+)/);
      if (!m || m[1] === VERSION) return;
      newVersionShown = true;
      const bar = el('div', { class: 'update-bar', role: 'status' },
        el('span', null, 'Hay una versión nueva de la herramienta (v' + m[1] + '; tenés la v' + VERSION + ').'),
        el('button', { class: 'btn btn-sm', onclick: () => location.reload() }, 'Recargar'),
        el('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Cerrar aviso', onclick: () => bar.remove() }, '✕'));
      const main = document.querySelector('.main');
      if (main) main.prepend(bar);
    } catch (e) { /* sin conexión: se prueba en la próxima vuelta */ }
  }

  function drawSyncStatus() {
    const box = document.getElementById('sync-status');
    if (!box) return;
    const parts = [];
    parts.push(lastSync ? 'Última descarga ' + new Date(lastSync).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : 'Sin descargas todavía');
    if (refreshMinutes) {
      const left = Math.max(0, Math.ceil((lastRefresh + refreshMinutes * 60000 - Date.now()) / 60000));
      parts.push('próxima en ' + left + ' min');
    }
    box.textContent = parts.join(' · ');
  }

  function setupAutoRefresh() {
    const sel = document.getElementById('refresh-select');
    if (sel) {
      sel.replaceChildren(...REFRESH_OPTIONS.map((m) => el('option', { value: m }, m ? 'cada ' + m + ' min' : 'desactivada')));
      sel.value = String(refreshMinutes);
      sel.addEventListener('change', () => {
        refreshMinutes = Number(sel.value);
        settings.set('refreshMinutes', refreshMinutes);
        lastRefresh = Date.now();
        drawSyncStatus();
      });
    }
    const now = document.getElementById('refresh-now');
    if (now) now.addEventListener('click', () => triggerRefresh('manual'));

    setInterval(() => {
      if (refreshMinutes && !document.hidden && Date.now() - lastRefresh >= refreshMinutes * 60000) triggerRefresh('auto');
      drawSyncStatus();
    }, 30000);
    // al volver a la pestaña, si ya tocaba actualizar, actualiza enseguida
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && refreshMinutes && Date.now() - lastRefresh >= refreshMinutes * 60000) triggerRefresh('visible');
    });
    // sin conexión → con conexión: actualiza
    window.addEventListener('online', () => triggerRefresh('online'));
    drawSyncStatus();
  }

  /* ---------- API pública ---------- */
  const App = {
    version: VERSION,

    /** Registra un módulo: { id, name, icon, description, order, render(container, ctx) } */
    register(mod) {
      if (!mod || !mod.id || !mod.name || typeof mod.render !== 'function') {
        console.error('Módulo inválido: necesita id, name y render()', mod);
        return;
      }
      if (modules.some((m) => m.id === mod.id)) {
        console.error('Ya existe un módulo con id "' + mod.id + '"');
        return;
      }
      modules.push(mod);
      if (started) renderNav();
    },

    modules: () => sorted(),

    /** Agrega un enlace externo al menú: { id, name, url, icon, description, order } */
    registerLink(link) {
      if (!link || !link.id || !link.name || !/^https?:\/\//.test(link.url || '')) {
        console.error('Enlace inválido: necesita id, name y una url http(s)', link);
        return;
      }
      if (links.some((l) => l.id === link.id)) return;
      links.push(link);
      if (started) renderNav();
    },
    links: () => links.slice().sort((a, b) => (a.order ?? 100) - (b.order ?? 100)),
    store,
    prefix: PREFIX,
    nombre: APP_NAME,
    data,
    sources: sources_,
    csv: parseCSV,
    el,
    mtabs,
    scrollUnder,
    isNarrow: () => window.matchMedia('(max-width: 760px)').matches,
    /** Reemplaza el contenido de un nodo ignorando null/false (para hijos condicionales) */
    fill: (node, ...children) => node.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)),
    toast,
    go: (id) => { location.hash = '#/' + id; },

    /** Eventos entre módulos: App.on('evento', fn) / App.emit('evento', datos) */
    on(evt, fn) {
      (listeners[evt] = listeners[evt] || []).push(fn);
      return () => { listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn); };
    },
    emit(evt, data) {
      for (const fn of listeners[evt] || []) {
        try { fn(data); } catch (e) { console.error(e); }
      }
    },

    /** Genera un id corto único */
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    refreshNow: () => triggerRefresh('manual')
  };

  window.App = App;

  /* ---------- Arranque ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    started = true;
    const brand = document.querySelector('.brand-name');
    if (brand) brand.textContent = APP_NAME;
    document.getElementById('app-version').textContent = 'v' + App.version + ' · ' + modules.length + ' módulos' + (App.juego && App.juego.nombre ? ' · ' + App.juego.nombre : '');
    document.getElementById('nav-search').addEventListener('input', renderNav);
    document.getElementById('btn-export').addEventListener('click', exportAll);
    document.getElementById('file-import').addEventListener('change', (e) => {
      if (e.target.files[0]) importAll(e.target.files[0]);
      e.target.value = '';
    });
    // Menú en celular: se abre con ☰ y se cierra con ✕, tocando afuera o con Escape
    const closeNav = () => document.body.classList.remove('nav-open');
    document.getElementById('menu-toggle').addEventListener('click', (e) => { e.stopPropagation(); document.body.classList.toggle('nav-open'); });
    document.getElementById('menu-close').addEventListener('click', closeNav);
    document.addEventListener('click', (e) => {
      if (document.body.classList.contains('nav-open') && !e.target.closest('#sidebar')) closeNav();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNav(); });
    // altura de la barra de arriba, para que las pestañas de celular queden pegadas debajo
    const topbar = document.querySelector('.topbar');
    const setTopbarH = () => { if (topbar) document.documentElement.style.setProperty('--topbar-h', topbar.offsetHeight + 'px'); };
    setTopbarH();
    window.addEventListener('resize', setTopbarH);
    window.addEventListener('hashchange', route);
    App.on('data:updated', drawSyncStatus);
    setupAutoRefresh();
    route();
    sources_.drawBar();   // avisos de fuentes que ya fallaban en aperturas anteriores
    setTimeout(checkNewVersion, 3000);
  });
})();
