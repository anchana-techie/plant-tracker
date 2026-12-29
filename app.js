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
  'plus': 'M12 5l0 14 M5 12l14 0',
  'download': 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2 M7 11l5 5l5 -5 M12 4l0 12'
};
const ic = name => svg('svg', { class: 'ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));
const CARE_ICONS = { Watered: 'droplet', Fertilised: 'seeding', Repotted: 'plant-2', Pruned: 'scissors', Moved: 'arrows-move' };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nice = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const byDate = (a, b) => String(a.date).localeCompare(String(b.date));
const show = (...kids) => { app.replaceChildren(...kids); scrollTo(0, 0); };
let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text; t.className = 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 3500);
}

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
const photosOf = id => db.photos.filter(p => p.plant_id === id).sort(byDate);
function homeScreen() {
  const active = db.plants.filter(p => p.status !== 'archived'), old = db.plants.filter(p => p.status === 'archived');
  const left = active.filter(p => !photosOf(p.id).some(x => x.date === today())).length;
  const card = p => {
    const ph = photosOf(p.id), last = ph[ph.length - 1], done = last && ph.some(x => x.date === today());
    return el('button', { class: 'plant', onclick: () => go('plant/' + p.id) }, photoBox(last && last.file_id, p.name),
      el('span', { class: 'body', style: 'display:block' }, el('b', {}, p.name), el('span', { class: 'small soft', style: 'display:block' }, p.type || p.id),
        p.status !== 'archived' && el('span', { class: 'small ' + (done ? 'done' : 'due') }, done ? 'Photo taken today' : 'Photo due today'),
        aiOf(p.id)[0] && el('span', { class: 'small ' + aiClass(aiOf(p.id)[0].status), style: 'display:block' }, 'AI: ' + aiOf(p.id)[0].status)));
  };
  show(el('header', { class: 'bar' }, el('div', {}, el('h1', {}, 'My plants'), el('p', { class: 'soft' }, !active.length ? 'Add your first plant to begin.' : left ? `${left} of ${active.length} still need today's photo` : "Today's photos are all done")),
      el('button', { class: 'plain', onclick: () => logout('') }, 'Log out')),
    el('div', { class: 'plants' }, active.map(card)),
    el('p', { style: 'margin:18px 0' }, el('button', { class: 'main', onclick: () => go('add') }, ic('plus'), 'Add plant'), ' ', installButton()),
    aiSection('ALL', 'Monthly report', 'Write report now', 'aiReport', 'Compares your plants once they have AI checks.', (db.ai || []).some(a => a.plant_id !== 'ALL')),
    old.length ? el('details', {}, el('summary', {}, `Archived (${old.length})`), el('div', { class: 'plants', style: 'margin-top:12px' }, old.map(card))) : '',
    el('p', { class: 'small' }, el('a', { href: db.sheetUrl, target: '_blank', rel: 'noopener', style: 'color:var(--leaf2)' }, 'Open the Google Sheet')));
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
    }, name.n, type.n, el('div', { class: 'row' }, got.n, pot.n, spot.n), photo?.node,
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
function viewer(plant, list, i) {
  const box = el('div'), cap = el('b');
  const step = n => { i = (i + n + list.length) % list.length; draw(); };
  const draw = () => { box.replaceChildren(photoBox(list[i].file_id, `${plant.name} on ${nice(list[i].date)}`, true)); cap.textContent = `${nice(list[i].date)} (${i + 1} of ${list.length})`; };
  const del = el('button', { onclick: () => removeEntry('photos', list[i], 'this photo', del, () => d.close()) }, 'Delete');
  const d = el('dialog', { onclose: () => d.remove() }, box, el('p', { style: 'margin:10px 0' }, cap),
    el('div', { class: 'row' }, el('button', { onclick: () => step(-1) }, 'Older'), el('button', { onclick: () => step(1) }, 'Newer'), del, el('button', { onclick: () => d.close() }, 'Close')));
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
function plantScreen(p) {
  const photos = photosOf(p.id), growth = db.growth.filter(g => g.plant_id === p.id).sort(byDate), care = db.care.filter(c => c.plant_id === p.id);
  const archived = p.status === 'archived';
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
  const facts = [p.id, p.type, p.pot, p.spot, p.date_got && 'since ' + nice(p.date_got)].filter(Boolean).join(', ');
  const thumbs = el('div', { class: 'photos' });
  let shown = 0;
  const more = el('button', { onclick: () => grow() }, 'Show older photos');
  const grow = () => {
    photos.slice().reverse().slice(shown, shown + 24).forEach(x => thumbs.append(el('button', { onclick: () => viewer(p, photos, photos.indexOf(x)) }, photoBox(x.file_id, `${p.name} on ${nice(x.date)}`), el('span', { class: 'd' }, nice(x.date)))));
    shown += 24; more.hidden = shown >= photos.length;
  };
  grow();
  const arch = el('button', {
    onclick: () => {
      if (!archived && !confirm(`Archive ${p.name}? Its photos and records are kept.`)) return;
      busy(arch, 'Saving…', async () => { Object.assign(p, (await api('updatePlant', { id: p.id, status: archived ? 'active' : 'archived' })).data); go(''); });
    }
  }, archived ? 'Restore plant' : 'Archive plant');
  show(el('header', { class: 'bar' }, el('button', { class: 'plain', onclick: () => go('') }, '← My plants'), el('button', { onclick: () => go('edit/' + p.id) }, 'Edit')),
    el('h1', {}, p.name), el('p', { class: 'soft' }, facts),
    archived ? '' : el('h2', {}, "Today's entry"), archived ? '' : form,
    aiSection(p.id, 'AI health check', 'Check now', 'aiCheck', photos.length ? 'No check yet.' : 'Add a photo first, then AI can check the plant.', photos.length > 0 && !archived),
    el('h2', {}, ic('camera'), `Photos (${photos.length})`), photos.length ? thumbs : el('p', { class: 'soft' }, 'Your daily photos will appear here.'), el('p', {}, more),
    el('h2', {}, ic('chart-line'), 'Growth'), ...(names.length ? names.map(m => chart(m, growth.filter(g => g.metric === m))) : [el('p', { class: 'soft' }, 'Add a measurement to start the chart.')]),
    el('h2', {}, ic('history'), 'History'), history.length ? el('ul', { class: 'hist' }, history.slice(0, 60).map(h => {
      const b = el('button', { class: 'plain', 'aria-label': 'Delete ' + h.t, onclick: () => removeEntry(h.kind, h.r, `"${h.t}"`, b) }, 'Delete');
      return el('li', {}, el('span', {}, h.t, el('span', { class: 'soft small', style: 'display:block' }, nice(h.r.date))), b);
    })) : el('p', { class: 'soft' }, 'Nothing logged yet.'),
    el('div', { class: 'row', style: 'margin-top:28px' }, el('a', { href: p.folder_link, target: '_blank', rel: 'noopener', style: 'color:var(--leaf2);padding:10px 0' }, 'Open photo folder in Drive'), arch));
}

/* ---------- Routing (the phone's back button works) ---------- */
function go(path) { if (location.hash.slice(1) === path) route(); else location.hash = path; }
function route() {
  if (!db) return;
  document.querySelectorAll('dialog').forEach(d => d.remove());
  const [page, id] = location.hash.slice(1).split('/'), p = db.plants.find(x => x.id === id);
  if (page === 'add') plantForm(); else if (page === 'edit' && p) plantForm(p); else if (page === 'plant' && p) plantScreen(p); else homeScreen();
}
addEventListener('hashchange', route);
start();
