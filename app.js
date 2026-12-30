'use strict';
const API = window.PLANT_API_URL || '';
const app = document.getElementById('app');
const CARE = ['Watered', 'Fertilised', 'Repotted', 'Pruned', 'Moved'];
const PRESETS = {
  'Leafy plant': ['Height (cm)', 'Leaves'],
  'Flowering plant': ['Height (cm)', 'Leaves', 'Buds/flowers'],
  'Cactus': ['Height (cm)', 'Body width (cm)', 'Offsets', 'Buds/flowers'],
  'Succulent or caudex plant': ['Height (cm)', 'Leaves', 'Caudex width (cm)', 'Buds/flowers'],
  'Herb or vegetable': ['Height (cm)', 'Leaves', 'Buds/flowers', 'Fruits']
};
const ALL_METRICS = ['Height (cm)', 'Leaves', 'Buds/flowers', 'Body width (cm)', 'Caudex width (cm)', 'Offsets', 'Fruits', 'Branches'];

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage off */ } }
};
let token = store.get('plantToken');
let me = store.get('plantPerson') || '';
let db = null;
const images = new Map();

/* Builds an element. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return n;
}
const svg = (tag, props, ...kids) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
/* Icons from Tabler Icons (MIT licence). */
const ICONS = {
  'camera': 'M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2 M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0',
  'droplet': 'M7.502 19.423c2.602 2.105 6.395 2.105 8.996 0c2.602 -2.105 3.262 -5.708 1.566 -8.546l-4.89 -7.26c-.42 -.625 -1.287 -.803 -1.936 -.397a1.376 1.376 0 0 0 -.41 .397l-4.893 7.26c-1.695 2.838 -1.035 6.441 1.567 8.546',
  'seeding': 'M12 10a6 6 0 0 0 -6 -6h-3v2a6 6 0 0 0 6 6h3 M12 14a6 6 0 0 1 6 -6h3v1a6 6 0 0 1 -6 6h-3 M12 20l0 -10',
  'plant-2': 'M2 9a10 10 0 1 0 20 0 M12 19a10 10 0 0 1 10 -10 M2 9a10 10 0 0 1 10 10 M12 4a9.7 9.7 0 0 1 2.99 7.5 M9.01 11.5a9.7 9.7 0 0 1 2.99 -7.5',
  'scissors': 'M3 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M3 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M8.6 8.6l10.4 10.4 M8.6 15.4l10.4 -10.4',
  'arrows-move': 'M18 9l3 3l-3 3 M15 12h6 M6 9l-3 3l3 3 M3 12h6 M9 18l3 3l3 -3 M12 15v6 M15 6l-3 -3l-3 3 M12 3v6',
  'ruler-2': 'M17 3l4 4l-14 14l-4 -4l14 -14 M16 7l-1.5 -1.5 M13 10l-1.5 -1.5 M10 13l-1.5 -1.5 M7 16l-1.5 -1.5',
  'leaf': 'M5 21c.5 -4.5 2.5 -8 7 -10 M9 18c6.218 0 10.5 -3.288 11 -12v-2h-4.014c-9 0 -11.986 4 -12 9c0 1 0 3 2 5h3l.014 0',
  'chart-line': 'M4 19l16 0 M4 15l4 -6l4 2l4 -5l4 4',
  'report': 'M8 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h5.697 M18 14v4h4 M18 11v-4a2 2 0 0 0 -2 -2h-2 M8 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2 M14 18a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M8 11h4 M8 15h3',
  'history': 'M12 7v5l3 3 M13 20.94a9 9 0 1 0 -4.087 -.49 M4 21h5v-5',
  'photo': 'M15 8h.01 M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12 M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5 M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3',
  'table': 'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14 M3 10h18 M10 3v18',
  'refresh': 'M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4 M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4',
  'pencil': 'M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4 M13.5 6.5l4 4',
  'plus': 'M12 5l0 14 M5 12l14 0',
  'download': 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2 M7 11l5 5l5 -5 M12 4l0 12'
};
const ic = name => svg('svg', { class: 'ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
const CARE_ICONS = { Watered: 'droplet', Fertilised: 'seeding', Repotted: 'plant-2', Pruned: 'scissors', Moved: 'arrows-move' };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nice = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
const show = (...kids) => { app.replaceChildren(...kids.flat().filter(Boolean)); drawTabs(); scrollTo(0, 0); };
/* Plants / Photos / Data buttons at the bottom of the screen, once logged in. */
function drawTabs() {
  document.getElementById('tabs')?.remove();
  document.body.classList.toggle('tabs', !!(db && me));
  if (!db || !me) return;
  const page = location.hash.slice(1).split('/')[0], here = page === 'photos' || page === 'data' ? page : '';
  document.body.append(el('nav', { id: 'tabs', 'aria-label': 'Main' }, [['', 'plant-2', 'Plants'], ['photos', 'photo', 'Photos'], ['data', 'table', 'Data']].map(([to, icon, name]) =>
    el('button', { type: 'button', 'aria-current': to === here ? 'page' : undefined, onclick: () => go(to) }, ic(icon), name))));
}
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.className = 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3500);
}

/* Two or more people can share the login. A plant's owner is kept with its measurements in the Sheet, as "Owner: name". */
const OWNER = 'Owner: ';
function readOwner(p) {
  p.owner = (p.metrics.find(m => m.startsWith(OWNER)) || '').slice(OWNER.length);
  p.metrics = p.metrics.filter(m => !m.startsWith(OWNER));
}
const tidyName = v => v.replace(/[|\s]+/g, ' ').trim().slice(0, 30).trim();
const people = () => [...new Set([me, ...db.plants.map(p => p.owner)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
/* "anchu" and "Anchu" are the same person. */
const knownName = v => { const n = tidyName(v); return db.plants.map(p => p.owner).find(x => x && x.toLowerCase() === n.toLowerCase()) || n; };

async function api(action, body = {}) {
  let res;
  try {
    // text/plain avoids a CORS preflight, which Apps Script can't answer.
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, action, token }) });
    res = await r.json();
  } catch {
    throw new Error("Couldn't reach Google. Check your internet, then try again.");
  }
  if (res.code === 'AUTH') { logout('Please log in again.'); throw new Error(res.error); }
  if (!res.ok) throw new Error(res.error);
  if (action === 'load') res.data.plants.forEach(readOwner); else if (action === 'addPlant' || action === 'updatePlant') readOwner(res.data);
  return res;
}

