// In-page bot: plays the real game code with real keys, physics and shops.
window.runBot = (opt) => {
  const G = game, X = G._x, C = CONFIG, T = 48, HH = 17, W = C.world, p = G.p, keys = X.keys, boss = G.boss;
  let seed = opt.seed; Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  X.newGame(!!opt.full); const E = G.ex;
  const w = W.width, D = W.depth, N = w * (D + 1), log = [], ev = [], seen = new Uint8Array(N);
  let time = 0, shopTime = 0, deaths = [], stuck = 0, trips = 0, gasHits = 0, heatMax = 0, ups = {};
  const mins = () => +((time * opt.slop + shopTime) / 60).toFixed(1), M = r => r * W.metresPerTile;
  const hollow = v => v === 0 || v === 6 || v === 7, at = (x, y) => G.tile(x, y), dt = 1 / 120;
  const tx = () => Math.floor(p.x / T), ty = () => Math.floor(p.y / T);
  const press = o => { for (const k of "lrudq") keys[k] = !!o[k]; };
  const tick = o => { press(o); X.step(dt); time += dt; G.parts.length = G.floats.length = G.rings.length = 0; if (G.heat > heatMax) heatMax = G.heat; };
  const idx = (x, y) => (y + 1) * w + x;
  const reveal = () => { const r = Math.max(ty() < 8 ? 7 : 0, G.stat("lamp") * C.tuning.lamp * .85 / T), cx = tx(), cy = ty(), R = Math.ceil(r); for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) if (x >= 0 && x < w && y >= 0 && y < D && (x - cx) ** 2 + (y - cy) ** 2 <= r * r && G.clarity(x, y) > .4) seen[idx(x, y)] = 1; };
  const known = (x, y) => { const v = at(x, y); if (G.pad && x === G.pad.x && y === G.pad.y + 1 && v < 10) return 5; if (hollow(v) || v === 5) return v; if (!seen[idx(x, y)]) return 1; if (v === 4 && ART.hash(x, y, 77) > opt.gasEye) return 1; return v; };
  const digT = y => C.physics.digTime * (1 + y * C.physics.hardnessPerRow) / G.stat("drill") + .08;
  // Dijkstra
  const dist = new Float64Array(N), prev = new Int32Array(N);
  function path(goalFn, max = 1e9) {
    dist.fill(1e9); const heap = [], push = (d, n) => { let i = heap.push([d, n]) - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
    const up = T / (C.physics.maxRise * G.stat("thrusters") * .92), side = .24, dn = T / 400;
    const s = idx(Math.max(0, Math.min(w - 1, tx())), Math.max(-1, ty())); dist[s] = 0; prev[s] = -1; push(0, s);
    while (heap.length) {
      const [d, n] = pop(); if (d > dist[n]) continue; if (d > max) return null;
      const x = n % w, y = (n / w | 0) - 1; if (goalFn(x, y, d)) { let c = n, l = []; while (c >= 0) { l.push(c); c = prev[c]; } l.reverse(); return { cost: d, tiles: l.map(c => [c % w, (c / w | 0) - 1]) }; }
      const go = (nx, ny, c) => { if (nx < 0 || nx >= w || ny < -1 || ny >= D) return; const m = idx(nx, ny); if (d + c < dist[m]) { dist[m] = d + c; prev[m] = n; push(d + c, m); } };
      const hz = v => v === 3 ? 14 : v === 4 ? 14 : 0;
      for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= w || ny < -1 || ny >= D) continue; const v = ny < 0 ? 0 : known(nx, ny);
        if (hollow(v)) go(nx, ny, dy < 0 ? up : dy > 0 ? dn : side);
        else if (v !== 2 && v !== 5 && dy >= 0 && (dy > 0 || !hollow(at(x, y + 1)))) go(nx, ny, digT(ny) + hz(v));
      }
    }
    return null;
  }
  const xk = (gx, o) => { const want = Math.max(-230, Math.min(230, (gx - p.x) * 7)); if (p.vx < want - 14) o.r = 1; else if (p.vx > want + 14) o.l = 1; };
  const guard = o => { // air use
    const h = G.hiss.find(h => Math.hypot(h.x - tx(), h.y - ty()) < 3.6); if (h && h.t < .9 && opt.react) o.q = 1; const wk = G.life.list.find(c => c.kind === "wickling" && Math.hypot(c.x - p.x, c.y - p.y) < 85); if (wk && Math.random() < opt.alert) guard.w = time + .35; if (time < (guard.w || 0)) o.q = 1;
    if (G.heat > 82) guard.v = 1; if (G.heat < 45 || G.air < 2) guard.v = 0; if (guard.v) o.q = 1; return o;
  };
  function hop([nx, ny]) { // returns when tile changes
    const sx = tx(), sy = ty(), t0 = time; const v = ny < 0 ? 0 : at(nx, ny);
    while (tx() === sx && ty() === sy && G.state === "play") {
      if (time - t0 > 6) { stuck++; return false; }
      const o = {}; if (p.dig) { tick(guard(o)); continue; }
      const cx = (sx + .5) * T, floor = !hollow(at(sx, sy + 1)) || sy < -1 && 0;
      if (ny < sy) { if (Math.abs(p.x - cx) < 6) o.u = 1; else if (!floor && p.vy > 0) o.u = 1; xk(cx, o); }
      else if (ny > sy) { if (hollow(v)) { xk(cx, o); if (p.vy > 400) o.u = 1; } else { if (Math.abs(p.x - cx) > 7 && !p.grounded) xk(cx, o); o.d = 1; } }
      else if (hollow(v)) { xk((nx + .5) * T, o); if ((!floor || hollow(at(nx, ny + 1))) && p.y > (sy + 1) * T - HH - 6 && p.vy > -30) o.u = 1; if (p.vy > 200) o.u = 1; }
      else { if (p.grounded) o[nx > sx ? "r" : "l"] = 1; else if (p.vy > 400) o.u = 1; }
      tick(guard(o));
    }
    while (p.dig && G.state === "play") tick(guard({}));
    tick(guard({})); swap();
    if (G.wrecks.some(q => q.x === tx() && q.y === ty()) && G.cargo.length < G.stat("hold")) { X.shops.wreck(); st.salvage++; }
    const rq = G.relics.find(q => q.x === tx() && q.y === ty()); if (rq && !rq.done) { X.shops.relic(); shopTime += 15; X.closePanel(); }
    if (opt.full && E.falling.length) { const f = E.falling[0]; if (f.y === ty() && Math.abs(f.x - tx()) <= 2 && G.items.prop && p.grounded && !p.dig) { X.use("prop"); st.props++; } } reveal(); return true;
  }
  const st = { salvage: 0, props: 0, jobs: 0 };
  const settle = () => { let n = 0; while (G.state === "play" && !p.grounded && n++ < 900) { const o = {}; xk((tx() + .5) * T, o); if (p.vy > 380) o.u = 1; tick(guard(o)); } };
  function visit(id) {
    const b = X.TOWN.find(b => b.id === id), gx = b.x * T; let n = 0;
    while (G.state === "play" && n++ < 6000) { if (Math.abs(p.x - gx) < 30 && p.grounded && p.y < 0) break; const o = {}; xk(gx, o); if (Math.abs(p.x - gx) > 40 ? p.y > -70 : p.vy > 380) o.u = 1; tick(o); }
    shopTime += opt.shop; X.shops[id]();
  }
  const btn = i => { const q = document.querySelectorAll("#pfoot button")[i]; if (q && !q.disabled) q.click(); };
  const value = i => C.ores[i].value;
  const wt = { drill: 1, tank: 1, hold: 1.05, hull: 1.3, thrusters: 1.35, lamp: 1.6, radio: 1.65, air: 1.7 };
  function shop() {
    if (opt.full && G.job) { visit("assay"); const q = document.querySelector('[data-k=give]'); if (q && !q.disabled) q.click(); X.closePanel(); if (!G.job) st.jobs++; }
    if (opt.full && G.cargo.length > 3) { visit("refinery"); for (let k = 0; k < 30; k++) { const q = [...document.querySelectorAll('[data-k^="mix"]')].reverse().find(q => !q.disabled); if (!q) break; q.click(); st.mix = (st.mix || 0) + 1; } for (const k of ["starbit", "jacket", "optics", "props"]) { const q = document.querySelector(`[data-k="make:${k}"]`); if (q && !q.disabled && (k !== "props" || G.items.prop < 4)) { q.click(); st.craft = (st.craft || 0) + 1; } } for (const k of Object.keys(G.alloys)) { let q; while (G.alloys[k] > (C.expansion.recipes.starbit.from[k] && !G.gear.includes("starbit") || k === "cryo" && !G.gear.includes("jacket") ? 1 : 0) && (q = document.querySelector(`[data-k="sell:${k}"]`))) q.click(); } X.closePanel(); }
    if (G.cargo.length || opt.full && !G.job) { visit("assay"); btn(0); if (G.state === "panel" && G.cargo.length) { const q = [...document.querySelectorAll("#pfoot button")].find(q => /Sell every/.test(q.textContent)); if (!document.querySelector("#pfoot button").textContent.startsWith("Keep") && q && !q.disabled) q.click(); } if (opt.full && !G.job && G.deepest > 60) { if (G.state !== "panel") X.shops.assay(); const i = G.board.findIndex(b => b.kind === "ore"), q = document.querySelector(`[data-k="take:${i}"]`); if (q && !q.disabled && G.coins > 300) q.click(); } if (G.state === "panel") X.closePanel(); }
    visit("fuel"); btn(0); if (G.state === "panel") X.closePanel();
    visit("fab"); btn(0);
    for (const r of C.relics) { const q = document.querySelector(`[data-k="p:${r.id}"]`); if (q && !q.disabled) q.click(); }
    for (let n = 0; n < 30; n++) {
      const reserve = G.stat("tank") * .5, o = Object.entries(C.upgrades).filter(([k, u]) => G.up[k] + 1 < u.costs.length).map(([k, u]) => [k, u.costs[G.up[k] + 1], u.costs[G.up[k] + 1] * (k === "air" && G.deepest > C.heat.from - 40 ? .95 : wt[k])]).sort((a, b) => a[2] - b[2])[0];
      if (!o || G.coins - reserve < o[1]) break; const q = document.querySelector(`[data-k="u:${o[0]}"]`); if (!q || q.disabled) break; q.click(); ups[o[0] + G.up[o[0]]] = mins(); if (G.up[o[0]] === C.upgrades[o[0]].costs.length - 1 && !ev.some(e => e[0] === "first max upgrade")) ev.push(["first max upgrade", mins(), M(G.deepest)]);
    }
    const buy = (k, want) => { let n = 0; while ((G.items[k] || 0) < want && G.coins > C.items[k].price * 3 && n++ < 9) { const q = document.querySelector(`[data-k="i:${k}"]`); if (!q || q.disabled) break; q.click(); } };
    buy("recall", 1); buy("patch", 2); if (G.deepest > 120) buy("pad", 1); if (G.deepest > C.heat.from + 60) buy("thermal", 1); if (G.cores.length === W.coreRows.length) { buy("quarry", 3); buy("charge", 4); buy("patch", 6); }
    if (opt.full) buy("prop", 4); X.closePanel(); visit("fuel"); btn(0); if (G.state === "panel") X.closePanel();
  }
  const coreAt = i => { const y = X.coreRow(i); for (let x = 0; x < w; x++) if (G.tile(x, y) === 200 + i) return [x, y]; return null; };
  let bad = null, dith = 0;
  const bossReady = () => G.cores.length === W.coreRows.length && !G.bossDead && G.up.hull >= 3 && G.up.drill >= 3;
  let ejected = 0;
  const low = () => Math.min(...G.cargo.map(value)), typAt = y => Math.max(...C.ores.map(o => o.value * Math.exp(-(((y + 12 - o.peak) / o.spread) ** 2))));
  const swap = () => { for (let k = 0; k < 6; k++) { const l = G.loose.filter(q => q.x === tx() && q.y === ty() && !q.wait); if (!l.length || G.cargo.length < G.stat("hold") || Math.max(...l.map(q => value(q.ore))) <= low()) return; G.eject(); ejected++; tick({}); tick({}); } };
  const trace = (w, need, h, gl) => { if (opt.trace && trips >= opt.trace && trips < opt.trace + 3) (window.TR = window.TR || []).push(`${trips} ${w} at ${tx()},${ty()} fuel ${G.fuel.toFixed(1)}/${G.stat('tank')} need ${need.toFixed(1)} home ${h ? h.cost.toFixed(1) + 's/' + h.tiles.length : 'none'} cargo ${G.cargo.length}/${G.stat('hold')} pad ${G.pad ? G.pad.x + ',' + G.pad.y : '-'} goal ${gl} coins ${G.coins} deepest ${G.deepest}`); };
  function trip() {
    trips++; const t0 = mins(), c0 = G.coins, d0 = G.deepest, fuel0 = G.stat("tank"); let maxR = 0, why = "", goal = null, digs = 0;
    if (G.pad) { visit("tele"); btn(0); if (G.state === "panel") X.closePanel(); reveal(); } else { visit("tele"); X.closePanel(); let n = 0; const gx = (G.coins < 60 && trips > 3 ? [2.5, 9.5, 15.5, 21.5, 27.5, 34.5][trips % 6] : 9.5) * T; while (Math.abs(p.x - gx) > 20 && n++ < 6000) { const o = {}; xk(gx, o); if (p.y > -70) o.u = 1; tick(o); } reveal(); }
    settle(); const vis = {}, skip = new Set();
    for (let n = 0; n < 6000 && G.state === "play"; n++) {
      if (ty() < -1) settle(); const y = ty(); if (y > maxR) maxR = y;
      if (opt.full && E.foe) { if (!fight2()) break; goal = null; continue; }
      if (boss.inside() && !G.bossDead && y >= boss.top) return fight() ? "boss" : "boss-lost";
      const hoT = G.pad ? path((x, yy) => yy < 0 || (x === G.pad.x && yy === G.pad.y)) : path((x, yy) => yy < 0); // way home
      const share = Math.min(1, G.cargo.reduce((a, i) => a + C.ores[i].weight, 0) / G.stat("hold")); const need = hoT ? hoT.cost * C.fuel.moving * (1 + share * C.load.extraFuel) * opt.margin + 1.5 : 1e9;
      if (G.hull < G.stat("hull") * .5 && G.items.patch) X.use("patch");
      if (G.heat > 88 && G.air < 5 && G.items.thermal) X.use("thermal");
      why = G.fuel < need ? "fuel" : G.cargo.length >= G.stat("hold") && low() >= typAt(y) * opt.picky ? "full" : G.hull < G.stat("hull") * .3 ? "hull" : G.heat > 97 ? "heat" : "";
      if (why && y >= 0) { trace(why, need, hoT); break; } if (n % 25 === 0) trace('..', need, hoT, goal);
      { const k = tx() + "," + y; if ((vis[k] = (vis[k] || 0) + 1) > 14 && goal) { skip.add(goal[0] + "," + goal[1]); goal = null; for (const q in vis) vis[q] = 0; dith++; } }
      if (goal && (tx() === goal[0] && y === goal[1] || (goal[2] === "ore" && hollow(at(goal[0], goal[1]))))) goal = null;
      if (!goal) {
        const here = C.ores.map(o => o.value * Math.exp(-(((y - o.peak) / o.spread) ** 2))), typ = Math.max(...here);
        let ci = W.coreRows.findIndex((r, i) => !G.cores.includes(i) && Math.abs(X.coreRow(i) - Math.max(y, 0)) < 28), core = ci >= 0 && coreAt(ci);
        const grd = opt.full && E.rooms.find(r => !G.slain.includes(r.i) && y >= r.row - 24 && y < r.row + 24 && G.up.drill >= (r.i ? 3 : 1) && G.up.hull >= (r.i ? 3 : 1) && G.hull > G.stat("hull") * .7);
        const rel = G.relics.find(q => !q.done && Math.abs(q.y - y) < 18 && y >= 0), wr = G.wrecks.find(q => Math.abs(q.y - y) < 40 && G.cargo.length < G.stat("hold"));
        if (core) goal = [...core, "core"]; else if (wr && wr !== bad) { goal = [wr.x, wr.y, "wreck"]; bad = wr; } else if (rel && rel !== bad) { goal = [rel.x, rel.y, "relic"]; bad = rel; } else if (grd) goal = [grd.x0 + 2, grd.y1 - 1, "guard"];
        else { let best = null; path((x, yy, d) => { if (yy >= 0 && seen[idx(x, yy)] && !skip.has(x + "," + yy)) { const v = at(x, yy); if (v >= 100 && v < 200) { if (!best || best[2] < 1e6) best = [x, yy, 1e6]; } else if (v >= 10 && v < 100) { const s = value(v - 10) / (d + .8); if (value(v - 10) >= typ * .3 && (G.cargo.length < G.stat("hold") || value(v - 10) > low() * 1.2) && (!best || s > best[2])) best = [x, yy, s]; } } return false; }, opt.greed); if (best) goal = [best[0], best[1], "ore"]; }
        if (!goal) { const miss = W.coreRows.findIndex((r, i) => !G.cores.includes(i)); let row = y < 0 || y < maxR - 5 ? Math.max(1, Math.min(G.deepest, Math.max((!G.pad && G.coins < 60 ? Math.min(d0, 12 + trips % 5 * 6) : (log.at(-1) || {}).coins === 0 && !G.pad ? d0 * .5 | 0 : d0) - 2, 1))) : y + 3; if (row <= y) row = y + 3; if (!bossReady()) row = Math.min(row, boss.top - 3); if (G.cores.length < 5 && miss >= 0) row = Math.min(row, Math.max(X.coreRow(miss), y < X.coreRow(miss) ? 0 : row)); if (row <= y) row = y + (y < boss.top - 4 ? 1 : 0); const q = path((x, yy) => yy === row && (yy !== y || Math.abs(x - tx()) > 5)); if (!q) { why = "blocked"; break; } goal = [...q.tiles.at(-1), "down"]; }
      }
      const q = path((x, yy) => x === goal[0] && yy === goal[1]); if (!q || q.tiles.length < 2) { goal = null; if (!q) { if (G.items.charge && y > 0) { settle(); X.use("charge"); } else { why = "blocked"; break; } } continue; }
      if (!hop(q.tiles[1])) { goal = null; if (stuck > 60) { why = "stuck"; break; } settle(); }
    }
    const res = G.state === "play" ? home() : "dead"; if (maxR > 0) log.push({ n: trips, t0, len: +(mins() - t0).toFixed(1), m: M(maxR), why, tank: fuel0, res, coins: 0 }); return res;
  }
  function home() {
    if (ty() < 0) return "ok"; settle(); if (G.state !== "play") return "dead";
    if (G.items.pad && at(tx(), ty() + 1) < 10 && ty() > (G.pad ? G.pad.y + 45 : 90) && p.grounded && !p.dig) { X.use("pad"); if (!ev.some(e => e[0] === "first pad")) ev.push(["first pad", mins(), M(ty())]); }
    for (let n = 0; n < 3000 && G.state === "play"; n++) {
      if (ty() < 0) return "ok"; if (G.pad && tx() === G.pad.x && ty() === G.pad.y) { settle(); if (ty() === G.pad.y) { X.shops.pad(); settle(); return "pad"; } }
      const q = path((x, y) => y < 0 || (G.pad && x === G.pad.x && y === G.pad.y)); if (!q || (n > 5 && G.fuel < q.cost * C.fuel.moving) || stuck > 80) { stuck = 0; if (G.items.recall) { X.use("recall"); settle(); return "recall"; } if (!q) { G.fuel = 0; tick({}); return "dead"; } }
      hop(q.tiles[1]);
    }
    return G.state === "play" ? "ok" : "dead";
  }
  function fight2() {
    const f = E.foe, t0 = time, n0 = G.slain.length; let lag = 0, act = {}, bt = 0, h0 = G.hull;
    while (E.foe && G.state === "play" && time - t0 < 200) {
      if ((lag -= dt) <= 0) {
        lag = .12 + Math.random() * .16; act = {}; const F = E.foe;
        if (F.parts) { const q = F.parts.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; act[q.x > p.x ? "r" : "l"] = 1; if (q.y < p.y - 6 && p.vy > -170) act.u = 1; else if (p.vy > 130) act.u = 1; if (F.mode === "live" && G.air > 8) act.q = 1; }
        else { const dx = F.x - p.x; if (F.mode === "inhale") { act[dx > 0 ? "l" : "r"] = 1; act.q = Math.abs(dx) < 170; } else act[dx > 0 ? "r" : "l"] = 1; if (F.shots.some(s => Math.hypot(s.x - p.x, s.y - p.y) < 90) && Math.random() < .7) act.q = 1; }
        if (G.hull < G.stat("hull") * .4 && G.items.patch) X.use("patch");
        if (time - bt > 2 && G.items.charge) { bt = time; X.use("charge"); }
      }
      tick(act);
    }
    ev.push([(G.slain.length > n0 ? "beat " : "lost to ") + f.name, mins(), (time - t0 | 0) + "s hull " + Math.max(0, h0 | 0) + ">" + Math.max(0, G.hull | 0)]); return G.state === "play";
  }
  let fights = 0, fightT = 0;
  function fight() {
    fights++; const t0 = time; let mode = "", lag = 0, act = {}, bombT = 0;
    while (!G.bossDead && G.state === "play" && time - t0 < 240) {
      if ((lag -= dt) <= 0) { // decide with human-ish delay
        lag = .12 + Math.random() * .16; const b = boss, dx = b.x - p.x, open = b.mode === "open", away = dx > 0 ? "l" : "r", to = dx > 0 ? "r" : "l"; act = {};
        if (open) act[to] = 1; else if (b.mode === "slam") act[p.x < 400 ? "r" : p.x > 1330 ? "l" : away] = 1;
        if (Math.random() < .75 && (b.shards.some(q => !q.mine && Math.hypot(q.x - p.x, q.y - p.y) < 140) || b.pulse && !b.pulse.hit) || G.heat > 80) act.q = 1;
        if (G.hull < G.stat("hull") * .4 && G.items.patch) X.use("patch");
        if (open && Math.abs(dx) < 150 && time - bombT > 1.2) { bombT = time; if (G.items.quarry) X.use("quarry"); else if (G.items.charge) X.use("charge"); }
      }
      tick(act);
    }
    fightT = time - t0; ev.push([G.bossDead ? "boss beaten" : "boss lost", mins(), +fightT.toFixed(0) + "s hull left " + Math.max(0, G.hull | 0) + "/" + G.stat("hull") + " tiers " + Object.values(G.up).join("")]);
    if (G.bossDead) { G.items.recall ? X.use("recall") : X.goHome(); settle(); } return G.bossDead;
  }
  const w0 = performance.now(); let coresN = 0;
  while (mins() < opt.maxMin && performance.now() - w0 < 240000) {
    const r = trip(); stuck = 0;
    if (G.state === "panel") { const why = document.querySelector("#ptitle").textContent; deaths.push([mins(), M(ty()), why]); btn(0); settle(); }
    while (coresN < G.cores.length) ev.push(["core " + ++coresN, mins(), M(G.deepest)]);
    const c = G.coins; if (ty() >= 0 && G.state === "play") { X.goHome(); settle(); }
    const inCargo = G.cargo.reduce((a, i) => a + value(i), 0); if (log.length) log.at(-1).coins = inCargo;
    if (G.bossDead && G.cores.length === W.coreRows.length) { ev.push(["finished", mins(), M(G.deepest)]); break; }
    shop();
  }
  const by = {}; for (const m of [5, 10, 20, 30, 45, 60, 90, 120, 180]) { const l = log.filter(q => q.t0 <= m); by[m] = Math.max(0, ...l.map(q => q.m)); }
  return { dith, st: JSON.stringify(st), relics: G.built.length + " built, " + G.found.length + "/" + G.relics.filter(q => q.id).length + " of " + G.relics.length + " ruins", finds: G.finds, slain: G.slain.length, gear: G.gear.join(), ejected, seed: opt.seed, mins: mins(), trips, first: log.slice(0, 8).map(l => `${l.m}m/${l.len}min/${l.coins}c/${l.why}`), depthBy: by, ev, deaths, fights, heatMax: heatMax | 0, tiers: { ...G.up }, coins: G.coins, whys: log.reduce((a, l) => (a[l.why] = (a[l.why] || 0) + 1, a), {}), tier: Object.fromEntries(Object.entries(ups).filter(([k]) => /drill|tank/.test(k))), last: log.slice(-3) };
};
