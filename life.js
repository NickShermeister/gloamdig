/* Cave life. Numbers are in config.js under `life`.
   Wicklings drift toward a lit headlamp and bite. Switch the lamp off, vent
   air at them, or outrun them. Grazers are harmless: nudge one with the drill
   and it drops the ore stuck to its shell. */
window.makeLife = (game, api) => {
  const C = window.CONFIG, L = C.life, W = C.world, A = window.ART, T = A.T;
  const { hurt, burst, tone, say, float, solid, hollow, keys, has } = api;
  // Creatures and woken nests live in game.fauna, so they are saved with the world
  const life = { told: {}, get list() { return game.fauna.list; }, set list(v) { game.fauna.list = v; } };
  let scanT = 0;
  const tileOf = c => [Math.floor(c.x / T), Math.floor(c.y / T)];

  life.forget = () => { life.told = {}; };
  const nearby = c => Math.hypot(c.x - game.p.x, c.y - game.p.y) < T * 24;
  // Anything caught in a blast is gone
  life.scare = (x, y, r) => { life.list = life.list.filter(c => { if (Math.hypot(c.x - x, c.y - y) > r) return true; pop(c); return false; }); };
  const pop = c => { burst(c.x, c.y, c.kind === "grazer" ? "#a9b8cc" : "#7fe3f0", 12, 170); tone(700, .12, "sine", .1, 200); };

  function scan() { // caves have nests; each wakes once
    const p = game.p, px = Math.floor(p.x / T), py = Math.floor(p.y / T);
    if (py < L.from) return; let awake = life.list.filter(nearby).length;
    for (let y = Math.max(L.from, py - 11); y <= py + 11; y++) for (let x = Math.max(0, px - 15); x <= Math.min(W.width - 1, px + 15); x++) {
      if (awake >= L.max) return;
      if (game.tile(x, y) !== 6 || !solid(x, y + 1) || A.hash(x, y, 21) > L.nests || Math.hypot(x - px, y - py) < 6 || api.offLimits(x, y)) continue;
      const id = y * W.width + x; if (game.fauna.woken.includes(id)) continue;
      game.fauna.woken.push(id); awake++;
      const cx = (x + .5) * T, cy = (y + .5) * T, h = A.hash(x, y, 22);
      if (h < L.grazers) life.list.push({ kind: "grazer", x: cx, y: (y + 1) * T - 11, dir: h < L.grazers / 2 ? 1 : -1, seed: h * 99 });
      else for (let i = 0; i < (h > .8 ? 2 : 1); i++) life.list.push({ kind: "wickling", x: cx + i * 12, y: cy, vx: 0, vy: 0, hx: cx, hy: cy, cd: .6, seed: h * 99 + i * 2 });
    }
  }
  function drift(c, dt) { // slide along rock instead of passing through it
    const nx = c.x + c.vx * dt, ny = c.y + c.vy * dt;
    if (!solid(Math.floor((nx + Math.sign(c.vx) * 9) / T), Math.floor(c.y / T))) c.x = nx; else c.vx *= -.3;
    if (!solid(Math.floor(c.x / T), Math.floor((ny + Math.sign(c.vy) * 9) / T))) c.y = ny; else c.vy *= -.3;
  }
  life.step = dt => {
    const p = game.p;
    if (api.busy() || p.y < 0) return;
    if ((scanT += dt) > .5) { scanT = 0; scan(); }
    const sight = api.lampReach() * L.sight * (has("lens") ? .5 : 1), row = p.y / T;
    life.list = life.list.filter(c => {
      const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1, [tx, ty] = tileOf(c);
      if (d > T * 24) return true; // asleep until you come back
      if (!hollow(game.tile(tx, ty))) return false;
      if (c.kind === "grazer") {
        const ahead = Math.floor((c.x + c.dir * 14) / T);
        if (solid(ahead, ty) || !solid(ahead, ty + 1)) c.dir *= -1; else c.x += c.dir * 16 * dt;
        if (!solid(tx, ty + 1)) c.y += 200 * dt;
        if (d < 34 && (keys.l || keys.r || keys.d)) {
          pop(c); const reach = C.ores.map((o, i) => [o.rarity * Math.exp(-(((row - o.peak) / o.spread) ** 2)), i]).sort((a, b) => b[0] - a[0])[0][1];
          for (let i = 0; i < L.grazerOre; i++) game.loose.push({ x: tx, y: ty, ore: reach, wait: false });
          float("Grazer shed its ore", "#ffd27a"); return false;
        }
        return true;
      }
      if (game.venting && d < 105) { pop(c); return false; }
      if (d < 44 && ((keys.r && dx < 0) || (keys.l && dx > 0) || (keys.d && dy < 0))) { // lean on it with the drill
        c.hp = (c.hp ?? L.drillHurt) - dt * game.stat("drill"); if (Math.random() < .4) burst(c.x, c.y, "#7fe3f0", 1, 130);
        if (c.hp <= 0) { pop(c); return false; }
        if (!keys.d) { const nx = p.x + (keys.r ? 30 : -30); if (!solid(Math.floor(nx / T), ty)) { c.x = nx; c.vx = 0; } } // stuck on the drill
      }
      const hunting = !game.lampOff && d < sight, sp = L.speed + row * .06;
      if (hunting && !life.told.w) { life.told.w = true; say("Wicklings! They follow your headlamp. Drill them, blow them away with Q, or press F to go dark."); }
      const gx = hunting ? dx / d * sp : (c.hx - c.x) * .4 + Math.sin(game.time + c.seed) * 24, gy = hunting ? dy / d * sp + Math.sin(game.time * 5 + c.seed) * 22 : (c.hy - c.y) * .4 + Math.cos(game.time * 1.3 + c.seed) * 16;
      c.vx += (gx - c.vx) * Math.min(1, dt * 3); c.vy += (gy - c.vy) * Math.min(1, dt * 3); c.cd -= dt; c.hunting = hunting;
      drift(c, dt);
      if (d < 27 && c.cd <= 0) { c.cd = 1.9; c.vx = -dx / d * 190; c.vy = -dy / d * 190; tone(950, .1, "sawtooth", .08, 500); hurt(L.bite + row * L.bitePerRow, "Picked apart by wicklings.", { impact: true }); if (game.state !== "play") return false; }
      return true;
    });
  };
  life.draw = (g, t) => life.list.forEach(c => {
    if (!nearby(c)) return; g.save(); g.translate(c.x, c.y);
    if (c.kind === "grazer") {
      g.fillStyle = "#c9b8a0"; g.beginPath(); g.ellipse(c.dir * 10, 5, 7, 5, 0, 0, 7); g.fill();
      g.fillStyle = "#1b2436"; g.beginPath(); g.arc(c.dir * 13, 4, 1.4, 0, 7); g.fill();
      g.fillStyle = "#66748d"; g.beginPath(); g.moveTo(-14, 10); g.lineTo(-11, -4); g.lineTo(-2, -11); g.lineTo(8, -6); g.lineTo(12, 10); g.fill();
      [[-6, -5, "#ffd23e"], [2, -7, "#7fe3f0"], [5, 1, "#ff7fb4"]].forEach(([x, y, col]) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - 3, y + 3); g.lineTo(x, y - 5); g.lineTo(x + 3, y + 3); g.fill(); });
      g.strokeStyle = "#c9b8a0"; g.lineWidth = 2; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * 7, 9); g.lineTo(i * 7 + Math.sin(t * 6 + i * 2) * 2, 12); g.stroke(); }
    } else {
      g.rotate(Math.max(-.6, Math.min(.6, c.vx * .006)));
      g.strokeStyle = "#5f8f9e"; g.lineWidth = 1.6; for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(i * 4, 3); g.quadraticCurveTo(i * 5 + Math.sin(t * 7 + i + c.seed) * 5, 11, i * 4 + Math.sin(t * 7 + i * 2 + c.seed) * 7, 19); g.stroke(); }
      g.fillStyle = "#2b4a5c"; g.beginPath(); g.moveTo(-9, 4); g.quadraticCurveTo(-9, -9, 0, -11); g.quadraticCurveTo(9, -9, 9, 4); g.quadraticCurveTo(0, 0, -9, 4); g.fill();
      if (c.hunting) { g.strokeStyle = "#ff8a5c"; g.lineWidth = 2; g.beginPath(); g.moveTo(-5, 0); g.lineTo(-2, 3); g.lineTo(0, 0); g.lineTo(2, 3); g.lineTo(5, 0); g.stroke(); }
    }
    g.restore();
  });
  // drawn over the darkness, so you see embers before you see what carries them
  life.glow = (g, t) => life.list.forEach(c => {
    if (c.kind !== "wickling" || !nearby(c)) return; const r = 4 + Math.sin(t * 6 + c.seed) * 1;
    g.fillStyle = c.hunting ? "rgba(255,138,92,.28)" : "rgba(127,227,240,.24)"; g.beginPath(); g.arc(c.x, c.y - 12, r * 2.6, 0, 7); g.fill();
    g.fillStyle = c.hunting ? "#ffb38f" : "#c8f5ff"; g.beginPath(); g.arc(c.x, c.y - 12, r * .75, 0, 7); g.fill();
  });
  return life;
};
