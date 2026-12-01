// Frequency rules: what counts as a space waster, when a review is due,
// what is in the wrong box. Run with `node --test` from the repo root.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  streak, usage, status, overrated, misplaced, reviewDue, daysSince,
  REVIEW_EVERY_DAYS, WASTER_STREAK,
} from '../app/js/logic.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 5, 15, 12, 0, 0);

// '101' -> three reviews, oldest first: used, not used, used.
const hist = (h) => [...h].map((ch, k) => ({ d: NOW - (h.length - k) * 30 * DAY, used: ch === '1' }));
const item = (h, extra = {}) => ({ name: 'Test thing', checks: hist(h), ...extra });

test('streak counts unused reviews back from the latest', () => {
  assert.equal(streak({}), 0);
  assert.equal(streak(item('')), 0);
  assert.equal(streak(item('111')), 0);
  assert.equal(streak(item('110')), 1);
  assert.equal(streak(item('1000')), 3);
  assert.equal(streak(item('0000')), 4);
  assert.equal(streak(item('0010')), 1);
});

test('usage looks at the last six reviews by default', () => {
  assert.deepEqual(usage({}), { used: 0, total: 0 });
  assert.deepEqual(usage(item('101')), { used: 2, total: 3 });
  assert.deepEqual(usage(item('11110000')), { used: 2, total: 6 });
  assert.deepEqual(usage(item('11110000'), 3), { used: 0, total: 3 });
});

test('status covers all five states', () => {
  assert.equal(status(item('')), 'new');
  assert.equal(status({ name: 'No checks field' }), 'new');
  assert.equal(status(item('001')), 'active');
  assert.equal(status(item('110')), 'cooling');
  assert.equal(status(item('100')), 'cooling');
  assert.equal(WASTER_STREAK, 3);
  assert.equal(status(item('1000')), 'waster');
  assert.equal(status(item('000000')), 'waster');
  // Keep anyway wins over everything, even with no reviews.
  assert.equal(status(item('000000', { keep: true })), 'kept');
  assert.equal(status(item('', { keep: true })), 'kept');
});

test('overrated: guessed often, used in a third of reviews or less', () => {
  assert.equal(overrated(item('100000', { estimate: 'daily' })), true);
  assert.equal(overrated(item('110000', { estimate: 'weekly' })), true); // 2 of 6 = 0.33
  assert.equal(overrated(item('111000', { estimate: 'weekly' })), false); // 3 of 6
  assert.equal(overrated(item('00', { estimate: 'monthly' })), true);
  // One review is not enough to judge.
  assert.equal(overrated(item('0', { estimate: 'daily' })), false);
  // Guessed rare: never overrated.
  assert.equal(overrated(item('000000', { estimate: 'yearly' })), false);
  assert.equal(overrated(item('000000', { estimate: 'never' })), false);
  // Keep anyway is never flagged.
  assert.equal(overrated(item('000000', { estimate: 'daily', keep: true })), false);
});

test('misplaced: used a lot but in a "rarely" box -> closer', () => {
  const rarely = { name: 'Top shelf', freq: 'rarely' };
  assert.equal(misplaced(item('011'), rarely), 'closer');
  assert.equal(misplaced(item('000111'), rarely), 'closer');
  assert.equal(misplaced(item('001'), rarely), '');
});

test('misplaced: unused in a daily or weekly spot -> away', () => {
  assert.equal(misplaced(item('00'), { freq: 'daily' }), 'away');
  assert.equal(misplaced(item('111000'), { freq: 'weekly' }), 'away');
  // Only the last three reviews count.
  assert.equal(misplaced(item('100'), { freq: 'daily' }), '');
  assert.equal(misplaced(item('010'), { freq: 'weekly' }), '');
});

test('misplaced: no verdict with too few reviews, keep anyway, plain places or monthly boxes', () => {
  assert.equal(misplaced(item('1'), { freq: 'rarely' }), '');
  assert.equal(misplaced(item('0'), { freq: 'daily' }), '');
  assert.equal(misplaced(item(''), { freq: 'daily' }), '');
  assert.equal(misplaced(item('111', { keep: true }), { freq: 'rarely' }), '');
  assert.equal(misplaced(item('000', { keep: true }), { freq: 'daily' }), '');
  assert.equal(misplaced(item('111'), { freq: '' }), '');
  assert.equal(misplaced(item('111'), null), '');
  // A monthly box takes anything.
  assert.equal(misplaced(item('111'), { freq: 'monthly' }), '');
  assert.equal(misplaced(item('000'), { freq: 'monthly' }), '');
});

test('daysSince counts whole days up to now', () => {
  assert.equal(daysSince(NOW, NOW), 0);
  assert.equal(daysSince(NOW - DAY + 1, NOW), 0);
  assert.equal(daysSince(NOW - DAY, NOW), 1);
  assert.equal(daysSince(NOW - 45 * DAY, NOW), 45);
});

test('reviewDue', () => {
  assert.equal(REVIEW_EVERY_DAYS, 30);
  const things = [{ name: 'A', createdAt: NOW - 40 * DAY }, { name: 'B', createdAt: NOW - 5 * DAY }];

  // No items: nothing to review.
  assert.equal(reviewDue([], undefined, NOW), false);
  assert.equal(reviewDue([], NOW - 90 * DAY, NOW), false);

  // Never reviewed: counted from the oldest item.
  assert.equal(reviewDue(things, undefined, NOW), true);
  assert.equal(reviewDue([{ createdAt: NOW - 29 * DAY }], undefined, NOW), false);
  assert.equal(reviewDue([{ createdAt: NOW - 30 * DAY }], undefined, NOW), true);
  // An item with no date counts as added now.
  assert.equal(reviewDue([{ name: 'No date' }], undefined, NOW), false);

  // Last review 29 days ago: not yet; 30 days ago: due.
  assert.equal(reviewDue(things, NOW - 29 * DAY, NOW), false);
  assert.equal(reviewDue(things, NOW - 30 * DAY, NOW), true);
});

test('reviewDue and daysSince still use the clock when no now is given', () => {
  assert.equal(daysSince(Date.now() - 3 * DAY), 3);
  assert.equal(reviewDue([{ createdAt: Date.now() }], Date.now() - 31 * DAY), true);
  assert.equal(reviewDue([{ createdAt: Date.now() }], Date.now() - DAY), false);
});
