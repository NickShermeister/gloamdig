// Checks the published game: the files match this copy, and both editions load, play and save.
// node tools/live.js [url]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), URL_ = process.argv[2] || 'https://nickshermeister.github.io/gloamdig/', WAIT = 180;
const FILES = ['index.html', ...[...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1])];
let bad = 0; const ok = (name, pass, extra = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, extra); };
const sleep = s => new Promise(r => setTimeout(r, s * 1000));
async function stale() { // files that are missing or differ from this copy
  const out = [];
  for (const f of FILES) {
    try {
      const r = await fetch(new URL(`${f}?t=${Date.now()}`, URL_));
      if (!r.ok) out.push(`${f} (${r.status})`); else if (await r.text() !== fs.readFileSync(path.join(ROOT, f), 'utf8')) out.push(f);
    } catch (e) { out.push(`${f} (${e.message})`); }
  }
  return out;
}
(async () => {
  let old = await stale(); // publishing can take a little while to reach everyone
  for (const end = Date.now() + WAIT * 1000; old.length && Date.now() < end; old = await stale()) await sleep(10);
  ok('site has the latest files', !old.length, old.join(', '));
  const b = await chromium.launch();
  for (const ed of ['base', 'full']) {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 760 } })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', r => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && errors.push(`${r.status()} ${r.url()}`));
    try {
      const go = `[data-edition=${ed}] .go`;
      await p.goto(URL_); await p.click(go, { timeout: 15000 });
      await p.waitForFunction(() => game.state === 'play' && game.p.grounded, null, { timeout: 15000 });
      const x = await p.evaluate(() => game.p.x);
      await p.keyboard.down('ArrowRight'); await p.waitForFunction(x => game.p.x > x + 20, x, { timeout: 15000 }); await p.keyboard.up('ArrowRight');
      ok(`${ed}: starts and moves`, true);
      await p.evaluate(() => { game.coins = 777; }); await p.keyboard.press('k');
      await p.reload(); await p.click(go, { timeout: 15000 });
      ok(`${ed}: save survives a refresh`, await p.evaluate(() => game.coins === 777));
    } catch (e) { ok(`${ed}: plays`, false, e.message); }
    try { // reads only, so it never adds a time
      await p.goto(`${URL_}?world=GLOAM&goal=core&edition=${ed}`); await p.waitForFunction(() => document.querySelector('#runboard td') || document.querySelector('#runboard').textContent.includes('Be the first'), null, { timeout: 15000 });
      ok(`${ed}: leaderboard answers`, true);
    } catch (e) { ok(`${ed}: leaderboard answers`, false, await p.textContent('#runboard').catch(() => e.message)); }
    ok(`${ed}: no page errors`, !errors.length, errors.join('; '));
  }
  await b.close(); console.log('failures', bad); process.exit(bad ? 1 : 0);
})();
