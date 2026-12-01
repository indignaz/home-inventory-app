import { db, getMeta, setMeta, uid, replaceAll } from './db.js';
import {
  FREQS, PLACE_FREQS, STATUS, WASTER_STREAK, REVIEW_EVERY_DAYS,
  freqLabel, placeFreqLabel, daysSince, streak, usage, status, overrated, misplaced, reviewDue,
} from './logic.js';
import { EMOJIS, suggestEmoji, roomEmoji } from './emoji.js';
import { loadDemo, clearAll } from './demo.js';
import { buildBackup, checkBackup, backupDue } from './backup.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const $view = $('#view');
const $title = $('#title');
const $back = $('#back');
const $toast = $('#toast');

// ---------- small helpers ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const money = (n) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(n);
const money0 = (n) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const hasValue = (i) => i.value !== '' && i.value != null;
const sumValue = (list) => list.filter(hasValue).reduce((sum, i) => sum + i.value, 0);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const load = () => Promise.all([db.all('items'), db.all('places')]);

const placeText = (place) => (place ? [place.name, place.room].filter(Boolean).join(' · ') : 'No place yet');
const byRoomThenName = (a, b) => (a.room || '').localeCompare(b.room || '', undefined, { sensitivity: 'base' }) || byName(a, b);
const fqClass = (id) => (id ? `fq-${esc(id)}` : '');
const emo = (item) => item.emoji || suggestEmoji(item.name);

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), 2600);
}

const empty = (icon, title, text, cta = '') => `<div class="empty"><span class="big">${icon}</span><h2>${esc(title)}</h2><p>${esc(text)}</p>${cta}</div>`;
const plusIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const boxIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8"/></svg>';
const searchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

// Coloured tile with the item's photo or icon. The colour says what the reviews say.
function avatar(item, size = '') {
  return `<span class="avatar ${size} s-${status(item)}">${item.thumb ? `<img src="${esc(item.thumb)}" alt="">` : esc(emo(item))}</span>`;
}

// One bar per review, latest on the right: tall green = used, short red = not used.
function strip(item, n = 6) {
  const checks = (item.checks || []).slice(-n);
  if (!checks.length) return '';
  const used = checks.filter((c) => c.used).length;
  return `<span class="strip" role="img" aria-label="Used in ${used} of the last ${plural(checks.length, 'review', 'reviews')}">${
    '<i class="na"></i>'.repeat(n - checks.length)}${checks.map((c) => `<i class="${c.used ? 'on' : 'off'}"></i>`).join('')}</span>`;
}

function itemRow(item, pmap, { sub, right } = {}) {
  const side = right ?? (strip(item) || (item.estimate ? `<span class="pill ${fqClass(item.estimate)}">${freqLabel(item.estimate)}</span>` : ''));
  return `<a class="row" href="#/item/${esc(item.id)}">
    ${avatar(item)}
    <span class="row-main">
      <span class="row-title">${esc(item.name)}</span>
      <span class="row-sub">${esc(sub ?? placeText(pmap.get(item.placeId)))}</span>
    </span>${side}
  </a>`;
}

function statusParts(items) {
  const n = {};
  items.forEach((i) => { const s = status(i); n[s] = (n[s] || 0) + 1; });
  return ['active', 'cooling', 'waster', 'kept', 'new'].map((s) => ({ cls: `s-${s}`, value: n[s] || 0 }));
}

function stack(parts) {
  const shown = parts.filter((p) => p.value);
  return shown.length ? `<div class="stack">${shown.map((p) => `<i class="${p.cls}" style="flex:${p.value}"></i>`).join('')}</div>` : '';
}

function donut(parts, center) {
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((s, p) => s + p.value, 0) || 1;
  const gap = shown.length > 1 ? 1.4 : 0;
  let at = 0;
  const segs = shown.map((p, k) => {
    const len = (p.value / total) * 100;
    const seg = `<circle class="seg" cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="${Math.max(len - gap, 0.6).toFixed(2)} 100" stroke-dashoffset="${(-at).toFixed(2)}" style="stroke:${p.color};animation-delay:${k * 140}ms"/>`;
    at += len;
    return seg;
  }).join('');
  return `<div class="donut">
    <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="50"/><g transform="rotate(-90 60 60)">${segs}</g></svg>
    <div class="donut-center">${center}</div>
  </div>`;
}

