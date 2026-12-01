// Frequency rules, kept free of any screen code.

// What the owner guesses when adding an item.
export const FREQS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Few times a year' },
  { id: 'never', label: 'Almost never' },
];

// What a box or shelf can be dedicated to.
export const PLACE_FREQS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'rarely', label: 'Rarely' },
];

// What the reviews say about an item. This drives the colour coding.
export const STATUS = {
  active: { label: 'In use' },
  cooling: { label: 'Cooling off' },
  waster: { label: 'Space waster' },
  kept: { label: 'Keep anyway' },
  new: { label: 'Not reviewed' },
};

export const REVIEW_EVERY_DAYS = 30;
// Unused for this many reviews in a row = space waster.
export const WASTER_STREAK = 3;

export const freqLabel = (id) => FREQS.find((f) => f.id === id)?.label || '';
export const placeFreqLabel = (id) => PLACE_FREQS.find((f) => f.id === id)?.label || '';

export const daysSince = (t, now = Date.now()) => Math.floor((now - t) / 86400000);

// How many reviews in a row the item was not used, counting back from the latest.
export function streak(item) {
  const checks = item.checks || [];
  let n = 0;
  for (let k = checks.length - 1; k >= 0 && !checks[k].used; k--) n++;
  return n;
}

// Used in how many of the last few reviews.
export function usage(item, last = 6) {
  const checks = (item.checks || []).slice(-last);
  return { used: checks.filter((c) => c.used).length, total: checks.length };
}

export function status(item) {
  if (item.keep) return 'kept';
  if (!(item.checks || []).length) return 'new';
  const s = streak(item);
  if (s >= WASTER_STREAK) return 'waster';
  return s > 0 ? 'cooling' : 'active';
}

// The owner said "often", the reviews say otherwise.
export function overrated(item) {
  if (item.keep || !['daily', 'weekly', 'monthly'].includes(item.estimate)) return false;
  const u = usage(item);
  return u.total >= 2 && u.used / u.total <= 0.34;
}

// Frequency boxes: is the item in a box that does not match how it is really used?
// 'closer' = used a lot but stored as "rarely"; 'away' = unused but in a daily or weekly spot.
export function misplaced(item, place) {
  if (!place || !place.freq || item.keep) return '';
  const last = (item.checks || []).slice(-3);
  if (last.length < 2) return '';
  const used = last.filter((c) => c.used).length;
  if (place.freq === 'rarely' && used >= 2) return 'closer';
  if ((place.freq === 'daily' || place.freq === 'weekly') && used === 0) return 'away';
  return '';
}

// A review is due a month after the last one, or a month after the first item was added.
export function reviewDue(items, lastReviewAt, now = Date.now()) {
  if (!items.length) return false;
  const from = lastReviewAt || Math.min(...items.map((i) => i.createdAt || now));
  return daysSince(from, now) >= REVIEW_EVERY_DAYS;
}