/* Disables the button while work is running, so a double tap can't save twice. */
async function busy(btn, text, work) {
  const old = [...btn.childNodes];
  btn.disabled = true; btn.textContent = text;
  try { return await work(); }
  catch (e) { toast(e.message); }
  finally { btn.disabled = false; btn.replaceChildren(...old); }
}

/* ---------- Install ---------- */
let installEvent = null;
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
addEventListener('appinstalled', () => { installEvent = null; document.querySelectorAll('.install').forEach(b => b.remove()); toast('Installed. Open Plants from your home screen.'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* the app still works in the browser */ });

function installButton() {
  if (installed()) return null;
  return el('button', { type: 'button', class: 'install', async onclick() {
    if (installEvent) { const e = installEvent; installEvent = null; e.prompt(); return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const steps = ios ? ['Open this page in Safari.', 'Tap the Share button.', 'Tap "Add to Home Screen", then "Add".']
      : ['Open this page in Chrome.', 'Tap the ⋮ menu at the top right.', 'Tap "Install app" or "Add to Home screen".'];
    const d = el('dialog', { onclose: () => d.remove() }, el('h2', { style: 'margin:0 0 8px' }, 'Install Plant Tracker'),
      el('ol', { style: 'padding-left:22px' }, steps.map(t => el('li', {}, t))),
      el('p', { class: 'soft small' }, 'Already installed? Open Plants from your home screen.'),
      el('p', { style: 'margin-top:14px' }, el('button', { onclick: () => d.close() }, 'Close')));
    document.body.append(d); d.showModal();
  } }, ic('download'), 'Install app');
}

/* ---------- Login ---------- */
function loginScreen(message = '') {
  const err = el('p', { class: 'err', role: 'alert' }, API ? message : 'Not connected yet: add your Apps Script URL to config.js.');
  const user = el('input', { id: 'user', type: 'email', autocomplete: 'username', required: true });
  const pass = el('input', { id: 'pass', type: 'password', autocomplete: 'current-password', required: true });
  const btn = el('button', { class: 'main', disabled: !API }, 'Log in');
  show(el('main', { class: 'login' }, el('form', {
    async onsubmit(e) {
      e.preventDefault(); err.textContent = ''; btn.disabled = true; btn.textContent = 'Logging in…';
      try {
        token = (await api('login', { user: user.value, password: pass.value })).token;
        store.set('plantToken', token);
        await start();
      } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = 'Log in'; }
    }
  }, el('img', { src: 'icon.svg', alt: '' }), el('h1', {}, 'Plant Tracker'), el('p', { class: 'soft' }, 'Daily photos and growth for every plant.'),
    el('label', { for: 'user' }, 'User name'), user, el('label', { for: 'pass' }, 'Password'), pass, btn, err, installButton())));
}
function logout(message) {
  token = null; db = null; images.clear(); store.set('plantToken', null);
  document.querySelectorAll('dialog').forEach(d => d.remove());
  loginScreen(message);
}
async function start() {
  if (!API || !token) return loginScreen();
  show(el('p', { class: 'soft', style: 'padding:40px 0' }, 'Loading your plants…'));
  try { db = (await api('load')).data; route(); }
  catch (e) {
    if (!token) return;
    show(el('div', { style: 'padding:40px 0' }, el('p', {}, e.message), el('button', { onclick: start }, 'Try again')));
  }
}

/* ---------- Who is using this phone ---------- */
function whoScreen() {
  const owners = [...new Set(db.plants.map(p => p.owner).filter(Boolean))].sort((a, b) => a.localeCompare(b)), free = db.plants.filter(p => !p.owner);
  const name = el('input', { id: 'me', maxlength: 30, required: true, autocomplete: 'given-name', value: me });
  const mine = free.map(p => ({ p, box: el('input', { type: 'checkbox', value: p.id }) }));
  const err = el('p', { class: 'err', role: 'alert' }), ok = el('button', { class: 'main' }, 'Continue');
  show(el('main', { class: 'login' }, el('form', { async onsubmit(e) {
    e.preventDefault(); err.textContent = '';
    const n = knownName(name.value);
    if (!n) { err.textContent = 'Type your name.'; return; }
    ok.disabled = true; ok.textContent = 'Saving…';
    try {
      for (const { p, box } of mine) if (box.checked && !p.owner) Object.assign(p, (await api('updatePlant', { id: p.id, metrics: [...p.metrics, OWNER + n] })).data);
      me = n; store.set('plantPerson', me); route();
    } catch (x) { err.textContent = x.message; ok.disabled = false; ok.textContent = 'Continue'; }
  } }, el('img', { src: 'icon.svg', alt: '' }), el('h1', {}, "Who's using this phone?"), el('p', { class: 'soft' }, 'New plants you add here get this name. Everyone still sees all the plants.'),
    el('label', { for: 'me' }, 'Your name'), name,
    owners.length > 0 && el('div', { class: 'chips', style: 'margin-top:10px' }, owners.map(o => el('button', { type: 'button', onclick: () => { name.value = o; } }, o))),
    mine.length > 0 && el('div', {}, el('p', { style: 'font-weight:600;margin:16px 0 6px' }, 'Which of these are yours?'), el('div', { class: 'chips' }, mine.map(({ p, box }) => el('label', {}, box, p.name)))),
    ok, err)));
}

/* ---------- Photos ---------- */
let queue = [], timer;
function photoBox(fileId, alt, full = false) {
  const box = el('span', { class: 'pic' }, fileId ? 'Loading…' : [ic('plant-2'), 'No photo yet']);
  if (!fileId) return box;
  const put = src => box.replaceChildren(src ? el('img', { src, alt }) : 'Photo unavailable');
  const key = (full ? 'f:' : 't:') + fileId;
  if (images.has(key)) put(images.get(key));
  else if (full) api('images', { ids: [fileId], full }).then(r => { images.set(key, r.data[fileId]); put(r.data[fileId]); }).catch(() => put(''));
  else { queue.push({ fileId, key, put }); clearTimeout(timer); timer = setTimeout(flush, 30); }
  return box;
}
async function flush() {
  const jobs = queue; queue = [];
  const ids = [...new Set(jobs.map(j => j.fileId))];
  for (let i = 0; i < ids.length; i += 8) {
    const part = ids.slice(i, i + 8);
    let data = {};
    try { data = (await api('images', { ids: part })).data; } catch { /* shown as unavailable */ }
    for (const j of jobs.filter(j => part.includes(j.fileId))) {
      if (data[j.fileId]) images.set(j.key, data[j.fileId]);
      j.put(data[j.fileId]);
    }
  }
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error("This photo type can't be read. Try a JPG or PNG."); });
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = el('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(url); }
}
function photoPicker() {
  let data = null, pending = null;
  const preview = el('img', { class: 'preview', alt: 'Photo to be saved', hidden: true });
  const input = el('input', {
    type: 'file', accept: 'image/*', id: 'photo',
    onchange() {
      data = null; preview.hidden = true;
      const f = input.files[0];
      pending = f ? shrink(f).then(d => { data = d; preview.src = d; preview.hidden = false; }).catch(e => { input.value = ''; toast(e.message); }) : null;
    }
  });
  return { node: el('div', {}, el('label', { for: 'photo' }, ic('camera'), 'Photo'), input, preview), async get() { await pending; return data ? data.split(',')[1] : null; } };
}

