/**
 * Plant Tracker - Google Apps Script backend.
 * Runs as the plant tracker Gmail account and stores everything in its Drive.
 *
 * LOGIN: set LOGIN_USER below. Add the password in Apps Script under
 * Project settings > Script properties, as LOGIN_PASSWORD. Never put it in this repo.
 */
const LOGIN_USER = 'CHANGE_ME_USER';
const LOGIN_PASSWORD = PropertiesService.getScriptProperties().getProperty('LOGIN_PASSWORD') || 'CHANGE_ME';

const ROOT_NAME = 'Plant Growth Project';
const SESSION_DAYS = 30;
const MAX_FAILED_LOGINS = 10; // per 15 minutes

const TABS = {
  Plants: ['id', 'name', 'type', 'date_got', 'pot', 'spot', 'metrics', 'status', 'folder_id', 'folder_link', 'created'],
  Growth: ['id', 'date', 'plant_id', 'metric', 'value'],
  Care: ['id', 'date', 'plant_id', 'action', 'notes'],
  Photos: ['id', 'date', 'plant_id', 'file_id', 'file_link'],
  'AI Log': ['id', 'date', 'plant_id', 'status', 'observations', 'prediction', 'advice']
};

/** Run this once from the editor. It creates the folder, the Sheet and your first two plants. */
function setup() {
  if (LOGIN_PASSWORD.indexOf('CHANGE_ME') === 0) throw new Error('Set LOGIN_USER and LOGIN_PASSWORD first.');
  const ss = getBook_();
  if (!readTab_('Plants').length) {
    addPlant_({ name: 'Desert Rose', type: 'Adenium obesum', metrics: ['Height (cm)', 'Leaves', 'Caudex width (cm)', 'Buds/flowers'] });
    addPlant_({ name: 'Cactus', type: 'Mammillaria (unconfirmed)', metrics: ['Height (cm)', 'Body width (cm)', 'Offsets', 'Buds/flowers'] });
  }
  Logger.log('Ready. Your Sheet: ' + ss.getUrl());
}

function doGet() {
  return json_({ ok: true, message: 'Plant Tracker backend is running.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.action === 'login') return json_(login_(req));
    if (!validToken_(req.token)) return json_({ ok: false, code: 'AUTH', error: 'Please log in again.' });

    const reads = { load: loadAll_, images: images_, aiCheck: aiCheck_, aiReport: aiReport_ };
    const writes = { addPlant: addPlant_, updatePlant: updatePlant_, log: log_, remove: remove_ };
    if (reads[req.action]) return json_({ ok: true, data: reads[req.action](req) });
    if (writes[req.action]) {
      const lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try {
        return json_({ ok: true, data: writes[req.action](req) });
      } finally {
        SpreadsheetApp.flush();
        lock.releaseLock();
      }
    }
    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

/* ---------- Login ---------- */

function login_(req) {
  if (LOGIN_PASSWORD.indexOf('CHANGE_ME') === 0) return { ok: false, error: 'Login is not set up in Code.gs yet.' };
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILED_LOGINS) return { ok: false, error: 'Too many wrong attempts. Try again in 15 minutes.' };
  const userOk = String(req.user || '').trim().toLowerCase() === LOGIN_USER.toLowerCase();
  if (!userOk || String(req.password || '') !== LOGIN_PASSWORD) {
    cache.put('fails', String(fails + 1), 900);
    return { ok: false, error: 'Wrong user name or password.' };
  }
  cache.remove('fails');
  const expires = String(Date.now() + SESSION_DAYS * 86400000);
  return { ok: true, token: expires + '.' + sign_(expires) };
}

function validToken_(token) {
  const parts = String(token || '').split('.');
  return parts.length === 2 && Number(parts[0]) > Date.now() && sign_(parts[0]) === parts[1];
}

// The password is part of the signature, so changing it logs every device out.
function sign_(text) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('SECRET', secret);
  }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(text, secret + LOGIN_PASSWORD));
}

/* ---------- Actions ---------- */

