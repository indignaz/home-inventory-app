// A made-up home with six months of reviews, to show what the app looks like
// once it has been used for a while. Nothing here is real.

import { db, setMeta, uid } from './db.js';

const DAY = 86400000;

// Item: [name, icon, guess, history, value, extra]
// history is one character per monthly review, oldest first: 1 = used, 0 = not used.
// An empty history means the item was added after the last review.
const HOME = [
  ['Kitchen', [
    ['Cutlery drawer', 'daily', [
      ["Chef's knife", '🔪', 'daily', '111111', 85],
      ['Can opener', '🥫', 'weekly', '110111'],
      ['Garlic press', '🧄', 'weekly', '010000', 12],
    ]],
    ['Counter', '', [
      ['Espresso machine', '☕', 'daily', '111111', 349, { bought: '2023-11-20', notes: 'De’Longhi Dedica, warranty until Nov 2025' }],
      ['Toaster', '🍞', 'daily', '111011', 39],
      ['Air fryer', '🍟', 'weekly', '110000', 119, { bought: '2025-12-27' }],
      ['Blender', '🥤', 'weekly', '010010', 79],
    ]],
    ['Top cupboard', 'rarely', [
      ['Fondue set', '🫕', 'yearly', '000000', 45],
      ['Bread maker', '🍞', 'monthly', '000000', 129],
      ['Waffle iron', '🧇', 'monthly', '000000', 35],
      ['Ice cream maker', '🍦', 'yearly', '001000', 59],
      ['Christmas platters', '🎄', 'yearly', '000000', '', { keep: true }],
      ['Thermos', '🧉', 'weekly', '111111', 28],
    ]],
    ['Pantry shelf', '', [
      ['Slow cooker', '🍲', 'monthly', '101101', 65],
    ]],
  ]],
  ['Living room', [
    ['TV unit', '', [
      ['TV', '📺', 'daily', '111111', 699, { bought: '2022-12-01', notes: 'LG OLED 48 inch' }],
      ['Game console', '🎮', 'weekly', '111101', 499, { bought: '2023-03-14' }],
      ['DVD player', '📀', 'never', '000000', 40],
      ['Board games', '🎲', 'monthly', '010100'],
    ]],
    ['Bookshelf', '', [
      ['Camera', '📷', 'monthly', '100000', 540, { bought: '2021-06-02', notes: 'Fujifilm X-T30 with 18-55 lens' }],
      ['Photo albums', '📚', 'never', '000000', '', { keep: true }],
      ['Speaker', '🔊', 'daily', '111111', 189],
    ]],
  ]],
  ['Bedroom', [
    ['Wardrobe', '', [
      ['Winter coat', '🧥', 'yearly', '000011', 220],
      ['Suit', '👔', 'yearly', '000100', 310],
      ['Sewing kit', '🧵', 'yearly', '000000'],
      ['Iron', '♨️', 'weekly', '101011', 35],
    ]],
    ['Under the bed', 'rarely', [
      ['Exercise bike', '🚲', 'weekly', '100000', 280, { bought: '2025-01-08' }],
      ['Dumbbells', '🏋️', 'weekly', '000000', 60],
      ['Suitcase', '🧳', 'yearly', '011011', 95],
      ['Spare duvet', '🛏️', 'yearly', '000010'],
    ]],
  ]],
  ['Bathroom', [
    ['Cabinet', '', [
      ['Hair dryer', '💨', 'daily', '111111', 45],
      ['First-aid kit', '🩹', 'never', '000000', '', { keep: true }],
      ['Electric razor', '🪒', 'weekly', '111110', 89],
      ['Foot spa', '🦶', 'monthly', '000000', 50],
    ]],
  ]],
  ['Hallway', [
    ['Weekly shelf', 'weekly', [
      ['Umbrella', '☂️', 'weekly', '101101'],
      ['Backpack', '🎒', 'weekly', '111111', 70],
      ['Vacuum cleaner', '🧹', 'weekly', '111111', 229, { bought: '2024-02-10' }],
      ['Yoga mat', '🧘', 'weekly', '011000', 25],
    ]],
    ['Shoe rack', '', [
      ['Hiking boots', '🥾', 'monthly', '010011', 140],
      ['Roller skates', '🛼', 'monthly', '000000', 70],
    ]],
  ]],
  ['Garage', [
    ['Tool wall', 'monthly', [
      ['Cordless drill', '🪛', 'monthly', '011011', 129, { bought: '2024-03-02' }],
      ['Toolbox', '🧰', 'monthly', '111011', 60],
      ['Ladder', '🪜', 'monthly', '010101', 75],
      ['Jigsaw', '🪚', 'monthly', '000000', 89],
    ]],
    ['Blue box', 'rarely', [
      ['Tent', '⛺', 'yearly', '000100', 150],
      ['Paint rollers', '🖌️', 'yearly', '000000'],
      ['Fire extinguisher', '🧯', 'never', '000000', '', { keep: true }],
      ['Car jack', '🚗', 'never', '000000', '', { keep: true }],
    ]],
    ['Bike corner', '', [
      ['Road bike', '🚴', 'weekly', '111111', 890, { bought: '2021-05-10', notes: 'Frame number WSBC602143' }],
      ['Bike pump', '🔧', 'weekly', '110111', 25],
      ['Kids scooter', '🛴', 'weekly', '000000', 45],
    ]],
  ]],
  ['Study', [
    ['Desk', '', [
      ['Laptop', '💻', 'daily', '111111', 1299, { bought: '2024-09-15', notes: 'MacBook Air 13, serial C02XK0AAJG5H' }],
      ['Monitor', '🖥️', 'daily', '111111', 319],
      ['Printer', '🖨️', 'weekly', '000010', 99],
      ['Desk lamp', '💡', 'daily', '111111'],
      ['Robot vacuum', '🤖', 'weekly', '', 259, { bought: '2026-11-02' }],
    ]],
    ['Tech drawer', '', [
      ['Old phone', '📱', 'never', '000000', 80],
      ['Drone', '🚁', 'monthly', '000000', 399, { bought: '2024-07-21', notes: 'DJI Mini 2' }],
      ['Cables', '🔌', 'monthly', '001001'],
      ['Passports', '🛂', 'never', '000000', '', { keep: true }],
      ['External drive', '💾', 'monthly', '101011', 75],
    ]],
  ]],
];