/* ---------- AI ---------- */
const aiOf = id => (db.ai || []).filter(a => a.plant_id === id).reverse().sort((a, b) => byDate(b, a));
const aiClass = s => s === 'Healthy' ? 'done' : 'due';
function aiCard(a) {
  const part = (name, text) => text && el('p', {}, el('b', {}, name + ': '), String(text));
  return el('div', { class: 'card ai' }, el('p', {}, el('span', { class: aiClass(a.status) }, a.status), el('span', { class: 'soft small' }, ' ' + nice(a.date))),
    part('Seen', a.observations), part('Likely next', a.prediction), part('Do this', a.advice));
}
function aiSection(id, title, button, action, empty, canRun) {
  const list = aiOf(id);
  const btn = el('button', { onclick: () => busy(btn, 'AI is looking… up to a minute', async () => {
    const row = (await api(action, { plant_id: id })).data;
    (db.ai = db.ai || []).push(row); toast('AI result saved'); if (!btn.isConnected) return; route();
    document.getElementById('ai')?.scrollIntoView();
  }) }, button);
  return el('section', { id: 'ai' }, el('h2', {}, ic(id === 'ALL' ? 'report' : 'leaf'), title), list.length ? aiCard(list[0]) : el('p', { class: 'soft' }, empty),
    canRun && el('p', { style: 'margin:12px 0' }, btn),
    list.length > 1 && el('details', {}, el('summary', {}, `Earlier results (${list.length - 1})`), list.slice(1, 13).map(aiCard)),
    el('p', { class: 'soft small' }, 'AI can be wrong. Check the plant yourself before acting.'));
}

/* ---------- Home ---------- */
/* A dead plant has a "Died" entry in its care log. It is also archived, so AI checks and reports skip it. */
const deathOf = id => db.care.find(c => c.plant_id === id && c.action === 'Died');
const isActive = p => p.status !== 'archived' && !deathOf(p.id);
const plantName = id => id === 'ALL' ? 'All plants' : db.plants.find(p => p.id === id)?.name || id;
const photosOf = id => db.photos.filter(p => p.plant_id === id).sort(byDate);
const whoChange = () => { whoScreen(); document.getElementById('tabs')?.remove(); document.body.classList.remove('tabs'); };
function homeScreen() {
  const names = [...new Set(db.plants.map(p => p.owner))].sort((a, b) => !a - !b || a.localeCompare(b));
  if (!names.includes(view.owner)) view.owner = null;
  const seen = db.plants.filter(p => view.owner === null || p.owner === view.owner);
  const active = seen.filter(isActive), dead = seen.filter(p => deathOf(p.id)), old = seen.filter(p => !isActive(p) && !deathOf(p.id));
  const whose = (value, text) => el('button', { 'aria-pressed': String(view.owner === value), onclick: () => { view.owner = value; route(); } }, text);
  const left = active.filter(p => !photosOf(p.id).some(x => x.date === today())).length;
  const card = p => {
    const ph = photosOf(p.id), last = ph[ph.length - 1], done = last && ph.some(x => x.date === today()), died = deathOf(p.id);
    return el('button', { class: died ? 'plant dead' : 'plant', onclick: () => go('plant/' + p.id) }, photoBox(last && last.file_id, p.name),
      el('span', { class: 'body', style: 'display:block' }, el('b', {}, p.name), el('span', { class: 'small soft', style: 'display:block' }, p.type || p.id),
        p.owner && view.owner === null && el('span', { class: 'small tag' }, p.owner),
        died && el('span', { class: 'small soft' }, 'Died ' + nice(died.date)),
        isActive(p) && el('span', { class: 'small ' + (done ? 'done' : 'due') }, done ? 'Photo taken today' : 'Photo due today'),
        !died && aiOf(p.id)[0] && el('span', { class: 'small ' + aiClass(aiOf(p.id)[0].status), style: 'display:block' }, 'AI: ' + aiOf(p.id)[0].status)));
  };
  show(el('header', { class: 'bar' }, el('div', {}, el('h1', {}, 'Our plants'), el('p', { class: 'soft' }, !db.plants.length ? 'Add your first plant to begin.' : !active.length ? 'No growing plants here' : left ? `${left} of ${active.length} still need today's photo` : "Today's photos are all done")),
      el('button', { class: 'plain', onclick: () => logout('') }, 'Log out')),
    names.length > 1 && el('div', { class: 'chips pick', role: 'group', 'aria-label': 'Whose plants', style: 'margin-bottom:14px' }, whose(null, 'All'), names.map(n => whose(n, n || 'No owner'))),
    el('div', { class: 'plants' }, active.map(card), dead.map(card)),
    el('p', { style: 'margin:18px 0' }, el('button', { class: 'main', onclick: () => go('add') }, ic('plus'), 'Add plant'), ' ', installButton()),
    aiSection('ALL', 'Monthly report', 'Write report now', 'aiReport', 'Compares your plants once they have AI checks.', (db.ai || []).some(a => a.plant_id !== 'ALL')),
    old.length ? el('details', {}, el('summary', {}, `Archived (${old.length})`), el('div', { class: 'plants', style: 'margin-top:12px' }, old.map(card))) : '',
    el('p', { class: 'soft small', style: 'margin-top:16px' }, `This phone is used by ${me}. `, el('button', { class: 'plain', onclick: whoChange }, 'Change')));
}

