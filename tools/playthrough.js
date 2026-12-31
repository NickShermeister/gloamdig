// Plays whole games with the bot, far faster than real time.
// node tools/playthrough.js <games per style> <base|full> <seed offset>
const { chromium } = require('playwright'), fs = require('fs');
const path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..') + '/', TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamdig-')) + '/';
const copyGame = dir => { fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(ROOT)) if (/\.(js|html)$/.test(f)) fs.copyFileSync(ROOT + f, dir + f); };
const dir = TMP + 'game/';
copyGame(dir);
let g = fs.readFileSync(dir + 'game.js', 'utf8');
g = g.replace('  requestAnimationFrame(frame);\n})();', '  game._x = { step, keys, use, shops, newGame, closePanel, get TOWN() { return TOWN; }, coreRow, goHome };\n})();');
if (!g.includes('game._x')) throw 'inject failed'; fs.writeFileSync(dir + 'game.js', g);
const styles = { careful: { picky: .5, margin: 1.7, greed: 5, gasEye: .6, react: 1, slop: 1.35, shop: 9 }, bold: { picky: .8, margin: 1.15, greed: 3, gasEye: .4, react: 1, slop: 1.15, shop: 5 }, casual: { picky: .35, margin: 1.35, greed: 7, gasEye: .3, react: 0, slop: 1.5, shop: 12 } };
(async () => {
  const b = await chromium.launch(), n = +process.argv[2] || 1, full = process.argv[3] === 'full', off = +process.argv[4] || 0, verbose = false, jobs = [];
  for (const k in styles) for (let s = 1; s <= n; s++) jobs.push([k, s]);
  const out = []; const work = async () => { for (let j; (j = jobs.shift());) { const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + dir + 'index.html'); await p.addScriptTag({ path: path.join(__dirname, 'bot.js') }); try { const r = await p.evaluate(o => runBot(o), { ...styles[j[0]], seed: (j[1] + off) * 101, full, alert: { careful: .2, bold: .05, casual: .02 }[j[0]], maxMin: 420 }); r.style = j[0]; r.errs = errs; out.push(r); } catch (e) { console.log(j, String(e).slice(0, 400)); } await p.close(); } };
  await Promise.all([work(), work(), work(), work()]); await b.close();
  out.sort((a, b) => a.style < b.style ? -1 : a.style > b.style ? 1 : a.seed - b.seed);
  for (const r of out) { console.log(`\n== ${r.style} #${r.seed} total ${r.mins}min trips ${r.trips} deaths ${r.deaths.length} heatMax ${r.heatMax} fights ${r.fights} ejected ${r.ejected} dith ${r.dith} end coins ${r.coins}`, r.errs.length ? r.errs : ''); console.log(` relics ${r.relics} finds ${r.finds} slain ${r.slain} gear ${r.gear} ${r.st} causes ${JSON.stringify(r.deaths.reduce((a, d) => (a[d[2]] = (a[d[2]] || 0) + 1, a), {}))}`); console.log(' first:', r.first.slice(0, verbose ? 8 : 4).join(' | ')); console.log(' depth by min:', JSON.stringify(r.depthBy)); console.log(' events:', r.ev.map(e => `${e[0]}@${e[1]}(${e[2]})`).join(', ')); console.log(' whys', JSON.stringify(r.whys), 'tiers', Object.values(r.tiers).join('')); if (verbose) console.log(' deaths', r.deaths.length, JSON.stringify(r.deaths.slice(0,6)), '\n up', JSON.stringify(r.tier), '\n last', JSON.stringify(r.last)); }
})();
