/* All visuals are drawn in code. Restyle anything here. */
window.ART = (() => {
  const T = 48;
  const C = window.CONFIG;
  const hash = (x, y, s = 0) => {
    let h = Math.imul(x + 374, 374761393) ^ Math.imul(y + 911, 668265263) ^ Math.imul(s + 7, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
    return `rgb(${c})`;
  };
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const R = 2; // texture resolution

  const stratumAt = (x, y) => {
    let i = 0; C.strata.forEach((s, k) => { if (y >= s.from) i = k; });
    return i;
  };
  // 2.4 means 40% of the way from layer 2 to layer 3, with a little grain so no line shows
  const STEPS = 10, blend = C.strataBlend || 6;
  const levelAt = (x, y) => {
    let l = 0; for (let k = 1; k < C.strata.length; k++) { const q = Math.max(0, Math.min(1, (y - C.strata[k].from) / blend + .5)); l += q * q * (3 - 2 * q); }
    const f = l % 1; return Math.max(0, Math.min((C.strata.length - 1) * STEPS, Math.round((l + (f > .02 && f < .98 ? (hash(x, y, 3) - .5) * .16 : 0)) * STEPS)));
  };
  const mix = (a, b, q) => { const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = n(a), B = n(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * q).toString(16).padStart(2, "0")).join(""); };

  // Ground textures: 4 variants per stratum, solid and hollow
  const shadesOfGround = Array.from({ length: (C.strata.length - 1) * STEPS + 1 }, (_, n) => { const a = C.strata[Math.floor(n / STEPS)], b = C.strata[Math.min(C.strata.length - 1, Math.floor(n / STEPS) + 1)], q = n % STEPS / STEPS; return { color: mix(a.color, b.color, q), speck: mix(a.speck, b.speck, q) }; });
  const ground = shadesOfGround.map((s, n) => [0, 1, 2, 3].map(v => {
    const si = Math.floor(n / STEPS);
    const make = (f, n) => {
      const c = canvas(T * R, T * R), g = c.getContext("2d");
      g.scale(R, R); g.fillStyle = shade(s.color, f); g.fillRect(0, 0, T, T);
      for (let i = 0; i < n; i++) { // angular chips and hairline cracks
        const a = hash(i, v, si), b = hash(i, v, si + 40), d = hash(i, v, si + 80), x = 5 + a * 36, y = 5 + b * 36, r = 1.5 + d * 4;
        g.fillStyle = g.strokeStyle = d > .5 ? s.speck : shade(s.color, .72);
        g.globalAlpha = f < 1 ? .14 : .5;
        g.beginPath();
        if (i % 4 === 0) { g.lineWidth = 1.2; g.moveTo(x, y); g.lineTo(x + 5, y + d * 4 - 2); g.lineTo(x + 9, y + d * 7 - 1); g.stroke(); }
        else { g.moveTo(x - r, y); g.lineTo(x, y - r * .6); g.lineTo(x + r, y - r * .1); g.lineTo(x + r * .3, y + r * .6); g.fill(); }
      }
      return c;
    };
    return { solid: make(1, 13), hollow: make(.36, 8) };
  }));

  function gem(g, shape, color, s) {
    g.fillStyle = color; g.strokeStyle = "rgba(20,14,34,.55)"; g.lineWidth = 1.5; g.lineJoin = "round";
    g.beginPath();
    if (shape === "shard") { g.moveTo(0, -s); g.lineTo(s * .6, -s * .1); g.lineTo(s * .25, s); g.lineTo(-s * .5, s * .5); }
    else if (shape === "hex") for (let i = 0; i < 6; i++) g.lineTo(Math.cos(i * 1.047) * s * .9, Math.sin(i * 1.047) * s * .9);
    else if (shape === "cube") g.rect(-s * .65, -s * .65, s * 1.3, s * 1.3);
    else if (shape === "drop") { g.moveTo(0, -s); g.bezierCurveTo(s * 1.2, s * .4, s * .6, s, 0, s); g.bezierCurveTo(-s * .6, s, -s * 1.2, s * .4, 0, -s); }
    else if (shape === "star") for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .45 : s, a = i * Math.PI / 5 - 1.57; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    else g.arc(0, 0, s * .8, 0, 7);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,.6)"; g.beginPath(); g.arc(-s * .2, -s * .3, s * .17, 0, 7); g.fill();
  }
  const oreTex = C.ores.map(o => [0, 1, 2].map(v => {
    const c = canvas(T * R, T * R), g = c.getContext("2d"); g.scale(R, R);
    [[15, 16], [33, 19], [22, 34], [37, 36]].forEach(([x, y], i) => {
      g.save(); g.translate(x + hash(i, v, 1) * 5 - 2, y + hash(i, v, 2) * 5 - 2);
      g.rotate((hash(i, v, 3) - .5) * 1.6); gem(g, o.shape, o.color, 6 + hash(i, v, 4) * 4); g.restore();
    });
    return c;
  }));

  function boulder(g, x, y, v) {
    g.fillStyle = "#211d33"; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * .785, r = 19 + hash(i, v, 9) * 5; g.lineTo(x + 24 + Math.cos(a) * r, y + 24 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = "#6e6a86"; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * .785, r = 16 + hash(i, v, 9) * 5; g.lineTo(x + 23 + Math.cos(a) * r, y + 22 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = "#918da9"; g.beginPath(); g.ellipse(x + 18, y + 15, 8, 4, -.5, 0, 7); g.fill();
  }
  function brine(g, x, y, t, v) {
    const p = .65 + Math.sin(t * 3 + v * 6) * .25;
    g.strokeStyle = `rgba(190,255,70,${p})`; g.lineWidth = 4; g.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(x + 6 + i * 13, y + 8 + hash(i, v * 99 | 0, 1) * 8);
      g.quadraticCurveTo(x + 20 + i * 8, y + 24, x + 9 + i * 14, y + 40 - hash(i, v * 99 | 0, 2) * 8); g.stroke();
    }
  }
  function gas(g, x, y, t) { // subtle on purpose: watch for the bubbles
    g.fillStyle = "rgba(235,255,210,.17)";
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + 12 + i * 8, y + 24 + Math.sin(t * 2 + i * 2) * 8, 3 + i % 2 * 2, 0, 7); g.fill(); }
  }
  function core(g, x, y, t) { // beacon power core
    g.save(); g.translate(x + 24, y + 24);
    g.fillStyle = `rgba(127,227,240,${.25 + Math.sin(t * 4) * .12})`; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
    g.fillStyle = "#e9eef5"; g.fillRect(-9, -15, 18, 5); g.fillRect(-9, 10, 18, 5);
    g.fillStyle = "#7fe3f0"; g.fillRect(-6, -10, 12, 20);
    g.fillStyle = "#fff"; g.fillRect(-6, -8 + (t * 14) % 15, 12, 3); g.restore();
  }
  function crystal(g, x, y, s, color, t) {
    g.fillStyle = color;
    [[-.3, .55, -.28], [.28, .7, .22], [0, 1.15, 0]].forEach(([dx, h, lean], i) => {
      const bx = x + dx * s, w = s * .17, tx = bx + lean * s, ty = y - h * s;
      g.globalAlpha = .75 + i * .12; g.fillStyle = color;
      g.beginPath(); g.moveTo(bx - w, y); g.lineTo(tx - w * .8, ty + w * 1.6); g.lineTo(tx, ty); g.lineTo(tx + w * .8, ty + w * 1.6); g.lineTo(bx + w, y); g.fill();
      g.fillStyle = `rgba(255,255,255,${.35 + .12 * Math.sin(t * 1.4 + x)})`; g.beginPath(); g.moveTo(bx - w, y); g.lineTo(tx - w * .8, ty + w * 1.6); g.lineTo(tx, ty); g.lineTo(bx - w * .2, y); g.fill();
    });
    g.globalAlpha = 1;
  }
  function strut(g, x, y) { // steel prop left behind in sideways tunnels
    g.strokeStyle = "#8a97ad"; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 6, y + 47); g.lineTo(x + 6, y + 4); g.lineTo(x + 42, y + 4); g.lineTo(x + 42, y + 47); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, y + 16); g.lineTo(x + 17, y + 5); g.moveTo(x + 42, y + 16); g.lineTo(x + 31, y + 5); g.stroke();
    g.fillStyle = "#ffd27a"; g.fillRect(x + 20, y + 6, 8, 4);
  }

  function pad(g, x, y, t) { // teleport pad, x,y = tile corner
    const q = .5 + Math.sin(t * 3) * .25; g.fillStyle = `rgba(183,156,240,${q * .45})`; g.fillRect(x + 8, y, 32, 44);
    for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(233,238,245,${q})`; g.fillRect(x + 8, y + 40 - (t * 30 + i * 14) % 42, 32, 2); }
    g.fillStyle = "#8a97ad"; g.fillRect(x + 3, y + 42, 42, 6); g.fillStyle = "#b79cf0"; g.fillRect(x + 10, y + 42, 28, 2);
  }
  function ventShield(g, x, y, t) {
    const gr = g.createRadialGradient(x, y, 14, x, y, 46); gr.addColorStop(0, "rgba(200,245,255,0)"); gr.addColorStop(.8, "rgba(160,235,250,.25)"); gr.addColorStop(1, "rgba(200,245,255,.7)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 44 + Math.sin(t * 30) * 2, 0, 7); g.fill();
    g.strokeStyle = "rgba(233,248,255,.8)"; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const s = t * 7 + i * 1.57; g.beginPath(); g.arc(x, y, 32, s, s + .7); g.stroke(); }
  }

  function ledge(g, x, y) { const b = y + T; g.fillStyle = "#8a97ad"; g.fillRect(x, b, T, 5); g.fillStyle = "#ffd27a"; g.fillRect(x + 3, b + 1, 8, 2); g.fillRect(x + 37, b + 1, 8, 2); g.strokeStyle = "#66748d"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 1, b + 14); g.lineTo(x + 12, b + 5); g.moveTo(x + 47, b + 14); g.lineTo(x + 36, b + 5); g.stroke(); }
  function crate(g, x, y) { g.fillStyle = "#f0854e"; g.fillRect(x + 9, y + 20, 30, 26); g.fillStyle = "#1b2436"; g.fillRect(x + 9, y + 30, 30, 4); g.fillRect(x + 21, y + 20, 5, 26); g.strokeStyle = "#1b2436"; g.lineWidth = 2; g.strokeRect(x + 9, y + 20, 30, 26); }
  function bomb(g, x, y, t) { g.fillStyle = "#ffd27a"; g.beginPath(); g.roundRect(x - 7, y - 9, 14, 18, 3); g.fill(); g.fillStyle = Math.sin(t * 40) > 0 ? "#ff6a3d" : "#1b2436"; g.fillRect(x - 7, y - 2, 14, 4); }
  function wreck(g, x, y, t) { // your own drone, on its side
    g.save(); g.translate(x + 24, y + 35); g.rotate(.7);
    g.fillStyle = "#9aa6b8"; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.strokeStyle = "#1b2436"; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.moveTo(-9, -8); g.lineTo(-2, -1); g.lineTo(-5, 4); g.lineTo(4, 10); g.stroke();
    g.fillStyle = "#1b2436"; g.beginPath(); g.arc(5, -4, 5, 0, 7); g.fill(); g.fillStyle = C.colors.ring; g.fillRect(-20, 2, 8, 12); g.restore();
    g.fillStyle = Math.sin(t * 5) > 0 ? "#ff6a3d" : "#5c2f22"; g.beginPath(); g.arc(x + 36, y + 20, 3, 0, 7); g.fill();
  }
  function ruinBack(g, x, y, v) { g.fillStyle = "#1c2b30"; g.fillRect(x, y, T + .6, T + .6); g.fillStyle = "#26393f"; g.fillRect(x + 3, y + 3, 42, 19); g.fillRect(x + 3, y + 26, 42, 19); if (v > .7) { g.strokeStyle = "#141f23"; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, y + 6); g.lineTo(x + 20, y + 24); g.lineTo(x + 15, y + 40); g.stroke(); } }
  function ruinWall(g, x, y, v) { g.fillStyle = "#6f6a55"; g.fillRect(x, y, T + .6, T + .6); g.fillStyle = "#8b8569"; g.fillRect(x + 3, y + 3, 42, 42); g.fillStyle = "#5a5644"; [[7, 7], [39, 7], [7, 39], [39, 39]].forEach(([a, b]) => g.fillRect(x + a, y + b, 3, 3)); if (v > .5) { g.fillStyle = "rgba(43,106,94,.6)"; g.beginPath(); g.ellipse(x + 20 + v * 10, y + 30, 13, 8, v * 3, 0, 7); g.fill(); } }
  function terminal(g, x, y, t, read) {
    g.fillStyle = "#5a5644"; g.fillRect(x + 14, y + 30, 20, 18); g.fillStyle = "#8b8569"; g.beginPath(); g.moveTo(x + 7, y + 32); g.lineTo(x + 11, y + 10); g.lineTo(x + 37, y + 10); g.lineTo(x + 41, y + 32); g.fill();
    g.fillStyle = read ? "#2b4a44" : `rgba(182,224,138,${.75 + Math.sin(t * 5) * .2})`; g.fillRect(x + 14, y + 14, 20, 13); g.fillStyle = "#1c2b30"; for (let i = 0; i < 3; i++) g.fillRect(x + 16, y + 17 + i * 3, 7 + i * 4, 1);
  }
  function treasure(g, x, y, look, t) {
    g.save(); g.translate(x + 24, y + 24); const s = Math.sin(t * 2) * .08;
    g.fillStyle = `rgba(255,210,122,${.2 + s})`; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill(); g.strokeStyle = "#1b2436"; g.lineWidth = 2;
    if (look === "drone") { g.fillStyle = "#f0854e"; g.beginPath(); g.roundRect(-13, -8, 26, 16, 5); g.fill(); g.stroke(); g.fillStyle = "#ffe9b0"; g.font = "700 13px sans-serif"; g.textAlign = "center"; g.fillText("◈", 0, 5); g.beginPath(); g.moveTo(-17, -12); g.lineTo(-7, -12); g.moveTo(7, -12); g.lineTo(17, -12); g.stroke(); }
    else if (look === "geode") { g.fillStyle = "#4a5674"; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill(); g.stroke(); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * .785 + s); g.fillStyle = i % 2 ? "#ffe66b" : "#ffb52e"; g.beginPath(); g.moveTo(-4, 0); g.lineTo(0, -11); g.lineTo(4, 0); g.fill(); g.restore(); } }
    else if (look === "comet") { g.rotate(-.7); g.fillStyle = "rgba(143,230,255,.45)"; g.beginPath(); g.moveTo(-19, 0); g.lineTo(4, -9); g.lineTo(4, 9); g.fill(); g.fillStyle = "#d8f6ff"; g.beginPath(); g.moveTo(-3, -8); g.lineTo(9, -7); g.lineTo(15, 1); g.lineTo(7, 9); g.lineTo(-4, 6); g.closePath(); g.fill(); g.stroke(); }
    else if (look === "orrery") { g.strokeStyle = "#ffd27a"; [6, 11, 16].forEach((r, i) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); const a = t * (1.2 - i * .3) + i * 2; g.fillStyle = ["#ff8a5c", "#7fe3f0", "#b79cf0"][i]; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 3, 0, 7); g.fill(); }); g.fillStyle = "#ffe9b0"; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill(); }
    else if (look === "jar") { g.fillStyle = "rgba(220,240,255,.35)"; g.beginPath(); g.roundRect(-11, -11, 22, 26, 6); g.fill(); g.stroke(); ["#7fe3a8", "#7fe3f0", "#b79cf0"].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); for (let x = -8; x <= 8; x += 2) g.lineTo(x, i * 5 - 3 + Math.sin(x * .5 + t * 2 + i) * 3); g.stroke(); }); g.fillStyle = "#8b8569"; g.fillRect(-8, -16, 16, 6); }
    else { g.rotate(t * .3); g.fillStyle = "#fff3c4"; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 8 : 16 + Math.sin(t * 3 + i) * 2, a = i * Math.PI / 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = "#ffb52e"; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); }
    g.restore();
  }
  function glint(g, x, y, t) { const k = Math.max(0, Math.sin(t * 2.2 + x)) ** 8; if (k < .05) return; g.save(); g.translate(x + 30, y + 16); g.fillStyle = `rgba(255,240,190,${k})`; [0, 1].forEach(i => { g.rotate(i * Math.PI / 2); g.beginPath(); g.moveTo(-9 * k, 0); g.lineTo(0, -1.6); g.lineTo(9 * k, 0); g.lineTo(0, 1.6); g.fill(); }); g.restore(); }
  function bellows(g, x, y, t, mode, mt, flash) { // a rooted, breathing lung of stone and moss
    const b = mode === "inhale" ? 1 + Math.min(1, mt / 1.8) * .16 : mode === "exhale" ? 1.16 - Math.min(1, mt / 1.4) * .2 : 1 + Math.sin(t * 2) * .03;
    g.save(); g.translate(x, y + 52); g.strokeStyle = "#3d4a3a"; g.lineWidth = 7; g.lineCap = "round"; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(i * 10, -14); g.quadraticCurveTo(i * 20, -6, i * 26, -1); g.stroke(); }
    g.scale(b, 2 - b); g.fillStyle = flash ? "#f2ffe0" : "#5f7a52"; g.beginPath(); g.moveTo(-46, 0); g.bezierCurveTo(-74, -70, -36, -112, 0, -104); g.bezierCurveTo(36, -112, 74, -70, 46, 0); g.fill();
    g.strokeStyle = "#45593c"; g.lineWidth = 4; for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(-54 + i * 3, -i * 20); g.quadraticCurveTo(0, -i * 20 + 12, 54 - i * 3, -i * 20); g.stroke(); }
    const o = mode === "inhale" ? 15 : mode === "exhale" ? 11 : 4; g.fillStyle = "#23301f"; g.beginPath(); g.ellipse(0, -100, 20, o, 0, 0, 7); g.fill(); g.fillStyle = "#b6e08a"; g.beginPath(); g.ellipse(0, -100, 11, o * .5, 0, 0, 7); g.fill(); g.restore();
    if (mode === "inhale") { g.strokeStyle = "rgba(182,224,138,.4)"; g.lineWidth = 2; for (let i = 0; i < 4; i++) { const q = 1 - (t * 1.2 + i / 4) % 1; g.beginPath(); g.arc(x, y, 60 + q * 150, 0, 7); g.stroke(); } }
  }
  function shuttle(g, x, y, t, i, hot) { g.save(); g.translate(x, y); g.rotate(t * .8 + i * 2); g.fillStyle = hot ? "#fff3c4" : "#c79a4a"; g.strokeStyle = "#1b2436"; g.lineWidth = 2; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, -19, 26, 0); g.quadraticCurveTo(0, 19, -26, 0); g.fill(); g.stroke(); g.fillStyle = "#1b2436"; g.beginPath(); g.ellipse(0, 0, 11, 5, 0, 0, 7); g.fill(); g.fillStyle = "#7fe3f0"; g.beginPath(); g.arc(Math.sin(t * 4 + i) * 6, 0, 3, 0, 7); g.fill(); g.restore(); }

  /* The Burr: a spherical one-eyed mining drone held in a thruster ring. */
  function machine(g, p, t) {
    const c = C.colors, f = p.face, down = p.dig ? p.dig.dy : p.aimDown;
    g.save(); g.translate(p.x, p.y + (p.dig ? Math.sin(t * 70) * 1.1 : 0));
    // exhaust from the ring pods
    if (p.flying) [-1, 1].forEach(s => { const l = 11 + Math.random() * 9; g.fillStyle = c.flame; g.globalAlpha = .85; g.beginPath(); g.moveTo(s * 15 - 3, 6); g.lineTo(s * 15 + 3, 6); g.lineTo(s * 15, 6 + l); g.fill(); g.globalAlpha = 1; });
    // folding legs
    if (!down) { g.strokeStyle = "#4d586e"; g.lineWidth = 3; g.lineCap = "round"; const st = p.grounded ? Math.sin(p.x * .2) * 2 : 0; [-8, 0, 8].forEach((d, i) => { g.beginPath(); g.moveTo(d * .7, 9); g.lineTo(d + (i % 2 ? -st : st), 15.5); g.stroke(); }); }
    // auger
    g.save();
    if (down) { g.translate(0, 11); g.rotate(Math.PI / 2); } else { g.translate(f * 11, 3); if (f < 0) g.rotate(Math.PI); }
    g.strokeStyle = "#c4cede"; g.lineWidth = 3.4; g.lineCap = "round"; g.beginPath();
    for (let i = 0; i <= 15; i++) g.lineTo(i, Math.sin(i * 1.1 - (p.dig ? t * 45 : 0)) * 6 * (1 - i / 17)); g.stroke(); g.restore();
    // sphere
    g.fillStyle = c.hull; g.strokeStyle = "#1b2436"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.stroke();
    g.fillStyle = "rgba(27,36,54,.16)"; g.beginPath(); g.arc(0, 0, 12, .3, 2.9); g.fill();
    // thruster ring
    g.strokeStyle = c.trim; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 2, 15.5, 4.5, 0, 0, Math.PI); g.stroke();
    g.fillStyle = c.ring; [-1, 1].forEach(s => { g.beginPath(); g.roundRect(s * 15 - 3.5, -4, 7, 11, 2); g.fill(); });
    // lamp eye
    g.fillStyle = "#1b2436"; g.beginPath(); g.arc(f * 5, -5, 6, 0, 7); g.fill();
    g.fillStyle = c.lamp; g.beginPath(); g.arc(f * 5.5, -5, 3.8, 0, 7); g.fill();
    g.strokeStyle = "#1b2436"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-f * 5, -12); g.lineTo(-f * 8, -19); g.stroke();
    g.fillStyle = Math.sin(t * 5) > 0 ? "#ff6a3d" : "#7a3a2c"; g.beginPath(); g.arc(-f * 8, -19, 2, 0, 7); g.fill();
    g.restore();
  }

  /* Surface: the permanent twilight belt of planet Gloam */
  function sky(g, w, h, camX, groundY, t) {
    const gr = g.createLinearGradient(0, groundY - 640, 0, groundY);
    gr.addColorStop(0, "#070b18"); gr.addColorStop(.5, "#12304a"); gr.addColorStop(.85, "#2f8088"); gr.addColorStop(1, "#c5e6b0");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) {
      g.fillStyle = `rgba(230,244,255,${.35 + .35 * Math.sin(t * 1.5 + i)})`; const z = i % 9 ? 1.6 : 3;
      g.fillRect((hash(i, 1) * 2200 - camX * .05 + 400) % 2200 - 200, groundY - 190 - hash(i, 2) * 800, z, z);
    }
    // ringed neighbour world and a small moon
    const X = w * .74 - camX * .06, Y = groundY - 370, r = 92;
    const ring = (a, b) => { g.save(); g.translate(X, Y); g.rotate(-.32); [[1.55, "#b7a4dc", 9], [1.82, "#7d8fc4", 5]].forEach(([k, col, lw]) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.ellipse(0, 0, r * k, r * k * .2, 0, a, b); g.stroke(); }); g.restore(); };
    ring(Math.PI, Math.PI * 2);
    g.save(); g.beginPath(); g.arc(X, Y, r, 0, 7); g.clip(); g.fillStyle = "#7a68b8"; g.fillRect(X - r, Y - r, r * 2, r * 2);
    g.translate(X, Y); g.rotate(-.32); ["#8f7dca", "#6655a3", "#a693d8", "#5b4b96"].forEach((col, i) => { g.fillStyle = col; g.fillRect(-r, -62 + i * 34, r * 2, 13 + i % 2 * 7); });
    g.fillStyle = "rgba(7,11,24,.45)"; g.beginPath(); g.arc(-r * .55, -r * .35, r * 1.25, 0, 7); g.rect(r * 2, -r * 2, -r * 4, r * 4); g.fill("evenodd"); g.restore();
    ring(0, Math.PI);
    g.fillStyle = "#cfe3e6"; g.beginPath(); g.arc(w * .47 - camX * .04, groundY - 455, 13, 0, 7); g.fill();
    // basalt columns on the horizon
    [[.2, "#245266", 210, 74], [.42, "#17324a", 130, 58]].forEach(([par, col, hh, gap], k) => {
      g.fillStyle = col;
      for (let i = -1; i < 46; i++) {
        const x = i * gap - camX * par, s = hh * (.22 + .78 * Math.pow(hash(i >> 2, k, 6), 1.4)) * (.72 + hash(i, k, 7) * .35);
        g.beginPath(); g.moveTo(x, groundY); g.lineTo(x, groundY - s); g.lineTo(x + gap * .3, groundY - s - 9); g.lineTo(x + gap + 1, groundY - s + 3); g.lineTo(x + gap + 1, groundY); g.fill();
      }
    });
  }
  function sign(g, x, y, text) {
    g.font = "700 14px 'Trebuchet MS',sans-serif"; const w = g.measureText(text).width + 18;
    g.fillStyle = "#101a2c"; g.fillRect(x - w / 2, y - 12, w, 23);
    g.fillStyle = "#e9eef5"; g.textAlign = "center"; g.fillText(text, x, y + 4);
  }
  const hazard = (g, x, y, w) => { g.save(); g.beginPath(); g.rect(x, y, w, 7); g.clip(); g.fillStyle = "#1b2436"; g.fillRect(x, y, w, 7); g.fillStyle = "#ffd27a"; for (let i = -7; i < w; i += 14) { g.beginPath(); g.moveTo(x + i, y + 7); g.lineTo(x + i + 7, y); g.lineTo(x + i + 14, y); g.lineTo(x + i + 7, y + 7); g.fill(); } g.restore(); };
  const buildings = {
    fuel(g, x, t) { // two pressure spheres on a rack
      g.strokeStyle = "#4d586e"; g.lineWidth = 6; g.beginPath(); [-52, -8, 8, 52].forEach(d => { g.moveTo(x + d, 0); g.lineTo(x + d * .8, -34); }); g.stroke();
      [-30, 30].forEach(d => {
        g.fillStyle = "#dfe7f2"; g.beginPath(); g.arc(x + d, -54, 27, 0, 7); g.fill();
        g.fillStyle = "rgba(27,36,54,.2)"; g.beginPath(); g.arc(x + d, -54, 27, .2, 2.6); g.fill();
        g.fillStyle = "#f0854e"; g.fillRect(x + d - 26, -58, 52, 7);
      });
      g.fillStyle = "#1b2436"; g.beginPath(); g.roundRect(x - 11, -34, 22, 34, 3); g.fill();
      g.fillStyle = Math.sin(t * 3) > 0 ? "#7fe3f0" : "#3b8a9a"; g.fillRect(x - 6, -28, 12, 8);
      sign(g, x, -100, "Fuel depot");
    },
    assay(g, x, t) { // headframe with a turning sheave, beside a processing shed
      g.strokeStyle = "#8a97ad"; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 62, 0); g.lineTo(x - 38, -112); g.lineTo(x - 14, 0); g.moveTo(x - 54, -36); g.lineTo(x - 22, -36); g.moveTo(x - 47, -70); g.lineTo(x - 29, -70); g.stroke();
      g.save(); g.translate(x - 38, -112); g.rotate(t * 1.2); g.strokeStyle = "#ffd27a"; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.moveTo(-14, 0); g.lineTo(14, 0); g.moveTo(0, -14); g.lineTo(0, 14); g.stroke(); g.restore();
      g.strokeStyle = "#c4cede"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 25, -106); g.lineTo(x + 14, -58); g.stroke();
      g.fillStyle = "#2f7f9e"; g.beginPath(); g.moveTo(x - 12, 0); g.lineTo(x - 12, -48); g.lineTo(x + 66, -66); g.lineTo(x + 66, 0); g.fill();
      g.fillStyle = "#246580"; for (let i = 0; i < 5; i++) g.fillRect(x - 4 + i * 15, -44 - i * 3, 5, 44 + i * 3);
      g.fillStyle = "#0b1322"; g.fillRect(x + 12, -34, 34, 34); hazard(g, x + 9, -41, 40);
      sign(g, x + 22, -84, "Assay office");
    },
    beacon(g, x, t, found, lit) {
      g.strokeStyle = "#8a97ad"; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 26, 0); g.lineTo(x - 5, -170); g.lineTo(x + 5, -170); g.lineTo(x + 26, 0);
      for (let i = 0; i < 5; i++) { const y = -i * 32, w = 26 - i * 3.9; g.moveTo(x - w, y); g.lineTo(x + w - 4, y - 32); } g.stroke();
      for (let i = 0; i < 5; i++) { g.fillStyle = i < found ? "#7fe3f0" : "#1b2436"; g.fillRect(x - 5, -30 - i * 28, 10, 18); }
      g.save(); g.translate(x, -174); g.rotate(-.6 + Math.sin(t * .4) * .25); g.fillStyle = "#e9eef5"; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI); g.fill(); g.restore();
      if (lit) for (let i = 0; i < 3; i++) { const q = (t * .5 + i / 3) % 1; g.strokeStyle = `rgba(127,227,240,${1 - q})`; g.lineWidth = 3; g.beginPath(); g.arc(x, -174, 20 + q * 130, 0, 7); g.stroke(); }
      sign(g, x, -212, "Beacon mast");
    },
    tele(g, x, t, found, lit, linked) { // standing ring gate
      g.fillStyle = "#4d586e"; g.fillRect(x - 46, -10, 92, 10); hazard(g, x - 46, -10, 92);
      const col = linked ? "183,156,240" : "120,132,160"; g.fillStyle = `rgba(${col},${.3 + Math.sin(t * 3) * .1})`; g.beginPath(); g.arc(x, -52, 36, 0, 7); g.fill();
      g.strokeStyle = "#dfe7f2"; g.lineWidth = 9; g.beginPath(); g.arc(x, -52, 40, 0, 7); g.stroke();
      g.strokeStyle = linked ? "#b79cf0" : "#66748d"; g.lineWidth = 4; for (let i = 0; i < 5; i++) { const s = t * (linked ? 1.5 : .2) + i * 1.257; g.beginPath(); g.arc(x, -52, 40, s, s + .5); g.stroke(); }
      sign(g, x, -114, "Teleporter");
    },
    refinery(g, x, t) { // crucible under twin stacks
      g.fillStyle = "#4d586e"; g.fillRect(x - 46, -96, 18, 96); g.fillRect(x - 20, -80, 18, 80); g.fillStyle = "#f0854e"; g.fillRect(x - 46, -96, 18, 7); g.fillRect(x - 20, -80, 18, 7);
      g.fillStyle = "rgba(255,255,255,.2)"; for (let i = 0; i < 3; i++) { const q = (t * .4 + i / 3) % 1; g.beginPath(); g.arc(x - 37 + q * 14, -100 - q * 40, 5 + q * 9, 0, 7); g.fill(); }
      g.fillStyle = "#66748d"; g.beginPath(); g.moveTo(x - 4, -46); g.lineTo(x + 50, -46); g.lineTo(x + 40, 0); g.lineTo(x + 6, 0); g.fill();
      g.fillStyle = `rgba(255,170,80,${.8 + Math.sin(t * 5) * .15})`; g.beginPath(); g.ellipse(x + 23, -46, 27, 7, 0, 0, 7); g.fill(); hazard(g, x + 4, -22, 38);
      sign(g, x, -118, "Refinery");
    },
    fab(g, x, t) { // pressurised dome with a robot arm
      g.fillStyle = "#dfe7f2"; g.beginPath(); g.arc(x - 6, 0, 58, Math.PI, 0); g.fill();
      g.strokeStyle = "#8a97ad"; g.lineWidth = 2; [18, 40].forEach(r => { g.beginPath(); g.ellipse(x - 6, 0, r, 58, 0, Math.PI, 0); g.stroke(); });
      g.fillStyle = "#1b2436"; g.fillRect(x - 28, -38, 44, 38); hazard(g, x - 31, -45, 50);
      const a = Math.sin(t * .9) * .35; g.save(); g.translate(x + 60, 0); g.strokeStyle = "#f0854e"; g.lineWidth = 8; g.lineCap = "round";
      g.rotate(a * .4); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -46); g.stroke(); g.translate(0, -46); g.rotate(-1.1 + a); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -34); g.stroke();
      if (Math.sin(t * 13) > .2) { g.fillStyle = "#fff6c8"; g.beginPath(); g.arc(0, -40, 4, 0, 7); g.fill(); } g.restore();
      sign(g, x, -78, "Fabrication bay");
    }
  };
  return { T, hash, shade, canvas, stratumAt, levelAt, ground, oreTex, gem, boulder, brine, gas, core, crystal, strut, pad, ventShield, ledge, crate, bomb, wreck, ruinBack, ruinWall, terminal, treasure, glint, bellows, shuttle, machine, sky, buildings };
})();