function load_() {
  return {
    plants: readTab_('Plants').map(publicPlant_),
    growth: readTab_('Growth'),
    care: readTab_('Care'),
    photos: readTab_('Photos'),
    sheetUrl: getBook_().getUrl()
  };
}

function addPlant_(req) {
  const name = clean_(req.name, 60);
  if (!name) throw new Error('Give the plant a name.');
  const used = readTab_('Plants').map(function (p) { return Number(String(p.id).slice(1)) || 0; });
  const id = 'P' + String(Math.max.apply(null, [0].concat(used)) + 1).padStart(3, '0');
  const folder = getImagesFolder_().createFolder(id + ' ' + name);
  const plant = {
    id: id, name: name, type: clean_(req.type, 80), date_got: req.date_got ? date_(req.date_got) : '',
    pot: clean_(req.pot, 60), spot: clean_(req.spot, 60), metrics: metrics_(req.metrics),
    status: 'active', folder_id: folder.getId(), folder_link: folder.getUrl(), created: new Date().toISOString()
  };
  append_('Plants', plant);
  return publicPlant_(plant);
}

function updatePlant_(req) {
  const plant = findPlant_(req.id);
  const oldName = plant.name;
  ['name', 'type', 'pot', 'spot'].forEach(function (k) {
    if (req[k] !== undefined) plant[k] = clean_(req[k], 80);
  });
  if (!plant.name) throw new Error('Give the plant a name.');
  if (req.date_got !== undefined) plant.date_got = req.date_got ? date_(req.date_got) : '';
  if (req.metrics !== undefined) plant.metrics = metrics_(req.metrics);
  if (req.status !== undefined) plant.status = req.status === 'archived' ? 'archived' : 'active';
  writeRow_(tab_('Plants'), plant._row, 'Plants', plant);
  if (plant.name !== oldName) DriveApp.getFolderById(plant.folder_id).setName(plant.id + ' ' + plant.name);
  return publicPlant_(plant);
}

/** Saves one visit: any mix of photo, measurements and care. */
function log_(req) {
  const plant = findPlant_(req.plant_id);
  const date = date_(req.date);
  const out = { growth: [], care: [], photos: [] };
  const values = req.values || {};
  // Check everything before saving anything, so a bad number can't leave half an entry.
  const readings = Object.keys(values).map(function (metric) {
    const value = Number(values[metric]);
    if (!isFinite(value) || value < 0) throw new Error(metric + ' must be a number.');
    return { id: newId_(), date: date, plant_id: plant.id, metric: clean_(metric, 40), value: value };
  });
  const notes = clean_(req.notes, 500);
  const actions = (req.care || []).map(function (a) { return clean_(a, 30); }).filter(String);
  if (!actions.length && notes) actions.push('Note');
  if (!readings.length && !actions.length && !req.photo) throw new Error('Nothing to save yet.');

  if (req.photo) {
    const same = readTab_('Photos').filter(function (p) { return p.plant_id === plant.id && p.date === date; }).length;
    const fileName = plant.id + '_' + date + (same ? '_' + (same + 1) : '') + '.jpg';
    const blob = Utilities.newBlob(Utilities.base64Decode(req.photo), 'image/jpeg', fileName);
    const file = DriveApp.getFolderById(plant.folder_id).createFile(blob);
    const row = { id: newId_(), date: date, plant_id: plant.id, file_id: file.getId(), file_link: file.getUrl() };
    append_('Photos', row);
    out.photos.push(row);
  }
  readings.forEach(function (row) { append_('Growth', row); out.growth.push(row); });
  actions.forEach(function (action, i) {
    const row = { id: newId_(), date: date, plant_id: plant.id, action: action, notes: i === 0 ? notes : '' };
    append_('Care', row);
    out.care.push(row);
  });
  return out;
}

/** Deletes one entry. A photo's file goes to Drive's bin, where it can be restored for 30 days. */
function remove_(req) {
  const tabName = { growth: 'Growth', care: 'Care', photos: 'Photos' }[req.kind];
  if (!tabName) throw new Error('Unknown entry.');
  const row = readTab_(tabName).filter(function (r) { return r.id === req.id; })[0];
  if (!row) return { id: req.id };
  if (tabName === 'Photos') {
    try { DriveApp.getFileById(row.file_id).setTrashed(true); } catch (err) { /* already gone from Drive */ }
  }
  tab_(tabName).deleteRow(row._row);
  return { id: req.id };
}

