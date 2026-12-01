// Backup file checks. Run with `node --test` from the repo root.
// All data here is made up.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildBackup, checkBackup, backupDue, NOT_A_BACKUP, TOO_NEW, BACKUP_VERSION,
} from '../app/js/backup.js';
import { buildDemo } from '../app/js/demo.js';
import { EMOJIS } from '../app/js/emoji.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 1, 12);
const IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

const place = (over = {}) => ({ id: 'p-1', name: 'Blue box', room: 'Garage', freq: 'rarely', ...over });
const item = (over = {}) => ({
  id: 'i-1', name: 'Cordless drill', emoji: '🔧', emojiPicked: false, placeId: 'p-1', estimate: 'monthly',
  keep: false, value: 89.5, bought: '2024-03-02', notes: 'Green case', thumb: IMG,
  checks: [{ d: NOW - 60 * DAY, used: true }, { d: NOW - 30 * DAY, used: false }],
  createdAt: NOW - 200 * DAY, lastUsedAt: NOW - 60 * DAY, ...over,
});
const file = (over = {}) => ({
  app: 'home-inventory', version: 2, exportedAt: NOW - 3 * DAY,
  items: [item(), item({ id: 'i-2', name: 'Tent', emoji: '⛺', thumb: '', value: '', placeId: '' })],
  places: [place()],
  photos: [{ id: 'i-1', photo: IMG, receipt: '' }],
  gone: [{ name: 'Old kettle', emoji: '🫖', value: 0, how: 'binned', d: NOW - 40 * DAY }],
  lastReviewAt: NOW - 30 * DAY,
  ...over,
});
const refused = (f) => {
  const r = checkBackup(f);
  assert.equal(r.ok, false, 'the file should be refused');
  assert.equal(typeof r.reason, 'string');
  return r.reason;
};

test('a good file passes and keeps everything', () => {
  const r = checkBackup(file());
  assert.equal(r.ok, true);
  assert.equal(r.data.items.length, 2);
  assert.equal(r.data.places.length, 1);
  assert.equal(r.data.photos.length, 1);
  assert.equal(r.data.gone.length, 1);
  assert.equal(r.data.lastReviewAt, NOW - 30 * DAY);
  assert.equal(r.data.exportedAt, NOW - 3 * DAY);
  assert.deepEqual(r.data.items[0], item());
  assert.deepEqual(r.data.places[0], place());
});

test('a file from this app survives the round trip', () => {
  const demo = buildDemo(NOW);
  const backup = buildBackup({ ...demo, photos: [] }, NOW);
  assert.equal(backup.app, 'home-inventory');
  assert.equal(backup.version, BACKUP_VERSION);
  assert.equal(backup.exportedAt, NOW);
  const r = checkBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(r.ok, true, r.reason);
  assert.equal(r.data.items.length, demo.items.length);
  assert.equal(r.data.places.length, demo.places.length);
  assert.equal(r.data.gone.length, demo.gone.length);
  assert.equal(r.data.exportedAt, NOW);
});

test('every icon in the picker is accepted', () => {
  const items = EMOJIS.map((e, k) => item({ id: `i-${k}`, emoji: e }));
  assert.equal(checkBackup(file({ items, photos: [] })).ok, true);
});

test('version missing, 1 or 2 is accepted; a newer one is refused', () => {
  const noVersion = file();
  delete noVersion.version;
  assert.equal(checkBackup(noVersion).ok, true);
  assert.equal(checkBackup(file({ version: 1 })).ok, true);
  assert.equal(checkBackup(file({ version: 2 })).ok, true);
  assert.equal(refused(file({ version: 3 })), TOO_NEW);
  assert.match(TOO_NEW, /newer version of the app/);
  assert.equal(refused(file({ version: 'two' })), NOT_A_BACKUP);
});

test('something that is not a backup is refused', () => {
  assert.equal(refused(null), NOT_A_BACKUP);
  assert.equal(refused([]), NOT_A_BACKUP);
  assert.equal(refused('hello'), NOT_A_BACKUP);
  assert.equal(refused({ ...file(), app: 'other-app' }), NOT_A_BACKUP);
  assert.equal(refused(file({ items: undefined })), NOT_A_BACKUP);
  assert.equal(refused(file({ places: {} })), NOT_A_BACKUP);
});

// Finding 1 of the study: this file used to wipe the inventory.
test('a thing with no id refuses the whole file', () => {
  const items = [item(), { ...item({ id: undefined, name: 'Can opener' }) }];
  delete items[1].id;
  const reason = refused(file({ items }));
  assert.match(reason, /thing 2 \("Can opener"\) has no valid id/);
});

// Finding 2 of the study: this file used to run code when Items was opened.
test('a crafted photo is refused', () => {
  const reason = refused(file({ items: [item({ thumb: 'x" onerror="window.__pwned=1' })] }));
  assert.match(reason, /photo that is not an image/);
  refused(file({ items: [item({ thumb: 'data:image/png;base64,AA" onerror="x()' })] }));
  refused(file({ items: [item({ thumb: 'javascript:alert(1)' })] }));
  refused(file({ photos: [{ id: 'i-1', photo: IMG, receipt: 'https://example.com/r.png' }] }));
  refused(file({ photos: [{ id: 'i-1', photo: 'x" onerror="y()', receipt: '' }] }));
});

