/* =========================================================
   Robot de datos de Base de Operaciones — motor (igual para cualquier juego)
   Lo corre GitHub Actions cada 3 horas (.github/workflows/actualizar-datos.yml).
   Qué baja lo define el juego en juego/robot.mjs; este motor lo guarda en data/,
   solo reescribe un archivo si su contenido cambió y, si una fuente falla,
   conserva la última copia buena. Deja el estado de cada archivo en data/meta.json.
   Uso local: node scripts/actualizar-datos.mjs
   ========================================================= */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const SHEET_BASE = process.env.GEARSHEET_BASE || 'https://docs.google.com/spreadsheets/d/';

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const decode = (t) => t.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\\x26/g, '&').replace(/\\u0026/g, '&');

/** Pestañas de una planilla pública de Google: { gids: nombre → gid, sources(pestaña, etiqueta) → fuentes para save() } */
async function googleSheetTabs(sheetId) {
  const found = {};
  try {
    const { text } = await get(SHEET_BASE + sheetId + '/htmlview');
    const unescape = (t) => t
      .replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\(.)/g, '$1');
    for (const m of text.matchAll(/name:\s*"((?:[^"\\]|\\.)+)"[^}]*?gid:\s*"(\d+)"/g)) found[decode(unescape(m[1]))] = m[2];
    for (const m of text.matchAll(/sheet-button-(\d+)"[^>]*>\s*(?:<a[^>]*>)?\s*([^<]+?)\s*</g)) found[decode(m[2])] ??= m[1];
  } catch (e) {
    console.log('· no se pudo leer la lista de pestañas de la planilla (' + e.message + '); se piden por nombre');
  }
  const sources = (tab, label) => [
    ...(found[tab] ? [{ url: SHEET_BASE + sheetId + '/export?format=csv&gid=' + found[tab], label }] : []),
    { url: SHEET_BASE + sheetId + '/gviz/tq?tqx=out:csv&headers=0&sheet=' + encodeURIComponent(tab), label: label + ' (gviz)' }
  ];
  return { gids: found, sources };
}

async function get(url, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Base de Operaciones data bot)', Accept: '*/*' }
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const lm = res.headers.get('last-modified');
    const d = lm ? new Date(lm) : null;
    return { text: await res.text(), lastModified: d && !isNaN(d) ? d.toISOString() : null };
  } finally {
    clearTimeout(timer);
  }
}

const validCsv = (t) => !/^\s*</.test(t) && t.split(/\r?\n/).filter((l) => l.includes(',')).length >= 3;

async function readOr(path, fallback) {
  try { return await readFile(path, 'utf8'); } catch { return fallback; }
}

async function main() {
  const now = new Date().toISOString();
  const metaPath = join(DATA, 'meta.json');
  const prev = JSON.parse(await readOr(metaPath, '{"files":{}}'));
  const files = {};
  let dataChanged = false;
  let statusChanged = false;

  async function save(rel, tryList, validate, rowsOf) {
    const target = join(DATA, rel);
    const old = await readOr(target, null);
    const before = prev.files?.[rel] || {};
    const errors = [];
    for (const { url, label } of tryList) {
      try {
        const { text, lastModified } = await get(url);
        if (!validate(text)) throw new Error('formato inesperado');
        const changed = text !== old;
        if (changed) {
          await mkdir(dirname(target), { recursive: true });
          await writeFile(target, text);
          dataChanged = true;
        }
        // sourceUpdatedAt: cuándo cambió el archivo en la fuente (si la fuente lo informa)
        files[rel] = { ok: true, source: label, rows: rowsOf(text), changedAt: changed ? now : (before.changedAt || now), sourceUpdatedAt: lastModified || before.sourceUpdatedAt || null };
        if (!before.ok || before.source !== label) statusChanged = true;
        console.log((changed ? '✔ actualizado ' : '· sin cambios ') + rel + ' (' + label + ')');
        return;
      } catch (e) {
        errors.push(label + ': ' + (e.name === 'AbortError' ? 'tiempo agotado' : e.message));
      }
    }
    // todas las fuentes fallaron: se conserva la copia anterior
    files[rel] = Object.assign({}, before, { ok: false, error: errors.join(' · '), failedAt: now });
    if (before.ok !== false) statusChanged = true;
    console.log('✖ falló ' + rel + ' — ' + errors.join(' · ') + (old ? ' (se conserva la copia anterior)' : ''));
  }

  const csvRows = (t) => Math.max(0, t.split(/\r?\n/).filter((l) => l.trim()).length - 1);

  // Lo que baja cada juego: juego/robot.mjs
  const juego = (await import(pathToFileURL(join(ROOT, 'juego', 'robot.mjs')).href)).default;
  const tools = { save, get, googleSheetTabs, validCsv, csvRows, slug, decode, files, readData: (rel) => readOr(join(DATA, rel), '') };
  const extra = ((await juego(tools)) || {}).meta || {};
  for (const [k, v] of Object.entries(extra)) if (JSON.stringify(v) !== JSON.stringify(prev[k] || {})) statusChanged = true;

  if (dataChanged || statusChanged || !prev.lastRun) {
    const meta = Object.assign({ lastRun: now, lastDataChange: dataChanged ? now : (prev.lastDataChange || null) }, extra, { files });
    await mkdir(DATA, { recursive: true });
    await writeFile(metaPath, JSON.stringify(meta, null, 2) + '\n');
  }
  const ok = Object.values(files).filter((f) => f.ok).length;
  console.log(`\nListo: ${ok}/${Object.keys(files).length} fuentes respondieron · ${dataChanged ? 'hubo datos nuevos' : 'sin datos nuevos'}`);
  // Si no respondió nada, que la corrida figure como fallida en GitHub
  if (ok === 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