/** Photos stay private in Drive, so the app asks for them through this script. */
function images_(req) {
  const known = {};
  readTab_('Photos').forEach(function (p) { known[p.file_id] = true; });
  const out = {};
  (req.ids || []).slice(0, 8).forEach(function (id) {
    if (!known[id]) return;
    try {
      const file = DriveApp.getFileById(id);
      const blob = (req.full ? null : file.getThumbnail()) || file.getBlob();
      out[id] = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    } catch (err) {
      out[id] = '';
    }
  });
  return out;
}

/* ---------- Storage ---------- */

function getRoot_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ROOT_ID');
  if (id) return DriveApp.getFolderById(id);
  const folder = DriveApp.createFolder(ROOT_NAME);
  props.setProperty('ROOT_ID', folder.getId());
  return folder;
}

function getImagesFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('IMAGES_ID');
  if (id) return DriveApp.getFolderById(id);
  const folder = getRoot_().createFolder('Images');
  props.setProperty('IMAGES_ID', folder.getId());
  return folder;
}

let book_ = null;
function getBook_() {
  if (book_) return book_;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) return (book_ = SpreadsheetApp.openById(id));
  const ss = SpreadsheetApp.create('Plant Data');
  Object.keys(TABS).forEach(function (name, i) {
    const sheet = i === 0 ? ss.getSheets()[0].setName(name) : ss.insertSheet(name);
    sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  });
  DriveApp.getFileById(ss.getId()).moveTo(getRoot_());
  props.setProperty('SHEET_ID', ss.getId());
  return (book_ = ss);
}

function tab_(name) {
  return getBook_().getSheetByName(name);
}

function readTab_(name) {
  const sheet = tab_(name);
  const last = sheet.getLastRow();
  if (last < 2) return [];
  const cols = TABS[name];
  return sheet.getRange(2, 1, last - 1, cols.length).getValues().map(function (r, i) {
    const row = { _row: i + 2 };
    cols.forEach(function (c, j) {
      row[c] = r[j] instanceof Date ? Utilities.formatDate(r[j], Session.getScriptTimeZone(), 'yyyy-MM-dd') : r[j];
    });
    return row;
  }).filter(function (r) { return r.id !== ''; });
}

function append_(name, row) {
  writeRow_(tab_(name), tab_(name).getLastRow() + 1, name, row);
}

// Text cells are stored as plain text, so Sheets can't turn a note into a formula or a date.
function writeRow_(sheet, index, name, row) {
  const values = TABS[name].map(function (c) { return row[c] === undefined ? '' : row[c]; });
  const formats = values.map(function (v) { return typeof v === 'number' ? '0.##' : '@'; });
  if (index > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 200);
  sheet.getRange(index, 1, 1, values.length).setNumberFormats([formats]).setValues([values]);
}

function findPlant_(id) {
  const plant = readTab_('Plants').filter(function (p) { return p.id === id; })[0];
  if (!plant) throw new Error('Plant not found.');
  return plant;
}

function publicPlant_(p) {
  return {
    id: p.id, name: String(p.name), type: String(p.type), date_got: p.date_got, pot: String(p.pot), spot: String(p.spot),
    metrics: String(p.metrics).split('|').filter(String), status: p.status, folder_link: p.folder_link
  };
}

/* ---------- Helpers ---------- */

function metrics_(list) {
  const out = (list || []).map(function (m) { return clean_(m, 40).replace(/\|/g, '/'); }).filter(String);
  return (out.length ? out : ['Height (cm)']).filter(function (m, i, a) { return a.indexOf(m) === i; }).join('|');
}

function clean_(value, max) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, max);
}

function date_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) throw new Error('Pick a valid date.');
  return String(value);
}

function newId_() {
  return Utilities.getUuid().slice(0, 12);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
