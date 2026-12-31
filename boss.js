/* The Tectarch: a living geode that has been jamming the beacon.
   Numbers are in config.js under `boss`. This file is its behaviour and look.
   Loop: hover -> attack -> hover. After a slam it lies cracked open: that is
   the moment to drill it. Blast charges hurt it any time, more when open. */
window.makeBoss = (game, api) => {
  const C = window.CONFIG, B = C.boss, W = C.world, T = window.ART.T, R = 64;
  const { keys, hurt, burst, tone, boom, say, addHeat, ring } = api;
  const top = W.depth - 16, bottom = W.depth - 3;            // chamber rows
  const X0 = 4 * T, X1 = (W.width - 4) * T, Y0 = top * T, Y1 = bottom * T;
  const b = { awake: false, mode: "hover", t: 0, x: 0, y: 0, hp: B.health, shards: [], bombs: [], pulse: null, n: 0, flash: 0, grace: 0, spin: 0 };
  const cycle = ["fan", "slam", "pulse", "slam"];
  const inside = () => game.p.y > Y0 - T;
  const reset = () => Object.assign(b, { awake: false, mode: "hover", t: 0, x: (X0 + X1) / 2, y: Y0 + 190, hp: B.health, shards: [], bombs: [], pulse: null, n: 0 });
  reset();

  // Carve the chamber into a freshly generated grid
  b.carve = m => {
    for (let y = top - 1; y < W.depth; y++) for (let x = 0; x < W.width; x++)
      m[y * W.width + x] = y === top - 1 ? 1 : (y < bottom && x >= 4 && x < W.width - 4) ? 6 : 5;
  };
  b.top = top; b.inside = inside; b.reset = reset;
  b.fighting = () => b.awake && !game.bossDead;

  const strike = (n, why, opts) => { if (b.grace > 0) return; b.grace = .8; hurt(n, why, opts); };
  const damage = n => {
    if (b.mode === "dying") return;
    b.hp -= n; b.flash = .12;
    if (b.hp <= 0) { b.hp = 0; b.mode = "dying"; b.t = 0; b.shards = []; b.pulse = null; }
  };
  b.throwBomb = it => { b.bombs.push({ x: game.p.x, y: game.p.y, vx: game.p.vx + game.p.face * 220, vy: -160, t: 1.3, it }); tone(300, .1, "square", .08); };
  const explode = q => {
    const r = q.it.radius * 45 + 60; boom(); ring(q.x, q.y, r, "#ffd27a"); burst(q.x, q.y, "#ffd27a", 30, 320); game.shake = 12;
    if (Math.hypot(q.x - b.x, q.y - b.y) < r + R) { const n = q.it.bossDamage * (b.mode === "open" ? 1.25 : 1); damage(n); api.float("-" + Math.round(n), "#ffd27a", b.x, b.y - R); }
  };

  b.step = dt => {
    if (game.bossDead) return;
    const p = game.p;
    if (!inside()) { if (b.awake) { reset(); say("The Tectarch settles back into the dark and heals."); } return; }
    if (!b.awake) { if (p.y < Y0 + 24) return; b.awake = true; b.t = -1; say("The Tectarch wakes. When it slams and cracks open, drill it."); tone(70, 1.4, "sawtooth", .3, 38); game.shake = 14; }
    const fast = b.hp < B.health / 2 ? 1.45 : 1;
    b.t += dt * (b.mode === "dying" || b.mode === "open" ? 1 : fast); b.grace -= dt; b.flash -= dt; b.spin += dt * (b.mode === "pulse" ? 5 : .7) * fast;
    const dist = Math.hypot(p.x - b.x, p.y - b.y) || 1;

    if (b.mode === "hover") {
      b.x += (p.x - b.x) * Math.min(1, dt * 1.6 * fast); b.y += (Y0 + 150 + Math.sin(game.time * 2) * 16 - b.y) * Math.min(1, dt * 2.4);
      if (b.t > 1.7) { b.mode = cycle[b.n++ % cycle.length]; b.t = 0; b.fired = false; tone(b.mode === "slam" ? 90 : b.mode === "fan" ? 520 : 200, .5, "sawtooth", .14); }
    } else if (b.mode === "fan") {
      if (b.t > .7 && !b.fired) {
        b.fired = true; const a = Math.atan2(p.y - b.y, p.x - b.x), n = fast > 1 ? 9 : 7;
        for (let i = 0; i < n; i++) { const q = a + (i - (n - 1) / 2) * .2; b.shards.push({ x: b.x + Math.cos(q) * R, y: b.y + Math.sin(q) * R, vx: Math.cos(q) * 330, vy: Math.sin(q) * 330 }); }
        tone(900, .2, "square", .1, 300);
      }
      if (b.t > 1.2) { b.mode = "hover"; b.t = 0; }
    } else if (b.mode === "slam") {
      if (b.t > .85) {
        b.y += 900 * dt;
        if (b.y > Y1 - R + 6) {
          b.y = Y1 - R + 6; b.mode = "open"; b.t = 0; boom(); game.shake = 14; burst(b.x, Y1, "#a9b8cc", 40, 330);
          ring(b.x, Y1, T * 5, "#a9b8cc");
          if (p.grounded && Math.abs(p.x - b.x) < T * 5) { p.vy = -260; p.vx = Math.sign(p.x - b.x) * 220; strike(B.shockDamage, "Flattened by the Tectarch.", { impact: true }); }
        }
      }
    } else if (b.mode === "open") {
      // solid while it is down; push into it with a drill direction held
      if (dist < R + 15) {
        const x = b.x + (p.x - b.x) / dist * (R + 15), y = Math.min(b.y + (p.y - b.y) / dist * (R + 15), Y1 - 17);
        p.x = Math.max(X0 + 17, Math.min(X1 - 17, x)); p.y = y; if (p.vy > 0 && p.y < b.y - 20) p.vy = 0;
      }
      b.drilled = dist < R + 24 && ((keys.r && p.x < b.x) || (keys.l && p.x > b.x) || (keys.d && p.y < b.y));
      if (b.drilled) { damage(game.stat("drill") * C.tuning.drillSpeed * B.drillDamage * dt); if (Math.random() < .5) burst((p.x + b.x) / 2, (p.y + b.y) / 2, "#ff7fb4", 1, 200); }
      if (b.mode === "open" && b.t > B.openTime) { b.mode = "hover"; b.t = 0; b.drilled = false; tone(120, .4, "sawtooth", .15, 260); }
    } else if (b.mode === "pulse") {
      if (b.t > 1 && !b.pulse && !b.fired) { b.fired = true; b.pulse = { x: b.x, y: b.y, r: R, hit: false }; tone(160, .8, "sine", .3, 60); }
      if (b.t > 1.8) { b.mode = "hover"; b.t = 0; }
    } else if (b.mode === "dying") {
      if (Math.random() < .12) { const x = b.x + (Math.random() - .5) * 120, y = b.y + (Math.random() - .5) * 120; burst(x, y, "#ff7fb4", 14, 280); ring(x, y, 60, "#ffd27a"); boom(); game.shake = 9; }
      if (b.t > 2.6) {
        burst(b.x, b.y, "#7fe3f0", 90, 480); ring(b.x, b.y, 420, "#7fe3f0"); boom(); game.shake = 14;
        game.bossDead = true; game.coins += B.reward; api.jingle(); api.save();
        say(`The Tectarch shatters. Your radio clears, and its heartstone is worth ◈${B.reward.toLocaleString("en-US")}. Back to the beacon mast!`); return;
      }
    }
    if (dist < R + 12 && !["open", "dying"].includes(b.mode)) { p.vx = Math.sign(p.x - b.x || 1) * 260; p.vy = 120; strike(B.touchDamage, "Crushed by the Tectarch.", { impact: true }); }

    if (b.pulse) {
      const q = b.pulse; q.r += 430 * dt; const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (!q.hit && Math.abs(d - q.r) < 16) { q.hit = true; if (game.venting) { api.float("Deflected", "#7fe3f0"); tone(700, .2, "sine", .2); } else { addHeat(B.pulseHeat); hurt(B.pulseDamage, "Cooked by the Tectarch.", { blast: true }); } }
      if (q.r > 900) b.pulse = null;
    }
    b.shards = b.shards.filter(s => {
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.mine) { if (Math.hypot(s.x - b.x, s.y - b.y) < R) { damage(B.reflectDamage); burst(s.x, s.y, "#7fe3f0", 8); return false; } }
      else {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        if (game.venting && d < 56) { const a = Math.atan2(b.y - s.y, b.x - s.x); s.vx = Math.cos(a) * 520; s.vy = Math.sin(a) * 520; s.mine = true; tone(1100, .08, "triangle", .15); }
        else if (d < 19) { burst(s.x, s.y, "#ff7fb4", 8); hurt(B.shardDamage, "Shredded by geode shards."); return false; }
      }
      return s.x > X0 && s.x < X1 && s.y > Y0 - 40 && s.y < Y1;
    });
    b.bombs = b.bombs.filter(q => {
      q.t -= dt; q.vy += 700 * dt; q.x = Math.max(X0 + 8, Math.min(X1 - 8, q.x + q.vx * dt)); q.y += q.vy * dt;
      if (q.y > Y1 - 8) { q.y = Y1 - 8; q.vy *= -.35; q.vx *= .7; }
      if (q.t <= 0 || Math.hypot(q.x - b.x, q.y - b.y) < R + 6) { explode(q); return false; }
      return true;
    });
  };

  b.draw = (g, t) => {
    if (game.bossDead) return;
    const open = b.mode === "open" || b.mode === "dying", gap = open ? 20 : b.mode === "pulse" ? 7 : 2;
    const jit = (b.mode === "slam" && b.t < .85) || b.mode === "dying" ? 5 : 0;
    if (b.mode === "slam" && b.t < .85) { g.fillStyle = "rgba(255,106,61,.16)"; g.fillRect(b.x - R, b.y, R * 2, Y1 - b.y); }
    g.save(); g.translate(b.x + (Math.random() - .5) * jit, b.y + (Math.random() - .5) * jit);
    // trailing mineral filaments
    g.strokeStyle = "#4b3f63"; g.lineWidth = 5; g.lineCap = "round";
    if (!open) for (let i = 0; i < 6; i++) { const x = -45 + i * 18; g.beginPath(); g.moveTo(x, 40); g.quadraticCurveTo(x + Math.sin(t * 2 + i) * 16, 80, x + Math.sin(t * 2 + i + 1) * 24, 104 + i % 3 * 12); g.stroke(); }
    // crystal heart
    const glow = .55 + Math.sin(t * (open ? 12 : 3)) * .2;
    g.fillStyle = b.flash > 0 ? "#fff" : `rgba(255,127,180,${glow})`; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill();
    for (let i = 0; i < 9; i++) { g.save(); g.rotate(i * .698 - b.spin * .5); g.fillStyle = i % 2 ? "#ffb3d2" : "#c08aff"; g.beginPath(); g.moveTo(-8, 0); g.lineTo(0, -(open ? 46 : 38)); g.lineTo(8, 0); g.fill(); g.restore(); }
    g.fillStyle = "#fff6c8"; g.beginPath(); g.arc(0, 0, 10 + glow * 5, 0, 7); g.fill();
    // stone plates, which part when it is open
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate(i * Math.PI / 3 + b.spin); g.translate(0, -gap);
      g.fillStyle = i % 2 ? "#3c4660" : "#4a5674"; g.strokeStyle = "#161d2e"; g.lineWidth = 3; g.lineJoin = "round";
      g.beginPath(); g.moveTo(-31, -30); g.lineTo(-24, -58); g.lineTo(2, -68); g.lineTo(27, -57); g.lineTo(31, -30); g.lineTo(10, -22); g.lineTo(-12, -25); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = `rgba(255,127,180,${glow})`; g.lineWidth = 2; g.beginPath(); g.moveTo(-12, -34); g.lineTo(-3, -46); g.lineTo(9, -51); g.stroke(); g.restore();
    }
    g.restore();
    if (b.pulse) { g.strokeStyle = "rgba(255,138,92,.8)"; g.lineWidth = 12; g.beginPath(); g.arc(b.pulse.x, b.pulse.y, b.pulse.r, 0, 7); g.stroke(); }
    b.shards.forEach(s => { g.save(); g.translate(s.x, s.y); g.rotate(Math.atan2(s.vy, s.vx)); g.fillStyle = s.mine ? "#7fe3f0" : "#ff7fb4"; g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, -6); g.lineTo(-4, 0); g.lineTo(-8, 6); g.fill(); g.restore(); });
    b.bombs.forEach(q => window.ART.bomb(g, q.x, q.y, q.t));
  };
  return b;
};
