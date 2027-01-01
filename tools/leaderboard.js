// Runs the leaderboard server locally and checks it, then plays a run through to it. node tools/leaderboard.js
// First time: npm install in the server folder.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8791, API = `http://127.0.0.1:${PORT}`, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamdig-board-'));
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : x); }, sleep = n => new Promise(r => setTimeout(r, n));
const srv = spawn(process.execPath, [path.join(ROOT, 'server/node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', PORT, '--ip', '127.0.0.1', '--persist-to', TMP, '--var', 'ADMIN_KEY:test-key'], { cwd: path.join(ROOT, 'server'), env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, detached: true });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const stop = () => { try { process.kill(-srv.pid); } catch (e) { /* gone */ } };
const req = async (p, o = {}) => { const r = await fetch(API + p, o), t = await r.text(); let d; try { d = JSON.parse(t); } catch (e) { d = t; } return { s: r.status, d, h: r.headers }; };
const core = (o = {}) => { const ms = o.ms ?? 300000; return { run: 'run-' + Math.random().toString(16).slice(2, 12), name: 'Ada', goal: 'core', edition: 'base', world: 'GLOAM', version: 'ABCDE', ms, splits: [{ name: 'Core 1', t: ms }], ...o }; };
const post = (o, ip = 'x') => req('/times', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: typeof o === 'string' ? o : JSON.stringify(o) });
const list = (q = '') => req('/times?goal=core&edition=base&world=GLOAM&version=ABCDE' + q), admin = (p, method = 'GET', key = 'test-key', ip = 'adm') => req(p, { method, headers: { authorization: 'Bearer ' + key, 'cf-connecting-ip': ip } });
(async () => {
  for (let i = 0; ; i++) { try { await fetch(API + '/admin'); break; } catch (e) { if (i > 100) throw Error('server did not start\n' + log); await sleep(300); } }
  ok('starts empty', (await list()).d.total === 0);
  const a = core({ ms: 300000 }); let r = await post(a, '1'); ok('accepts a run', r.s === 201 && r.d.rank === 1, JSON.stringify(r));
  ok('readable from any page', r.h.get('access-control-allow-origin') === '*');
  r = await post(a, '1'); ok('same run counts once', r.s === 200 && r.d.total === 1);
  r = await post(core({ name: 'Bo', ms: 250000 }), '2'); ok('faster run ranks first', r.d.rank === 1 && r.d.total === 2);
  await post(core({ name: ' ADA ', ms: 400000 }), '1'); r = await list(); ok('best time per name', r.d.total === 2 && r.d.times.map(t => t.name + t.ms).join() === 'Bo250000,Ada300000', JSON.stringify(r.d));
  ok('only name, time and date are public', Object.keys(r.d.times[0]).sort().join() === 'at,ms,name');
  await post(core({ world: 'OTHER' }), '2'); ok('worlds are separate', (await list()).d.total === 2);
  const no = { 'too fast': { ms: 5000 }, 'no name': { name: '  ' }, 'long name': { name: 'x'.repeat(17) }, 'bad goal': { goal: 'toString' }, 'bad world': { world: "A' OR 1" }, 'fraction': { ms: 30000.5 }, 'text time': { ms: '300000' }, 'no splits': { splits: [] }, 'splits disagree': { splits: [{ name: 'Core 1', t: 1 }] }, 'odd split': { splits: [{ name: '<b>', t: 1 }, { name: 'Core 1', t: 300000 }] }, 'null split': { splits: [null] }, 'signal without cores': { goal: 'signal', ms: 9e6, splits: [{ name: 'Signal', t: 9e6 }] } };
  for (const k in no) { r = await post(core(no[k]), '3'); ok('refuses ' + k, r.s === 400 && r.d.error, JSON.stringify(r.d)); }
  ok('refuses nonsense', (await post('{oops', '3')).s === 400 && (await post('null', '3')).s === 400 && (await post('x'.repeat(5000), '3')).s === 413);
  let last; for (let i = 0; i < 11; i++) last = await post(core({ world: 'SPAM' }), '4'); ok('limits floods', last.s === 429);
  ok('admin needs the password', (await admin('/recent', 'GET', 'nope')).s === 401 && (await req('/times/1', { method: 'DELETE' })).s === 401);
  const all = (await admin('/recent')).d.times, bo = all.find(t => t.name === 'Bo'); r = await admin('/times/' + bo.id, 'DELETE'); ok('admin can delete', r.d.deleted === true && (await list()).d.total === 1, JSON.stringify(r));
  for (let i = 0; i < 12; i++) last = await admin('/recent', 'GET', 'guess' + i, 'bad'); ok('password guessing is limited', last.s === 429 && (await admin('/recent', 'GET', 'test-key', 'bad')).s === 429 && (await admin('/recent')).s === 200);

  // the real game, pointed at this server
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 860 } }), errors = []; p.on('pageerror', e => errors.push(e.stack));
  await p.route('**/config.js', f => f.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').replace(/leaderboard: ".*"/, `leaderboard: "${API}/"`) }));
  const url = 'file://' + ROOT + '/index.html?world=GLOAM&goal=core&edition=full', w = n => p.waitForTimeout(n);
  await p.goto(url); await p.waitForFunction(() => document.querySelector('#runboard').textContent.includes('Be the first'), null, { timeout: 8000 }); ok('title shows an empty board', true);
  await p.click('#rungo'); await w(300);
  const finish = async ago => { await p.evaluate(ago => { const x = 15, y = 60; game.run.startedAt = Date.now() - ago; for (let j = 0; j < 3; j++) for (let i = -1; i < 2; i++) game.setTile(x + i, y + j, 1); game.setTile(x, y, 0); game.setTile(x, y + 1, 200); game.p.dig = null; game.p.x = (x + .5) * 48; game.p.y = (y + 1) * 48 - 17; game.p.vx = game.p.vy = 0; }, ago); await p.keyboard.down('ArrowDown'); await p.waitForSelector('#sendtime', { timeout: 8000 }); await p.keyboard.up('ArrowDown'); };
  await finish(600000); await p.fill('#sendname', '<b>Kim</b>'); await p.press('#sendname', 'Enter'); await p.waitForFunction(() => document.querySelector('#sendnote').textContent.includes('number 1 of 1'), null, { timeout: 8000 }); ok('game submits a run', true);
  await p.waitForSelector('#sendboard td'); ok('names are shown as plain text', (await p.textContent('#sendboard')).includes('1. <b>Kim</b>') && !await p.$('#sendboard b')); await p.screenshot({ path: TMP + '/sent.png' });
  await p.keyboard.press('Escape'); await w(100); await p.evaluate(() => { game.save(); game.over = true; }); await p.goto(url); await p.waitForSelector('#runboard td', { timeout: 8000 }); ok('title finds the same board', (await p.textContent('#runboard')).includes('Kim')); await p.screenshot({ path: TMP + '/title.png' });
  await p.click('#runresume'); await w(300); await p.keyboard.press('p'); await p.click('#pfoot button:has-text("Run result")'); await w(200); ok('a sent run stays sent', await p.isHidden('#sendtime'));
  await p.route(API + '/**', f => f.abort()); await p.click('#pfoot button:has-text("Run it again")'); await w(300); await finish(500000); await p.fill('#sendname', 'Kim'); await p.click('#sendgo'); await p.waitForFunction(() => document.querySelector('#sendnote').textContent.includes("Can't reach"), null, { timeout: 8000 }); ok('server down: says so, can retry', await p.isEnabled('#sendgo')); await p.keyboard.press('Escape'); await w(100); ok('server down: game plays on', await p.evaluate(() => game.state === 'play'));
  ok('no page errors', !errors.length, errors.join('\n'));
  await p.unroute(API + '/**'); await p.goto(API + '/admin'); await p.fill('#k', 'test-key'); await p.click('#f button'); await p.waitForSelector('#t tr'); await p.screenshot({ path: TMP + '/admin.png' });
  const rows = await p.locator('#t tr').count(); await p.click('#t tr:first-child button'); await p.click('#t tr:first-child button'); await p.waitForFunction(n => document.querySelectorAll('#t tr').length === n - 1, rows, { timeout: 5000 }); ok('admin page deletes', true);
  await b.close(); console.log('screenshots in', TMP + '/'); console.log('failures', bad); stop(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); stop(); process.exit(1); });
