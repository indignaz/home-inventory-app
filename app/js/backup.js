// The backup file: what goes into it, and the checks a file must pass before it
// may replace the inventory. No screen code and no storage here, so it can be
// tested on its own.

import { FREQS, PLACE_FREQS } from './logic.js';

export const APP_ID = 'home-inventory';
export const BACKUP_VERSION = 2;
// Remind to save a backup when the last one is this old, or there is none...
export const BACKUP_EVERY_DAYS = 30;
// ...but not in the first days, while the inventory is still being filled in.
export const BACKUP_GRACE_DAYS = 7;

const DAY = 86400000;
const ID = /^[\w-]{1,100}$/;
const ESTIMATES = new Set(['', ...FREQS.map((f) => f.id)]);
const BOX_FREQS = new Set(['', ...PLACE_FREQS.map((f) => f.id)]);
const GONE_HOW = new Set(['sold', 'donated', 'binned']);

export const NOT_A_BACKUP = 'That is not a Home Inventory backup file.';
export const TOO_NEW = 'This backup was made by a newer version of the app. Update the app, then try again.';

// Everything on the device, as one object ready for JSON.stringify.
export function buildBackup({ items = [], places = [], photos = [], gone = [], lastReviewAt = null }, now = Date.now()) {
  return {
    app: APP_ID,
    version: BACKUP_VERSION,
    exportedAt: now,
    items,
    places,
    photos,
    gone,
    lastReviewAt: lastReviewAt || null,
  };
}

// Should Home remind the owner to save a backup?
export function backupDue({ items, lastBackupAt, demo }, now = Date.now()) {
  if (demo || !items.length) return false;
  const oldest = Math.min(...items.map((i) => (Number.isFinite(i.createdAt) ? i.createdAt : now)));
  if (now - oldest < BACKUP_GRACE_DAYS * DAY) return false;
  return !lastBackupAt || now - lastBackupAt >= BACKUP_EVERY_DAYS * DAY;
}

// ---------- checking a file ----------