/* ---------- All photos ---------- */
const view = { owner: null, plant: '', tab: 'Growth' };
function plantFilter() {
  const s = el('select', { id: 'which', onchange: () => { view.plant = s.value; route(); } }, el('option', { value: '' }, 'All plants'),
    [...new Set(db.plants.map(p => p.owner).filter(Boolean))].map(o => el('option', { value: OWNER + o, selected: OWNER + o === view.plant }, `All of ${o}'s plants`)),
    db.plants.map(p => el('option', { value: p.id, selected: p.id === view.plant }, p.name + (deathOf(p.id) ? ' (dead)' : ''))));
  return el('div', {}, el('label', { for: 'which' }, 'Show'), s);
}
/* The filter is empty (everything), one plant's id, or "Owner: name". */
const inView = id => !view.plant || id === view.plant || (view.plant.startsWith(OWNER) && OWNER + db.plants.find(p => p.id === id)?.owner === view.plant);
/* A photo grid, newest first, 24 at a time. Tapping one opens it full size. */
function photoGrid(list, named) {
  const thumbs = el('div', { class: 'photos' }), more = el('button', { onclick: () => grow() }, 'Show older photos');
  let shown = 0;
  const grow = () => {
    list.slice().reverse().slice(shown, shown + 24).forEach(x => thumbs.append(el('button', { onclick: () => viewer(list, list.indexOf(x)) },
      photoBox(x.file_id, `${plantName(x.plant_id)} on ${nice(x.date)}`), el('span', { class: 'd' }, named && el('b', {}, plantName(x.plant_id)), nice(x.date)))));
    shown += 24; more.hidden = shown >= list.length;
  };
  grow();
  return [thumbs, el('p', {}, more)];
}
function photosScreen() {
  const list = db.photos.filter(p => inView(p.plant_id)).sort(byDate);
  show(el('header', { class: 'bar' }, el('div', {}, el('h1', {}, 'Photos'), el('p', { class: 'soft' }, list.length === 1 ? '1 photo' : list.length + ' photos')), db.plants.length > 0 && el('button', { onclick: () => entryDialog('photos') }, ic('plus'), 'Add photo')),
    plantFilter(), el('div', { style: 'height:16px' }),
    list.length ? photoGrid(list, !db.plants.some(p => p.id === view.plant)) : el('p', { class: 'soft' }, 'No photos yet. Tap Add photo to start.'));
}