export function buildDemo(now = Date.now()) {
  // Six monthly reviews; the last one 33 days ago, so a new one is due.
  const reviewDates = [5, 4, 3, 2, 1, 0].map((k) => now - (33 + 30 * k) * DAY);
  const places = [];
  const items = [];

  HOME.forEach(([room, roomPlaces]) => {
    roomPlaces.forEach(([placeName, freq, placeItems]) => {
      const place = { id: uid(), name: placeName, room, freq };
      places.push(place);
      placeItems.forEach(([name, emoji, estimate, history, value = '', extra = {}]) => {
        const checks = [...history].map((ch, k) => ({ d: reviewDates[k], used: ch === '1' }));
        const lastUsed = checks.filter((c) => c.used).pop();
        items.push({
          id: uid(), name, emoji, emojiPicked: true, placeId: place.id, estimate,
          keep: !!extra.keep, value, bought: extra.bought || '', notes: extra.notes || '',
          thumb: '', checks,
          createdAt: history ? now - 215 * DAY : now - 10 * DAY,
          lastUsedAt: lastUsed ? lastUsed.d : undefined,
        });
      });
    });
  });

  const gone = [
    { name: 'Juicer', emoji: '🥤', value: 30, how: 'sold', d: now - 61 * DAY },
    { name: 'Old printer', emoji: '🖨️', value: 0, how: 'donated', d: now - 33 * DAY },
    { name: 'Bread bin', emoji: '🍞', value: 0, how: 'binned', d: now - 33 * DAY },
  ];

  return { places, items, gone, lastReviewAt: reviewDates[5] };
}

export async function clearAll() {
  await Promise.all(['items', 'places', 'photos', 'meta'].map((s) => db.clear(s)));
}

export async function loadDemo() {
  const demo = buildDemo();
  await clearAll();
  await db.bulkPut('places', demo.places);
  await db.bulkPut('items', demo.items);
  await setMeta('lastReviewAt', demo.lastReviewAt);
  await setMeta('gone', demo.gone);
  await setMeta('demo', true);
}
