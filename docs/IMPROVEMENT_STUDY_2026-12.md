# Improvement study, December 2026

A review of the app as it is in `app/`, to choose what to improve next.
Everything below was checked on the code or in a headless browser at phone
size (390 x 844), light and dark, with the demo home loaded.

## What the app is for

Listing what is in the house and where it lives, then, once a month, tapping
what was used. Things unused three reviews in a row become "space wasters",
and the app helps let them go. Secondary: an insurance list (value, photo,
receipt) and a backup file, because the data lives only on the device.

## What works

- Every screen renders with no console errors and no sideways scrolling at
  phone width: Home, Items, Places, Review, Wasters, More, Insurance, new item.
- Dark mode follows the phone setting and reads well.
- The monthly review flow is short and clear: one place at a time, tap what
  was used, a summary, then the new space wasters.
- The colour meaning (green in use, amber cooling off, red space waster,
  grey-blue keep anyway) is consistent across tiles, rows, strips and charts.
- The frequency rules (`app/js/logic.js`) are small and free of screen code,
  so they can be tested on their own.
- Offline support works: the service worker caches every file and refreshes
  in the background.

## What is missing to work safely on it

- **No tests at all.** No test folder, no `package.json`, nothing to run
  before a change. Node 22's built-in test runner imports `app/js/logic.js`,
  `emoji.js` and `demo.js` as they are, with no dependency and no build
  (checked: `node --test` ran a sample against them and passed).

## Findings, ranked

| # | Finding | Kind | Effort | Risk |
|---|---------|------|--------|------|
| 1 | A damaged backup file wipes the inventory | bug, data loss | S | low |
| 2 | A backup file can run code in the app | bug, safety | S | low |
| 3 | Nothing reminds you to save a backup | usefulness | S | low |
| 4 | No tests | robustness | M | none |
| 5 | Icon guesses match inside words | clarity | S | low |
| 6 | Home shows only 4 "wrong box" and 4 "guess vs reality" items, with no way to see the rest | usefulness | M | low |
| 7 | "Let it go" cannot be undone | usefulness | M | low |
| 8 | Currency fixed to euro | usefulness | M | low |
| 9 | Review "Back" cannot step back over a place emptied mid-review | bug, minor | S | low |
| 10 | Restore forgets the last backup date | bug, minor | S | low |

### 1. A damaged backup file wipes the inventory

`app/js/app.js:1186-1189`: restore first empties every store
(`clearAll()`), then writes the file's rows. The file is only checked for
`app`, `items` and `places` being present (`app.js:1174`). If any row cannot
be stored (for example an item with no `id`), the write fails halfway and the
device is left with almost nothing.

Evidence (headless): demo home loaded (60 things, 16 places), then restored a
file whose second item has no `id`. Result: 1 thing, 0 places, the page error
"Evaluating the object store's key path did not yield a value", and no
message to the user.

Fix: check the whole file before touching anything (ids, types, image
fields), then replace all stores in **one** IndexedDB transaction, so it
either all happens or nothing does. Tell the user in plain words when a file
is refused.

### 2. A backup file can run code in the app

Image sources are put into the page without escaping: `item.thumb` in
`avatar()` (`app.js:52`), `photos[kind]` in the item form (`app.js:564`) and
the insurance list (`app.js:1227-1228`). Ids also go unescaped into
attributes (`app.js:477`, `876`, `926`, `996`). These values only come from
the app itself or from a restored file.

Evidence (headless): restored a file with an item whose `thumb` is
`x" onerror="window.__pwned=1`; opening Items ran it (`__pwned === 1`).

Risk is low (someone has to hand you a crafted file), but the fix is small:
on restore accept only ids made of letters, digits and dashes and image
fields that start with `data:image/`; also escape image sources where they are
written into the page.

### 3. Nothing reminds you to save a backup

The data lives only on the device (`README.md`), and the last backup date is
shown only inside More (`app.js:1105`). A lost or reset phone loses
everything. Fix: a small card on Home, like the "Time for a review" card,
when there are real (not demo) things and no backup for 30 days or more.

### 4. No tests

See above. The rules that decide what is a space waster, what is in the wrong
box and when a review is due have no check, and `daysSince` and `reviewDue`
read the clock directly (`logic.js:36`, `logic.js:79-83`), which makes
date cases hard to test. Fix: a `tests/` folder run with `node --test`, no
dependencies; an optional `now` argument on the two date functions (the app's
calls stay as they are); and a headless smoke script that opens every screen
with the demo loaded and fails on console errors or sideways scrolling.

### 5. Icon guesses match inside words

`app/js/emoji.js` matches plain substrings. Checked with Node:

| Name | Guessed icon | Why |
|------|--------------|-----|
| Spotlight | 🍲 | "pot" |
| Potato masher | 🍲 | "pot" |
| Painting | 🥫 | "tin" |
| Setting lotion | 🥫 | "tin" |
| Sunglasses, Glasses case | 🍷 | "glass" |
| Notebook | 📚 | "book" comes before "notebook" |
| Board game | 🎮 | "game" |

Only the guess while typing a new name is affected; saved items keep their
icon. Fix: word boundaries where a short word is matched, a few rule-order
fixes, and tests listing the expected guess for a set of common names.

### 6. Hidden "wrong box" and "guess vs reality" items

Home caps both lists at 4 (`app.js:312`, `app.js:316`) and has no "See all".
In the demo, 17 things are guessed too often but only 4 are shown; the other
13 appear nowhere unless they are already space wasters. The "wrong box" list
is also unsorted, so it changes order between visits. Fix: a "See all" link
to a filtered Items view, and a stable sort.

### 7. "Let it go" cannot be undone

`app.js:1063-1069` deletes the item and its photos at once; the let-go log
keeps only name, icon and value. Two taps are needed, so a mistake is
unlikely but final. Fix: an "Undo" on the toast for a few seconds before the
delete happens.

### 8. Currency fixed to euro

`app.js:22-23`, the form label "Value (€)" (`app.js:510`) and the spreadsheet
header "Value (EUR)" (`app.js:1247`). Fix: a currency choice in More, stored
in `meta`. Left out of this round: it touches many screens.

### 9. Review "Back" over an emptied place

The skip loop (`app.js:835`) moves forward past places emptied since the
review started; "Back" (`app.js:956-959`) lands on such a place and is pushed
forward again, so it seems to do nothing. Fix: skip backwards when going back.

### 10. Restore forgets the last backup date

`clearAll()` empties `meta`, so after a restore More says "No backup saved
yet." Fix: set the last backup date to the file's `exportedAt`. Part of
package A.

### Smaller notes, not planned

- The item page shows the icon twice (status card and icon button).
- The emoji picker buttons have no labels for screen readers.
- After a new version is published the phone shows the old one until the
  next launch (stale-while-revalidate in `sw.js`); acceptable for now.

## The two packages

They touch separate files so they can be built side by side and merged.
Shared convention: tests live in `tests/*.test.mjs` and run with `node --test`
from the repo root, with no `package.json` and no dependencies.

### Package A: safe backup and restore

User-visible result: a damaged or crafted backup file is refused with a
plain message and leaves the inventory untouched; a good file replaces it
all at once; Home reminds you to save a backup when the last one is 30 days
old or there is none.

Scope:
- New `app/js/backup.js` with pure functions (no screen code, no
  IndexedDB): build the backup object, and check and clean a parsed file,
  returning either the cleaned data or a plain reason for refusing it.
  Accepts files from this app with `version` missing, 1 or 2; refuses a
  higher version ("made by a newer version of the app").
  Checks: ids made of letters, digits and dashes; names are text; image
  fields empty or starting with `data:image/`; `checks` a list of
  `{d: number, used: boolean}`; `value` a number or empty; photos keyed by an
  existing item id.
- `app/js/db.js`: add one function that replaces items, places, photos and
  the restored meta keys in a single transaction.
- `app/js/app.js`: use them in the backup and restore handlers
  (`viewMore`), set the last backup date to the file's `exportedAt` after a
  restore, escape image sources where they are written into the page, and
  add the backup reminder card on Home (not in the demo, not for an inventory
  whose oldest thing is less than 7 days old). Same look as the
  "Time for a review" card, English, no new colours.
- `app/sw.js`: add `js/backup.js` to the file list and bump the cache name
  to `home-inventory-v3`.
- New `tests/backup.test.mjs` for the checks above, including the two files
  from findings 1 and 2.
- `README.md`: one line for `js/backup.js` under Layout. Nothing else there.

Files not to touch: `app/js/logic.js`, `app/js/emoji.js`, `app/js/demo.js`,
`app/styles.css` (reuse existing classes), `scripts/`, other `tests/` files.

How to verify:
- `node --test` from the repo root passes.
- Headless at 390 px with the demo loaded: restoring a file with an item
  without `id` leaves 60 things and 16 places and shows a message; restoring
  a file with a crafted `thumb` is refused or the code does not run; a
  backup saved from the app and restored gives back the same counts, and
  More then shows "Last backup:" with the file's date.
- Home shows the reminder for a real inventory with no backup, and not for
  the demo.

### Package B: tests for the rules, and better icon guesses