/* ---------- Add, edit or delete one entry ---------- */
const KIND = { growth: 'measurement', care: 'care entry', photos: 'photo' };
/* Pass row to edit it. Saving an edit writes the new entry first, then removes the old one, so nothing is lost if it fails halfway. */
function entryDialog(kind, row) {
  const lbl = (id, text, node) => el('div', {}, el('label', { for: id }, text), node);
  const pick = (id, list, now) => el('select', { id }, list.map(([v, t]) => el('option', { value: v, selected: v === now }, t)));
  const died = kind === 'care' && row?.action === 'Died';
  const plant = pick('e-plant', db.plants.filter(p => !died || p.id === row.plant_id).map(p => [p.id, p.name + (deathOf(p.id) ? ' (dead)' : '')]), row?.plant_id || (db.plants.find(p => p.id === view.plant) || db.plants.find(p => isActive(p) && inView(p.id)) || db.plants.find(isActive))?.id);
  const date = el('input', { type: 'date', id: 'e-date', value: row?.date || today(), max: today(), required: true });
  const parts = [];
  let metric, value, action, notes, photo;
  if (kind === 'growth') {
    metric = el('select', { id: 'e-metric' });
    const fill = () => {
      const p = db.plants.find(x => x.id === plant.value), all = [...new Set([row?.metric, ...p.metrics].filter(Boolean))], now = metric.value || row?.metric;
      metric.replaceChildren(...all.map(m => el('option', { value: m, selected: m === now }, m)));
    };
    plant.addEventListener('change', fill); fill();
    value = el('input', { type: 'number', id: 'e-value', min: 0, step: 'any', inputmode: 'decimal', required: true, value: row?.value });
    parts.push(lbl('e-metric', 'What was measured', metric), lbl('e-value', 'Value', value));
  } else if (kind === 'care') {
    const list = died ? ['Died'] : [...new Set([...CARE, 'Note', row?.action].filter(Boolean))];
    action = pick('e-action', list.map(a => [a, a]), row?.action);
    notes = el('input', { id: 'e-notes', maxlength: 500, value: row?.notes });
    parts.push(lbl('e-action', 'What you did', action), lbl('e-notes', 'Notes', notes));
  } else if (!row) { photo = photoPicker(); parts.push(photo.node); }
  const err = el('p', { class: 'err', role: 'alert' }), ok = el('button', { class: 'main' }, 'Save');
  const del = row && !died && el('button', { type: 'button', onclick: async () => {
    if (!confirm(`Delete this ${KIND[kind]}?`)) return;
    del.disabled = ok.disabled = true; err.textContent = '';
    try { await api('remove', { kind, id: row.id }); drop(); route(); toast('Deleted'); }
    catch (x) { err.textContent = x.message; del.disabled = ok.disabled = false; }
  } }, 'Delete');
  const drop = () => { db[kind] = db[kind].filter(x => x.id !== row.id); };
  const d = el('dialog', { onclose: () => d.remove() }, el('h2', { style: 'margin:0' }, (row ? 'Edit ' : 'Add ') + KIND[kind]),
    el('form', { async onsubmit(e) {
      e.preventDefault(); err.textContent = '';
      const body = { plant_id: plant.value, date: date.value };
      if (kind === 'growth') body.values = { [metric.value]: Number(value.value) };
      if (kind === 'care') {
        body.care = [action.value]; body.notes = notes.value.trim();
        if (action.value === 'Note' && !body.notes) { err.textContent = 'Write the note first.'; return; }
      }
      if (row && row.plant_id === body.plant_id && row.date === body.date && (kind === 'photos' || (kind === 'growth' ? row.metric === metric.value && Number(row.value) === Number(value.value) : row.action === action.value && String(row.notes) === body.notes))) return d.close();
      ok.disabled = true; ok.textContent = 'Saving…'; if (del) del.disabled = true;
      let saved;
      try {
        if (kind === 'photos') {
          if (row) {
            const src = images.get('f:' + row.file_id) || (await api('images', { ids: [row.file_id], full: true })).data[row.file_id];
            if (!src) throw new Error('This photo could not be loaded, so it was not changed.');
            body.photo = src.split(',')[1];
          } else { body.photo = await photo.get(); if (!body.photo) throw new Error('Choose a photo first.'); }
        }
        saved = (await api('log', body)).data; merge(saved);
        if (row) {
          if (kind === 'photos') for (const k of ['f:', 't:']) if (images.has(k + row.file_id)) images.set(k + saved.photos[0].file_id, images.get(k + row.file_id));
          await api('remove', { kind, id: row.id }); drop();
        }
        route(); toast('Saved');
      } catch (x) {
        if (saved) { route(); toast('Saved, but the old entry is still there. Please delete it.'); return; }
        err.textContent = x.message; ok.disabled = false; ok.textContent = 'Save'; if (del) del.disabled = false;
      }
    } }, lbl('e-plant', 'Plant', plant), parts, lbl('e-date', 'Date', date), err,
      el('div', { class: 'row' }, del, el('button', { type: 'button', onclick: () => d.close() }, 'Cancel'), ok)));
  document.body.append(d); d.showModal();
}
const editButton = (label, onclick) => el('button', { class: 'edit', 'aria-label': 'Edit ' + label, onclick }, ic('pencil'));

/* ---------- Data (the Google Sheet, read inside the app) ---------- */
const SHEET = {
  Growth: { kind: 'growth', rows: () => db.growth, cols: { Date: r => nice(r.date), Plant: r => plantName(r.plant_id), Value: r => r.value, Measured: r => r.metric } },
  Care: { kind: 'care', rows: () => db.care, cols: { Date: r => nice(r.date), Plant: r => plantName(r.plant_id), Action: r => r.action, Notes: r => r.notes } },
  Photos: { kind: 'photos', rows: () => db.photos, cols: { Date: r => nice(r.date), Plant: r => plantName(r.plant_id), Photo: r => el('button', { onclick: () => viewer([r], 0) }, 'View') } },
  'AI Log': { rows: () => db.ai || [], cols: { Date: r => nice(r.date), Plant: r => plantName(r.plant_id), Status: r => r.status, Seen: r => r.observations, 'Likely next': r => r.prediction, 'Do this': r => r.advice } },
  Plants: { rows: () => db.plants, cols: { ID: r => r.id, Name: r => r.name, Owner: r => r.owner, Type: r => r.type, Status: r => deathOf(r.id) ? 'Dead' : r.status === 'archived' ? 'Archived' : 'Active', Got: r => nice(r.date_got), Pot: r => r.pot, Spot: r => r.spot, Measures: r => r.metrics.join(', ') } }
};
function dataScreen() {
  const { kind, rows, cols } = SHEET[view.tab], plants = view.tab === 'Plants', edits = kind || plants, all = rows().filter(r => inView(r.plant_id || r.id));
  const list = plants ? all : all.slice().reverse().sort((a, b) => byDate(b, a));
  const body = el('tbody'), more = el('button', { onclick: () => grow() }, 'Show more rows');
  let shown = 0;
  const grow = () => {
    list.slice(shown, shown + 50).forEach(r => body.append(el('tr', {}, edits && el('td', {}, editButton(plants ? r.name : `${plantName(r.plant_id)}, ${nice(r.date)}`, () => plants ? go('edit/' + r.id) : entryDialog(kind, r))), Object.values(cols).map(f => { const v = f(r); return el('td', {}, v instanceof Node ? v : String(v ?? '')); }))));
    shown += 50; more.hidden = shown >= list.length;
  };
  grow();
  const again = el('button', { onclick: () => busy(again, 'Refreshing…', async () => { db = (await api('load')).data; route(); toast('Up to date'); }) }, ic('refresh'), 'Refresh');
  show(el('header', { class: 'bar' }, el('div', {}, el('h1', {}, 'Data'), el('p', { class: 'soft' }, 'All your saved records')), again),
    el('div', { class: 'chips pick' }, Object.keys(SHEET).map(t => el('button', { 'aria-pressed': String(t === view.tab), onclick: () => { view.tab = t; route(); } }, t))),
    plantFilter(), edits && db.plants.length + plants > 0 && el('p', { style: 'margin:14px 0' }, el('button', { class: 'main', onclick: () => plants ? go('add') : entryDialog(kind) }, ic('plus'), 'Add ' + (KIND[kind] || 'plant'))),
    el('p', { class: 'soft small', style: 'margin:12px 0 6px' }, list.length === 1 ? '1 row' : list.length + ' rows'),
    list.length ? el('div', { class: 'sheet', tabindex: 0, role: 'region', 'aria-label': view.tab + ' table' }, el('table', { class: view.tab === 'AI Log' ? 'wide' : '' }, el('thead', {}, el('tr', {}, edits && el('th', { scope: 'col' }, 'Edit'), Object.keys(cols).map(c => el('th', { scope: 'col' }, c)))), body))
      : el('p', { class: 'soft' }, 'Nothing saved here yet.'),
    el('p', { style: 'margin-top:12px' }, more));
}

