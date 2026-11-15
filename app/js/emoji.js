// Icons for items and rooms, guessed from their names so lists are never a wall of text.

export const EMOJIS = [
  '📦', '🔪', '🍴', '☕', '🍞', '🍲', '🥤', '🫕', '🧇', '🍦', '🍷', '🧉',
  '📺', '🎮', '📀', '🎲', '📷', '📚', '🔊', '🎧', '🎸', '🖼️', '🕯️', '🪴',
  '🧥', '👔', '👟', '🥾', '🧵', '🧳', '🎒', '☂️', '⌚', '💍', '🧸', '🛏️',
  '💨', '🩹', '🪒', '🧴', '🧺', '🧹', '🧯', '🔦', '🔧', '🪛', '🧰', '🪜',
  '🪚', '🖌️', '⛺', '🚲', '🛴', '🛼', '🏋️', '🧘', '⚽', '🎿', '🚗', '🚁',
  '💻', '🖥️', '🖨️', '💡', '📱', '🔌', '💾', '🛂', '📄', '🎄', '🤖', '🦶',
];

const ITEM_RULES = [
  [/knife|knives/, '🔪'], [/fork|spoon|cutlery/, '🍴'], [/coffee|espresso|moka/, '☕'],
  [/toast|bread/, '🍞'], [/cooker|pot|pan\b/, '🍲'], [/blender|juicer|shaker/, '🥤'],
  [/fondue/, '🫕'], [/waffle/, '🧇'], [/ice cream/, '🍦'], [/wine|glass/, '🍷'], [/thermos|flask|bottle/, '🧉'],
  [/fryer/, '🍟'], [/garlic/, '🧄'], [/can opener|tin/, '🥫'],
  [/\btv\b|television/, '📺'], [/console|playstation|xbox|switch|game/, '🎮'], [/dvd|blu-?ray|cd\b/, '📀'],
  [/camera/, '📷'], [/book|album/, '📚'], [/speaker/, '🔊'], [/headphone|earbud/, '🎧'], [/guitar/, '🎸'],
  [/coat|jacket/, '🧥'], [/suit\b|shirt|tie\b/, '👔'], [/boot/, '🥾'], [/shoe|sneaker/, '👟'],
  [/sewing|thread/, '🧵'], [/suitcase|luggage/, '🧳'], [/backpack|bag\b/, '🎒'], [/umbrella/, '☂️'],
  [/duvet|blanket|pillow|sleeping/, '🛏️'], [/dryer/, '💨'], [/first.?aid|plaster|medicine/, '🩹'],
  [/razor|shaver/, '🪒'], [/vacuum|broom|mop/, '🧹'], [/extinguisher/, '🧯'], [/torch|flashlight/, '🔦'],
  [/drill|screwdriver/, '🪛'], [/toolbox|tools/, '🧰'], [/ladder/, '🪜'], [/saw\b|jigsaw/, '🪚'],
  [/paint|roller|brush/, '🖌️'], [/tent|camping/, '⛺'], [/bike|bicycle/, '🚲'], [/scooter/, '🛴'],
  [/skate/, '🛼'], [/dumbbell|weights|kettlebell/, '🏋️'], [/yoga|mat\b/, '🧘'], [/ball\b/, '⚽'], [/ski/, '🎿'],
  [/car\b|jack\b/, '🚗'], [/drone/, '🚁'], [/laptop|notebook|macbook/, '💻'], [/monitor|screen/, '🖥️'],
  [/printer/, '🖨️'], [/lamp|light/, '💡'], [/phone/, '📱'], [/cable|charger|adapter/, '🔌'],
  [/drive|disk|usb/, '💾'], [/passport|document/, '🛂'], [/christmas|xmas/, '🎄'], [/robot/, '🤖'],
  [/iron\b/, '♨️'], [/pump|wrench/, '🔧'], [/foot/, '🦶'], [/watch/, '⌚'], [/toy|teddy/, '🧸'], [/plant/, '🪴'],
];

const ROOM_RULES = [
  [/kitchen|cucina/, '🍳'], [/living|lounge|salotto|soggiorno/, '🛋️'], [/bed|camera/, '🛏️'],
  [/bath|bagno/, '🚿'], [/garage|box\b/, '🚗'], [/hall|entrance|corridor|ingresso/, '🚪'],
  [/study|office|studio/, '💻'], [/cellar|basement|cantina/, '🪜'], [/attic|loft|soffitta/, '🏚️'],
  [/garden|balcony|terrace|giardino/, '🌿'], [/laundry|utility|lavanderia/, '🧺'], [/kid|child|nursery/, '🧸'],
];

function match(rules, text, fallback) {
  const t = String(text || '').toLowerCase();
  const hit = rules.find(([re]) => re.test(t));
  return hit ? hit[1] : fallback;
}

export const suggestEmoji = (name) => match(ITEM_RULES, name, '📦');
export const roomEmoji = (room) => match(ROOM_RULES, room, '🏠');