// Numbers marked data-count roll up from zero.
function animateCounts(root = $view) {
  if (reducedMotion()) return;
  $$('[data-count]', root).forEach((el) => {
    const to = Number(el.dataset.count);
    if (!to) return;
    const fmt = el.dataset.fmt === 'money' ? money0 : (n) => String(Math.round(n));
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 900);
      el.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// Children of the page and of lists come in one after the other.
function stagger(root = $view) {
  if (root === $view) [...$view.children].forEach((el, k) => el.style.setProperty('--n', Math.min(k, 8)));
  $$('.list, .stagger', root).forEach((box) => [...box.children].forEach((el, k) => el.style.setProperty('--n', Math.min(k, 14))));
}

function confetti() {
  if (reducedMotion()) return;
  const colors = ['#3ddc97', '#ffc233', '#ff6b6b', '#5aa9ff', '#c084fc'];
  const box = document.createElement('div');
  box.className = 'confetti';
  for (let k = 0; k < 70; k++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${colors[k % colors.length]};--dx:${(Math.random() * 2 - 1) * 120}px;` +
      `--rot:${(Math.random() * 4 - 2) * 360}deg;animation-duration:${1.4 + Math.random() * 1.4}s;animation-delay:${Math.random() * 0.35}s`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3400);
}

// Shrinks a picked photo so hundreds of items still fit on the phone.
async function shrink(file, max, quality) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('That image could not be read.'));
      im.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- navigation ----------

let navCount = 0;

function setHeader(title, backTo) {
  $title.textContent = title;
  document.title = title === 'Home Inventory' ? title : `${title} · Home Inventory`;
  $back.hidden = !backTo;
  $back.onclick = () => goBack(backTo);
}

function goBack(fallback) {
  if (navCount > 0) history.back();
  else location.replace(fallback);
}

const routes = [
  [/^\/home$/, () => viewHome(), 'home'],
  [/^\/items$/, () => viewItems(), 'items'],
  [/^\/item\/new$/, (m, q) => viewItemForm(null, q), 'items'],
  [/^\/item\/([\w-]+)$/, (m, q) => viewItemForm(m[1], q), 'items'],
  [/^\/places$/, (m, q) => viewPlaces(q), 'places'],
  [/^\/place\/new$/, () => viewPlaceForm(null), 'places'],
  [/^\/place\/([\w-]+)\/edit$/, (m) => viewPlaceForm(m[1]), 'places'],
  [/^\/place\/([\w-]+)$/, (m) => viewPlace(m[1]), 'places'],
  [/^\/review$/, () => viewReview(), 'review'],
  [/^\/wasters$/, () => viewWasters(), 'wasters'],
  [/^\/more$/, (m, q) => viewMore(q), 'more'],
  [/^\/insurance$/, () => viewInsurance(), 'more'],
];

async function render({ keepScroll = false } = {}) {
  const raw = location.hash.slice(1) || '/home';
  const [path, qs = ''] = raw.split('?');
  for (const [re, fn, tab] of routes) {
    const m = path.match(re);
    if (!m) continue;
    $$('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
    $('#gear').hidden = tab === 'more';
    if (!keepScroll) window.scrollTo(0, 0);
    try {
      await fn(m, new URLSearchParams(qs));
    } catch (err) {
      console.error(err);
      $view.innerHTML = empty('😵', 'Something went wrong', err.message || String(err));
    }
    stagger();
    animateCounts();
    refreshTabs();
    return;
  }
  location.replace('#/home');
}

async function refreshTabs() {
  const [items, lastReviewAt, draft] = await Promise.all([db.all('items'), getMeta('lastReviewAt'), getMeta('reviewDraft')]);
  $('.tabs a[data-tab="review"]').classList.toggle('due', !!draft || reviewDue(items, lastReviewAt));
  const wasters = items.filter((i) => status(i) === 'waster').length;
  const badge = $('.tab-badge');
  badge.hidden = !wasters;
  badge.textContent = wasters;
}

// ---------- Home ----------

async function viewHome() {
  setHeader('Home Inventory');
  const [items, places] = await load();
  const [lastReviewAt, demo, gone = [], lastBackupAt] = await Promise.all([
    getMeta('lastReviewAt'), getMeta('demo'), getMeta('gone'), getMeta('lastBackupAt'),
  ]);

  if (!items.length) {
    $view.innerHTML = `
      <section class="onb">
        <div class="onb-art" aria-hidden="true"><span>📦</span><span>🪛</span><span>☕</span><span>🧳</span><span>🎸</span></div>
        <h2>Know what you own.<br>Keep what you use.</h2>
        <p class="muted">List your things and where they live. Once a month, tap what you used. The rest shows up as space wasters.</p>
        <div class="actions grow">
          <button class="btn primary" id="demo">Explore a demo home</button>
          <a class="btn" href="#/item/new">Add my first thing</a>
        </div>
      </section>
      <section class="steps stagger">
        <div class="step"><span>📍</span><div><b>Give things a place</b><small>Boxes, drawers and shelves, by room.</small></div></div>
        <div class="step"><span>✅</span><div><b>Review once a month</b><small>Place by place, tap what you used.</small></div></div>
        <div class="step"><span>👋</span><div><b>Let go of the rest</b><small>Unused 3 reviews in a row means space waster.</small></div></div>
      </section>`;
    $('#demo').onclick = async () => {
      await loadDemo();
      toast('Demo home loaded');
      render();
    };
    return;
  }

  const pmap = new Map(places.map((p) => [p.id, p]));
  const by = { active: [], cooling: [], waster: [], kept: [], new: [] };
  items.forEach((i) => by[status(i)].push(i));
  const judged = by.active.length + by.cooling.length + by.waster.length;
  const pct = judged ? Math.round((by.active.length / judged) * 100) : 0;
  const wasteValue = sumValue(by.waster);
  const due = reviewDue(items, lastReviewAt);
  const backupLate = backupDue({ items, lastBackupAt, demo });

  let hero;
  if (judged) {
    const note = by.waster.length
      ? `<b>${plural(by.waster.length, 'thing has', 'things have')}</b> not been used in ${WASTER_STREAK} reviews or more.${wasteValue ? ` That is <b>${money0(wasteValue)}</b> sitting on shelves.` : ''}`
      : 'Nothing is gathering dust right now.';
    hero = `<section class="hero">
      <div class="hero-top">
        ${donut([
          { value: by.active.length, color: 'var(--ok)' },
          { value: by.cooling.length, color: 'var(--warm)' },
          { value: by.waster.length, color: 'var(--bad)' },
        ], `<b>${pct}%</b><span>in use</span>`)}
        <ul class="legend">
          <li class="s-active"><b data-count="${by.active.length}">${by.active.length}</b><span>In use</span></li>
          <li class="s-cooling"><b data-count="${by.cooling.length}">${by.cooling.length}</b><span>Cooling off</span></li>
          <li class="s-waster"><b data-count="${by.waster.length}">${by.waster.length}</b><span>Space wasters</span></li>
        </ul>
      </div>
      <p class="hero-note">${note}</p>
    </section>`;
  } else {
    const guessed = FREQS.map((f) => ({ ...f, n: items.filter((i) => i.estimate === f.id).length })).filter((f) => f.n);
    hero = `<section class="hero">
      <div class="hero-top">
        ${donut(guessed.map((f) => ({ value: f.n, color: `var(--fq-${f.id === 'yearly' ? 'rarely' : f.id})` })), `<b>${items.length}</b><span>${items.length === 1 ? 'thing' : 'things'}</span>`)}
        <ul class="legend">${guessed.map((f) => `<li class="${fqClass(f.id)}"><b>${f.n}</b><span>${f.label}</span></li>`).join('')}</ul>
      </div>
      <p class="hero-note">${guessed.length ? 'These are your guesses.' : 'No guesses yet.'} Your first review turns them into facts.</p>
      <a class="btn" href="#/review">Start the first review</a>
    </section>`;
  }

  const topWasters = [...by.waster].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0) || streak(b) - streak(a)).slice(0, 8);

  const wrong = items
    .map((i) => ({ i, note: misplacedNote(i, pmap.get(i.placeId)) }))
    .filter((x) => x.note)
    .slice(0, 4);

  const guesses = items.filter(overrated)
    .sort((a, b) => (usage(b).total - usage(b).used) - (usage(a).total - usage(a).used) || (Number(b.value) || 0) - (Number(a.value) || 0))
    .slice(0, 4);

  const rooms = new Map();
  items.forEach((i) => {
    const room = pmap.get(i.placeId)?.room || (i.placeId ? 'No room' : 'No place yet');
    if (!rooms.has(room)) rooms.set(room, []);
    rooms.get(room).push(i);
  });

  $view.innerHTML = `
    ${demo ? `<div class="banner"><span>🏠</span><p><strong>Demo home.</strong> Everything here is made up.</p><a class="btn small" href="#/more">Start my own</a></div>` : ''}
    ${hero}
    ${due && judged ? `<a class="card tint due-card" href="#/review">
      <span class="ic">⏰</span>
      <div><strong>Time for a review</strong><p class="small">Your last one was ${plural(daysSince(lastReviewAt), 'day', 'days')} ago. It takes a few minutes.</p></div>
      <span class="pill plain">Start</span>
    </a>` : ''}
    ${backupLate ? `<a class="card tint due-card" href="#/more?backup=1">
      <span class="ic">💾</span>
      <div><strong>Time for a backup</strong><p class="small">${lastBackupAt
        ? `Your last one was ${plural(daysSince(lastBackupAt), 'day', 'days')} ago.`
        : 'No backup saved yet.'} Your inventory is stored only on this device.</p></div>
      <span class="pill plain">Save</span>
    </a>` : ''}
    <div class="tiles stagger">
      <a class="tile neutral" href="#/items"><b data-count="${items.length}">${items.length}</b><span>${items.length === 1 ? 'thing' : 'things'}</span><em>📦</em></a>
      <a class="tile neutral" href="#/places"><b data-count="${places.length}">${places.length}</b><span>${places.length === 1 ? 'place' : 'places'}</span><em>📍</em></a>
      <a class="tile s-waster" href="#/wasters"><b data-count="${Math.round(wasteValue)}" data-fmt="money">${money0(wasteValue)}</b><span>sitting unused</span><em>💤</em></a>
      <a class="tile s-active" href="#/more"><b data-count="${gone.length}">${gone.length}</b><span>let go so far</span><em>👋</em></a>
    </div>
    ${topWasters.length ? `
      <div class="section-title"><h2>Biggest space wasters</h2><a class="more-link" href="#/wasters">See all</a></div>
      <div class="scroller stagger">${topWasters.map((i) => `
        <a class="wtile" href="#/item/${esc(i.id)}">
          ${avatar(i, 'xl')}
          <strong>${esc(i.name)}</strong>
          <span class="price">${hasValue(i) ? money0(i.value) : `unused ×${streak(i)}`}</span>
        </a>`).join('')}
      </div>` : ''}
    ${wrong.length ? `
      <div class="section-title"><h2>In the wrong box</h2></div>
      <div class="list">${wrong.map(({ i, note }) => itemRow(i, pmap, { sub: note, right: '' })).join('')}</div>` : ''}
    ${guesses.length ? `
      <div class="section-title"><h2>Guess vs reality</h2></div>
      <div class="list">${guesses.map((i) => {
        const u = usage(i);
        return itemRow(i, pmap, { sub: `You said ${freqLabel(i.estimate).toLowerCase()}. Used in ${u.used} of ${plural(u.total, 'review', 'reviews')}.` });
      }).join('')}</div>` : ''}
    <div class="section-title"><h2>Rooms</h2><a class="more-link" href="#/places">All places</a></div>
    <div class="rooms stagger">${[...rooms].sort((a, b) => b[1].length - a[1].length).map(([room, list]) => `
      <a class="room" href="#/places?room=${encodeURIComponent(room)}">
        <div class="room-top"><span>${roomEmoji(room)}</span><div><strong>${esc(room)}</strong><small>${plural(list.length, 'thing', 'things')}</small></div></div>
        ${stack(statusParts(list))}
      </a>`).join('')}
    </div>
    <a class="fab" href="#/item/new" aria-label="Add item">${plusIcon}</a>`;
}

function misplacedNote(item, place) {
  const kind = misplaced(item, place);
  if (!kind) return '';
  const last = (item.checks || []).slice(-3);
  const used = last.filter((c) => c.used).length;
  return kind === 'closer'
    ? `Used in ${used} of the last ${last.length} reviews, but stored as "rarely". Move it closer.`
    : `Not used in the last ${last.length} reviews, but sits in a ${placeFreqLabel(place.freq).toLowerCase()} spot.`;
}

// ---------- Items ----------

let lastQuery = '';
let lastFilter = 'all';
let lastPlaceId = '';

async function viewItems() {
  setHeader('Items');
  const [items, places] = await load();
  const pmap = new Map(places.map((p) => [p.id, p]));

  if (!items.length) {
    $view.innerHTML = empty('📦', 'Nothing here yet', 'Add the first thing you own, or look around a demo home from the Home tab.',
      '<a class="btn primary" href="#/item/new">Add my first thing</a>');
    return;
  }

  const counts = {};
  items.forEach((i) => { const s = status(i); counts[s] = (counts[s] || 0) + 1; });
  if (lastFilter !== 'all' && !counts[lastFilter]) lastFilter = 'all';

  $view.innerHTML = `
    <div class="search">${searchIcon}<input id="q" type="search" placeholder="Search ${plural(items.length, 'thing', 'things')}" autocomplete="off" value="${esc(lastQuery)}"></div>
    <div class="chips">
      <button class="chip all" data-f="all">All <b>${items.length}</b></button>
      ${Object.keys(STATUS).filter((s) => counts[s]).map((s) => `<button class="chip s-${s}" data-f="${s}"><i></i>${STATUS[s].label} <b>${counts[s]}</b></button>`).join('')}
    </div>
    <div id="results"></div>
    <a class="fab" href="#/item/new" aria-label="Add item">${plusIcon}</a>`;

  const haystack = (i) => {
    const p = pmap.get(i.placeId);
    return [i.name, p?.name, p?.room, i.notes].filter(Boolean).join(' ').toLowerCase();
  };
  let first = true;
  const draw = () => {
    lastQuery = $('#q').value;
    $$('.chip').forEach((c) => c.classList.toggle('on', c.dataset.f === lastFilter));
    const words = lastQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = items
      .filter((i) => lastFilter === 'all' || status(i) === lastFilter)
      .filter((i) => { const h = haystack(i); return words.every((w) => h.includes(w)); })
      .sort(byName);
    const $results = $('#results');
    $results.classList.toggle('no-anim', !first);
    $results.innerHTML = rows.length
      ? `<div class="list">${rows.map((i) => itemRow(i, pmap)).join('')}</div>`
      : empty('🔍', 'No match', `Nothing found${lastQuery.trim() ? ` for "${lastQuery.trim()}"` : ''}.`);
    stagger($results);
    first = false;
  };
  $('#q').oninput = draw;
  $$('.chip').forEach((c) => { c.onclick = () => { lastFilter = c.dataset.f; first = true; draw(); }; });
  draw();
}

async function viewItemForm(id, q) {
  const [items, places] = await load();
  const isNew = !id;
  const item = isNew
    ? {
        id: uid(), name: '', emoji: '', emojiPicked: false, placeId: q.get('place') || lastPlaceId || '', estimate: '', keep: false,
        value: '', bought: '', notes: '', thumb: '', checks: [], createdAt: Date.now(),
      }
    : items.find((i) => i.id === id);
  if (!item) { location.replace('#/items'); return; }
  if (item.placeId && !places.some((p) => p.id === item.placeId)) item.placeId = '';

  const photos = (!isNew && await db.get('photos', item.id)) || { id: item.id, photo: '', receipt: '' };
  setHeader(isNew ? 'New thing' : item.name, '#/items');

  const u = usage(item);
  const st = status(item);
  const place = places.find((p) => p.id === item.placeId);
  const wrongBox = misplacedNote(item, place);
  const insuranceOpen = hasValue(item) || item.bought || item.notes || photos.receipt;

  $view.innerHTML = `
  ${isNew ? '' : `<section class="card item-head s-${st}">
    ${avatar(item, 'xl')}
    <div class="info">
      <span class="pill">${STATUS[st].label}</span>
      ${strip(item)}
      <p class="small muted">${u.total ? `Used in ${u.used} of the last ${plural(u.total, 'review', 'reviews')}` : 'Not reviewed yet'}${
        overrated(item) ? `, though you guessed ${freqLabel(item.estimate).toLowerCase()}` : ''}.</p>
    </div>
  </section>
  ${wrongBox ? `<div class="card tint s-cooling small"><strong>In the wrong box</strong><span>${esc(wrongBox)}</span></div>` : ''}`}
  <form class="form" id="f" autocomplete="off">
    <div class="icon-row">
      <button type="button" class="avatar xl s-new" id="emoBtn" aria-label="Change icon">${esc(emo(item))}</button>
      <label style="flex:1">Name
        <input name="name" type="text" required maxlength="120" value="${esc(item.name)}" placeholder="e.g. Cordless drill">
      </label>
    </div>
    <div class="emoji-grid" id="emoGrid" hidden>${EMOJIS.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>

    <label>Where is it?
      <select name="placeId">
        <option value="">No place yet</option>
        ${[...places].sort(byRoomThenName).map((p) => `<option value="${esc(p.id)}" ${p.id === item.placeId ? 'selected' : ''}>${esc(
          [p.room, p.name].filter(Boolean).join(' · ') + (p.freq ? ` (${placeFreqLabel(p.freq)})` : '')
        )}</option>`).join('')}
        <option value="__new">New place…</option>
      </select>
    </label>
    <label id="newPlaceWrap" hidden>New place name
      <input name="newPlace" type="text" maxlength="80" placeholder="e.g. Blue box, hallway shelf">
    </label>

    <fieldset>
      <legend>How often do you think you use it?</legend>
      <div class="seg">
        ${FREQS.map((f) => `<label class="${fqClass(f.id)}"><input type="radio" name="estimate" value="${f.id}" ${item.estimate === f.id ? 'checked' : ''}><span>${f.label}</span></label>`).join('')}
      </div>
      <span class="hint">Your guess. The reviews will show how close it was.</span>
    </fieldset>

    <div>
      <div class="field-label">Photo</div>
      <div class="photo-field" data-kind="photo"></div>
    </div>

    <label class="check">
      <input type="checkbox" name="keep" ${item.keep ? 'checked' : ''}>
      <span>Keep anyway
        <span class="hint">For things you keep on purpose even if rarely used (first-aid kit, documents). Never listed as a space waster.</span>
      </span>
    </label>

    <details ${insuranceOpen ? 'open' : ''}>
      <summary>For insurance</summary>
      <div class="inner">
        <label>Value (€)
          <input name="value" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(item.value)}">
        </label>
        <label>Bought on
          <input name="bought" type="date" value="${esc(item.bought)}">
        </label>
        <div>
          <div class="field-label">Receipt</div>
          <div class="photo-field" data-kind="receipt"></div>
        </div>
        <label>Notes
          <textarea name="notes" rows="2" maxlength="500" placeholder="Brand, model, serial number">${esc(item.notes)}</textarea>
        </label>
      </div>
    </details>

    <div class="actions grow">
      <button class="btn primary" type="submit">Save</button>
      ${isNew
        ? '<button class="btn" type="submit" name="again" value="1">Save and add another</button>'
        : '<button class="btn danger" type="button" id="del">Delete</button>'}
    </div>
  </form>`;

  const f = $('#f');
  if (isNew) f.elements.name.focus();

  // Icon: guessed from the name until the owner picks one.
  const $emoBtn = $('#emoBtn');
  f.elements.name.oninput = () => {
    if (item.emojiPicked) return;
    item.emoji = suggestEmoji(f.elements.name.value);
    $emoBtn.textContent = item.emoji;
  };
  $emoBtn.onclick = () => { $('#emoGrid').hidden = !$('#emoGrid').hidden; };
  $('#emoGrid').onclick = (e) => {
    const pick = e.target.closest('[data-e]');
    if (!pick) return;
    item.emoji = pick.dataset.e;
    item.emojiPicked = true;
    $emoBtn.textContent = item.emoji;
    $('#emoGrid').hidden = true;
  };

  f.elements.placeId.onchange = () => {
    const isNewPlace = f.elements.placeId.value === '__new';
    $('#newPlaceWrap').hidden = !isNewPlace;
    if (isNewPlace) f.elements.newPlace.focus();
  };

  const drawPhoto = (kind) => {
    const box = $(`.photo-field[data-kind="${kind}"]`);
    const src = photos[kind];
    box.innerHTML = `
      <div class="photo-preview">${src ? `<img src="${esc(src)}" alt="">` : 'None'}</div>
      <label class="btn small">${src ? 'Change' : 'Add photo'}<input type="file" accept="image/*" hidden></label>
      ${src ? '<button type="button" class="btn small" data-remove>Remove</button>' : ''}`;
    $('input', box).onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        photos[kind] = await shrink(file, 1280, 0.8);
        if (kind === 'photo') item.thumb = await shrink(file, 160, 0.7);
      } catch (err) {
        toast(err.message);
      }
      drawPhoto(kind);
    };
    const remove = $('[data-remove]', box);
    if (remove) remove.onclick = () => {
      photos[kind] = '';
      if (kind === 'photo') item.thumb = '';
      drawPhoto(kind);
    };
  };
  drawPhoto('photo');
  drawPhoto('receipt');

  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const name = fd.get('name').trim();
    if (!name) return;

    let placeId = fd.get('placeId');
    if (placeId === '__new') {
      const placeName = fd.get('newPlace').trim();
      placeId = '';
      if (placeName) {
        const newPlace = { id: uid(), name: placeName, room: '', freq: '' };
        await db.put('places', newPlace);
        placeId = newPlace.id;
      }
    }

    Object.assign(item, {
      name,
      emoji: item.emoji || suggestEmoji(name),
      placeId,
      estimate: fd.get('estimate') || '',
      keep: fd.get('keep') === 'on',
      value: fd.get('value') === '' ? '' : Number(fd.get('value')),
      bought: fd.get('bought'),
      notes: fd.get('notes').trim(),
    });
    await db.put('items', item);
    if (photos.photo || photos.receipt) await db.put('photos', photos);
    else await db.del('photos', item.id);

    lastPlaceId = placeId;
    // Ask the phone not to clear the inventory when it runs low on space.
    navigator.storage?.persist?.();

    if (e.submitter?.name === 'again') {
      toast(`${item.emoji} Saved "${name}"`);
      render();
    } else {
      goBack('#/items');
    }
  };

  const del = $('#del');
  if (del) del.onclick = async () => {
    if (!confirm(`Delete "${item.name}" from the inventory?`)) return;
    await db.del('items', item.id);
    await db.del('photos', item.id);
    toast('Deleted');
    goBack('#/items');
  };
}

// ---------- Places ----------

async function viewPlaces(q) {
  setHeader('Places');
  const [items, places] = await load();
  const inside = new Map();
  items.forEach((i) => {
    const key = i.placeId || '';
    if (!inside.has(key)) inside.set(key, []);
    inside.get(key).push(i);
  });

  const tip = `<div class="card tint fq-weekly small">
    <strong>Try frequency boxes</strong>
    <span>Instead of sorting things by type, dedicate a few boxes or shelves to how often you use what is inside: daily, weekly, monthly, rarely. When you use something from a "rarely" box, put it back somewhere handier. What stays in there is what you can let go.</span>
  </div>`;

  if (!places.length) {
    $view.innerHTML = tip + empty('📍', 'No places yet', 'A place is a box, a drawer, a shelf: anywhere things live.',
      '<a class="btn primary" href="#/place/new">Add a place</a>');
    return;
  }

  const rooms = new Map();
  [...places].sort(byRoomThenName).forEach((p) => {
    const key = p.room || 'No room';
    if (!rooms.has(key)) rooms.set(key, []);
    rooms.get(key).push(p);
  });

  $view.innerHTML = `
    ${places.some((p) => p.freq) ? '' : tip}
    ${[...rooms].map(([room, list]) => {
      const total = list.reduce((n, p) => n + (inside.get(p.id)?.length || 0), 0);
      return `
      <div class="room-head" data-room="${esc(room)}"><span>${roomEmoji(room)}</span><h2>${esc(room)}</h2><span class="muted small">${plural(total, 'thing', 'things')}</span></div>
      <div class="list">${list.map((p) => {
        const its = (inside.get(p.id) || []).sort(byName);
        return `<a class="row ${fqClass(p.freq)}" href="#/place/${esc(p.id)}">
          <span class="pbox">${boxIcon}</span>
          <span class="row-main">
            <span class="row-title">${esc(p.name)}</span>
            ${its.length
              ? `<span class="minis">${its.slice(0, 7).map((i) => `<span>${esc(emo(i))}</span>`).join('')}${its.length > 7 ? `<small>+${its.length - 7}</small>` : ''}</span>`
              : '<span class="row-sub">Empty</span>'}
          </span>
          ${p.freq ? `<span class="pill">${placeFreqLabel(p.freq)}</span>` : ''}
        </a>`;
      }).join('')}
      </div>`;
    }).join('')}
    ${inside.get('')?.length ? `<p class="muted small">${plural(inside.get('').length, 'thing has', 'things have')} no place yet.</p>` : ''}
    <a class="fab" href="#/place/new" aria-label="Add place">${plusIcon}</a>`;

  const wanted = q.get('room');
  if (wanted) {
    const head = $$('.room-head').find((h) => h.dataset.room === wanted);
    if (head) setTimeout(() => head.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }), 250);
  }
}

async function viewPlace(id) {
  const [items, places] = await load();
  const place = places.find((p) => p.id === id);
  if (!place) { location.replace('#/places'); return; }
  setHeader(place.name, '#/places');
  const pmap = new Map(places.map((p) => [p.id, p]));
  const inside = items.filter((i) => i.placeId === id).sort(byName);

  $view.innerHTML = `
    <section class="card tint place-head ${fqClass(place.freq)}">
      <span class="small muted">${roomEmoji(place.room)} ${esc(place.room || 'No room')}</span>
      <h2>${esc(place.name)}</h2>
      ${place.freq ? `<div><span class="pill">${placeFreqLabel(place.freq)} box</span></div>
        <p class="small">For things you use ${placeFreqLabel(place.freq).toLowerCase()}, whatever they are.</p>` : ''}
      ${stack(statusParts(inside))}
      <div class="actions grow">
        <a class="btn primary" href="#/item/new?place=${esc(id)}">Add here</a>
        <a class="btn" href="#/place/${esc(id)}/edit">Edit place</a>
      </div>
    </section>
    ${inside.length
      ? `<div class="list">${inside.map((i) => itemRow(i, pmap, {
          sub: misplacedNote(i, place) || (i.estimate ? `You guessed: ${freqLabel(i.estimate).toLowerCase()}` : 'No guess yet'),
        })).join('')}</div>`
      : empty('🫙', 'Empty', 'Nothing is stored here yet.')}`;
}

async function viewPlaceForm(id) {
  const [, places] = await load();
  const isNew = !id;
  const place = isNew ? { id: uid(), name: '', room: '', freq: '' } : places.find((p) => p.id === id);
  if (!place) { location.replace('#/places'); return; }
  setHeader(isNew ? 'New place' : 'Edit place', '#/places');
  const rooms = [...new Set(places.map((p) => p.room).filter(Boolean))].sort();

  $view.innerHTML = `
  <form class="form" id="f" autocomplete="off">
    <label>Name
      <input name="name" type="text" required maxlength="80" value="${esc(place.name)}" placeholder="e.g. Blue box, top drawer">
    </label>
    <label>Room
      <input name="room" type="text" maxlength="60" list="rooms" value="${esc(place.room)}" placeholder="e.g. Garage">
      <datalist id="rooms">${rooms.map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
    </label>
    <fieldset>
      <legend>Is it a frequency box?</legend>
      <div class="seg">
        <label class="none"><input type="radio" name="freq" value="" ${place.freq ? '' : 'checked'}><span>No</span></label>
        ${PLACE_FREQS.map((f) => `<label class="${fqClass(f.id)}"><input type="radio" name="freq" value="${f.id}" ${place.freq === f.id ? 'checked' : ''}><span>${f.label}</span></label>`).join('')}
      </div>
      <span class="hint">Pick a frequency if this place holds things by how often you use them, whatever they are.</span>
    </fieldset>
    <div class="actions grow">
      <button class="btn primary" type="submit">Save</button>
      ${isNew ? '' : '<button class="btn danger" type="button" id="del">Delete</button>'}
    </div>
  </form>`;

  const f = $('#f');
  if (isNew) f.elements.name.focus();

  f.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const name = fd.get('name').trim();
    if (!name) return;
    Object.assign(place, { name, room: fd.get('room').trim(), freq: fd.get('freq') || '' });
    await db.put('places', place);
    goBack('#/places');
  };

  const del = $('#del');
  if (del) del.onclick = async () => {
    const items = (await db.all('items')).filter((i) => i.placeId === place.id);
    const warning = items.length ? ` The ${plural(items.length, 'thing', 'things')} inside stay in the inventory with no place.` : '';
    if (!confirm(`Delete the place "${place.name}"?${warning}`)) return;
    items.forEach((i) => { i.placeId = ''; });
    await db.bulkPut('items', items);
    await db.del('places', place.id);
    toast('Place deleted');
    location.replace('#/places');
  };
}

// ---------- Review ----------

async function viewReview() {
  setHeader('Review');
  const [items, places] = await load();
  const pmap = new Map(places.map((p) => [p.id, p]));
  const lastReviewAt = await getMeta('lastReviewAt');
  let draft = await getMeta('reviewDraft');

  if (!items.length) {
    $view.innerHTML = empty('✅', 'Nothing to review yet', 'Add a few things first.', '<a class="btn primary" href="#/item/new">Add a thing</a>');
    return;
  }

  const saveDraft = () => setMeta('reviewDraft', draft);
  const inGroup = (gid) => items.filter((i) => (i.placeId || '') === gid).sort(byName);

  // Not started: show where things stand.
  if (!draft) {
    const from = lastReviewAt || Math.min(...items.map((i) => i.createdAt || Date.now()));
    const days = daysSince(from);
    const due = days >= REVIEW_EVERY_DAYS;
    const groups = new Set(items.map((i) => i.placeId || '')).size;
    $view.innerHTML = `
      <section class="card review-start">
        ${donut([
          { value: Math.min(days, REVIEW_EVERY_DAYS), color: due ? 'var(--warm)' : 'var(--accent)' },
          { value: Math.max(REVIEW_EVERY_DAYS - days, 0), color: 'transparent' },
        ], `<b data-count="${days}">${days}</b><span>${days === 1 ? 'day' : 'days'}</span>`)}
        <h2>${lastReviewAt ? (due ? 'Time for a review' : 'You are up to date') : 'No review yet'}</h2>
        <p class="muted">${lastReviewAt
          ? `Last review on ${fmtDate(lastReviewAt)}. ${due ? '' : `Next one in about ${plural(REVIEW_EVERY_DAYS - days, 'day', 'days')}, or do it now.`}`
          : 'Do the first one about a month after adding your things, or right now.'}</p>
        <button class="btn primary" id="start">Start review</button>
        <p class="muted small">${plural(groups, 'place', 'places')}, ${plural(items.length, 'thing', 'things')}. You tap what you used; a few minutes.</p>
      </section>`;
    $('#start').onclick = async () => {
      const order = [...new Set(items.map((i) => i.placeId || ''))].sort((a, b) => {
        if (!a || !b) return a ? -1 : b ? 1 : 0;
        return byRoomThenName(pmap.get(a), pmap.get(b));
      });
      draft = { startedAt: Date.now(), groups: order, step: 0, answers: {} };
      await saveDraft();
      render();
    };
    return;
  }

  // Skip places that were emptied or deleted since the review started.
  while (draft.step < draft.groups.length && !inGroup(draft.groups[draft.step]).length) draft.step++;

  const cancel = async () => {
    if (!confirm('Cancel this review? Your answers so far are dropped.')) return;
    await db.del('meta', 'reviewDraft');
    render();
  };
  const bar = (done) => `<div class="rprogress"><div class="rbar"><i style="width:${Math.round((done / draft.groups.length) * 100)}%"></i></div><span>${done} / ${draft.groups.length}</span></div>`;

  // All places answered: summary.
  if (draft.step >= draft.groups.length) {
    const answered = items.filter((i) => i.id in draft.answers);
    const used = answered.filter((i) => draft.answers[i.id]);
    const newWasters = answered.filter((i) => !i.keep && !draft.answers[i.id] && streak(i) + 1 === WASTER_STREAK);
    const stillWrong = used.filter((i) => pmap.get(i.placeId)?.freq === 'rarely');
    const others = [...places].sort(byRoomThenName);
    const pct = answered.length ? Math.round((used.length / answered.length) * 100) : 0;

    $view.innerHTML = `
      ${bar(draft.groups.length)}
      <section class="card summary">
        ${donut([
          { value: used.length, color: 'var(--ok)' },
          { value: answered.length - used.length, color: 'var(--bad)' },
        ], `<b>${pct}%</b><span>used</span>`)}
        <h2>All places done</h2>
        <p class="muted">${plural(used.length, 'thing', 'things')} used, ${answered.length - used.length} not used.</p>
      </section>
      ${newWasters.length ? `
      <section class="card tint s-waster">
        <h3>${plural(newWasters.length, 'thing becomes', 'things become')} a space waster</h3>
        <div class="avatars">${newWasters.slice(0, 8).map((i) => avatar(i)).join('')}</div>
        <p class="small">${esc(newWasters.slice(0, 4).map((i) => i.name).join(', '))}${newWasters.length > 4 ? ` and ${newWasters.length - 4} more` : ''}: unused ${WASTER_STREAK} reviews in a row.</p>
      </section>` : ''}
      ${stillWrong.length ? `
      <section class="card form">
        <h3>Used, but stored as "rarely"</h3>
        <p class="muted small">Move them somewhere handier?</p>
        ${stillWrong.map((i) => `<label>${esc(emo(i))} ${esc(i.name)}
          <select data-move="${esc(i.id)}">
            <option value="">Leave in ${esc(pmap.get(i.placeId).name)}</option>
            ${others.filter((p) => p.id !== i.placeId).map((p) => `<option value="${esc(p.id)}">${esc(
              [p.room, p.name].filter(Boolean).join(' · ') + (p.freq ? ` (${placeFreqLabel(p.freq)})` : '')
            )}</option>`).join('')}
          </select></label>`).join('')}
      </section>` : ''}
      <button class="btn primary" id="finish">Save review</button>
      <div class="actions between"><button class="link" id="prev">Back</button><button class="link" id="cancel">Cancel review</button></div>`;

    $('#finish').onclick = async () => {
      const now = Date.now();
      const moves = {};
      $$('[data-move]').forEach((s) => { if (s.value) moves[s.dataset.move] = s.value; });
      answered.forEach((i) => {
        const wasUsed = !!draft.answers[i.id];
        i.checks = [...(i.checks || []), { d: now, used: wasUsed }];
        if (wasUsed) i.lastUsedAt = now;
        if (moves[i.id]) i.placeId = moves[i.id];
      });
      await db.bulkPut('items', answered);
      await setMeta('lastReviewAt', now);
      await db.del('meta', 'reviewDraft');
      confetti();
      toast('Review saved');
      location.hash = newWasters.length ? '#/wasters' : '#/home';
    };
    $('#prev').onclick = async () => {
      draft.step = draft.groups.length - 1;
      await saveDraft();
      render();
    };
    $('#cancel').onclick = cancel;
    return;
  }

  // One place at a time: tap what you used.
  const gid = draft.groups[draft.step];
  const place = pmap.get(gid);
  const group = inGroup(gid);
  const since = lastReviewAt ? `since ${fmtDate(lastReviewAt)}` : 'since you added them';

  $view.innerHTML = `
    ${bar(draft.step)}
    <section class="card rcard">
      <div class="where">
        <span>${place ? `${roomEmoji(place.room)} ${esc(place.room || 'No room')}` : '📭 Not stored anywhere'}</span>
        ${place?.freq ? `<span class="pill ${fqClass(place.freq)}">${placeFreqLabel(place.freq)} box</span>` : ''}
      </div>
      <h2>${esc(place ? place.name : 'No place yet')}</h2>
      <p class="question">Tap what you used ${since}.</p>
      <div class="pick stagger">
        ${group.map((i) => `<button type="button" data-id="${esc(i.id)}" class="${draft.answers[i.id] ? 'on' : ''}" aria-pressed="${!!draft.answers[i.id]}"><span>${esc(emo(i))}</span>${esc(i.name)}</button>`).join('')}
      </div>
      <button class="btn" id="next"></button>
    </section>
    <div class="actions between">
      <button class="link" id="prev" ${draft.step === 0 ? 'hidden' : ''}>Back</button>
      <button class="link" id="cancel">Cancel review</button>
    </div>`;

  const $next = $('#next');
  const label = () => {
    const n = $$('.pick .on').length;
    $next.textContent = n ? `Used ${n}. Next` : 'Nothing from here';
    $next.classList.toggle('primary', n > 0);
  };
  $$('.pick button').forEach((b) => {
    b.onclick = () => {
      const on = b.classList.toggle('on');
      b.setAttribute('aria-pressed', on);
      label();
    };
  });
  label();

  $next.onclick = async () => {
    $$('.pick button').forEach((b) => { draft.answers[b.dataset.id] = b.classList.contains('on'); });
    draft.step++;
    await saveDraft();
    render();
  };
  $('#prev').onclick = async () => {
    draft.step = Math.max(0, draft.step - 1);
    await saveDraft();
    render();
  };
  $('#cancel').onclick = cancel;
}

// ---------- Space wasters ----------

const HOW = { sold: ['💶', 'Sold'], donated: ['🎁', 'Donated'], binned: ['🗑️', 'Binned'] };

async function viewWasters() {
  setHeader('Space wasters');
  const [items, places] = await load();
  const pmap = new Map(places.map((p) => [p.id, p]));
  const reviewed = items.some((i) => (i.checks || []).length);

  if (!reviewed) {
    $view.innerHTML = empty('🔮', 'Nothing to show yet', 'After your first review, the things you do not use start appearing here.',
      items.length ? '<a class="btn primary" href="#/review">Go to review</a>' : '');
    return;
  }

  const byWorst = (a, b) => streak(b) - streak(a) || (Number(b.value) || 0) - (Number(a.value) || 0) || byName(a, b);
  let wasters = items.filter((i) => status(i) === 'waster').sort(byWorst);
  const cooling = items.filter((i) => status(i) === 'cooling').sort(byWorst);
  const kept = items.filter((i) => i.keep && streak(i) >= WASTER_STREAK).length;

  const heroHtml = (count = true) => (wasters.length
    ? `<em>💤</em>
       <span class="num" ${count ? `data-count="${wasters.length}"` : ''}>${wasters.length}</span>
       <h2>${wasters.length === 1 ? 'space waster' : 'space wasters'}</h2>
       <p class="small">Not used in ${WASTER_STREAK} reviews or more.${sumValue(wasters) ? ` Together they cost about <strong>${money0(sumValue(wasters))}</strong>.` : ''}</p>`
    : `<em>✨</em><span class="num">0</span><h2>space wasters</h2><p class="small">Everything you own earns its place.</p>`);

  $view.innerHTML = `
    <section class="whero ${wasters.length ? '' : 'clean'}">${heroHtml()}</section>
    <div class="stagger" id="wlist" style="display:flex;flex-direction:column;gap:14px">
      ${wasters.map((i) => `
      <article class="wcard" data-id="${esc(i.id)}">
        <a class="wcard-main" href="#/item/${esc(i.id)}">
          ${avatar(i)}
          <span class="row-main"><span class="row-title">${esc(i.name)}</span><span class="row-sub">${esc(placeText(pmap.get(i.placeId)))}</span></span>
          ${strip(i)}
        </a>
        <div class="tags">
          <span class="pill s-waster">Unused ×${streak(i)}</span>
          ${overrated(i) ? `<span class="pill ${fqClass(i.estimate)}">You guessed ${freqLabel(i.estimate).toLowerCase()}</span>` : ''}
          ${hasValue(i) ? `<span class="pill plain s-new">${money0(i.value)}</span>` : ''}
        </div>
        <div class="actions grow main-actions">
          <button class="btn small primary" data-act="go">Let it go</button>
          <button class="btn small" data-act="keep">Keep anyway</button>
        </div>
        <div class="how" hidden>
          ${Object.entries(HOW).map(([k, [icon, label]]) => `<button class="btn small" data-how="${k}">${icon} ${label}</button>`).join('')}
          <button class="link" data-how="">Cancel</button>
        </div>
      </article>`).join('')}
    </div>
    ${cooling.length ? `
      <div class="section-title"><h2>Cooling off</h2><span class="muted small">unused once or twice</span></div>
      <div class="list">${cooling.map((i) => itemRow(i, pmap)).join('')}</div>` : ''}
    ${kept ? `<p class="muted small">${plural(kept, 'unused thing is', 'unused things are')} hidden because marked "Keep anyway".</p>` : ''}`;

  // Card leaves with an animation, then the header numbers follow.
  const leave = async (card, work) => {
    card.style.height = `${card.offsetHeight}px`;
    card.offsetHeight; // lock the height before collapsing
    card.classList.add('leaving');
    await work();
    wasters = wasters.filter((i) => i.id !== card.dataset.id);
    setTimeout(() => {
      card.remove();
      const hero = $('.whero');
      if (hero) {
        hero.classList.toggle('clean', !wasters.length);
        hero.innerHTML = heroHtml(false);
      }
      refreshTabs();
    }, 380);
  };

  $('#wlist').onclick = async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const card = btn.closest('.wcard');
    const item = wasters.find((i) => i.id === card.dataset.id);
    if (!item) return;

    if (btn.dataset.act === 'go') {
      $('.main-actions', card).hidden = true;
      $('.how', card).hidden = false;
    } else if (btn.dataset.act === 'keep') {
      await leave(card, async () => {
        item.keep = true;
        await db.put('items', item);
      });
      toast(`${emo(item)} ${item.name} stays, for good`);
    } else if ('how' in btn.dataset) {
      const how = btn.dataset.how;
      if (!how) {
        $('.main-actions', card).hidden = false;
        $('.how', card).hidden = true;
        return;
      }
      await leave(card, async () => {
        const gone = (await getMeta('gone')) || [];
        gone.push({ name: item.name, emoji: emo(item), value: hasValue(item) ? item.value : 0, how, d: Date.now() });
        await setMeta('gone', gone);
        await db.del('items', item.id);
        await db.del('photos', item.id);
      });
      confetti();
      toast(`${HOW[how][0]} ${item.name}: ${HOW[how][1].toLowerCase()}. One thing less!`);
    }
  };
}

// ---------- More: insurance list, backup, let-go log, demo ----------

async function viewMore(q) {
  setHeader('More', '#/home');
  const [items, places] = await load();
  const [lastBackupAt, demo, gone = []] = await Promise.all([getMeta('lastBackupAt'), getMeta('demo'), getMeta('gone')]);
  const valued = items.filter(hasValue);

  $view.innerHTML = `
    <a class="card" href="#/insurance">
      <div class="card-title"><h2>🛡️ Insurance list</h2><span class="more-link">Open</span></div>
      <p><strong style="font-size:1.6rem" data-count="${Math.round(sumValue(items))}" data-fmt="money">${money0(sumValue(items))}</strong> <span class="muted">across ${plural(valued.length, 'thing', 'things')}</span></p>
      <p class="muted small">Everything with a value, with photos and receipts, ready to print or send after a theft, fire or flood.</p>
    </a>

    <section class="card">
      <h2>👋 Let go so far</h2>
      ${gone.length ? `
        <p><strong style="font-size:1.6rem">${gone.length}</strong> <span class="muted">${gone.length === 1 ? 'thing' : 'things'}${
          gone.some((g) => g.how === 'sold' && g.value) ? `, ${money0(gone.filter((g) => g.how === 'sold').reduce((s, g) => s + (g.value || 0), 0))} worth sold` : ''}</span></p>
        <div class="stagger" style="display:flex;flex-direction:column;gap:8px">
          ${[...gone].reverse().slice(0, 8).map((g) => `<div class="gone-row"><span>${esc(g.emoji || '📦')}</span><p>${esc(g.name)}</p><span class="muted small">${HOW[g.how]?.[1] || ''} · ${fmtDate(g.d)}</span></div>`).join('')}
        </div>`
        : '<p class="muted small">Things you let go from the Wasters tab are counted here.</p>'}
    </section>

    <section class="card" id="backupCard">
      <h2>💾 Backup</h2>
      <p class="muted small">Your inventory is stored only on this device. Save a backup file now and then, and keep it somewhere else.</p>
      <p class="small">${lastBackupAt ? `Last backup: ${fmtDate(lastBackupAt)}.` : 'No backup saved yet.'} ${plural(items.length, 'thing', 'things')}, ${plural(places.length, 'place', 'places')}.</p>
      <div class="actions">
        <button class="btn primary" id="backup">Save backup file</button>
        <label class="btn">Restore from file<input type="file" id="restore" accept="application/json,.json" hidden></label>
      </div>
    </section>

    <section class="card">
      <h2>🏠 Demo home</h2>
      <p class="muted small">${demo
        ? 'You are looking at a made-up home with six months of reviews. Clear it when you are ready to add your own things.'
        : 'A made-up home with about 60 things and six months of reviews, to see what the app looks like in use.'}</p>
      <div class="actions">
        ${demo
          ? '<button class="btn primary" id="clear">Clear it and start my own</button>'
          : '<button class="btn" id="loadDemo">Load the demo home</button>'}
      </div>
    </section>`;

  const loadBtn = $('#loadDemo');
  if (loadBtn) loadBtn.onclick = async () => {
    if (items.length && !confirm('Replace everything on this device with the demo home? What is here now is lost.')) return;
    await loadDemo();
    toast('Demo home loaded');
    location.hash = '#/home';
  };
  const clearBtn = $('#clear');
  if (clearBtn) clearBtn.onclick = async () => {
    if (!confirm('Remove the demo home and start with an empty inventory?')) return;
    await clearAll();
    toast('Ready for your own things');
    location.hash = '#/home';
  };

  if (q?.get('backup')) {
    const card = $('#backupCard');
    setTimeout(() => card.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }), 250);
  }

  $('#backup').onclick = async () => {
    const [allItems, allPlaces, photos, goneNow, lastReviewAt] = await Promise.all([
      db.all('items'), db.all('places'), db.all('photos'), getMeta('gone'), getMeta('lastReviewAt'),
    ]);
    const data = buildBackup({ items: allItems, places: allPlaces, photos, gone: goneNow || [], lastReviewAt });
    const name = `home-inventory-${new Date(data.exportedAt).toISOString().slice(0, 10)}.json`;
    const text = JSON.stringify(data);
    const file = new File([text], name, { type: 'application/json' });
    // On a phone, the share sheet lets the file go straight to Drive, Files or email.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Home Inventory backup' });
      } catch (err) {
        if (err.name === 'AbortError') return;
        download(name, text, 'application/json');
      }
    } else {
      download(name, text, 'application/json');
    }
    await setMeta('lastBackupAt', data.exportedAt);
    render({ keepScroll: true });
  };

  $('#restore').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      parsed = null;
    }
    // The whole file is checked before anything on the device is touched.
    const checked = checkBackup(parsed);
    if (!checked.ok) {
      alert(`${checked.reason} Nothing on this device was changed.`);
      return;
    }
    const data = checked.data;
    const ok = confirm(
      `Replace everything on this device with ${data.exportedAt ? `the backup from ${fmtDate(data.exportedAt)}` : 'this backup'} ` +
      `(${plural(data.items.length, 'thing', 'things')}, ${plural(data.places.length, 'place', 'places')})? What is here now is lost.`
    );
    if (!ok) return;
    try {
      await replaceAll({
        items: data.items,
        places: data.places,
        photos: data.photos,
        meta: { gone: data.gone, lastReviewAt: data.lastReviewAt, lastBackupAt: data.exportedAt },
      });
    } catch (err) {
      console.error(err);
      alert('The backup could not be restored. Nothing on this device was changed.');
      return;
    }
    toast('Backup restored');
    render();
  };
}

async function viewInsurance() {
  setHeader('Insurance list', '#/more');
  const [items, places] = await load();
  const pmap = new Map(places.map((p) => [p.id, p]));
  const valued = items.filter(hasValue).sort((a, b) => b.value - a.value || byName(a, b));
  const missing = items.length - valued.length;

  if (!valued.length) {
    $view.innerHTML = empty('🛡️', 'No values yet', 'Open a thing and fill in "For insurance" to list it here.');
    return;
  }

  const photos = new Map((await db.all('photos')).map((p) => [p.id, p]));
  const total = sumValue(valued);

  $view.innerHTML = `
    <div class="print-head">
      <h2>Home inventory</h2>
      <p class="muted">${fmtDate(Date.now())} · ${plural(valued.length, 'item', 'items')} · total ${money(total)}</p>
    </div>
    <div class="actions no-print">
      <button class="btn primary" id="print">Print or save as PDF</button>
      <button class="btn" id="csv">Download spreadsheet</button>
    </div>
    ${missing ? `<p class="muted small no-print">${plural(missing, 'thing', 'things')} without a value ${missing === 1 ? 'is' : 'are'} not listed.</p>` : ''}
    <div class="list">
      ${valued.map((i) => {
        const ph = photos.get(i.id) || {};
        return `<div class="ins">
          <div class="ins-photos">
            ${ph.photo ? `<img src="${esc(ph.photo)}" alt="Photo of ${esc(i.name)}">` : avatar(i)}
            ${ph.receipt ? `<img src="${esc(ph.receipt)}" alt="Receipt for ${esc(i.name)}">` : ''}
          </div>
          <div class="ins-body">
            <h3>${esc(i.name)}</h3>
            <p class="muted small">${esc(placeText(pmap.get(i.placeId)))}${i.bought ? ` · bought ${fmtDate(i.bought)}` : ''}</p>
            ${i.notes ? `<p class="small">${esc(i.notes)}</p>` : ''}
          </div>
          <div class="ins-value">${money(i.value)}</div>
        </div>`;
      }).join('')}
    </div>`;

  $('#print').onclick = () => window.print();
  $('#csv').onclick = () => {
    // Match the spreadsheet conventions of the device's language (e.g. ";" and "12,50" in Italian).
    const comma = (1.5).toLocaleString().includes(',');
    const sep = comma ? ';' : ',';
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const num = (n) => (comma ? String(n).replace('.', ',') : String(n));
    const lines = [['Item', 'Place', 'Room', 'Bought on', 'Value (EUR)', 'Notes'].map(cell).join(sep)];
    valued.forEach((i) => {
      const p = pmap.get(i.placeId);
      lines.push([cell(i.name), cell(p?.name), cell(p?.room), cell(i.bought), num(i.value), cell(i.notes)].join(sep));
    });
    download(`home-inventory-${new Date().toISOString().slice(0, 10)}.csv`, '﻿' + lines.join('\r\n'), 'text/csv');
  };
}

// ---------- start ----------

window.addEventListener('hashchange', () => { navCount++; render(); });
render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Offline support not available:', err));
}