/* ---------- Add / edit ---------- */
function plantForm(plant) {
  const f = (id, label, value = '', extra = {}) => { const i = el('input', { id, value, maxlength: 60, ...extra }); return { i, n: el('div', {}, el('label', { for: id }, label), i) }; };
  const name = f('name', 'Plant name', plant?.name, { required: true, placeholder: 'e.g. Balcony Hibiscus' });
  const type = f('type', 'Plant type or species (optional)', plant?.type, { placeholder: 'e.g. Hibiscus rosa-sinensis' });
  const got = f('got', 'Date you got it', plant?.date_got, { type: 'date', max: today() });
  const pot = f('pot', 'Pot', plant?.pot, { placeholder: 'e.g. Blue, 8 inch' });
  const spot = f('spot', 'Spot', plant?.spot, { placeholder: 'e.g. Balcony, morning sun' });
  const photo = plant ? null : photoPicker();
  const now = plant ? plant.owner : me, other = el('input', { id: 'newowner', maxlength: 30, placeholder: 'Their name', 'aria-label': 'Their name', hidden: true, style: 'margin-top:8px' });
  const owner = el('select', { id: 'owner', onchange: () => { other.hidden = owner.value !== '+'; if (!other.hidden) other.focus(); } },
    plant && !plant.owner && el('option', { value: '', selected: true }, 'No owner'), people().map(n => el('option', { value: n, selected: n === now }, n)), el('option', { value: '+' }, 'Someone else…'));
  const chips = el('div', { class: 'chips' });
  const chip = (m, on) => chips.append(el('label', {}, el('input', { type: 'checkbox', value: m, checked: on }), m));
  const fill = on => { chips.replaceChildren(); [...new Set([...on, ...ALL_METRICS])].forEach(m => chip(m, on.includes(m))); };
  fill(plant ? plant.metrics : PRESETS['Leafy plant']);
  const kind = el('select', { id: 'kind', onchange: () => fill(PRESETS[kind.value]) }, Object.keys(PRESETS).map(k => el('option', {}, k)));
  const own = el('input', { id: 'own', maxlength: 40, placeholder: 'e.g. Stem width (cm)' });
  const addOwn = () => {
    const v = own.value.trim(); if (!v) return;
    const has = [...chips.querySelectorAll('input')].find(i => i.value.toLowerCase() === v.toLowerCase());
    has ? has.checked = true : chip(v, true);
    own.value = '';
  };
  const save = el('button', { class: 'main' }, plant ? 'Save changes' : 'Add plant');
  show(el('header', { class: 'bar' }, el('h1', {}, plant ? 'Edit ' + plant.name : 'Add a plant'), el('button', { type: 'button', class: 'plain', onclick: () => go(plant ? 'plant/' + plant.id : '') }, 'Cancel')),
    el('form', {
      class: 'card', onsubmit(e) {
        e.preventDefault(); addOwn();
        const metrics = [...chips.querySelectorAll('input:checked')].map(i => i.value);
        if (!metrics.length) return toast('Tick at least one thing to measure.');
        const whose = owner.value === '+' ? knownName(other.value) : owner.value;
        if (owner.value === '+' && !whose) return toast("Type the owner's name.");
        if (whose) metrics.push(OWNER + whose);
        const body = { name: name.i.value, type: type.i.value, date_got: got.i.value, pot: pot.i.value, spot: spot.i.value, metrics };
        busy(save, 'Saving…', async () => {
          const pic = photo && await photo.get();
          const saved = (await api(plant ? 'updatePlant' : 'addPlant', { ...body, id: plant?.id })).data;
          if (plant) Object.assign(plant, saved); else db.plants.push(saved);
          toast('Saved ' + saved.name);
          if (pic) try { merge((await api('log', { plant_id: saved.id, date: today(), photo: pic })).data); }
            catch { toast('Plant added, but the photo did not upload. Add it from this page.'); }
          go('plant/' + saved.id);
        });
      }
    }, name.n, el('div', {}, el('label', { for: 'owner' }, 'Whose plant'), owner, other), type.n, el('div', { class: 'row' }, got.n, pot.n, spot.n), photo?.node,
      !plant && el('div', {}, el('label', { for: 'kind' }, 'Kind of plant'), kind),
      el('p', { style: 'font-weight:600;margin:14px 0 6px' }, 'What to measure'), chips,
      el('label', { for: 'own' }, 'Add your own measurement'), el('div', { style: 'display:flex;gap:8px' }, own, el('button', { type: 'button', onclick: addOwn }, 'Add')),
      el('p', { style: 'margin-top:20px' }, save)));
}

