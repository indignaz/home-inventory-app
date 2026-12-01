// Icons for items and rooms, guessed from their names so lists are never a wall of text.

export const EMOJIS = [
  '📦', '🔪', '🍴', '☕', '🍞', '🍲', '🥤', '🫕', '🧇', '🍦', '🍷', '🧉',
  '📺', '🎮', '📀', '🎲', '📷', '📚', '🔊', '🎧', '🎸', '🖼️', '🕯️', '🪴',
  '🧥', '👔', '👟', '🥾', '🧵', '🧳', '🎒', '☂️', '⌚', '💍', '🧸', '🛏️',
  '💨', '🩹', '🪒', '🧴', '🧺', '🧹', '🧯', '🔦', '🔧', '🪛', '🧰', '🪜',
  '🪚', '🖌️', '⛺', '🚲', '🛴', '🛼', '🏋️', '🧘', '⚽', '🎿', '🚗', '🚁',
  '💻', '🖥️', '🖨️', '💡', '📱', '🔌', '💾', '🛂', '📄', '🎄', '🤖', '🦶',
  // Guessed from names since December 2026; listed so they can be picked too.
  '🫖', '🕶️', '👓', '🧩', '🧢', '🪥', '🛋️', '🪑',
];

// Checked in order; the first match wins. \b keeps short words from matching
// inside longer ones (no pot in "spotlight", no tin in "painting"), and a more
// specific rule comes before a general one (sunglasses before glass).
const ITEM_RULES = [
  [/knife|knives/, '🔪'], [/fork|spoon|cutlery|masher|whisk|ladle|spatula|grater|peeler/, '🍴'],
  [/coffee(?! table)|espresso|moka|\bmugs?\b|\bcups?\b/, '☕'], [/kettle(?!bell)|teapot/, '🫖'],
  [/toast|bread/, '🍞'], [/flower ?pots?|plant|\bvases?\b/, '🪴'],
  [/cooker|\bpots?\b|\bpans?\b|saucepan|\bwoks?\b|casserole|skillet/, '🍲'], [/blender|juicer|shaker/, '🥤'],
  [/fondue/, '🫕'], [/waffle/, '🧇'], [/ice cream/, '🍦'],
  [/sunglasses/, '🕶️'], [/wine|champagne|drinking glass|\bglass\b|tumbler/, '🍷'], [/\bglasses\b|spectacles/, '👓'],
  [/thermos|flask|bottle/, '🧉'],
  [/fryer/, '🍟'], [/garlic/, '🧄'], [/can opener|\btins?\b/, '🥫'],
  [/\btv\b|television/, '📺'], [/board ?games?|\bdice\b|\bchess\b|playing cards/, '🎲'], [/puzzle/, '🧩'],
  [/console|playstation|xbox|nintendo|video ?games?/, '🎮'], [/\bgames?\b/, '🎲'], [/dvd|blu-?ray|\bcds?\b/, '📀'],
  [/camera/, '📷'], [/laptop|notebook|macbook/, '💻'], [/book|album/, '📚'], [/speaker/, '🔊'], [/headphone|earbud/, '🎧'],
  [/guitar/, '🎸'], [/painting|picture|poster|\bframes?\b/, '🖼️'], [/candle/, '🕯️'],
  [/\bhats?\b|\bcaps?\b|beanie/, '🧢'],
  [/coat|jacket/, '🧥'], [/suit\b|shirt|\bties?\b/, '👔'], [/boot/, '🥾'], [/shoe|sneaker/, '👟'],
  [/sewing|thread/, '🧵'], [/suitcase|luggage/, '🧳'], [/backpack|bag\b/, '🎒'], [/umbrella/, '☂️'],
  [/duvet|blanket|pillow|sleeping/, '🛏️'], [/dryer/, '💨'], [/first.?aid|plaster|medicine/, '🩹'],
  [/razor|shaver/, '🪒'], [/toothbrush/, '🪥'], [/lotion|cream|shampoo|\bsoap|sunscreen|perfume/, '🧴'],
  [/basket/, '🧺'], [/robot/, '🤖'],
  [/vacuum|broom|\bmops?\b|dustpan/, '🧹'], [/extinguisher/, '🧯'], [/torch|flashlight/, '🔦'],
  [/drill|screwdriver/, '🪛'], [/toolbox|tools/, '🧰'], [/ladder/, '🪜'], [/saw\b|jigsaw/, '🪚'],
  [/skate/, '🛼'], [/paint|roller|brush/, '🖌️'], [/\btents?\b|camping/, '⛺'], [/pump|wrench/, '🔧'],
  [/bike|bicycle/, '🚲'], [/scooter/, '🛴'],
  [/dumbbell|weights|kettlebell/, '🏋️'], [/yoga|exercise mat|gym mat/, '🧘'], [/ball\b/, '⚽'], [/\bskis?\b|skiing|snowboard/, '🎿'],
  [/\bcars?\b|\bjack\b/, '🚗'], [/drone/, '🚁'], [/monitor|\bscreen/, '🖥️'],
  [/printer/, '🖨️'], [/\blamp|\blights?\b|light ?bulb|spotlight|lantern/, '💡'], [/phone/, '📱'], [/cable|charger|adapter/, '🔌'],
  [/drive|disk|usb/, '💾'], [/passport|document/, '🛂'], [/christmas|xmas/, '🎄'],
  [/\biron\b/, '♨️'], [/foot/, '🦶'], [/watch/, '⌚'], [/\brings?\b|earring|necklace|bracelet|jewel/, '💍'],
  [/toy|teddy/, '🧸'], [/sofa|couch/, '🛋️'], [/chair|stool|\btables?\b|\bdesk\b/, '🪑'],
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
