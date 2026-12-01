# Home Inventory

A phone app (PWA) to list everything in the house, where it is, and how often
it is really used, so the things that only take up space become obvious.

Offline-first: no server, no account. All data stays on the device.

## What it does

- **Home**: a dashboard. Share of things in use, value sitting unused, biggest
  space wasters, things in the wrong box, guesses that turned out wrong, and
  how each room is doing.
- **Items**: name, icon or photo, place, a guess of how often it is used,
  search and filters. Each item shows its last six reviews as a small bar
  strip.
- **Places**: boxes, drawers, shelves, grouped by room. A place can be a
  *frequency box* (daily, weekly, monthly, rarely): things are stored by how
  often they are used instead of by type. Items that do not match their box
  are flagged.
- **Review**: about once a month, place by place, tap what you used. This is
  the only time usage is recorded.
- **Wasters**: items unused for 3 reviews in a row, with the original guess
  next to them. Each can be let go (sold, donated, binned; counted under
  More) or marked "Keep anyway" (first-aid kit, documents), which hides it
  for good.
- **Demo home**: about 60 made-up things with six months of reviews, loaded
  from the welcome screen or from More, to see the app in use.

Colours mean the same thing everywhere: green = in use, amber = cooling off
(unused once or twice), red = space waster, grey-blue = keep anyway.
- **Insurance list**: items with a value, photo and receipt; prints to PDF or
  downloads as a spreadsheet.
- **Backup**: save everything to one file and restore it, since the data lives
  only on the device.

## Status

Online at https://inventory.dignazio.ch

Tested in a desktop browser at phone size; not yet on a real phone.

Later, not built: sell or donate helper, moving house, consumables and expiry
dates, shared household, warranties.

## Run it on a Windows PC

```
powershell -ExecutionPolicy Bypass -File restart.ps1
```

Then open http://localhost:8650. The server runs hidden; its log is
`logs/server.log`. Running the script again restarts it.

## Layout

- `app/` the whole app: static files, no build step.
  - `js/db.js` storage on the device (IndexedDB)
  - `js/logic.js` frequency rules (what counts as a space waster, when a
    review is due, what is in the wrong box)
  - `js/emoji.js` icons guessed from item and room names
  - `js/demo.js` the demo home
  - `js/backup.js` the backup file, and the checks a file must pass before
    it is restored
  - `js/app.js` the screens
  - `sw.js` offline support. Add new files to its list when adding them to
    the app.
- `scripts/serve.py` the local preview server
- `scripts/make-icons.py` redraws the app icons
- `restart.ps1` restarts the local preview

## Tests

From the repo root, with Node 22 or newer (nothing to install):

```
node --test
```

checks the frequency rules, the demo home and the icon guesses
(`tests/*.test.mjs`).

```
node scripts/smoke.mjs
```

opens every screen at phone size, light and dark, with the demo home loaded,
and fails on console errors or sideways scrolling. It needs Playwright with
Chromium; without it, it says so and skips. Add `--shots DIR` to save a
screenshot of each screen.