User-visible result: icon guesses no longer pick a pot for a spotlight or a
wine glass for sunglasses; for the owner, one command checks the rules and
one script opens every screen.

Scope:
- New `tests/logic.test.mjs`: `streak`, `usage`, `status` (all five states),
  `overrated`, `misplaced` (both directions, too few reviews, keep anyway,
  monthly box), `reviewDue` (empty, never reviewed, 29 and 30 days).
- `app/js/logic.js`: optional last argument `now = Date.now()` on
  `daysSince` and `reviewDue` only. No change to any rule or label.
- New `tests/demo.test.mjs`: the demo builds 60 things in 16 places, every
  item's place exists, histories have at most 6 reviews, the last review is
  33 days before `now` so a review is due.
- `app/js/emoji.js`: word boundaries and rule order for the cases in
  finding 5; new rules allowed (for example kettle, hat, sunglasses, table)
  without changing the picker list `EMOJIS` unless an icon is missing there.
- New `tests/emoji.test.mjs`: a table of common names and their expected
  guess, including every case in finding 5 and the demo item names (each demo
  name should still guess its demo icon or a sensible one; list any change).
- New `scripts/smoke.mjs`: starts its own static server for `app/` on a free
  port (Node `http`, no dependency), opens it with Playwright at 390 x 844,
  loads the demo, visits every route in light and dark, and fails on any
  console error or page wider than the screen. If Playwright is not
  installed it says so and exits without failing.
- `README.md`: a short "Tests" section at the end: `node --test`, and
  `node scripts/smoke.mjs` (needs Playwright).

Files not to touch: `app/js/app.js`, `app/js/db.js`, `app/js/demo.js`,
`app/sw.js`, `app/index.html`, `app/styles.css`, `tests/backup.test.mjs`.

How to verify:
- `node --test` from the repo root passes.
- `node scripts/smoke.mjs` passes on the current app.
- `git diff app/js/logic.js` shows only the two optional `now` arguments.

### Rules for both

- The repo is public: no personal data, real names, addresses or serial
  numbers in code, tests or commits. Test data is made up.
- No build step and no runtime dependency in `app/`; the app stays static
  files that work offline.
- UI text stays English, plain words, same tone as now; reuse existing CSS
  classes and colour variables.
- Any new file under `app/` goes into the list in `app/sw.js`, with the cache
  name bumped.
- No deploy, no push.

## Decisions taken in this study

- English for the study, like the README and the app.
- Restore stays "replace everything" (no merge); safety comes from checking
  first and writing in one transaction, not from an extra automatic download
  of the current data before restoring.
- Backup reminder after 30 days, matching the review rhythm, and never in
  the demo or in the first 7 days.
- Tests use Node's built-in runner with no `package.json`, so nothing is
  installed and nothing changes for the app.
- Findings 6 to 9 are left for a later round.

## Implemented

### Package A (December 2026)

- `app/js/backup.js` builds the backup object and checks a parsed file as a
  whole before anything is touched; a bad file is refused with a plain
  message ("This backup file is damaged: thing 2 ("…") has no valid id.
  Nothing on this device was changed."). Besides the checks listed above it
  also refuses: two rows with the same id, unknown guesses or box
  frequencies, icons containing markup characters, a broken let-go list or
  dates. It quietly leaves out unknown fields, photos of things not in the
  file, and a place id that is not in the file (the thing keeps no place).
- `app/js/db.js` `replaceAll()` empties and refills items, places, photos
  and meta in one transaction; the last backup date becomes the file's
  `exportedAt`. The demo flag and an unfinished review are not kept, as
  before.
- Image sources, ids, icons and frequency classes are escaped wherever they
  go into the page.
- Home shows "Time for a backup" (same card as "Time for a review") for a
  real inventory with no backup or one 30 days old or more, not in the
  demo and not before the oldest thing is 7 days old. It opens More at the
  Backup card.
- Checked: `node --test` (20 tests) and headless at 390 px: findings 1, 2
  and 10 no longer reproduce; save then restore gives back 60 things and 16
  places.

Package B (December 2026): `tests/logic.test.mjs`, `tests/demo.test.mjs`,
`tests/emoji.test.mjs` and `scripts/smoke.mjs` added; `daysSince` and
`reviewDue` take an optional `now`. Icon guesses now match whole words and
check specific rules first; new rules for kettle, hat, sunglasses, glasses,
puzzle, toothbrush, sofa, chair and table, plus picture, candle, ring,
lotion and basket, whose icons were already in the picker. The eight new
icons were added at the end of the picker. Every demo name now guesses its
demo icon except "Road bike" (🚲 instead of 🚴, as before).