class Refused extends Error {}
const refuse = (reason) => { throw new Refused(reason); };

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isText = (v) => typeof v === 'string';
const missing = (v) => v === undefined || v === null;
// Icons are a few characters; nothing that could turn into page markup.
const isIcon = (v) => isText(v) && v.length <= 32 && !/[<>&"'`=]/.test(v);
const isImage = (v) => v === '' || (isText(v) && v.startsWith('data:image/') && !/["'<>]/.test(v));

function label(kind, k, row) {
  const name = isObj(row) && isText(row.name) && row.name.trim()
    ? ` ("${row.name.trim().slice(0, 40)}${row.name.trim().length > 40 ? '…' : ''}")`
    : '';
  return `${kind} ${k + 1}${name}`;
}

function damaged(what, problem) {
  return refuse(`This backup file is damaged: ${what} ${problem}.`);
}

function text(row, key, who, { required = false } = {}) {
  const v = row[key];
  if (missing(v)) return required ? damaged(who, `has no ${key}`) : '';
  if (!isText(v)) return damaged(who, `has a ${key} that is not text`);
  if (required && !v.trim()) return damaged(who, `has no ${key}`);
  return v;
}

function flag(row, key, who) {
  const v = row[key];
  if (missing(v)) return false;
  if (typeof v !== 'boolean') return damaged(who, `has a broken "${key}" setting`);
  return v;
}

function time(row, key, who) {
  const v = row[key];
  if (missing(v)) return undefined;
  if (!isNum(v)) return damaged(who, `has a broken ${key === 'createdAt' ? 'date added' : 'date'}`);
  return v;
}

function cleanPlace(p, k) {
  const who = label('place', k, p);
  if (!isObj(p)) return damaged(who, 'is not readable');
  if (!isText(p.id) || !ID.test(p.id)) return damaged(who, 'has no valid id');
  const freq = missing(p.freq) ? '' : p.freq;
  if (!BOX_FREQS.has(freq)) return damaged(who, 'has an unknown box frequency');
  return { id: p.id, name: text(p, 'name', who, { required: true }), room: text(p, 'room', who), freq };
}

function cleanChecks(list, who) {
  if (missing(list)) return [];
  if (!Array.isArray(list)) return damaged(who, 'has a broken review history');
  return list.map((c) => {
    if (!isObj(c) || !isNum(c.d) || typeof c.used !== 'boolean') return damaged(who, 'has a broken review history');
    return { d: c.d, used: c.used };
  });
}

function cleanItem(i, k, placeIds) {
  const who = label('thing', k, i);
  if (!isObj(i)) return damaged(who, 'is not readable');
  if (!isText(i.id) || !ID.test(i.id)) return damaged(who, 'has no valid id');

  const placeId = missing(i.placeId) ? '' : i.placeId;
  if (!isText(placeId) || (placeId && !ID.test(placeId))) return damaged(who, 'has a broken place');

  const estimate = missing(i.estimate) ? '' : i.estimate;
  if (!ESTIMATES.has(estimate)) return damaged(who, 'has an unknown guess');

  const value = missing(i.value) ? '' : i.value;
  if (value !== '' && !isNum(value)) return damaged(who, 'has a value that is not a number');

  const emoji = missing(i.emoji) ? '' : i.emoji;
  if (!isIcon(emoji)) return damaged(who, 'has a broken icon');

  const thumb = missing(i.thumb) ? '' : i.thumb;
  if (!isImage(thumb)) return damaged(who, 'has a photo that is not an image');

  const out = {
    id: i.id,
    name: text(i, 'name', who, { required: true }),
    emoji,
    emojiPicked: flag(i, 'emojiPicked', who),
    // A place missing from the file: the thing stays, with no place yet.
    placeId: placeIds.has(placeId) ? placeId : '',
    estimate,
    keep: flag(i, 'keep', who),
    value,
    bought: text(i, 'bought', who),
    notes: text(i, 'notes', who),
    thumb,
    checks: cleanChecks(i.checks, who),
  };
  const createdAt = time(i, 'createdAt', who);
  const lastUsedAt = time(i, 'lastUsedAt', who);
  if (createdAt !== undefined) out.createdAt = createdAt;
  if (lastUsedAt !== undefined) out.lastUsedAt = lastUsedAt;
  return out;
}

function cleanPhoto(p, items) {
  const k = isObj(p) ? items.findIndex((i) => i.id === p.id) : -1;
  if (k < 0) return null; // photos of a thing that is not in the file are left out
  const who = `the photos of ${label('thing', k, items[k])}`;
  const photo = missing(p.photo) ? '' : p.photo;
  const receipt = missing(p.receipt) ? '' : p.receipt;
  if (!isImage(photo) || !isImage(receipt)) return damaged(who, 'are not images');
  return photo || receipt ? { id: p.id, photo, receipt } : null;
}

function cleanGone(g, k) {
  const who = label('let-go entry', k, g);
  if (!isObj(g)) return damaged(who, 'is not readable');
  const emoji = missing(g.emoji) ? '' : g.emoji;
  if (!isIcon(emoji)) return damaged(who, 'has a broken icon');
  const value = missing(g.value) || g.value === '' ? 0 : g.value;
  if (!isNum(value)) return damaged(who, 'has a value that is not a number');
  if (!GONE_HOW.has(g.how)) return damaged(who, 'does not say how it went');
  if (!isNum(g.d)) return damaged(who, 'has a broken date');
  return { name: text(g, 'name', who, { required: true }), emoji, value, how: g.how, d: g.d };
}

function unique(rows, kind) {
  const seen = new Set();
  rows.forEach((r, k) => {
    if (seen.has(r.id)) damaged(label(kind, k, r), 'has the same id as another one');
    seen.add(r.id);
  });
  return seen;
}

// Checks a parsed backup file. Returns {ok: true, data} with only the fields
// the app knows, or {ok: false, reason} in plain words. Nothing is half-done:
// one bad row refuses the whole file.
export function checkBackup(file) {
  try {
    if (!isObj(file) || file.app !== APP_ID) refuse(NOT_A_BACKUP);
    if (!missing(file.version)) {
      if (!isNum(file.version) || file.version < 1) refuse(NOT_A_BACKUP);
      if (file.version > BACKUP_VERSION) refuse(TOO_NEW);
    }
    if (!Array.isArray(file.items) || !Array.isArray(file.places)) refuse(NOT_A_BACKUP);
    if (!missing(file.photos) && !Array.isArray(file.photos)) damaged('the photo list', 'is not readable');
    if (!missing(file.gone) && !Array.isArray(file.gone)) damaged('the let-go list', 'is not readable');
    if (!missing(file.lastReviewAt) && !isNum(file.lastReviewAt)) damaged('the last review date', 'is not a date');
    if (!missing(file.exportedAt) && !isNum(file.exportedAt)) damaged('the backup date', 'is not a date');

    const places = file.places.map(cleanPlace);
    const placeIds = unique(places, 'place');
    placeIds.add('');
    const items = file.items.map((i, k) => cleanItem(i, k, placeIds));
    unique(items, 'thing');
    // One photo row per thing; a repeated row replaces the earlier one, as storing it would.
    const photos = [...new Map((file.photos || []).map((p) => cleanPhoto(p, items)).filter(Boolean).map((p) => [p.id, p])).values()];
    const gone = (file.gone || []).map(cleanGone);

    return {
      ok: true,
      data: {
        items,
        places,
        photos,
        gone,
        lastReviewAt: file.lastReviewAt || null,
        exportedAt: file.exportedAt || null,
      },
    };
  } catch (err) {
    if (err instanceof Refused) return { ok: false, reason: err.message };
    throw err;
  }
}
