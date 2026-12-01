// The demo home: shape of the data and the review rhythm it shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemo } from '../app/js/demo.js';
import { reviewDue, daysSince } from '../app/js/logic.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

test('the demo builds 60 things in 16 places', () => {
  const demo = buildDemo(NOW);
  assert.equal(demo.items.length, 60);
  assert.equal(demo.places.length, 16);
  assert.equal(new Set(demo.items.map((i) => i.id)).size, 60, 'item ids are unique');
  assert.equal(new Set(demo.places.map((p) => p.id)).size, 16, 'place ids are unique');
});

test('every item is in a place that exists', () => {
  const demo = buildDemo(NOW);
  const ids = new Set(demo.places.map((p) => p.id));
  for (const it of demo.items) assert.ok(ids.has(it.placeId), `${it.name} has no place`);
});

test('histories hold at most six reviews', () => {
  const demo = buildDemo(NOW);
  for (const it of demo.items) {
    assert.ok(it.checks.length <= 6, `${it.name} has ${it.checks.length} reviews`);
    for (const c of it.checks) {
      assert.equal(typeof c.d, 'number');
      assert.equal(typeof c.used, 'boolean');
    }
  }
});

test('the last review was 33 days ago, so a review is due', () => {
  const demo = buildDemo(NOW);
  assert.equal(demo.lastReviewAt, NOW - 33 * DAY);
  assert.equal(daysSince(demo.lastReviewAt, NOW), 33);
  assert.equal(reviewDue(demo.items, demo.lastReviewAt, NOW), true);
  for (const it of demo.items) {
    if (it.checks.length) assert.equal(it.checks.at(-1).d, demo.lastReviewAt, `${it.name} last review date`);
  }
});
