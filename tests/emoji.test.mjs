// Icons guessed from item and room names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestEmoji, roomEmoji, EMOJIS } from '../app/js/emoji.js';
import { buildDemo } from '../app/js/demo.js';

// [name, expected guess]
const CASES = [
  // Words that used to match inside longer words.
  ['Spotlight', '💡'],
  ['Potato masher', '🍴'],
  ['Painting', '🖼️'],
  ['Setting lotion', '🧴'],
  ['Fire extinguisher', '🧯'],
  ['Sunglasses', '🕶️'],
  ['Glasses case', '👓'],
  ['Reading glasses', '👓'],
  ['Wine glasses', '🍷'],
  ['Notebook', '💻'],
  ['Board game', '🎲'],
  ['Roller skates', '🛼'],
  ['Kettlebell', '🏋️'],
  ['Sunscreen', '🧴'],
  ['Skipping rope', '📦'],
  ['Doormat', '📦'],
  ['Toothbrush', '🪥'],
  ['Dustpan', '🧹'],
  ['Clamp', '📦'],
  ['Content', '📦'],
  // The short words themselves still work.
  ['Pot', '🍲'],
  ['Frying pan', '🍲'],
  ['Cake tin', '🥫'],
  ['Glass', '🍷'],
  ['Cookbook', '📚'],
  ['Skis', '🎿'],
  ['Yoga mat', '🧘'],
  ['Tent', '⛺'],
  ['Desk lamp', '💡'],
  // Head word wins when two rules could match.
  ['Plant pot', '🪴'],
  ['Coffee table', '🪑'],
  ['Coffee mug', '☕'],
  ['Bike pump', '🔧'],
  ['Robot vacuum', '🤖'],
  ['Jigsaw puzzle', '🧩'],
  ['Baseball cap', '🧢'],
  ['Ice cream maker', '🍦'],
  ['Paint rollers', '🖌️'],
  // New rules.
  ['Kettle', '🫖'],
  ['Teapot', '🫖'],
  ['Hat', '🧢'],
  ['Picture frame', '🖼️'],
  ['Candles', '🕯️'],
  ['Necklace', '💍'],
  ['Shampoo', '🧴'],
  ['Laundry basket', '🧺'],
  ['Sofa', '🛋️'],
  ['Dining table', '🪑'],
  ['Office chair', '🪑'],
  // Common things, unchanged.
  ['Bread knife', '🔪'],
  ['Moka pot', '☕'],
  ['Pressure cooker', '🍲'],
  ['Water bottle', '🧉'],
  ['Nintendo Switch', '🎮'],
  ['Headphones', '🎧'],
  ['Rain jacket', '🧥'],
  ['Running shoes', '👟'],
  ['Tumble dryer', '💨'],
  ['Screwdriver set', '🪛'],
  ['Football', '⚽'],
  ['Floor lamp', '💡'],
  ['USB stick', '💾'],
  ['Steam iron', '♨️'],
  ['Teddy bear', '🧸'],
  // Nothing to go on.
  ['', '📦'],
  ['Keyboard', '📦'],
];

test('guesses for common names', () => {
  for (const [name, want] of CASES) assert.equal(suggestEmoji(name), want, name);
});

test('case does not matter', () => {
  assert.equal(suggestEmoji('SUNGLASSES'), '🕶️');
  assert.equal(suggestEmoji('board GAME'), '🎲');
  assert.equal(suggestEmoji(undefined), '📦');
});

// Every demo name guesses its demo icon, except these, where the guess is a
// sensible near match.
const DEMO_DIFFERENT = { 'Road bike': '🚲' };

test('demo names guess their demo icon', () => {
  for (const it of buildDemo().items) {
    const want = DEMO_DIFFERENT[it.name] || it.emoji;
    assert.equal(suggestEmoji(it.name), want, it.name);
  }
});

test('icons from the new rules can be picked too', () => {
  for (const e of ['🫖', '🕶️', '👓', '🧩', '🧢', '🪥', '🛋️', '🪑', '🖼️', '🕯️', '💍', '🧴', '🧺']) {
    assert.ok(EMOJIS.includes(e), e);
  }
  assert.equal(new Set(EMOJIS).size, EMOJIS.length, 'no icon twice in the picker');
});

test('room icons', () => {
  assert.equal(roomEmoji('Kitchen'), '🍳');
  assert.equal(roomEmoji('Living room'), '🛋️');
  assert.equal(roomEmoji('Bedroom'), '🛏️');
  assert.equal(roomEmoji('Garage'), '🚗');
  assert.equal(roomEmoji('Study'), '💻');
  assert.equal(roomEmoji(''), '🏠');
});