test('ids may only hold letters, digits, dashes and underscores', () => {
  assert.equal(checkBackup(file({ items: [item({ id: 'a1-B2_c3' })] })).ok, true);
  refused(file({ items: [item({ id: 'x" onclick="y()' })] }));
  refused(file({ items: [item({ id: '../etc' })] }));
  refused(file({ items: [item({ id: '' })] }));
  refused(file({ items: [item({ id: 42 })] }));
  refused(file({ places: [place({ id: 'p 1' })] }));
  refused(file({ items: [item({ placeId: '"><b>' })] }));
});

test('two rows with the same id are refused', () => {
  refused(file({ items: [item(), item()] }));
  refused(file({ places: [place(), place()] }));
});

test('names must be text', () => {
  refused(file({ items: [item({ name: 42 })] }));
  refused(file({ items: [item({ name: '  ' })] }));
  refused(file({ items: [item({ name: undefined })] }));
  refused(file({ places: [place({ name: ['Box'] })] }));
  refused(file({ places: [place({ room: { x: 1 } })] }));
  refused(file({ items: [item({ notes: 7 })] }));
});

test('icons cannot carry markup', () => {
  refused(file({ items: [item({ emoji: '<img src=x onerror=alert(1)>' })] }));
  refused(file({ gone: [{ name: 'Lamp', emoji: '"><script>', value: 0, how: 'sold', d: NOW }] }));
});

test('review history must be a list of {d: number, used: true/false}', () => {
  refused(file({ items: [item({ checks: 'yes' })] }));
  refused(file({ items: [item({ checks: [{ d: 'monday', used: true }] })] }));
  refused(file({ items: [item({ checks: [{ d: NOW, used: 1 }] })] }));
  refused(file({ items: [item({ checks: [null] })] }));
  const r = checkBackup(file({ items: [item({ checks: [{ d: NOW, used: true, extra: '<b>' }] })], photos: [] }));
  assert.deepEqual(r.data.items[0].checks, [{ d: NOW, used: true }]);
});

test('value is a number or empty', () => {
  assert.equal(checkBackup(file({ items: [item({ value: '' })] })).data.items[0].value, '');
  assert.equal(checkBackup(file({ items: [item({ value: null })] })).data.items[0].value, '');
  assert.equal(checkBackup(file({ items: [item({ value: 0 })] })).data.items[0].value, 0);
  refused(file({ items: [item({ value: '120' })] }));
  refused(file({ items: [item({ value: Infinity })] }));
});

test('guesses and box frequencies must be known ones', () => {
  refused(file({ items: [item({ estimate: 'hourly' })] }));
  refused(file({ places: [place({ freq: 'x" onclick="y' })] }));
});

test('photos are kept only for things in the file', () => {
  const r = checkBackup(file({ photos: [{ id: 'i-1', photo: IMG, receipt: IMG }, { id: 'i-99', photo: IMG, receipt: '' }] }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.photos.map((p) => p.id), ['i-1']);
});

test('a place missing from the file leaves the thing with no place', () => {
  const r = checkBackup(file({ items: [item({ placeId: 'p-gone' })], photos: [] }));
  assert.equal(r.data.items[0].placeId, '');
});

test('unknown fields are left out', () => {
  const r = checkBackup(file({ items: [item({ onclick: 'x()' })], places: [place({ style: 'x' })], extra: 1 }));
  assert.equal('onclick' in r.data.items[0], false);
  assert.equal('style' in r.data.places[0], false);
});

test('the let-go list and dates are checked', () => {
  refused(file({ gone: 'many' }));
  refused(file({ gone: [{ name: 'Lamp', emoji: '💡', value: 5, how: 'stolen', d: NOW }] }));
  refused(file({ gone: [{ name: 'Lamp', emoji: '💡', value: 5, how: 'sold', d: 'today' }] }));
  refused(file({ lastReviewAt: 'yesterday' }));
  refused(file({ exportedAt: 'today' }));
  refused(file({ photos: 'none' }));
  const r = checkBackup(file({ gone: undefined, photos: undefined, lastReviewAt: undefined, exportedAt: undefined }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.gone, []);
  assert.equal(r.data.lastReviewAt, null);
  assert.equal(r.data.exportedAt, null);
});

test('backup reminder: not for the demo, an empty or a new inventory', () => {
  const old = [item({ createdAt: NOW - 40 * DAY })];
  assert.equal(backupDue({ items: [], lastBackupAt: undefined, demo: false }, NOW), false);
  assert.equal(backupDue({ items: old, lastBackupAt: undefined, demo: true }, NOW), false);
  assert.equal(backupDue({ items: [item({ createdAt: NOW - 6 * DAY })], lastBackupAt: undefined, demo: false }, NOW), false);
  assert.equal(backupDue({ items: [item({ createdAt: NOW - 7 * DAY })], lastBackupAt: undefined, demo: false }, NOW), true);
});

test('backup reminder: none saved, or the last one 30 days old or more', () => {
  const old = [item({ createdAt: NOW - 90 * DAY })];
  assert.equal(backupDue({ items: old, lastBackupAt: undefined, demo: false }, NOW), true);
  assert.equal(backupDue({ items: old, lastBackupAt: NOW - 29 * DAY, demo: false }, NOW), false);
  assert.equal(backupDue({ items: old, lastBackupAt: NOW - 30 * DAY, demo: false }, NOW), true);
});
