/* FAULT LINES, the expansion. Only active when game.full is true.
   Cave-ins and props, the refinery, timed contracts, and two core guardians.
   Numbers are in config.js under `expansion`. */
window.makeExpansion = (game, api) => {
  const C = window.CONFIG, X = C.expansion, W = C.world, A = window.ART, T = A.T;
  const { keys, hurt, burst, tone, boom, say, ring, float, jingle, panel, bind, money, swatch, spend, closePanel, solid, hollow, shops, coreRow, addHeat, nth } = api;
  const EMPTY = 0, SOIL = 1, BOULDER = 2, FOUND = 5, CAVE = 6, ORE = 10, TREASURE = 100;
  const ex = { falling: [], foe: null };
  const under = () => game.p.y >= 0, ptile = () => [Math.floor(game.p.x / T), Math.floor(game.p.y / T)];

  /* ---------- cave-ins ---------- */
  const propAt = (x, y) => game.props.some(q => q.x === x && q.y === y && solid(x, y + 1));
  const roofed = (x, y) => game.tile(x, y) === EMPTY && solid(x, y - 1) && !propAt(x, y);
  function span(x, y) { // unsupported stretch of dug tunnel around x
    if (!roofed(x, y)) return null; let a = x, b = x;
    while (roofed(a - 1, y)) a--; while (roofed(b + 1, y)) b++;
    return b - a + 1 >= X.caveIn.span ? [a, b] : null;
  }
  const canDrop = v => v === SOIL || v === BOULDER || (v >= ORE && v < TREASURE);
  const special = (x, y) => (game.pad && game.pad.x === x && (game.pad.y === y)) || game.wrecks.some(q => q.x === x && q.y === y) || game.relics.some(q => q.x === x && q.y === y) || (game.job && game.job.kind === "crate" && game.job.x === x && game.job.y === y);
  ex.disturb = (x, y) => {
    if (!game.full || y < X.caveIn.from || ex.fighting()) return;
    const s = span(x, y); if (!s) return;
    const mid = Math.round((s[0] + s[1]) / 2 + (Math.random() - .5) * 2);
    if (ex.falling.some(q => q.y === y && q.x >= s[0] && q.x <= s[1]) || !canDrop(game.tile(mid, y - 1)) || special(mid, y)) return;
    ex.falling.push({ x: mid, y, t: X.caveIn.warning }); tone(70, X.caveIn.warning, "sawtooth", .14, 45);
    say("The roof is giving way! Move, or set a prop with 8.");
  };
  function collapse(q) {
    if (!span(q.x, q.y)) return; const v = game.tile(q.x, q.y - 1); if (!canDrop(v)) return;
    let y = q.y; while (y < W.depth - 1 && !solid(q.x, y + 1)) y++;
    game.setTile(q.x, q.y - 1, EMPTY); boom(); game.shake = 9; burst((q.x + .5) * T, (q.y + .5) * T, "#8a97ad", 24, 200);
    const p = game.p, hit = Math.abs(p.x - (q.x + .5) * T) < T / 2 + 14 && p.y > (q.y - 1) * T && p.y - 17 < (y + 1) * T;
    // never bury the drone, the pad, a wreck or a terminal: the block shatters instead
    if (!hit && !special(q.x, y)) { game.setTile(q.x, y, v === BOULDER ? SOIL : v); game.props = game.props.filter(k => k.x !== q.x || k.y !== y); }
    if (hit) hurt(X.caveIn.damage + q.y * X.caveIn.damagePerRow, "Buried by a cave-in.", { impact: true });
  }
  ex.useProp = () => {
    const [x, y] = ptile();
    if (!under() || !game.p.grounded || game.p.dig || !solid(x, y + 1)) return say("Stand still on solid ground underground to set a prop."), false;
    if (game.tile(x, y) !== EMPTY || propAt(x, y)) return say("No prop needed here. Natural caves hold themselves up."), false;
    game.props.push({ x, y }); float("Prop set", "#ffd27a"); tone(320, .1, "square", .1); return true;
  };

  /* ---------- refinery ---------- */
  const names = need => Object.entries(need).map(([k, n]) => `${n} ${(C.ores.find(o => o.id === k) || X.alloys[k]).name}`).join(" + ");
  const oreIdx = id => C.ores.findIndex(o => o.id === id);
  const have = k => X.alloys[k] ? game.alloys[k] || 0 : (game.stock[k] || 0) + game.cargo.filter(i => i === oreIdx(k)).length;
  const enough = need => Object.entries(need).every(([k, n]) => have(k) >= n);
  function pay(need) {
    for (const [k, n] of Object.entries(need)) for (let i = 0; i < n; i++) {
      if (X.alloys[k]) game.alloys[k]--; else if (game.stock[k] > 0) game.stock[k]--; else game.cargo.splice(game.cargo.indexOf(oreIdx(k)), 1);
    }
  }
  shops.refinery = () => {
    const stock = Object.entries(game.stock).filter(([, n]) => n > 0).map(([k, n]) => `${swatch(C.ores[oreIdx(k)])}${C.ores[oreIdx(k)].name} × ${n}`).join(" &nbsp; ");
    const al = Object.entries(X.alloys).map(([k, a]) => `<div class="card"><b>${swatch(a)}${a.name}</b><small>${names(a.from)}</small><small>You have ${game.alloys[k] || 0}, worth ${money(a.value)} each</small><button data-k="mix:${k}" ${enough(a.from) ? "" : "disabled"}>Refine one</button>${game.alloys[k] ? `<button data-k="sell:${k}">Sell one<em>${money(a.value)}</em></button>` : ""}</div>`).join("");
    const cr = Object.entries(X.recipes).map(([k, r]) => { const done = r.gear && game.gear.includes(k); return `<div class="card"><b>${r.name}</b><small>${r.blurb}</small><small>${names(r.from)}</small><button data-k="make:${k}" ${!done && enough(r.from) ? "" : "disabled"}>${done ? "Installed" : "Craft"}</button></div>`; }).join("");
    panel("Refinery", `<p>Refine ore into alloys worth more than their parts, or craft with them. Ore in your cargo bay counts too.</p><p class="note">Stockpile: ${stock || "empty"}</p><h3>Alloys</h3><div class="cards">${al}</div><h3>Workshop orders</h3><div class="cards">${cr}</div>`,
      [["Store all cargo", () => { game.cargo.forEach(i => game.stock[C.ores[i].id] = (game.stock[C.ores[i].id] || 0) + 1); game.cargo = []; shops.refinery(); }, !game.cargo.length], ["Load stockpile", () => { for (const k in game.stock) while (game.stock[k] > 0 && game.cargo.length < game.stat("hold")) { game.stock[k]--; game.cargo.push(oreIdx(k)); } shops.refinery(); }, !stock || game.cargo.length >= game.stat("hold")]]);
    bind(id => {
      const [t, k] = id.split(":"), y = document.getElementById("pbody").scrollTop;
      if (t === "mix" && enough(X.alloys[k].from)) { pay(X.alloys[k].from); game.alloys[k] = (game.alloys[k] || 0) + 1; tone(500, .2, "triangle", .2, 900); }
      if (t === "sell" && game.alloys[k] > 0) { game.alloys[k]--; game.coins += X.alloys[k].value; tone(660, .1); }
      if (t === "make") { const r = X.recipes[k]; if (enough(r.from) && !(r.gear && game.gear.includes(k))) { pay(r.from); if (r.gear) game.gear.push(k); else game.items[r.item] = (game.items[r.item] || 0) + r.count; jingle(); } }
      shops.refinery(); document.getElementById("pbody").scrollTop = y;
    });
  };

  /* ---------- timed contracts ---------- */
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function offer(kind) {
    const J = X.contracts, reach = Math.max(40, game.deepest);
    if (kind === "ore") {
      const ok = C.ores.map((o, i) => i).filter(i => C.ores[i].peak <= reach + 30), ore = ok.slice(-3)[Math.random() * Math.min(3, ok.length) | 0], o = C.ores[ore];
      const qty = Math.min(3 + (Math.random() * 4 | 0), Math.floor(game.stat("hold") * .7));
      return { kind, ore, qty, given: 0, left: Math.round(J.baseTime + o.peak * J.timePerRow), reward: Math.round(o.value * qty * J.orePay / 10) * 10 };
    }
    let x = 0, y = 0; // somewhere plain, not under a building or in a guarded chamber
    for (let i = 0; i < 400; i++) { x = 2 + Math.floor(Math.random() * (W.width - 4)); y = Math.floor(20 + Math.random() * Math.min(reach + 15, W.depth - 60)); if (game.tile(x, y) === SOIL && !ex.rooms.some(r => Math.abs(r.row - y) < 14)) break; }
    return { kind, x, y, got: false, left: Math.round(J.baseTime + y * J.timePerRow), reward: Math.round((J.cratePay + y * y * J.cratePayPerRow2) / 10) * 10 };
  }
  const describe = j => j.kind === "ore" ? `Deliver ${j.qty} ${C.ores[j.ore].name}` : `Recover a lost crate at ${(j.y + 1) * W.metresPerTile} m`;
  const deposit = j => Math.round(j.reward * X.contracts.deposit);
  ex.jobLine = () => { const j = game.job; return !game.full || !j ? "" : `${describe(j)}${j.kind === "ore" ? ` (${j.given}/${j.qty})` : j.got ? " (aboard)" : ""}  ${mmss(j.left)}`; };
  ex.boardHtml = () => {
    if (!game.full) return ""; const j = game.job;
    if (j) { const n = j.kind === "ore" ? Math.min(j.qty - j.given, game.cargo.filter(i => i === j.ore).length) : j.got ? 1 : 0; return `<h3>Timed contract</h3><div class="card"><b>${ex.jobLine()}</b><small>Pays ${money(j.reward)} plus your ${money(j.paid)} deposit back.</small><button data-k="give" ${n ? "" : "disabled"}>${j.kind === "ore" ? `Hand over ${n}` : "Hand over the crate"}</button></div>`; }
    if (!game.board.length || game.clock > game.boardAt) { game.board = nth("board", () => [offer("ore"), offer("crate"), offer(Math.random() < .5 ? "ore" : "crate")]); game.boardAt = game.clock + X.contracts.refresh; }
    return `<h3>Timed contracts</h3><p>The clock runs only while you're flying. Miss it and you lose the deposit.</p><div class="cards">${game.board.map((b, i) => `<div class="card"><b>${describe(b)}</b><small>Pays ${money(b.reward)}. Time limit ${mmss(b.left)}.</small><button data-k="take:${i}" ${game.coins < deposit(b) ? "disabled" : ""}>Accept<em>deposit ${money(deposit(b))}</em></button></div>`).join("")}</div>`;
  };
  ex.boardBind = reopen => bind(id => {
    const [t, i] = id.split(":"), j = game.job;
    if (t === "take" && !j) { const b = game.board[+i], d = deposit(b); if (!spend(d)) return; game.job = { ...b, paid: d }; game.board = []; if (b.kind === "crate" && !hollow(game.tile(b.x, b.y)) && game.tile(b.x, b.y) !== FOUND) game.setTile(b.x, b.y, SOIL); }
    if (t === "give" && j) {
      if (j.kind === "ore") while (j.given < j.qty && game.cargo.includes(j.ore)) { game.cargo.splice(game.cargo.indexOf(j.ore), 1); j.given++; }
      if (j.kind === "ore" ? j.given >= j.qty : j.got) { game.coins += j.reward + j.paid; game.job = null; game.board = []; game.jobs++; jingle(); say(`Contract complete: ${money(j.reward)}.`); }
    }
    reopen();
  });

  /* ---------- guardians ---------- */
  ex.rooms = X.guardians.map((q, i) => ({ ...q, i, row: coreRow(q.core), x0: 10, x1: 25, y0: coreRow(q.core) - 9, y1: coreRow(q.core) }));
  ex.guards = core => game.full && ex.rooms.find(r => r.core === core && !game.slain.includes(r.i));
  ex.carve = m => ex.rooms.forEach(r => {
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) m[y * W.width + x] = CAVE;
    for (let x = r.x0 - 1; x <= r.x1 + 1; x++) m[(r.y1 + 1) * W.width + x] = FOUND;
  });
  ex.fighting = () => !!ex.foe;
  const box = r => [r.x0 * T, (r.x1 + 1) * T, r.y0 * T, (r.y1 + 1) * T];
  function begin(r) {
    const [X0, X1, Y0, Y1] = box(r), cx = (X0 + X1) / 2;
    ex.falling = [];
    ex.foe = { r, name: r.name, max: r.health, t: 0, mode: "rest", shots: [], bombs: [], grace: 1, flash: 0 };
    if (r.kind === "bellows") Object.assign(ex.foe, { hp: r.health, x: cx, y: Y1 - 52 });
    else ex.foe.parts = [0, 1, 2].map(i => ({ x: X0 + (i + 1) * (X1 - X0) / 4, y: Y0 + 120 + i % 2 * 150, hp: r.health / 3, gx: 0, gy: 0, t: 0 }));
    say(r.hint); tone(90, 1.2, "sawtooth", .25, 45); game.shake = 10;
  }
  const total = f => f.parts ? f.parts.reduce((a, q) => a + Math.max(0, q.hp), 0) : Math.max(0, f.hp);
  ex.bar = () => ex.foe && { name: ex.foe.name, share: total(ex.foe) / ex.foe.max };
  const power = () => game.stat("drill") * C.tuning.drillSpeed * C.boss.drillDamage;
  const strike = (n, why, o) => { const f = ex.foe; if (!f || f.grace > 0) return; f.grace = .8; hurt(n, why, o); };
  ex.throwBomb = it => { ex.foe.bombs.push({ x: game.p.x, y: game.p.y, vx: game.p.vx + game.p.face * 220, vy: -160, t: 1.2, it }); tone(300, .1, "square", .08); };
  function win() {
    const f = ex.foe, r = f.r; ex.foe = null; game.slain.push(r.i); if (!game.cores.includes(r.core)) game.cores.push(r.core); game.coins += r.reward;
    boom(); game.shake = 14; jingle(); say(`${r.name} is down. Beacon core recovered, plus ${money(r.reward)}.`);
  }
  const press = (x, y) => (keys.r && game.p.x < x) || (keys.l && game.p.x > x) || (keys.d && game.p.y < y);
  function foeStep(dt) {
    const f = ex.foe, r = f.r, p = game.p, [X0, X1, Y0, Y1] = box(r);
    if (p.x < X0 - T || p.x > X1 + T || p.y < Y0 - T || p.y > Y1 + T) { ex.foe = null; say(`${r.name} settles down again.`); return; }
    f.t += dt; f.grace -= dt; f.flash -= dt;
    if (r.kind === "bellows") {
      const R = 56, dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (f.mode === "rest" && f.t > 1.3) { f.mode = "inhale"; f.t = 0; tone(120, 1.8, "sine", .25, 320); }
      else if (f.mode === "inhale") {
        if (!game.venting) { p.vx += dx / d * 1500 * dt; if (!p.grounded) p.vy += dy / d * 420 * dt; }
        if (d < R + 26) { p.vx = -Math.sign(dx || 1) * 330; p.vy = -200; strike(r.damage, "Swallowed by the Bellows.", { impact: true }); if (!ex.foe) return; }
        if (f.t > 1.8) { f.mode = "exhale"; f.t = 0; f.n = 0; }
      } else if (f.mode === "exhale") {
        if (f.t > .2 + f.n * .16 && f.n < 7) { const a = -Math.PI / 2 + (f.n - 3) * .3 + (Math.random() - .5) * .12; f.shots.push({ x: f.x, y: f.y - 50, vx: Math.cos(a) * 330, vy: Math.sin(a) * 430 }); f.n++; tone(240, .1, "square", .08, 120); }
        if (f.t > 3.2) { f.mode = "rest"; f.t = 0; }
      }
      if (f.mode !== "inhale" && d < R + 16) { // solid: lean on it with a drill direction held
        p.x = Math.max(X0 + 17, Math.min(X1 - 17, f.x - dx / d * (R + 16))); p.y = Math.min(f.y - dy / d * (R + 16), Y1 - 17); if (p.vy > 0 && p.y < f.y - 20) p.vy = 0;
      }
      if (f.mode !== "inhale" && d < R + 25 && press(f.x, f.y)) { f.hp -= power() * dt; f.flash = .06; if (Math.random() < .5) burst((p.x + f.x) / 2, (p.y + f.y) / 2, "#b6e08a", 1, 180); }
      f.shots = f.shots.filter(s => {
        s.vy += 330 * dt; s.x += s.vx * dt; s.y += s.vy * dt; const q = Math.hypot(s.x - p.x, s.y - p.y);
        if (game.venting && q < 58) { burst(s.x, s.y, "#b6e08a", 5); return false; }
        if (q < 24) { burst(s.x, s.y, "#b6e08a", 8); hurt(r.shot, "Spored by the Bellows.", {}); return false; }
        return s.y < Y1 && s.x > X0 && s.x < X1;
      });
      if (ex.foe !== f) return;
      if (f.hp <= 0) { burst(f.x, f.y, "#b6e08a", 80, 380); return win(); }
    } else { // the Loom: live threads between drifting shuttles
      const cyc = f.t % 3.6; f.mode = cyc < 1.4 ? "slack" : cyc < 2 ? "warn" : "live";
      f.parts.forEach(q => {
        if ((q.t -= dt) <= 0) { q.t = 2 + Math.random() * 1.5; q.gx = X0 + 50 + Math.random() * (X1 - X0 - 100); q.gy = Y0 + 50 + Math.random() * (Y1 - Y0 - 90); }
        const a = Math.atan2(q.gy - q.y, q.gx - q.x), far = Math.hypot(q.gx - q.x, q.gy - q.y) > 8; if (far) { q.x += Math.cos(a) * 85 * dt; q.y += Math.sin(a) * 85 * dt; }
        q.hit = Math.hypot(p.x - q.x, p.y - q.y) < 46 && (keys.l || keys.r || keys.d);
        if (q.hit) { q.hp -= power() * dt; if (Math.random() < .5) burst(q.x, q.y, "#ffd27a", 1, 180); }
      });
      f.parts = f.parts.filter(q => { if (q.hp > 0) return true; burst(q.x, q.y, "#ffd27a", 40, 300); ring(q.x, q.y, 90, "#ffd27a"); boom(); return false; });
      if (!f.parts.length) return win();
      if (f.mode === "live" && !game.venting) for (const [a, b] of pairs(f)) {
        const vx = b.x - a.x, vy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
        if (Math.hypot(a.x + vx * k - p.x, a.y + vy * k - p.y) < 16) { strike(r.damage, "Cut by the Loom's threads.", {}); if (ex.foe !== f || game.state !== "play") return; addHeat(8); }
      }
    }
    f.bombs = f.bombs.filter(q => {
      q.t -= dt; q.vy += 700 * dt; q.x = Math.max(X0 + 8, Math.min(X1 - 8, q.x + q.vx * dt)); q.y += q.vy * dt; if (q.y > Y1 - 8) { q.y = Y1 - 8; q.vy *= -.35; q.vx *= .7; }
      const near = f.parts ? f.parts.some(k => Math.hypot(k.x - q.x, k.y - q.y) < 30) : Math.hypot(f.x - q.x, f.y - q.y) < 60; if (q.t > 0 && !near) return true;
      const rad = q.it.radius * 45 + 60; boom(); ring(q.x, q.y, rad, "#ffd27a"); burst(q.x, q.y, "#ffd27a", 26, 300);
      if (f.parts) f.parts.forEach(k => { if (Math.hypot(k.x - q.x, k.y - q.y) < rad) k.hp -= q.it.bossDamage; }); else if (Math.hypot(f.x - q.x, f.y - q.y) < rad + 56) f.hp -= q.it.bossDamage * (f.mode === "inhale" ? 2 : 1);
      return false;
    });
  }
  const pairs = f => f.parts.length === 3 ? [[f.parts[0], f.parts[1]], [f.parts[1], f.parts[2]], [f.parts[2], f.parts[0]]] : f.parts.length === 2 ? [[f.parts[0], f.parts[1]]] : [];

  /* ---------- per frame ---------- */
  ex.reset = () => { ex.falling = []; ex.foe = null; };
  ex.step = dt => {
    if (!game.full) return;
    game.clock += dt; const p = game.p, [px, py] = ptile();
    for (const q of [...ex.falling]) { q.t -= dt; if (Math.random() < .25) burst((q.x + .5) * T, q.y * T + 3, "#a9b8cc", 1, 40); if (q.t <= 0) { ex.falling.splice(ex.falling.indexOf(q), 1); collapse(q); if (game.state !== "play") return; } }
    if (ex.foe) { foeStep(dt); if (game.state !== "play") return; }
    else for (const r of ex.rooms) if (!game.slain.includes(r.i) && px >= r.x0 && px <= r.x1 && py >= r.y0 && py <= r.y1 && p.y > r.y0 * T + 20) { begin(r); break; }
    const j = game.job;
    if (j) {
      j.left -= dt; if (j.kind === "crate" && !j.got && px === j.x && py === j.y) { j.got = true; jingle(); say("Crate aboard. Get it to the Assay office before time runs out."); }
      if (j.left <= 0) { game.job = null; say(`Contract missed. The ${money(j.paid)} deposit is gone.`); tone(200, .6, "sawtooth", .15, 80); }
    }
  };
  ex.signals = () => {
    if (!game.full) return []; const s = [], j = game.job;
    if (j && j.kind === "crate" && !j.got) s.push(["Crate", j.x, j.y]);
    ex.rooms.forEach(r => { if (!game.slain.includes(r.i) && !ex.foe && Math.abs(r.row - game.p.y / T) < 28) s.push(["Core signal, something is guarding it", (r.x0 + r.x1) >> 1, r.y1 - 3]); });
    return s;
  };
  ex.draw = (g, t) => {
    if (!game.full) return;
    game.props.forEach(q => { if (hollow(game.tile(q.x, q.y))) A.strut(g, q.x * T, q.y * T); });
    ex.falling.forEach(q => { const x = q.x * T + (Math.random() - .5) * 3, y = (q.y - 1) * T; g.fillStyle = `rgba(255,138,92,${.25 + Math.sin(t * 22) * .15})`; g.fillRect(x, y, T, T); g.strokeStyle = "#0b1322"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, y + 40); g.lineTo(x + 18, y + 22); g.lineTo(x + 26, y + 32); g.lineTo(x + 42, y + 10); g.stroke(); });
    const j = game.job; if (j && j.kind === "crate" && !j.got && hollow(game.tile(j.x, j.y))) A.crate(g, j.x * T, j.y * T);
    ex.rooms.forEach(r => { if (!game.slain.includes(r.i) && ex.foe?.r !== r) { const [X0, X1, Y0, Y1] = box(r), cx = (X0 + X1) / 2; if (r.kind === "bellows") A.bellows(g, cx, Y1 - 52, t, "rest", 0); else [0, 1, 2].forEach(i => A.shuttle(g, X0 + (i + 1) * (X1 - X0) / 4, Y0 + 120 + i % 2 * 150, t, i)); } });
    const f = ex.foe; if (!f) return;
    if (f.parts) {
      if (f.mode !== "slack") pairs(f).forEach(([a, b]) => { g.strokeStyle = f.mode === "live" ? "#ffd27a" : "rgba(255,210,122,.3)"; g.lineWidth = f.mode === "live" ? 4 + Math.sin(t * 40) : 1.5; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); });
      f.parts.forEach((q, i) => { A.shuttle(g, q.x, q.y, t, i, q.hit); g.fillStyle = "#0b1322"; g.fillRect(q.x - 18, q.y - 36, 36, 4); g.fillStyle = "#ff7fb4"; g.fillRect(q.x - 18, q.y - 36, 36 * q.hp / (f.max / 3), 4); });
    } else A.bellows(g, f.x, f.y, t, f.mode, f.t, f.flash > 0);
    f.shots.forEach(s => { g.fillStyle = "#b6e08a"; g.beginPath(); g.arc(s.x, s.y, 9 + Math.sin(t * 12) * 1.5, 0, 7); g.fill(); g.fillStyle = "#e9ffd0"; g.beginPath(); g.arc(s.x - 2, s.y - 3, 3, 0, 7); g.fill(); });
    f.bombs.forEach(q => A.bomb(g, q.x, q.y, q.t));
  };
  return ex;
};
