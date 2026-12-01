// Smoke test: opens every screen of the app with the demo home loaded, at phone
// size, in light and dark mode. Fails on any console error or page error, or if
// a page is wider than the screen (sideways scrolling).
//
//   node scripts/smoke.mjs                  run it
//   node scripts/smoke.mjs --shots DIR      also save a screenshot of each screen
//
// Needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`).
// Without it, the script says so and exits without failing.
// Serves app/ itself on a free local port; nothing is installed in the repo.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'app');
const WIDTH = 390;
const HEIGHT = 844;

const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shotsDir = shotsAt >= 0 ? path.resolve(args[shotsAt + 1] || 'smoke-shots') : '';

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const tries = [() => require('playwright')];
  for (const dir of (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)) {
    tries.push(() => require(path.join(dir, 'playwright')));
  }
  tries.push(() => {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return require(path.join(globalRoot, 'playwright'));
  });
  for (const t of tries) {
    try { return t(); } catch { /* try the next place */ }
  }
  return null;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};

function serve() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, urlPath.endsWith('/') ? urlPath + 'index.html' : urlPath);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (err, body) => {
      if (err) { res.writeHead(404).end('Not found'); return; }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(body);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function main() {
  const playwright = loadPlaywright();
  if (!playwright) {
    console.log('Playwright is not installed, so the smoke test was skipped.');
    console.log('To run it: npm i -g playwright && npx playwright install chromium');
    return 0;
  }

  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const problems = [];
  let browser;
  try {
    browser = await playwright.chromium.launch();
  } catch (err) {
    server.close();
    console.log('Playwright is installed but Chromium could not start, so the smoke test was skipped.');
    console.log(String(err.message || err).split('\n')[0]);
    return 0;
  }

  try {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, colorScheme: scheme });
      const page = await context.newPage();
      let where = 'start';
      page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`${scheme} ${where}: console error: ${msg.text()}`);
      });
      page.on('pageerror', (err) => problems.push(`${scheme} ${where}: page error: ${err.message}`));
      page.on('dialog', (d) => d.accept());

      await page.goto(base + '#/home', { waitUntil: 'networkidle' });
      await page.click('#demo');
      await page.waitForFunction(() => document.querySelectorAll('a[href^="#/item/"]').length > 0
        || document.body.innerText.includes('Demo home'));

      // Ids of one thing and one place from the demo, for the detail screens.
      const ids = await page.evaluate(() => new Promise((resolve, reject) => {
        const req = indexedDB.open('home-inventory');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const t = req.result.transaction(['items', 'places']);
          const out = {};
          t.objectStore('items').getAll().onsuccess = (e) => { out.item = e.target.result[0]?.id; out.items = e.target.result.length; };
          t.objectStore('places').getAll().onsuccess = (e) => { out.place = e.target.result[0]?.id; out.places = e.target.result.length; };
          t.oncomplete = () => resolve(out);
        };
      }));
      if (ids.items !== 60 || ids.places !== 16) {
        problems.push(`${scheme}: demo loaded ${ids.items} things in ${ids.places} places, expected 60 in 16`);
      }

      const routes = [
        '/home', '/items', '/item/new', `/item/${ids.item}`, '/places', '/place/new',
        `/place/${ids.place}`, `/place/${ids.place}/edit`, '/review', '/wasters', '/more', '/insurance',
      ];
      for (const route of routes) {
        where = route;
        const before = problems.length;
        await page.evaluate((r) => { location.hash = r; }, route);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(400);
        const size = await page.evaluate(() => ({
          page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          screen: window.innerWidth,
          broken: document.body.innerText.includes('Something went wrong'),
        }));
        if (size.page > size.screen) problems.push(`${scheme} ${route}: page is ${size.page}px wide on a ${size.screen}px screen`);
        if (size.broken) problems.push(`${scheme} ${route}: shows "Something went wrong"`);
        if (shotsDir) {
          fs.mkdirSync(shotsDir, { recursive: true });
          const name = `${scheme}${route.replace(/\/[0-9a-f-]{8,}/g, '/id').replace(/\//g, '_')}.png`;
          await page.screenshot({ path: path.join(shotsDir, name), fullPage: true });
        }
        console.log(`${problems.length > before ? 'FAIL' : 'ok  '} ${scheme.padEnd(5)} ${route}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (problems.length) {
    console.error(`\n${problems.length} problem(s):`);
    problems.forEach((p) => console.error('  ' + p));
    return 1;
  }
  console.log('\nSmoke test passed: every screen, light and dark, no console errors, no sideways scrolling.');
  return 0;
}

main().then((code) => { process.exitCode = code; }, (err) => {
  console.error(err);
  process.exitCode = 1;
});