/* ---------- Plant page ---------- */
function merge(d) { for (const k of ['growth', 'care', 'photos']) db[k].push(...d[k]); }
function chart(metric, rows) {
  const W = 340, H = 170, L = 40, R = 14, T = 14, B = 28;
  const xs = rows.map(r => +new Date(r.date + 'T00:00')), ys = rows.map(r => Number(r.value));
  let lo = Math.min(...ys), hi = Math.max(...ys); if (lo === hi) { lo = Math.max(0, lo - 1); hi += 1; }
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const X = v => x1 === x0 ? (L + W - R) / 2 : L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - lo) / (hi - lo) * (H - T - B);
  const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${metric}: from ${ys[0]} to ${ys[ys.length - 1]}` });
  const text = (x, y, t, a) => { const n = svg('text', { x, y, 'text-anchor': a }); n.textContent = t; s.append(n); };
  for (const v of [lo, hi]) { s.append(svg('line', { class: 'g', x1: L, x2: W - R, y1: Y(v), y2: Y(v) })); text(L - 8, Y(v) + 4, +v.toFixed(1), 'end'); }
  s.append(svg('polyline', { class: 'l', points: rows.map((r, i) => X(xs[i]) + ',' + Y(ys[i])).join(' ') }));
  rows.forEach((r, i) => { const c = svg('circle', { cx: X(xs[i]), cy: Y(ys[i]), r: 4 }), t = svg('title', {}); t.textContent = `${nice(r.date)}: ${r.value}`; c.append(t); s.append(c); });
  if (x1 === x0) text(X(x0), H - 8, nice(rows[0].date), 'middle');
  else { text(L, H - 8, nice(rows[0].date), 'start'); text(W - R, H - 8, nice(rows[rows.length - 1].date), 'end'); }
  const diff = +(ys[ys.length - 1] - ys[0]).toFixed(2);
  return el('div', { class: 'card chart' }, el('b', {}, metric), el('span', { class: 'soft' }, ` ${ys[ys.length - 1]}${rows.length > 1 ? `, ${diff >= 0 ? '+' : ''}${diff} since ${nice(rows[0].date)}` : ''}`), s);
}
function viewer(list, i) {
  const box = el('div'), cap = el('b');
  const step = n => { i = (i + n + list.length) % list.length; draw(); };
  const draw = () => { box.replaceChildren(photoBox(list[i].file_id, `${plantName(list[i].plant_id)} on ${nice(list[i].date)}`, true)); cap.textContent = `${plantName(list[i].plant_id)}, ${nice(list[i].date)} (${i + 1} of ${list.length})`; };
  const del = el('button', { onclick: () => removeEntry('photos', list[i], 'this photo', del, () => d.close()) }, 'Delete');
  const d = el('dialog', { onclose: () => d.remove() }, box, el('p', { style: 'margin:10px 0' }, cap),
    el('div', { class: 'row' }, list.length > 1 && el('button', { onclick: () => step(-1) }, 'Older'), list.length > 1 && el('button', { onclick: () => step(1) }, 'Newer'), el('button', { onclick: () => { const x = list[i]; d.close(); entryDialog('photos', x); } }, 'Change date'), del, el('button', { onclick: () => d.close() }, 'Close')));
  document.body.append(d); d.showModal(); draw();
}
function removeEntry(kind, row, what, btn, after) {
  if (!confirm(`Delete ${what}?`)) return;
  busy(btn, 'Deleting…', async () => {
    await api('remove', { kind, id: row.id });
    db[kind] = db[kind].filter(r => r.id !== row.id);
    after?.(); route();
  });
}
function deadDialog(p) {
  const date = el('input', { type: 'date', id: 'died', value: today(), max: today(), required: true });
  const why = el('input', { id: 'why', maxlength: 500, placeholder: 'e.g. Root rot after heavy rain' });
  const err = el('p', { class: 'err', role: 'alert' }), ok = el('button', { class: 'main' }, 'Mark as dead');
  const d = el('dialog', { onclose: () => d.remove() }, el('h2', { style: 'margin:0 0 8px' }, `Mark ${p.name} as dead?`),
    el('p', { class: 'soft' }, 'It turns grey and daily reminders and AI checks stop. All its photos and records stay. You can undo this.'),
    el('form', { async onsubmit(e) {
      e.preventDefault(); ok.disabled = true; ok.textContent = 'Saving…'; err.textContent = '';
      const before = p.status;
      try {
        Object.assign(p, (await api('updatePlant', { id: p.id, status: 'archived' })).data);
        try { merge((await api('log', { plant_id: p.id, date: date.value, care: ['Died'], notes: why.value })).data); }
        catch (x) { if (before !== 'archived') await api('updatePlant', { id: p.id, status: before }).then(r => Object.assign(p, r.data)).catch(() => {}); throw x; }
        toast(p.name + ' marked as dead'); route();
      } catch (x) { err.textContent = x.message; ok.disabled = false; ok.textContent = 'Mark as dead'; }
    } }, el('label', { for: 'died' }, 'Date'), date, el('label', { for: 'why' }, 'What happened (optional)'), why, err,
      el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => d.close() }, 'Cancel'), ok)));
  document.body.append(d); d.showModal();
}
function plantScreen(p) {
  const photos = photosOf(p.id), growth = db.growth.filter(g => g.plant_id === p.id).sort(byDate), care = db.care.filter(c => c.plant_id === p.id);
  const died = deathOf(p.id), archived = !isActive(p);
  const date = el('input', { type: 'date', id: 'date', value: today(), max: today(), required: true }), photo = photoPicker();
  const fields = p.metrics.map((m, i) => ({ m, i: el('input', { type: 'number', id: 'm' + i, min: 0, step: 'any', inputmode: 'decimal' }) }));
  const careChips = el('div', { class: 'chips' }, CARE.map(c => el('label', {}, el('input', { type: 'checkbox', value: c }), ic(CARE_ICONS[c]), c)));
  const notes = el('input', { id: 'notes', maxlength: 500, placeholder: 'e.g. Two leaves turning yellow' });
  const save = el('button', { class: 'main' }, "Save entry");
  const form = el('form', {
    class: 'card', onsubmit(e) {
      e.preventDefault();
      busy(save, 'Saving…', async () => {
        const values = {}; fields.forEach(f => { if (f.i.value !== '') values[f.m] = Number(f.i.value); });
        const r = await api('log', { plant_id: p.id, date: date.value, photo: await photo.get(), values, care: [...careChips.querySelectorAll('input:checked')].map(i => i.value), notes: notes.value });
        merge(r.data); toast('Saved'); route();
      });
    }
  }, photo.node, el('label', { for: 'date' }, 'Date'), date,
    el('details', {}, el('summary', { style: 'padding:12px 0;font-weight:600' }, el('span', {}, ic('ruler-2'), 'Add measurements')), el('div', { class: 'row' }, fields.map((f, i) => el('div', {}, el('label', { for: 'm' + i }, f.m), f.i)))),
    el('p', { style: 'font-weight:600;margin:8px 0 6px' }, 'Care'), careChips, el('label', { for: 'notes' }, 'Notes'), notes, el('p', { style: 'margin-top:18px' }, save));
  const names = [...new Set([...p.metrics, ...growth.map(g => g.metric)])].filter(m => growth.some(g => g.metric === m));
  const history = [...growth.map(r => ({ kind: 'growth', r, t: `${r.metric}: ${r.value}` })), ...care.map(r => ({ kind: 'care', r, t: r.notes ? `${r.action}: ${r.notes}` : r.action }))].sort((a, b) => byDate(b.r, a.r));
  const facts = [p.owner && p.owner + "'s plant", p.id, p.type, p.pot, p.spot, p.date_got && 'since ' + nice(p.date_got)].filter(Boolean).join(', ');
  const arch = el('button', {
    onclick: () => {
      if (!archived && !confirm(`Archive ${p.name}? Its photos and records are kept.`)) return;
      busy(arch, 'Saving…', async () => { Object.assign(p, (await api('updatePlant', { id: p.id, status: archived ? 'active' : 'archived' })).data); go(''); });
    }
  }, archived ? 'Restore plant' : 'Archive plant');
  const alive = el('button', { onclick: () => busy(alive, 'Saving…', async () => {
    Object.assign(p, (await api('updatePlant', { id: p.id, status: 'active' })).data);
    for (const c of db.care.filter(c => c.plant_id === p.id && c.action === 'Died')) { await api('remove', { kind: 'care', id: c.id }); db.care = db.care.filter(x => x.id !== c.id); }
    toast(p.name + ' is back with your plants'); route();
  }) }, 'Mark as alive again');
  show(el('header', { class: 'bar' }, el('button', { class: 'plain', onclick: () => go('') }, '← Our plants'), el('button', { onclick: () => go('edit/' + p.id) }, 'Edit')),
    el('h1', {}, p.name), el('p', { class: 'soft' }, facts),
    died && el('div', { class: 'card gone' }, el('b', {}, 'Died ' + nice(died.date)), died.notes && el('p', {}, String(died.notes)), el('p', { class: 'soft small' }, 'Its photos and records are kept below.')),
    archived ? '' : el('h2', {}, "Today's entry"), archived ? '' : form,
    aiSection(p.id, 'AI health check', 'Check now', 'aiCheck', photos.length ? 'No check yet.' : 'Add a photo first, then AI can check the plant.', photos.length > 0 && !archived),
    el('h2', {}, ic('camera'), `Photos (${photos.length})`), ...(photos.length ? photoGrid(photos) : [el('p', { class: 'soft' }, 'Your daily photos will appear here.')]),
    el('h2', {}, ic('chart-line'), 'Growth'), ...(names.length ? names.map(m => chart(m, growth.filter(g => g.metric === m))) : [el('p', { class: 'soft' }, 'Add a measurement to start the chart.')]),
    el('h2', {}, ic('history'), 'History'), history.length ? el('ul', { class: 'hist' }, history.slice(0, 60).map(h => {
      const b = editButton(h.t, () => entryDialog(h.kind, h.r));
      return el('li', {}, el('span', {}, h.t, el('span', { class: 'soft small', style: 'display:block' }, nice(h.r.date))), b);
    })) : el('p', { class: 'soft' }, 'Nothing logged yet.'),
    el('div', { class: 'row', style: 'margin-top:28px' }, died ? alive : [el('button', { onclick: () => deadDialog(p) }, 'Mark as dead'), arch]));
}

/* ---------- Routing (the phone's back button works) ---------- */
function go(path) { if (location.hash.slice(1) === path) route(); else location.hash = path; }
function route() {
  if (!db) return;
  if (!me) return whoScreen();
  document.querySelectorAll('dialog').forEach(d => d.remove());
  const [page, id] = location.hash.slice(1).split('/'), p = db.plants.find(x => x.id === id);
  if (page === 'add') plantForm(); else if (page === 'edit' && p) plantForm(p); else if (page === 'plant' && p) plantScreen(p); else if (page === 'photos') photosScreen(); else if (page === 'data') dataScreen(); else homeScreen();
}
addEventListener('hashchange', route);
start();
