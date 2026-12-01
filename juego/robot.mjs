/* =========================================================
   Robot de datos — qué baja para The Division 2
   El motor (scripts/actualizar-datos.mjs) es igual para cualquier juego: este archivo solo dice qué
   fuentes leer y dónde guardarlas dentro de data/. Lo corre GitHub Actions cada 3 horas.
   h = herramientas del motor: save(), googleSheetTabs(), validCsv, csvRows, slug, readData()
   Devuelve datos extra para data/meta.json (acá: diagnóstico de ítems y pestañas de la planilla).
   ========================================================= */
const BS = process.env.BS_BASE || 'https://buildstation.app/api/td2/v2/data/mx/';

// Tablas que usa el constructor de mxswat (algunas quedan listas para módulos futuros)
const TABLES = [
  'weapon', 'weaponAttributes', 'weaponTalents', 'weaponMods',
  'mask', 'chest', 'backpack', 'gloves', 'holster', 'kneepads',
  'gearAttributes', 'gearMods', 'gearTalents', 'brandsetBonuses', 'brands',
  'specialization', 'skill', 'skillMods', 'skillStats', 'statsMapping'
];

// The Gear Spreadsheet (canal #build-advice del Discord de The Division 2): la base más al día.
const SHEET_ID = process.env.GEARSHEET_ID || '1nrPBmOrtpkEW1j5fbcRT7L-AXgsGOqMqxXoVtopsiGM';
const SHEET_TABS = [
  'Weapons', 'Weapons: Named + Exotics', 'Weapon Talents', 'Weapon Mods',
  'Gearsets', 'Brandsets', 'Gear: Named + Exotics', 'Gear Talents',
  'Attribute Info', 'Specializations', 'Skill List', 'Skill Info'
];

// Ítems que el robot busca en cada fuente para saber cuál está al día
const WATCH = ["St. Elmo's Engine", 'Memento', 'Iron Will', 'Fafnir', 'Ratel', 'Apex Protocol', 'Heartbreaker', "Hunter's Fury", 'Striker'];

export default async function td2(h) {
  for (const t of TABLES) {
    await h.save('buildstation/' + t + '.csv', [{ url: BS + t, label: 'BuildStation' }], h.validCsv, h.csvRows);
  }

  // The Gear Spreadsheet: cada pestaña como CSV crudo (los módulos la interpretan)
  const sheet = await h.googleSheetTabs(SHEET_ID);
  const tabsInfo = {};
  for (const tab of SHEET_TABS) {
    const rel = 'gearsheet/' + h.slug(tab) + '.csv';
    tabsInfo[tab] = { file: rel, gid: sheet.gids[tab] || null };
    await h.save(rel, sheet.sources(tab, 'Gear Spreadsheet'), h.validCsv, h.csvRows);
  }

  // Diagnóstico: en qué archivos aparece cada ítem clave
  const norm = (t) => t.toLowerCase().replace(/[’`´]/g, "'");
  const checks = {};
  for (const item of WATCH) checks[item] = [];
  for (const rel of Object.keys(h.files)) {
    const text = norm(await h.readData(rel));
    for (const item of WATCH) if (text.includes(norm(item))) checks[item].push(rel);
  }
  console.log('\nDiagnóstico — dónde aparece cada ítem:');
  for (const [item, where] of Object.entries(checks)) {
    const groups = [...new Set(where.map((w) => w.split('/')[0]))];
    console.log('  ' + (where.length ? '✔ ' : '✖ ') + item + (groups.length ? ' → ' + groups.join(', ') : ''));
  }
  return { meta: { checks, gearsheetTabs: tabsInfo } };
}
