/* =========================================================
   Robot de datos de Base de Operaciones
   Lo corre GitHub Actions cada 3 horas (.github/workflows/actualizar-datos.yml).
   Baja las tablas de BuildStation y los vendedores semanales y los guarda en data/.
   Solo reescribe un archivo si su contenido cambió; si una fuente falla,
   conserva la última copia buena.
   Uso local: node scripts/actualizar-datos.mjs
   ========================================================= */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const BS = process.env.BS_BASE || 'https://buildstation.app/api/td2/v2/data/mx/';
const VENDOR_BASES = (process.env.VENDOR_BASES || 'http://rubenalamina.mx/division/,https://mxswat.github.io/mx-division-builds/vendors/').split(',');

// Tablas que usa el constructor de mxswat (algunas quedan listas para módulos futuros)
const TABLES = [
  'weapon', 'weaponAttributes', 'weaponTalents', 'weaponMods',
  'mask', 'chest', 'backpack', 'gloves', 'holster', 'kneepads',
  'gearAttributes', 'gearMods', 'gearTalents', 'brandsetBonuses', 'brands',
  'specialization', 'skill', 'skillMods', 'skillStats', 'statsMapping'
];
const VENDORS = ['weapons', 'gear', 'mods'];

// The Gear Spreadsheet (canal #build-advice del Discord de The Division 2): la base más al día.
const SHEET_ID = process.env.GEARSHEET_ID || '1nrPBmOrtpkEW1j5fbcRT7L-AXgsGOqMqxXoVtopsiGM';
const SHEET_BASE = process.env.GEARSHEET_BASE || 'https://docs.google.com/spreadsheets/d/';
const SHEET_TABS = [
  'Weapons', 'Weapons: Named + Exotics', 'Weapon Talents', 'Weapon Mods',
  'Gearsets', 'Brandsets', 'Gear: Named + Exotics', 'Gear Talents',
  'Attribute Info', 'Specializations', 'Skill List', 'Skill Info'
];

// Ítems que el robot busca en cada fuente para saber cuál está al día
const WATCH = ["St. Elmo's Engine", 'Memento', 'Iron Will', 'Fafnir', 'Ratel', 'Apex Protocol', 'Heartbreaker', "Hunter's Fury", 'Striker'];

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const decode = (t) => t.replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\\x26/g, '&').replace(/\\u0026/g, '&');

/** Lee los nombres y gid de las pestañas de la planilla pública (para exportar cada una como CSV) */
async function sheetTabs() {
  const found = {};
  try {
    const { text } = await get(SHEET_BASE + SHEET_ID + '/htmlview');
    const unescape = (t) => t
      .replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\(.)/g, '$1');
    for (const m of text.matchAll(/name:\s*"((?:[^"\\]|\\.)+)"[^}]*?gid:\s*"(\d+)"/g)) found[decode(unescape(m[1]))] = m[2];
    for (const m of text.matchAll(/sheet-button-(\d+)"[^>]*>\s*(?:<a[^>]*>)?\s*([^<]+?)\s*</g)) found[decode(m[2])] ??= m[1];
  } catch (e) {
    console.log('· no se pudo leer la lista de pestañas de la planilla (' + e.message + '); se piden por nombre');
  }
  return found;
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
function validVendorJson(t) {
  try {
    const d = JSON.parse(t);
    return Array.isArray(d) && d.length > 0;
  } catch {
    return false;
  }
}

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
  for (const t of TABLES) {
    await save('buildstation/' + t + '.csv', [{ url: BS + t, label: 'BuildStation' }], validCsv, csvRows);
  }
  for (const v of VENDORS) {
    await save('vendors/' + v + '.json',
      VENDOR_BASES.map((b) => ({ url: b + v + '.json', label: b.includes('rubenalamina') ? 'rubenalamina.mx' : 'mxswat' })),
      validVendorJson, (t) => JSON.parse(t).length);
  }

  // The Gear Spreadsheet: cada pestaña como CSV crudo (los módulos la interpretan)
  const gids = await sheetTabs();
  const tabsInfo = {};
  for (const tab of SHEET_TABS) {
    const gid = gids[tab];
    const byGid = gid ? [{ url: SHEET_BASE + SHEET_ID + '/export?format=csv&gid=' + gid, label: 'Gear Spreadsheet' }] : [];
    const byName = [{ url: SHEET_BASE + SHEET_ID + '/gviz/tq?tqx=out:csv&headers=0&sheet=' + encodeURIComponent(tab), label: 'Gear Spreadsheet (gviz)' }];
    const rel = 'gearsheet/' + slug(tab) + '.csv';
    tabsInfo[tab] = { file: rel, gid: gid || null };
    await save(rel, [...byGid, ...byName], validCsv, csvRows);
  }

  // Diagnóstico: en qué archivos aparece cada ítem clave
  const norm = (t) => t.toLowerCase().replace(/[’`´]/g, "'");
  const checks = {};
  for (const item of WATCH) checks[item] = [];
  for (const rel of Object.keys(files)) {
    const text = norm(await readOr(join(DATA, rel), ''));
    for (const item of WATCH) if (text.includes(norm(item))) checks[item].push(rel);
  }
  console.log('\nDiagnóstico — dónde aparece cada ítem:');
  for (const [item, where] of Object.entries(checks)) {
    const groups = [...new Set(where.map((w) => w.split('/')[0]))];
    console.log('  ' + (where.length ? '✔ ' : '✖ ') + item + (groups.length ? ' → ' + groups.join(', ') : ''));
  }
  if (JSON.stringify(checks) !== JSON.stringify(prev.checks || {})) statusChanged = true;
  if (JSON.stringify(tabsInfo) !== JSON.stringify(prev.gearsheetTabs || {})) statusChanged = true;

  if (dataChanged || statusChanged || !prev.lastRun) {
    const meta = { lastRun: now, lastDataChange: dataChanged ? now : (prev.lastDataChange || null), checks, gearsheetTabs: tabsInfo, files };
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
