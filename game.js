/* Game logic. Values come from config.js, drawing from art.js. */
(() => {
  const C = window.CONFIG, A = window.ART, T = A.T, P = C.physics, W = C.world, tune = C.tuning;
  const $ = id => document.getElementById(id);
  const cv = $("view"), g = cv.getContext("2d");
  const dark = A.canvas(1, 1), dg = dark.getContext("2d");
  const SLOTS = { base: "gloamdig-save-2", full: "gloamdig-save-full" }, RUN = "gloamdig-run", slot = () => game.run ? RUN : SLOTS[game.full ? "full" : "base"];

  // tile codes
  const EMPTY = 0, SOIL = 1, BOULDER = 2, BRINE = 3, GAS = 4, FOUND = 5, CAVE = 6, RUIN = 7, WALL = 8, ORE = 10, TREASURE = 100, CORE = 200;
  const HW = 16, HH = 17; // half size of the machine
  const ALL_TOWN = [
    { id: "refinery", x: 2.5, verb: "refine and craft", expansion: true },
    { id: "fuel", x: 6.5, verb: "refuel" },
    { id: "assay", x: 12.5, verb: "sell ore" },
    { id: "beacon", x: 18.5, verb: "check the beacon" },
    { id: "fab", x: 24.5, verb: "upgrade and repair" },
    { id: "tele", x: 30.5, verb: "use the teleporter" }
  ];
  let TOWN = ALL_TOWN.filter(b => !b.expansion);
  const money = n => "◈" + Math.round(n).toLocaleString("en-US");
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const call = (n, ...a) => { try { C.hooks[n] && C.hooks[n](game, ...a); } catch (e) { console.error("hook " + n, e); } };

  // Everything a save holds, with its starting value
  const blank = () => ({
    coins: C.start.coins, up: Object.fromEntries(Object.keys(C.upgrades).map(k => [k, 0])), items: { ...C.start.items }, cargo: [], cores: [], order: null,
    deepest: 0, rung: false, fuel: 0, hull: 0, pad: null, bossDead: false, loose: [], wrecks: [], relics: [], found: [], built: [], paidIn: {}, ledges: [], finds: 0, decorated: false,
    props: [], stock: {}, alloys: {}, gear: [], board: [], boardAt: 0, job: null, jobs: 0, slain: [], clock: 0, fauna: { list: [], woken: [] }, run: null
  });
  const game = window.game = {
    full: false, over: false, lampOff: false, ...blank(),
    state: "title", time: 0, grid: null, parts: [], floats: [], rings: [], shake: 0,
    heat: 0, air: 0, chill: 0, venting: false, hiss: [],
    p: { x: 0, y: 0, vx: 0, vy: 0, face: 1, grounded: false, dig: null },
    stat: k => {
      const u = C.upgrades[k], v = u.values[Math.min(game.up[k] || 0, u.values.length - 1)];
      return k === "hold" && has("rack") ? v + 4 : k === "lamp" && game.gear.includes("optics") ? v * 1.2 : k === "drill" && game.gear.includes("starbit") ? v * 1.25 : v;
    },
    tile: (x, y) => x < 0 || x >= W.width || y >= W.depth ? FOUND : y < 0 ? EMPTY : game.grid[y * W.width + x],
    setTile: (x, y, v) => { if (x >= 0 && x < W.width && y >= 0 && y < W.depth) game.grid[y * W.width + x] = v; },
    say, newGame, save, goHome, hurt
  };
  const has = id => game.built.includes(id), knows = id => game.found.includes(id); // built gadgets, known schematics
  const searched = q => q.id ? knows(q.id) : !!q.done;
  const items = () => Object.entries(C.items).filter(([, it]) => game.full || !it.expansion);
  const lampReach = () => game.stat("lamp") * tune.lamp * (game.lampOff ? .3 : 1);
  // How well you can make out what's buried at a tile: 1 is plain, 0 is just dirt
  const clarity = (x, y) => {
    const M = C.murk, murk = clamp((y - M.from) / (M.full - M.from), 0, 1) * M.max; if (murk <= 0) return 1;
    const away = Math.hypot((x + .5) * T - game.p.x, (y + .5) * T - game.p.y) / T * W.metresPerTile, q = clamp((away - game.stat("radio")) / M.blur, 0, 1);
    return 1 - murk * q * q * (3 - 2 * q);
  };
  game.clarity = clarity;
  const coreRow = i => Math.min(W.depth - 20, W.coreRows[i]);
  const absorb = () => { const a = C.upgrades.hull.absorb || [0]; return a[Math.min(game.up.hull || 0, a.length - 1)]; };
  const ring = (x, y, max, color) => game.rings.push({ x, y, max, color, life: .45 });
  const hollow = v => v === EMPTY || v === CAVE || v === RUIN;
  const blastproof = v => v === FOUND || v >= TREASURE;
  const solid = (x, y) => !hollow(game.tile(x, y));
  const diggable = v => !hollow(v) && v !== BOULDER && v !== FOUND;

  /* ---------- world ---------- */
  function generate() {
    const R = Math.random, w = W.width, d = W.depth, m = new Uint8Array(w * d);
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) {
      const q = y / d; let v = SOIL, r = R();
      const bo = y >= W.boulderFrom ? W.boulderChance * (.25 + .75 * q) : 0;
      const ga = y >= W.gasFrom ? W.gasChance * (.3 + .7 * q) : 0;
      const br = y >= W.brineFrom ? W.brineChance * (.3 + .7 * q) : 0;
      const rich = W.oreChance * (W.shallowOre + (1 - W.shallowOre) * Math.min(1, y / 70));
      if (y > 0 && r < rich) {
        const ws = C.ores.map(o => o.rarity * Math.exp(-(((y - o.peak) / o.spread) ** 2)));
        let s = R() * ws.reduce((a, b) => a + b, 0), i = 0;
        while (i < ws.length - 1 && (s -= ws[i]) > 0) i++;
        v = ORE + i;
      } else if ((r -= rich) > 0 && r < bo) v = BOULDER;
      else if ((r -= bo) > 0 && r < ga) v = GAS;
      else if ((r -= ga) > 0 && r < br) v = BRINE;
      m[y * w + x] = v;
    }
    for (let i = 0; i < W.caves; i++) {
      const cx = R() * w, cy = 14 + R() * (d - 20), rx = 1.5 + R() * 3.5, ry = 1 + R() * 1.4;
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
        if (x >= 0 && x < w && y > 5 && y < d && ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 < 1) m[y * w + x] = CAVE;
    }
    boss.carve(m); if (game.full) ex.carve(m);
    W.coreRows.forEach((row, i) => { if (!ex.guards(i)) m[coreRow(i) * w + 2 + Math.floor(R() * (w - 4))] = CORE + i; });
    return paveTown(m);
  }
  /* Ruins and rare finds. Older saves get them only below `from`, in ground nobody has seen. */
  function decorate(m, from = 0) {
    const R = Math.random, w = W.width, last = boss.top - 12; game.relics = []; game.decorated = true;
    const Q = C.ruins, span = ([a, b]) => a + Math.floor(R() * (b - a + 1)), gadgets = C.relics.map(r => r.id).filter(id => !knows(id));
    for (let i = gadgets.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [gadgets[i], gadgets[j]] = [gadgets[j], gadgets[i]]; } // a shuffle every browser does the same way
    for (let row = Math.max(Q.from, from); row < last; row++) {
      if (R() >= Q.chance || W.coreRows.some((_, i) => Math.abs(coreRow(i) - row) < 14)) continue;
      const iw = span(Q.width), ih = span(Q.height), x0 = 1 + Math.floor(R() * (w - iw - 1));
      for (let y = -1; y <= ih; y++) for (let x = -1; x <= iw; x++) {
        const edge = y < 0 || x < 0 || y === ih || x === iw; m[(row + y) * w + x0 + x] = !edge ? RUIN : y < ih && R() < .25 ? SOIL : WALL;
      }
      const y = row + ih - 1, q = { x: x0 + Math.floor(R() * (iw - 1)), y, done: false }; game.relics.push(q);
      if (gadgets.length && R() < Q.gadget) q.id = gadgets.pop();
      else { q.note = Math.floor(R() * Q.notes.length); if (R() < Q.cash) q.cash = Math.round((Q.cashBase + row * row * Q.cashPerRow2) / 10) * 10; else { const kit = ["patch", "cell", "charge", ...(row > 200 ? ["quarry", "recall"] : []), ...(row > C.heat.from ? ["thermal"] : []), ...(game.full ? ["prop"] : [])]; q.item = kit[Math.floor(R() * kit.length)]; q.count = q.item === "prop" ? 4 : 1 + Math.floor(R() * 2); } }
      const t = C.treasures.map((k, n) => n).filter(n => row >= C.treasures[n].from && row <= C.treasures[n].to); if (t.length && R() < Q.vault) m[y * w + x0 + iw - 1] = TREASURE + t[Math.floor(R() * t.length)];
      row += ih + Q.minGap;
    }
    C.treasures.forEach((t, i) => { for (let n = 0; n < t.count; n++) for (let k = 0; k < 60; k++) { const a = Math.max(t.from, from), y = a + Math.floor(R() * (t.to - a)), at = y * w + Math.floor(R() * w); if (a >= t.to) break; if (m[at] === SOIL) { m[at] = TREASURE + i; break; } } });
    return m;
  }
  function paveTown(m) { TOWN.forEach(b => { for (let x = -1; x <= 1; x++) m[Math.floor(b.x) + x] = FOUND; }); return m; }
  function setEdition(full) { game.full = !!full; TOWN = ALL_TOWN.filter(b => full || !b.expansion); }
  function newGame(full = game.full, attempt = null) {
    setEdition(full); Object.assign(game, blank(), { run: attempt, over: false, lampOff: false, chill: 0, parts: [], floats: [] }); life.forget(); boss.reset(); ex.reset();
    run.seeded("world", () => { game.grid = generate(); decorate(game.grid); });
    if (game.full) game.items.prop = 6;
    game.fuel = game.stat("tank"); game.hull = game.stat("hull"); game.order = makeOrder();
    place(); play(); say(`Hold ↓ to drill. Sell ore at the Assay office. Press K on the surface to save, P for all the controls.${readSave(slot()) ? " Your old save is kept until you do." : ""}`);
  }
  function worldFor(attempt) { // the map a run would get, without starting it
    const { full, run: was, relics, decorated, found, slain } = game; Object.assign(game, { run: attempt, found: [], slain: [] }); setEdition(attempt.full);
    try { return run.seeded("world", () => decorate(generate())); } finally { Object.assign(game, { run: was, relics, decorated, found, slain }); setEdition(full); }
  }
  function place() { Object.assign(game.p, { x: TOWN.find(b => b.id === "assay").x * T, y: -HH - 90, vx: 0, vy: 0, dig: null }); Object.assign(game, { heat: 0, hiss: [], venting: false, air: game.stat("air") }); ex.reset(); }
  function goHome() { burst(game.p.x, game.p.y, "#bff3e4", 24); place(); snap(); }
  function play() { game.state = "play"; closePanel(); $("title").hidden = true; $("hud").hidden = false; snap(); savedMark = progress(); call("onStart"); }

  /* ---------- settings ---------- */
  const settings = { aid: !!C.emergencyAid };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("gloamdig-settings"))); } catch (e) { /* defaults */ }
  game.settings = settings;
  const aidSwitch = () => `<label class="switch"><input type="checkbox" data-aid ${settings.aid ? "checked" : ""}><span><b>Emergency aid</b> If you run out of credits, the colony gives you half a tank and half a hull for free.</span></label>`;
  const bindAid = root => root.querySelectorAll("[data-aid]").forEach(i => i.onchange = () => { settings.aid = i.checked; try { localStorage.setItem("gloamdig-settings", JSON.stringify(settings)); } catch (e) { /* this session only */ } });

  /* ---------- cargo ---------- */
  const oreValue = i => Math.round(C.ores[i].value * tune.prices * (has("seal") ? 1.1 : 1));
  const loadShare = () => Math.min(1, game.cargo.reduce((a, i) => a + (C.ores[i].weight || 1), 0) / game.stat("hold"));
  const here = q => q.x === Math.floor(game.p.x / T) && q.y === Math.floor(game.p.y / T);
  const cheapest = () => game.cargo.reduce((a, i) => a < 0 || C.ores[i].value < C.ores[a].value ? i : a, -1);
  // Ejected ore lies where it fell. Whatever is waiting here and worth more takes its place.
  function eject(ore = cheapest()) {
    const at = game.cargo.indexOf(ore), p = game.p;
    if (at < 0) return say("The cargo bay is empty.");
    if (p.y < 0) return say("You're home. Sell it at the Assay office instead.");
    game.cargo.splice(at, 1);
    game.loose.forEach(q => { if (here(q) && C.ores[q.ore].value <= C.ores[ore].value) q.wait = true; });
    game.loose.push({ x: Math.floor(p.x / T), y: Math.floor(p.y / T), ore, wait: true });
    float("Ejected " + C.ores[ore].name, C.ores[ore].color); tone(260, .14, "square", .07, 130);
  }
  game.eject = eject;
  let fallT = 0;
  function looseOre(dt) {
    if ((fallT += dt) > .07) { fallT = 0; if (game.ledges.some(q => solid(q.x, q.y) || solid(q.x, q.y + 1))) game.ledges = game.ledges.filter(q => !solid(q.x, q.y) && !solid(q.x, q.y + 1)); game.loose.forEach(q => { if (q.y < W.depth - 1 && !solid(q.x, q.y + 1)) q.y++; }); game.wrecks.forEach(q => { if (q.y < W.depth - 1 && !solid(q.x, q.y) && !solid(q.x, q.y + 1)) q.y++; }); }
    for (let i = game.loose.length - 1; i >= 0; i--) {
      const q = game.loose[i];
      if (!here(q)) { q.wait = false; continue; }
      if (q.wait || game.cargo.length >= game.stat("hold")) continue;
      game.loose.splice(i, 1); game.cargo.push(q.ore); float("+ " + C.ores[q.ore].name, C.ores[q.ore].color); tone(440 + q.ore * 60, .12, "triangle", .18);
    }
  }
  // What you were carrying waits in the wreck, along with the rescue fee
  function salvage() {
    const q = game.wrecks.find(here); if (!q) return; let n = 0;
    while (q.cargo.length && game.cargo.length < game.stat("hold")) { q.cargo.sort((a, b) => C.ores[a].value - C.ores[b].value); game.cargo.push(q.cargo.pop()); n++; }
    game.coins += q.fee; const got = [n && `${n} ore`, q.fee && money(q.fee)].filter(Boolean).join(" and "); q.fee = 0;
    if (!q.cargo.length) game.wrecks.splice(game.wrecks.indexOf(q), 1);
    say(got ? `Salvaged ${got}.${q.cargo.length ? ` ${q.cargo.length} ore still inside.` : ""}` : "Your cargo bay is full. Eject something first."); tone(got ? 520 : 200, .25, "triangle", .2, got ? 900 : 150);
  }
  /* Schematics: ore goes in a bit at a time, from the cargo bay or the refinery stockpile */
  const oreId = id => C.ores.findIndex(o => o.id === id);
  const owed = r => Object.entries(r.needs).map(([k, n]) => [k, n - ((game.paidIn[r.id] || {})[k] || 0)]).filter(([k, n]) => n > 0 && oreId(k) >= 0);
  const stillNeeds = r => owed(r).map(([k, n]) => `${n} ${C.ores[oreId(k)].name}`).join(" and ");
  const carrying = k => game.cargo.filter(i => i === oreId(k)).length + (game.full ? game.stock[k] || 0 : 0);
  const openPlans = () => C.relics.filter(r => knows(r.id) && !has(r.id));
  function payIn(r) {
    const got = game.paidIn[r.id] = game.paidIn[r.id] || {};
    for (const [k, n] of owed(r)) for (let i = 0; i < n && carrying(k); i++) { const at = game.cargo.indexOf(oreId(k)); if (at >= 0) game.cargo.splice(at, 1); else game.stock[k]--; got[k] = (got[k] || 0) + 1; }
    if (owed(r).length) tone(420, .15, "square", .1, 520); else { game.built.push(r.id); delete game.paidIn[r.id]; jingle(); say(`${r.name} built. ${r.blurb}.`); }
  }
  function spareForPlans() { // how many of each carried ore the schematics still want
    const want = {}; openPlans().forEach(r => owed(r).forEach(([k, n]) => want[oreId(k)] = (want[oreId(k)] || 0) + n)); return want;
  }
  function journal() {
    const found = C.relics.filter(r => knows(r.id));
    panel("Journal", found.length ? found.map(r => `<h3>${r.name}, ${has(r.id) ? "built" : "schematic"}</h3><p><b>${r.blurb}.</b>${has(r.id) ? "" : ` Still needs ${stillNeeds(r)}.`}</p><p>${r.log}</p>`).join("") : "<p>Nothing yet. An earlier colony, Station Ember, left ruins down there. Your scanner picks them up when you're close.</p>");
  }
  function manifest() {
    const n = {}; game.cargo.forEach(i => n[i] = (n[i] || 0) + 1); const load = loadShare(), under = game.p.y >= 0;
    const rows = Object.keys(n).sort((a, b) => C.ores[a].value - C.ores[b].value).map(i => `<tr><td>${swatch(C.ores[i])}${C.ores[i].name} × ${n[i]}</td><td>${money(oreValue(i))} each</td><td>weight ${C.ores[i].weight || 1}</td><td>${under ? `<button data-k="1:${i}">Eject one</button> <button data-k="all:${i}">All</button>` : ""}</td></tr>`).join("");
    panel("Cargo bay", `<p>${game.cargo.length} of ${game.stat("hold")} slots. This load weakens your thrust by ${Math.round(load * C.load.liftLoss * 100)}% and burns ${Math.round(load * C.load.extraFuel * 100)}% more fuel in flight.</p>${rows ? `<table class="cargo">${rows}</table>` : "<p>Nothing aboard yet.</p>"}<p class="note">Ejected ore stays where it lands, so you can stash it and come back.</p>`, [["Journal", journal]]);
    bind(id => { const [k, i] = id.split(":"); for (let j = k === "all" ? n[i] : 1; j > 0; j--) eject(+i); manifest(); });
  }
  // Fuel for a straight climb from here with the current load, plus some slack
  const climbHome = () => Math.max(0, game.p.y) / (P.maxRise * game.stat("thrusters") * Math.sqrt(tune.lift)) * C.fuel.moving * tune.fuelUse * (1 + loadShare() * C.load.extraFuel) * 1.25;

  /* ---------- saving (kept in this browser) ----------
     Nothing saves by itself. The player presses K, or uses the pause menu, on the surface. */
  let savedMark = "", leaving = false;
  const progress = () => { const { fauna, clock, ...rest } = blank(); return JSON.stringify(Object.keys(rest).map(k => game[k])); };
  const unsaved = () => game.state !== "title" && !game.over && progress() !== savedMark;
  function saveGame() {
    if (game.p.y >= 0) return say("You can only save on the surface.");
    if (save()) { say("Game saved."); tone(520, .12, "triangle", .2); tone(780, .2, "triangle", .2, 780, .1); } else say("Not saved. This browser isn't letting the game store anything.");
  }
  function save() { // writes the save from anywhere; players go through saveGame
    if (!game.grid || game.state === "title" || game.over) return false;
    try {
      let s = ""; for (const v of game.grid) s += String.fromCharCode(v);
      const d = game.p.dig; // mid-drill, save where the bite started
      const keep = Object.fromEntries(Object.keys(blank()).map(k => [k, game[k]]));
      localStorage.setItem(slot(), JSON.stringify({ w: W.width, d: W.depth, grid: btoa(s), ...keep, x: d ? d.x0 : game.p.x, y: d ? d.y0 : game.p.y }));
      savedMark = progress(); return true;
    } catch (e) { return false; }
  }
  function readSave(key) { try { const s = JSON.parse(localStorage.getItem(key)); return s && s.grid ? s : null; } catch (e) { return null; } }
  function load(full, key = SLOTS[full ? "full" : "base"]) {
    game.run = null; setEdition(full); const s = readSave(key); if (!s) return newGame(full);
    try { restore(s); } catch (e) { // keep the damaged save aside rather than overwrite it
      console.error("save could not be read", e); try { localStorage.setItem(key + "-damaged", localStorage.getItem(key)); } catch (e2) { /* full */ }
      if (key === RUN && s.run) run.start(s.run); else newGame(full); say("That save was damaged, so a fresh world was dug. A copy was kept.");
    }
  }
  function restore(s) {
    const { w, d, grid, x, y, ...rest } = s, fresh = blank(); life.forget(); boss.reset(); ex.reset(); game.over = false; game.lampOff = false;
    if (!rest.built) rest.built = [...(rest.found || [])]; // gadgets found before schematics existed stay yours
    Object.assign(game, fresh, rest); game.up = { ...fresh.up, ...rest.up }; game.items = { ...rest.items };
    game.relics = game.relics.filter(q => !q.id || C.relics.some(r => r.id === q.id));
    game.wrecks = game.wrecks.map(q => ({ ...q, cargo: q.cargo.filter(i => C.ores[i]) })); if (game.job && game.job.kind === "ore" && !C.ores[game.job.ore]) game.job = null;
    game.cargo = game.cargo.filter(i => C.ores[i]); game.loose = (game.loose || []).filter(q => C.ores[q.ore]);
    if (game.order && !C.ores[game.order.ore]) game.order = null;
    game.order = game.order || makeOrder();
    if (w === W.width && d <= W.depth) { // older, shallower worlds get the new rows added underneath
      const old = Uint8Array.from(atob(grid), c => c.charCodeAt(0)); game.grid = generate();
      game.grid.set(d < W.depth ? old.subarray(0, w * (d - 17)) : old); paveTown(game.grid);
      if (d < W.depth) W.coreRows.forEach((_, i) => { // re-bury any core not found yet at its new depth
        game.grid.forEach((v, k) => { if (v === CORE + i) game.grid[k] = SOIL; });
        if (!game.cores.includes(i)) game.setTile(2 + Math.floor(Math.random() * (w - 4)), coreRow(i), CORE + i);
      });
      game.grid.forEach((v, i) => { if (v >= ORE && v < TREASURE && !C.ores[v - ORE] || v >= TREASURE && v < CORE && !C.treasures[v - TREASURE]) game.grid[i] = SOIL; });
      for (let i = 0; i < W.boulderFrom * w; i++) if (game.grid[i] === BOULDER) game.grid[i] = SOIL; // worlds from before the limit
      if (!game.decorated) decorate(game.grid, game.deepest + 10);
      place(); if (!solid(Math.floor(x / T), Math.floor(y / T))) { game.p.x = x; game.p.y = y; }
    } else { Object.assign(game, { cores: [], pad: null, loose: [], wrecks: [], props: [], ledges: [], job: null, slain: [] }); game.grid = generate(); decorate(game.grid); place(); say("World size changed, so a fresh world was dug."); }
    game.fuel = Math.min(game.fuel, game.stat("tank")); game.hull = Math.min(game.hull, game.stat("hull")); // in case config.js shrank them
    if (!(game.hull > 0)) game.hull = game.stat("hull") * .5; if (!(game.fuel > 0)) game.fuel = game.stat("tank") * .6;
    play();
  }

  /* ---------- sound (synthesised) ---------- */
  let ac, master, noise, drillGain, wingGain, ventGain, sound = 0; // 0 all on, 1 music off, 2 silent
  function audio() {
    if (ac) { ac.resume(); return; }
    try {
      ac = new AudioContext(); master = ac.createGain(); master.gain.value = .5; master.connect(ac.destination);
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noise = b;
      const loop = (f, q) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain(); s.buffer = b; s.loop = true; fl.type = "bandpass"; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = 0; s.connect(fl).connect(gn).connect(master); s.start(); return gn; };
      drillGain = loop(230, 2); wingGain = loop(620, 3); ventGain = loop(2600, .8);
    } catch (e) { ac = null; }
  }
  function tone(f, len = .15, type = "triangle", vol = .2, to = f, delay = 0) {
    if (!ac) return; const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(v).connect(master); o.start(t); o.stop(t + len);
  }
  function boom() {
    if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), t = ac.currentTime;
    s.buffer = noise; f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(60, t + .6);
    v.gain.setValueAtTime(.8, t); v.gain.exponentialRampToValueAtTime(.001, t + .6); s.connect(f).connect(v).connect(master); s.start(); s.stop(t + .6);
  }
  const jingle = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 1.2, "sine", .18, f, i * .14));
  /* ---------- music: a work crew that never clocks off ----------
     Boots on 1 and 3, pickaxes on 2 and 4, cart rattle between, a low riff and
     a plucked lead. Riffs are made up as it goes and repeat A A B A. */
  let band, beat = 0, nextBeat = 0, riffs = null, mode = "";
  const MINOR = [0, 3, 5, 7, 10, 12, 15, 17];
  function hit(freq, to, len, vol, type, at) {
    const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(to, at + len);
    v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(v).connect(band); o.start(at); o.stop(at + len + .02);
  }
  function rattle(freq, len, vol, at) {
    const n = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(); n.buffer = noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.4;
    v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(.001, at + len); n.connect(f).connect(v).connect(band); n.start(at, Math.random() * .8, len + .02);
  }
  function pluck(freq, len, vol, at, bright) {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain(); o.type = "sawtooth"; o.frequency.value = freq; f.type = "lowpass"; f.Q.value = 3;
    f.frequency.setValueAtTime(bright, at); f.frequency.exponentialRampToValueAtTime(260, at + len); v.gain.setValueAtTime(.001, at); v.gain.linearRampToValueAtTime(vol, at + .006); v.gain.exponentialRampToValueAtTime(.001, at + len);
    o.connect(f).connect(v).connect(band); o.start(at); o.stop(at + len + .02);
  }
  const boots = (at, vol = 1) => { hit(118, 42, .2, .5 * vol, "sine", at); rattle(170, .09, .35 * vol, at); };
  const pick = (at, vol = 1) => { hit(1830, 1790, .22, .055 * vol, "triangle", at); hit(2710, 2680, .13, .035 * vol, "square", at); hit(4120, 4080, .07, .025 * vol, "triangle", at); rattle(3600, .05, .28 * vol, at); };
  function writeRiffs() { // two bars of bass and lead for A, and again for B
    const R = Math.random, make = () => {
      const bass = Array(32).fill(null), lead = Array(32).fill(null); let k = 2 + (R() * 3 | 0);
      for (let i = 0; i < 32; i += 2) {
        const strong = i % 8 === 0; if (strong || R() < .42) bass[i] = strong ? 0 : [0, 0, -2, 3, 5][R() * 5 | 0];
        if (R() < (i % 4 === 2 ? .8 : .45)) { k = clamp(k + [-2, -1, -1, 1, 1, 2][R() * 6 | 0], 0, 7); lead[i] = MINOR[k]; if (R() < .22) lead[i + 1] = MINOR[clamp(k + 1, 0, 7)]; }
      }
      lead[28] = 0; lead[29] = lead[30] = lead[31] = null; return { bass, lead };
    };
    return [make(), make()];
  }
  function music() {
    if (!ac) return;
    const M = C.music || {}, fight = boss.fighting() || ex.fighting(), row = game.p.y / T, now = fight ? "fight" : game.state === "title" || row < 0 ? "surface" : row > W.depth * .5 ? "deep" : "mine";
    if (!band) { band = ac.createGain(); band.gain.value = 0; band.connect(master); }
    const quiet = game.state === "panel" ? .45 : [1, 1, .55, .2][stage]; // the band drops out as the tank empties band.gain.setTargetAtTime(sound === 0 ? .62 * (M.volume ?? 1) * quiet : 0, ac.currentTime, .15);
    if (now !== mode) { if (now === "fight" || mode === "fight" || !riffs) riffs = writeRiffs(); mode = now; }
    if (nextBeat < ac.currentTime - .2) nextBeat = ac.currentTime + .05; // tab was asleep
    while (nextBeat < ac.currentTime + .16) {
      const len = 60 / ((fight ? M.fightTempo : M.tempo) || 104) / 4, at = nextBeat + (beat % 2 ? len * .22 : 0), i = beat % 16, bar = Math.floor(beat / 16), part = riffs[[0, 0, 1, 0][Math.floor(bar / 2) % 4]], n = beat % 32;
      const root = (now === "surface" ? 98 : now === "deep" ? 73.4 : 82.4) * 2 ** ([0, 0, 5, 0, 0, 0, 3, -2][bar % 8] / 12), up = s => root * 2 ** (s / 12);
      if (i === 0 || i === 8) boots(at); if (i === 10 && bar % 2) boots(at, .55); if (fight && i % 4 === 2) boots(at, .6);
      if (i === 4 || i === 12) pick(at); if (i === 15 && bar % 4 === 3) pick(at, .6); if (now === "deep" && i === 4) pick(at + len * 3, .3);
      if (i % 2 === 0) rattle(i % 4 ? 5200 : 2400, .045, i % 4 ? .12 : .07, at); if (fight || bar % 4 === 3 && i > 11) rattle(6100, .03, .08, at);
      if (part.bass[n] !== null) { pluck(up(part.bass[n]), len * 2.6, .3, at, 620); hit(up(part.bass[n]), up(part.bass[n]), len * 2.2, .16, "triangle", at); }
      if (part.lead[n] !== null && (now !== "deep" || bar % 4 < 2)) pluck(up(part.lead[n]) * (now === "deep" ? 2 : 4) / (now === "surface" ? 1 : 1), len * 2.4, .1, at, 2600);
      if (now !== "surface" && bar % 4 === 1 && i === 8) [0, 7].forEach(s => hit(up(s) * 2, up(s) * 1.96, len * 6, .05, "sawtooth", at)); // the crew grunts along
      beat++; nextBeat += len; if (beat % 256 === 0) riffs = writeRiffs();
    }
  }

  /* ---------- effects ---------- */
  function burst(x, y, color, n = 10, sp = 150) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, s = Math.random() * sp; game.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: .4 + Math.random() * .5, color, r: 1.5 + Math.random() * 3 }); } }
  function float(text, color = "#ffe3b8", x = game.p.x, y = game.p.y) { game.floats.push({ x, y: y - 26 - game.floats.length * 4, text, color, life: 1.5 }); }
  let sayTimer;
  function say(text) { const t = $("toast"); t.textContent = text; t.classList.add("on"); clearTimeout(sayTimer); sayTimer = setTimeout(() => t.classList.remove("on"), 3400); }
  /* opts.impact: the hull absorbs part. opts.blast: also deflected by venting air. */
  function hurt(n, why, opts = {}) {
    if (game.state !== "play") return;
    n = n * tune.damage; if (opts.impact || opts.blast) n *= 1 - absorb(); if (opts.blast && game.venting) n *= 1 - C.gas.deflect; if (n < .5) return;
    game.hull -= n; game.shake = Math.min(14, 4 + n * .4); float("-" + Math.ceil(n) + " hull", "#ff8d7a"); tone(140, .25, "sawtooth", .2, 50);
    if (game.hull <= 0) down(why || "Hull breach.");
  }
  const breakLedges = (x, y, r) => { game.ledges = game.ledges.filter(q => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) > r); };
  const addHeat = n => { if (game.chill <= 0) game.heat = Math.min(100, game.heat + n * tune.heat); };
  function gasBlast(x, y, power = 1) {
    const cx = (x + .5) * T, cy = (y + .5) * T, p = game.p, near = 1 - Math.hypot(p.x - cx, p.y - cy) / T / C.gas.reach;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = game.tile(x + i, y + j); if ((v === SOIL || v === GAS) && !padFloor(x + i, y + j)) game.setTile(x + i, y + j, EMPTY); }
    breakLedges(x, y, 1); life.scare(cx, cy, T * C.gas.reach); for (let i = -1; i <= 1; i++) ex.disturb(x + i, y - 1);
    boom(); ring(cx, cy, T * C.gas.reach, "#e4ffb8"); burst(cx, cy, "#e4ffb8", 45, 330); game.shake = 9;
    if (near <= 0) return;
    if (game.venting) float("Blast deflected", "#7fe3f0");
    else { addHeat(C.gas.heat); if (!p.dig) { p.vx += Math.sign(p.x - cx) * 260 * near; p.vy -= 120 * near; } }
    hurt(power * (C.gas.damage + y * C.gas.damagePerRow) * Math.min(1, .45 + near), "Caught in a gas explosion.", { blast: true });
  }
  // Drilling can breach a pocket nobody could see: a jolt, a jet, then the floor goes
  let eruptAt = 0;
  function maybeErupt(x, y) {
    const E = C.gas, q = (y - E.eruptFrom) / (W.depth - E.eruptFrom), below = game.tile(x, y + 1);
    if (q < 0 || game.time < eruptAt || boss.inside() || ex.fighting() || padFloor(x, y + 1) || !(below === SOIL || below === GAS)) return;
    if ((game.run ? A.hash(x, y, 77) : Math.random()) > E.eruptChance[0] + (E.eruptChance[1] - E.eruptChance[0]) * q) return;
    eruptAt = game.time + E.eruptGap; game.setTile(x, y + 1, GAS); game.hiss.push({ x, y: y + 1, t: E.eruptWarning, geyser: true });
    game.shake = 7; tone(2600, E.eruptWarning, "sawtooth", .09, 5200); tone(60, E.eruptWarning, "sawtooth", .22, 95); float("ERUPTION", "#e4ffb8");
  }
  function erupt(h) {
    const p = game.p, cx = (h.x + .5) * T, over = Math.abs(p.x - cx) < T * .8 && p.y < (h.y + 1) * T && p.y > (h.y - 5) * T;
    for (let i = 0; i < 40; i++) game.parts.push({ x: cx + (Math.random() - .5) * 26, y: h.y * T, vx: (Math.random() - .5) * 90, vy: -300 - Math.random() * 420, life: .5 + Math.random() * .5, color: "#e4ffb8", r: 2 + Math.random() * 4 });
    gasBlast(h.x, h.y, C.gas.eruptPower); if (over && game.state === "play" && !game.venting) { p.dig = null; p.grounded = false; p.vy = -P.maxRise * 1.5; }
  }
  let gasTimer = 8, cookT = 0;
  function environment(dt) { // heat, air and gas
    const p = game.p, row = p.y / T, H = C.heat, cap = game.stat("air");
    const was = game.venting; game.venting = !!keys.q && game.air > 0;
    if (game.venting) { game.air -= C.air.ventPerSecond * dt; game.heat -= H.ventCooling * dt; if (Math.random() < .3) burst(p.x, p.y, "#dff8ff", 1, 240); if (game.air <= 0) { game.air = 0; game.venting = false; keys.q = false; say("Air tank empty. Let it refill."); } }
    else { if (was) tone(500, .1, "sine", .06, 250); if (!keys.q) game.air = Math.min(cap, game.air + C.air.refillPerSecond * (has("heart") ? 2 : 1) * (row < 0 ? 8 : 1) * dt); }
    game.chill = Math.max(0, game.chill - dt);
    const gain = row < H.from ? 0 : (row - H.from) / (W.depth - H.from) * H.maxPerSecond * tune.heat * (has("cold") ? .67 : 1) * (game.gear.includes("jacket") ? .67 : 1);
    if (game.chill > 0) game.heat -= 10 * dt;
    else if (!gain) game.heat -= (row < 0 ? H.surfaceCooling : H.shallowCooling) * dt;
    else game.heat += (gain - cap * C.air.passiveCooling) * dt;
    game.heat = clamp(game.heat, 0, 100);
    if (game.heat >= 100) { if ((cookT += dt) > 1) { cookT = 0; say("Overheating! Hold Q to vent, or use a thermal patch."); hurt(H.damagePerSecond, "The hull cooked through."); } } else cookT = .5;
    if (game.state !== "play") return;
    if (row > W.gasFrom && !boss.inside() && !ex.fighting() && (gasTimer -= dt) < 0) {
      const px = Math.floor(p.x / T), py = Math.floor(row), near = [];
      for (let y = py - 3; y <= py + 3; y++) for (let x = px - 3; x <= px + 3; x++) if (game.tile(x, y) === GAS) near.push({ x, y, t: C.gas.warning });
      if (near.length) { game.hiss.push(near[Math.random() * near.length | 0]); gasTimer = C.gas.every * (.6 + Math.random() * .8); say("Gas pocket rupturing! Get clear or hold Q to vent air."); tone(1800, C.gas.warning, "sawtooth", .05, 3200); }
      else gasTimer = 1.5;
    }
    game.hiss = game.hiss.filter(h => { if (game.tile(h.x, h.y) !== GAS) return false; if ((h.t -= dt) > 0) return true; if (h.geyser) erupt(h); else gasBlast(h.x, h.y); return false; });
  }
  function down(why) {
    if (game.state !== "play") return;
    stage = 0; $("alarm").className = "s0"; $("alarm").textContent = "";
    boom(); burst(game.p.x, game.p.y, C.colors.trim, 40, 260); const d = game.p.dig, last = d && { x: Math.floor(d.x0 / T), y: Math.floor(d.y0 / T) }; game.p.dig = null;
    if (C.onDeath === "permadeath") {
      try { localStorage.removeItem(slot()); } catch (e) { /* nothing stored */ } game.over = true;
      return panel(why, `<p>The drone stays down there. You reached ${game.deepest * W.metresPerTile} m.</p>`, [["Land on a new world", () => newGame()]], false);
    }
    const fee = Math.floor(game.coins * C.rescueFee), lost = game.cargo.length, p = game.p, buried = p.y >= 0, y = Math.floor(p.y / T);
    if (buried && (lost || fee)) {
      let at = { x: Math.floor(p.x / T), y }; if (last && solid(at.x, at.y)) at = last;
      game.wrecks.push({ ...at, cargo: game.cargo, fee }); if (game.wrecks.length > C.wrecks) game.wrecks.shift();
    }
    game.coins -= fee; if (buried) game.cargo = []; game.fuel = game.stat("tank") * .6; game.hull = game.stat("hull") * .5; place();
    panel(why, `<p>A recovery drone flies a fresh frame down and tows you home.</p>${buried && (lost || fee) ? `<p>Your wreck is still at ${(y + 1) * W.metresPerTile} m with ${[lost && `${lost} ore`, fee && `${money(fee)} of your credits`].filter(Boolean).join(" and ")} inside. Reach it and press E to salvage it.</p>` : `<p>The tow cost ${money(fee)}.</p>`}`, [["Relaunch", () => { snap(); closePanel(); }]], false);
  }

  /* ---------- input ---------- */
  const keys = {};
  const MAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "u", KeyW: "u", Space: "u", ArrowDown: "d", KeyS: "d", KeyQ: "q", ShiftLeft: "q" };
  addEventListener("keydown", e => {
    if (e.target.matches && e.target.matches("input,textarea")) { if (e.code === "Escape") closePanel(); return; }
    audio();
    if (game.state === "panel") { if (e.code === "Escape" && panelCloses) closePanel(); return; }
    if (game.state !== "play") return;
    if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === "KeyE" || e.code === "Enter") { const b = near(); if (b) { e.preventDefault(); shops[b.id](); } }
    if (e.code === "KeyK") saveGame();
    if (e.code === "KeyM") game.run ? say("The Workshop is off during a speedrun.") : workshop();
    if (e.code === "KeyX") eject();
    if (e.code === "KeyC") manifest();
    if (e.code === "KeyJ") journal();
    if (e.code === "KeyF") { game.lampOff = !game.lampOff; tone(game.lampOff ? 300 : 600, .06, "square", .06); say(game.lampOff ? "Headlamp off. Cave life loses interest." : "Headlamp on."); }
    if (e.code === "KeyN") { sound = (sound + 1) % 3; if (master) master.gain.value = sound === 2 ? 0 : .5; say(["Sound and music on", "Music off", "All sound off"][sound]); }
    if (e.code === "Escape" || e.code === "KeyP") pause();
    for (const [k, it] of items()) if (e.code === "Digit" + it.key || e.key === it.key) use(k);
  });
  addEventListener("keyup", e => { if (MAP[e.code]) keys[MAP[e.code]] = false; });
  addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
  addEventListener("pointerdown", audio);
  addEventListener("beforeunload", e => { if (!leaving && unsaved()) { e.preventDefault(); e.returnValue = ""; } });

  function use(k) {
    const it = C.items[k], p = game.p;
    if (!game.items[k]) return say(`No ${it.label.toLowerCase()} left. The fabrication bay sells them.`);
    if (k === "patch" && game.hull >= game.stat("hull")) return say("The hull is already intact.");
    if (k === "cell" && game.fuel >= game.stat("tank")) return say("The tank is already full.");
    if (it.radius && (p.dig || p.y < 0)) return say("Set the charge underground, while not drilling.");
    if (it.prop && !ex.useProp()) return;
    if (it.ledge) {
      const x = Math.floor(p.x / T), y = Math.floor(p.y / T);
      if (p.dig || p.y < 0 || !hollow(game.tile(x, y))) return say("Use the ledge underground, while not drilling.");
      if (solid(x, y + 1)) return say("You're already on solid ground. Use it partway down a shaft.");
      if (game.ledges.some(q => q.x === x && q.y === y)) return say("There's already a ledge here.");
      game.ledges.push({ x, y }); p.y = Math.min(p.y, (y + 1) * T - HH); p.vy = 0; p.vx *= .3; float("Ledge set", "#ffd27a"); tone(300, .1, "square", .1, 420); burst((x + .5) * T, (y + 1) * T, "#8a97ad", 10, 120);
    }
    if (it.pad && (p.dig || !p.grounded || !solid(Math.floor(p.x / T), Math.floor(p.y / T) + 1) || p.y < 0 || boss.inside() || ex.fighting() || game.wrecks.some(here) || game.relics.some(here))) return say("Stand on clear, solid ground underground to plant the pad.");
    if (it.pad && game.tile(Math.floor(p.x / T), Math.floor(p.y / T) + 1) >= ORE) return say("There's something worth digging under here. Plant the pad on plain ground.");
    game.items[k]--;
    if (it.heal) { game.hull = Math.min(game.stat("hull"), game.hull + it.heal); float("Patched", "#bff3e4"); tone(400, .2, "triangle", .2, 700); }
    if (it.fuel) { game.fuel = Math.min(game.stat("tank"), game.fuel + it.fuel); float("Topped up", "#ffd27a"); tone(300, .2, "triangle", .2, 600); }
    if (it.radius && boss.fighting()) boss.throwBomb(it); else if (it.radius && ex.fighting()) ex.throwBomb(it);
    else if (it.radius) {
      const cx = Math.floor(p.x / T), cy = Math.floor(p.y / T), hold = game.stat("hold"); let got = 0;
      for (let y = cy - it.radius; y <= cy + it.radius; y++) for (let x = cx - it.radius; x <= cx + it.radius; x++) {
        const v = game.tile(x, y); if (y < 0 || y >= W.depth || x < 0 || x >= W.width || blastproof(v) || hollow(v) || padFloor(x, y)) continue;
        if (it.keepOre && v >= ORE && game.cargo.length < hold) { game.cargo.push(v - ORE); got++; }
        game.setTile(x, y, EMPTY); burst((x + .5) * T, (y + .5) * T, "#c7d0de", it.radius > 1 ? 4 : 7);
      }
      breakLedges(cx, cy, it.radius); life.scare(p.x, p.y, (it.radius + 1) * T); for (let x = cx - it.radius; x <= cx + it.radius; x++) ex.disturb(x, cy - it.radius);
      boom(); game.shake = 6 + it.radius * 4; ring(p.x, p.y, (it.radius + .5) * T, "#ffd27a"); if (got) float(`+ ${got} ore`, "#ffd27a");
    }
    if (it.cool) { game.heat = 0; game.chill = it.cool; float("Cooled", "#7fe3f0"); tone(900, .4, "sine", .2, 300); }
    if (it.pad) { game.pad = { x: Math.floor(p.x / T), y: Math.floor(p.y / T) }; say("Pad planted. Press E on it to go home. The colony Teleporter brings you back."); tone(400, .5, "sine", .2, 1200); }
    if (k === "recall") { goHome(); tone(300, .6, "sine", .25, 1200); }
  }

  /* ---------- running out of fuel ----------
     Low, very low, critical: each worse than the last. Only sounds underground. */
  let fuelTick = 0, alarmT = 0, stage = 0;
  function fuelAlarm(dt) {
    const A3 = C.fuel.alarm, share = game.fuel / game.stat("tank"), below = game.p.y > T, was = stage;
    fuelTick = Math.max(0, fuelTick - dt * 5);
    stage = !below ? 0 : share <= A3[2] ? 3 : share <= A3[1] ? 2 : share <= A3[0] ? 1 : 0;
    if (stage > was) { alarmT = 0; if (stage === 1) tone(98, 1.1, "sawtooth", .2, 73); }
    if (stage >= 2 && (alarmT -= dt) <= 0) {
      const crit = stage === 3; alarmT = crit ? .62 : 1.5;
      tone(crit ? 466 : 392, .2, "sawtooth", crit ? .17 : .11, crit ? 440 : 370); tone(crit ? 311 : 277, .26, "sawtooth", crit ? .17 : .11, crit ? 294 : 262, crit ? .22 : .3); // klaxon
      tone(62, .13, "sine", .5, 38); tone(55, .15, "sine", .38, 34, .19); // your own pulse
      if (crit) { rattleSputter(); game.shake = Math.max(game.shake, 3.5); }
    }
    const el = $("alarm"), text = ["", "Fuel low", "Fuel very low", "Fuel critical"][stage];
    if (el.textContent !== text) el.textContent = text; const cls = "s" + stage; if (el.className !== cls) el.className = cls;
  }
  function rattleSputter() { if (!ac) return; for (let i = 0; i < 3; i++) tone(70 + Math.random() * 40, .05, "square", .12, 40, i * .07 + Math.random() * .03); }

  /* ---------- simulation ---------- */
  function step(dt) {
    const p = game.p, wings = game.stat("thrusters");
    game.time += dt; call("onTick", dt);
    if (game.state !== "play") return;
    let burn = p.y > 0 ? C.fuel.idle : 0;
    p.flying = false; p.aimDown = !!keys.d;
    if (p.dig) {
      const d = p.dig; d.t += dt / d.time; burn = C.fuel.drilling;
      const q = Math.min(1, d.t); p.x = d.x0 + (d.x1 - d.x0) * q; p.y = d.y0 + (d.y1 - d.y0) * q;
      if (Math.random() < .35) burst(p.x + d.dx * 18, p.y + d.dy * 18, C.strata[A.stratumAt(d.tx, d.ty)].speck, 1, 110);
      if (d.t >= 1) { p.dig = null; p.vx = d.dx * P.drillCarry; p.vy = 0; dug(d.tx, d.ty); }
    } else {
      const dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
      if (dir) { p.face = dir; p.vx += dir * P.walkAccel * dt; burn = C.fuel.moving; } else p.vx *= Math.pow(p.grounded ? P.glideGround : P.glideAir, dt / tune.glide);
      const mw = P.maxWalk * (.8 + .2 * wings); p.vx = clamp(p.vx, -mw, mw);
      p.vy += P.gravity * tune.gravity * dt;
      if (keys.u) {
        const share = loadShare(), load = 1 - C.load.liftLoss * share;
        p.vy -= P.lift * tune.lift * (.7 + .3 * wings) * load * dt; p.flying = true; burn = C.fuel.moving * (1 + C.load.extraFuel * share);
      }
      p.vy = clamp(p.vy, -P.maxRise * wings * Math.sqrt(tune.lift), P.maxFall);
      move(dt);
      if (p.grounded && !keys.u) {
        if (keys.d) {
          const tx = Math.floor(p.x / T), ty = Math.floor((p.y + HH + 3) / T);
          if (solid(tx, ty)) startDig(tx, ty, 0, 1); else p.vx = clamp(((tx + .5) * T - p.x) * 8, -90, 90);
        } else if (dir) {
          const tx = Math.floor((p.x + dir * (HW + 3)) / T), ty = Math.floor(p.y / T);
          if (ty >= 0 && solid(tx, ty)) startDig(tx, ty, dir, 0);
        }
      }
    }
    looseOre(dt); environment(dt); if (game.state !== "play") return;
    boss.step(dt); if (game.state !== "play") return;
    life.step(dt); if (game.state !== "play") return;
    ex.step(dt); if (game.state !== "play") return;
    const row = Math.max(0, Math.floor((p.y + HH) / T)); if (row > game.deepest) game.deepest = row;
    const units = Math.ceil(game.fuel); game.fuel -= burn * tune.fuelUse * dt;
    if (Math.ceil(game.fuel) < units && game.fuel > 0) { tone(150, .05, "square", .07, 90); tone(1400, .02, "square", .03); fuelTick = 1; }
    fuelAlarm(dt);
    if (game.fuel <= 0) { game.fuel = 0; down("The tank ran dry."); }
  }
  function move(dt) {
    const p = game.p;
    p.x += p.vx * dt;
    const y0 = Math.floor((p.y - HH) / T), y1 = Math.floor((p.y + HH - .1) / T);
    for (let y = y0; y <= y1; y++) {
      const r = Math.floor((p.x + HW) / T), l = Math.floor((p.x - HW) / T);
      if (p.vx > 0 && solid(r, y)) { p.x = r * T - HW - .01; p.vx = 0; }
      else if (p.vx < 0 && solid(l, y)) { p.x = (l + 1) * T + HW + .01; p.vx = 0; }
    }
    p.x = clamp(p.x, HW, W.width * T - HW);
    const feet = p.y + HH; p.y += p.vy * dt; p.grounded = false;
    if (p.y < -760) { p.y = -760; p.vy = Math.max(0, p.vy); }
    const x0 = Math.floor((p.x - HW) / T), x1 = Math.floor((p.x + HW) / T);
    for (let x = x0; x <= x1; x++) {
      const b = Math.floor((p.y + HH) / T), a = Math.floor((p.y - HH) / T);
      if (p.vy >= 0 && solid(x, b)) {
        const v = p.vy; p.y = b * T - HH; p.vy = 0; p.grounded = true;
        if (v > 160) burst(p.x, p.y + HH, "#d8cfe8", 5, 70);
        if (v > P.safeLanding && !has("gimbal")) hurt((v - P.safeLanding) * P.landingDamage, "You landed far too hard.", { impact: true });
      } else if (p.vy < 0 && solid(x, a)) { p.y = (a + 1) * T + HH + .01; p.vy = 0; }
    }
    // ledges hold you from above only; fly up through them, or hold down to drop
    if (!p.grounded && p.vy >= 0 && !keys.d) for (const q of game.ledges) {
      const top = (q.y + 1) * T; if (q.x !== Math.floor(p.x / T) || feet > top + .5 || p.y + HH < top) continue;
      const v = p.vy; p.y = top - HH; p.vy = 0; p.grounded = true; if (v > P.safeLanding && !has("gimbal")) hurt((v - P.safeLanding) * P.landingDamage, "You landed far too hard.", { impact: true }); break;
    }
  }
  let lastClunk = 0;
  const padFloor = (x, y) => game.pad && x === game.pad.x && y === game.pad.y + 1 && game.tile(x, y) < ORE; // never undermine the pad, never lock in a find
  function startDig(tx, ty, dx, dy) {
    if (padFloor(tx, ty)) { if (game.time - lastClunk > .6) { lastClunk = game.time; say("The teleport pad is anchored here. Dig beside it."); } return; }
    const v = game.tile(tx, ty), p = game.p;
    if (!diggable(v)) {
      if (game.time - lastClunk > .6) { lastClunk = game.time; tone(190, .08, "square", .08); if (v === BOULDER) say("Solid boulder. Go around, or use a blast charge."); else if (ty === 0) say("Landing pad. Drill in the open ground between the buildings."); }
      return;
    }
    p.dig = { tx, ty, dx, dy, t: 0, time: P.digTime * (1 + ty * P.hardnessPerRow) * (v === WALL ? 1.6 : 1) / (game.stat("drill") * tune.drillSpeed), x0: p.x, y0: p.y, x1: (tx + .5) * T, y1: (ty + 1) * T - HH };
  }
  function dug(x, y) {
    const v = game.tile(x, y), cx = (x + .5) * T, cy = (y + .5) * T; let kind = "soil", ore = null;
    game.setTile(x, y, EMPTY);
    if (v >= CORE) {
      kind = "core"; game.cores.push(v - CORE); jingle(); burst(cx, cy, "#7fe3f0", 40, 220);
      say(game.cores.length < W.coreRows.length ? `Beacon core recovered! ${game.cores.length} of ${W.coreRows.length} found.` : game.bossDead ? "That is the last core. Take them to the beacon mast." : "That is the last core. But something below is still jamming the signal.");
    } else if (v >= TREASURE) {
      const t = C.treasures[v - TREASURE]; kind = "treasure"; game.coins += t.value; game.finds++; jingle(); burst(cx, cy, "#ffd27a", 46, 260); ring(cx, cy, 110, "#ffd27a");
      float("+ " + money(t.value), "#ffd27a"); say(`${t.name}! Worth ${money(t.value)}, paid straight to your account.`);
    } else if (v >= ORE) {
      kind = "ore"; ore = C.ores[v - ORE];
      if (game.cargo.length < game.stat("hold")) { game.cargo.push(v - ORE); float("+ " + ore.name, ore.color); burst(cx, cy, ore.color, 9); tone(440 + (v - ORE) * 60, .16, "triangle", .2, 800 + (v - ORE) * 60); }
      else { // left loose in the tunnel until you make room
        game.loose.push({ x, y, ore: v - ORE, wait: false }); tone(200, .12, "square", .08); const low = cheapest();
        float(ore.name + " left loose", "#ff8d7a"); say(C.ores[low].value < ore.value ? `Bay full. Press X to swap out ${C.ores[low].name} for ${ore.name}.` : `Bay full. Everything aboard is worth at least as much as this ${ore.name}.`);
      }
    } else if (v === GAS) { kind = "gas"; gasBlast(x, y); }
    else if (v === BRINE) { kind = "brine"; burst(cx, cy, "#beff46", 24, 200); hurt(5 + y / 28, "Acid ate through the hull."); }
    if (game.state === "play") { ex.disturb(x, y); if (kind === "soil" || kind === "ore") maybeErupt(x, y); }
    call("onDig", { kind, x, y, ore });
  }
  const near = () => {
    const p = game.p, d = game.pad, rel = game.relics.find(here);
    if (p.y < 0) return !p.grounded ? null : TOWN.find(b => Math.abs(b.x * T - p.x) < 68);
    if (game.wrecks.some(here)) return { id: "wreck", verb: "salvage your wreck" };
    if (rel) return { id: "relic", verb: searched(rel) ? "read the log again" : "search the terminal" };
    return d && Math.floor(p.x / T) === d.x && Math.floor(p.y / T) === d.y ? { id: "pad", verb: "teleport to the colony" } : null;
  };

  /* ---------- panels ---------- */
  let panelCloses = true;
  function panel(title, html, buttons = [], closes = true) {
    game.state = "panel"; panelCloses = closes; for (const k in keys) keys[k] = false;
    $("ptitle").textContent = title; $("pbody").innerHTML = html; const f = $("pfoot"); f.innerHTML = "";
    [...buttons, ...(closes ? [["Back to mining", closePanel]] : [])].forEach(([t, fn, off]) => { const b = document.createElement("button"); b.textContent = t; b.disabled = !!off; b.onclick = fn; f.append(b); });
    $("panel").hidden = false; const first = f.querySelector("button:not(:disabled)"); first && first.focus();
  }
  function closePanel() { $("panel").hidden = true; if (game.state === "panel") { game.state = "play"; } if (document.activeElement) document.activeElement.blur(); }
  const bind = fn => $("pbody").querySelectorAll("[data-k]").forEach(b => b.onclick = () => fn(b.dataset.k, b));
  const spend = n => { if (game.coins < n) return false; game.coins -= n; tone(660, .1, "triangle", .2); tone(990, .16, "triangle", .2, 990, .08); return true; };
  const swatch = o => `<i class="sw" style="background:${o.color}"></i>`;

  const makeOrder = () => run.nth("order", rollOrder);
  function rollOrder() {
    const reach = (game.deepest || 0) + 35, ok = C.ores.map((o, i) => i).filter(i => C.ores[i].peak <= reach);
    const pick = ok.slice(-3), ore = pick[Math.random() * pick.length | 0] || 0, qty = 3 + (Math.random() * 4 | 0);
    return { ore, qty, done: 0, bonus: Math.round(C.ores[ore].value * qty * 1.2) };
  }
  const shops = {
    wreck: () => salvage(),
    relic() {
      const q = game.relics.find(here), r = q.id && C.relics.find(k => k.id === q.id), fresh = !searched(q); q.done = true;
      let got = "";
      if (fresh) {
        if (r) { game.found.push(r.id); got = `<b>Schematic: ${r.name}.</b> ${r.blurb}. Needs ${stillNeeds(r)}. Build it at the Fabrication bay.`; }
        else if (q.cash) { game.coins += q.cash; got = `<b>Found: ${money(q.cash)}</b> in an old pay tin.`; }
        else if (C.items[q.item]) { game.items[q.item] = (game.items[q.item] || 0) + q.count; got = `<b>Found: ${C.items[q.item].label} × ${q.count}.</b> ${C.items[q.item].blurb}.`; }
        jingle();
      }
      panel("Station Ember", `<p>${r ? r.log : C.ruins.notes[q.note] || "The screen is too worn to read."}</p>${got ? `<p class="note">${got}</p>` : ""}`, [["Journal", journal]]);
    },
    pad() { goHome(); tone(300, .6, "sine", .25, 1200); },
    tele() {
      const d = game.pad;
      panel("Teleporter", d ? `<p>Linked to your pad at ${(d.y + 1) * W.metresPerTile} m. Trips are free in both directions.</p><p class="note">Planting another pad moves the link.</p>` : "<p>No pad linked. Buy a teleport pad at the Fabrication bay, plant it underground, and you can jump between it and the colony as often as you like.</p>",
        [["Teleport to pad", () => { closePanel(); burst(game.p.x, game.p.y, "#b79cf0", 24); game.setTile(d.x, d.y, EMPTY); Object.assign(game.p, { x: (d.x + .5) * T, y: (d.y + 1) * T - HH, vx: 0, vy: 0, dig: null }); snap(); burst(game.p.x, game.p.y, "#b79cf0", 24); tone(1200, .6, "sine", .25, 300); }, !d]]);
    },
    fuel() {
      const need = game.stat("tank") - game.fuel, cost = Math.ceil(need * C.fuel.price), can = Math.min(need, game.coins / C.fuel.price);
      const half = game.stat("tank") / 2, broke = settings.aid && !game.run && game.fuel + can < half; // never strand a player with no credits
      panel("Fuel depot", `<p>Refined on site, ${money(C.fuel.price)} a unit. You have ${money(game.coins)}.</p><p>Tank: ${Math.floor(game.fuel)} of ${game.stat("tank")}</p>`,
        [...(broke ? [["Emergency ration: half a tank, free", () => { game.fuel = half; closePanel(); }]] : []), [can >= need ? `Fill up for ${money(cost)}` : `Buy ${Math.floor(can)} for ${money(Math.floor(can) * C.fuel.price)}`, () => { if (can >= need) { if (!spend(Math.min(game.coins, cost))) return; game.fuel = game.stat("tank"); } else { const n = Math.floor(can); spend(n * C.fuel.price); game.fuel += n; } closePanel(); }, need < .5 || can < 1]]);
    },
    assay() {
      const n = {}; game.cargo.forEach(i => n[i] = (n[i] || 0) + 1); const o = game.order, oo = C.ores[o.ore];
      let total = 0; const rows = Object.keys(n).map(i => { const v = oreValue(i) * n[i]; total += v; return `<tr><td>${swatch(C.ores[i])}${C.ores[i].name}</td><td>× ${n[i]}</td><td>${money(v)}</td></tr>`; }).join("");
      const want = spareForPlans(), keep = []; game.cargo.forEach(i => { if (want[i] > 0) { want[i]--; keep.push(i); } });
      const sell = kept => () => {
        const goods = [...game.cargo]; kept.forEach(i => goods.splice(goods.indexOf(i), 1)); const sum = goods.reduce((a, i) => a + oreValue(i), 0);
        game.coins += sum; o.done += goods.filter(i => i === o.ore).length; game.cargo = [...kept]; let msg = `Sold for ${money(sum)}.`;
        if (o.done >= o.qty) { game.coins += o.bonus; msg += ` Contract filled: ${money(o.bonus)} bonus!`; game.order = makeOrder(); jingle(); }
        else { tone(660, .1); tone(880, .2, "triangle", .2, 880, .1); }
        call("onSell", sum); closePanel(); say(msg);
      };
      const left = o.qty - o.done;
      panel("Assay office", `${rows ? `<table>${rows}<tr class="sum"><td>Total</td><td></td><td>${money(total)}</td></tr></table>` : "<p>Your cargo bay is empty. Bring back some ore.</p>"}
        <p class="note">Supply contract: ${swatch(oo)}${left} more ${oo.name} earns a ${money(o.bonus)} bonus.</p>${ex.boardHtml()}`,
        [...(keep.length ? [[`Keep ${keep.length} for schematics, sell the rest for ${money(total - keep.reduce((a, i) => a + oreValue(i), 0))}`, sell(keep), keep.length === game.cargo.length]] : []), [`Sell everything for ${money(total)}`, sell([]), !total]]);
      if (game.full) ex.boardBind(shops.assay);
    },
    fab() {
      const fix = Math.ceil((game.stat("hull") - game.hull) * C.repairPrice), half = game.stat("hull") / 2;
      const ups = Object.entries(C.upgrades).map(([k, u]) => {
        const l = game.up[k], nx = l + 1 < u.costs.length;
        return `<div class="card"><b>${u.label}</b><span class="pips">${u.costs.map((_, i) => `<i class="${i <= l ? "on" : ""}"></i>`).join("")}</span><small>${u.blurb}</small><small>${u.names[l] || "Tier " + (l + 1)}, ${u.values[l]}${soak(u, l)}</small>
          ${nx ? `<button data-k="u:${k}" ${game.coins < u.costs[l + 1] ? "disabled" : ""}>${u.names[l + 1] || "Tier " + (l + 2)}, ${u.values[l + 1]}${soak(u, l + 1)}<em>${money(u.costs[l + 1])}</em></button>` : `<small>Fully upgraded</small>`}</div>`;
      }).join("");
      const its = items().map(([k, it]) => `<div class="card"><b>${it.label}</b><small>${it.blurb}. You have ${game.items[k] || 0}.</small><button data-k="i:${k}" ${game.coins < it.price ? "disabled" : ""}>Buy one<em>${money(it.price)}</em></button></div>`).join("");
      const plans = openPlans().map(r => `<div class="card"><b>${r.name}</b><small>${r.blurb}</small>${Object.entries(r.needs).map(([k, n]) => `<small>${swatch(C.ores[oreId(k)])}${C.ores[oreId(k)].name}: ${n - (owed(r).find(q => q[0] === k) || [0, 0])[1]} of ${n} in</small>`).join("")}<button data-k="p:${r.id}" ${owed(r).some(([k]) => carrying(k)) ? "" : "disabled"}>${owed(r).every(([k, n]) => carrying(k) >= n) ? "Build it" : "Put in what I have"}</button></div>`).join("");
      panel("Fabrication bay", `<p>You have ${money(game.coins)}.</p>${plans ? `<h3>Schematics</h3><div class="cards">${plans}</div><h3>Upgrades</h3>` : ""}<div class="cards">${ups}</div><h3>Equipment</h3><div class="cards four">${its}</div>`,
        [...(settings.aid && !game.run && game.hull + game.coins / C.repairPrice < half ? [["Emergency weld: half hull, free", () => { game.hull = half; shops.fab(); }]] : []), [fix > 0 ? `Repair hull for ${money(Math.min(fix, game.coins))}` : "Hull intact", () => { const pay = Math.min(fix, game.coins); if (spend(pay)) game.hull = pay === fix ? game.stat("hull") : game.hull + pay / C.repairPrice; shops.fab(); }, fix <= 0 || game.coins < 1]]);
      bind(id => {
        const [t, k] = id.split(":");
        if (t === "p") payIn(C.relics.find(r => r.id === k));
        else if (t === "u") { const before = game.stat(k); if (spend(C.upgrades[k].costs[game.up[k] + 1])) { game.up[k]++; const add = game.stat(k) - before; if (k === "tank") game.fuel += add; if (k === "hull") game.hull += add; } }
        else if (spend(C.items[k].price)) game.items[k] = (game.items[k] || 0) + 1;
        const y = $("pbody").scrollTop; shops.fab(); $("pbody").scrollTop = y;
      });
    },
    beacon() {
      const all = W.coreRows.length, n = game.cores.length;
      if (game.rung) return panel("Beacon mast", "<p>Transmitting. The relief fleet is on its way, and there is still plenty of ore down there.</p>");
      if (n < all) return panel("Beacon mast", `<p>The supply ship broke up on arrival, and the ${all} power cores for this beacon punched deep into the crust. Without them, nobody knows the colony is here. You have ${n}.</p><p class="note">Your scanner shows the direction once a core is close.</p>`);
      if (!game.bossDead) return panel("Beacon mast", `<p>All cores are seated, but the channel is full of noise. Something alive is broadcasting over you from a chamber about ${boss.top * W.metresPerTile} m down.</p><p class="note">Go armed. Blast charges work on it, and so does your drill once it cracks open. Bring thermal patches.</p>`);
      panel("Beacon mast", "<p>All cores are seated and holding charge. The transmitter is ready.</p>", [["Send the signal", () => {
        game.rung = true; for (let i = 0; i < 4; i++) setTimeout(jingle, i * 900);
        panel("Signal received", `<p>Eleven minutes of static. Then a voice, faint and very surprised, reads your coordinates back to you. Across the colony, people come out to look at the sky.</p><p>You drilled ${game.deepest * W.metresPerTile} m into an alien planet to make that call. Keep mining as long as you like.</p>`);
      }]]);
    }
  };
  const soak = (u, l) => u.absorb && u.absorb[l] ? `, absorbs ${Math.round(u.absorb[l] * 100)}% of impacts` : "";
  function armed(text, sure, fn) { let a = false; return [text, e => { if (a) return fn(); a = true; e.target.textContent = sure; }]; }
  function pause() {
    const up = game.p.y < 0, leave = () => { leaving = true; location.reload(); };
    panel("Paused", run.summary() + $("help").innerHTML + (game.run ? "" : aidSwitch()), [[up ? "Save game" : "Save on the surface", () => { closePanel(); saveGame(); }, !up], ["Journal", journal], ...(game.run ? [] : [["Workshop", workshop]]), unsaved() ? armed("Title screen", "Lose unsaved progress?", leave) : ["Title screen", leave], ...(game.run ? run.buttons() : [armed("New game", "Leave this world?", () => newGame())])]);
    bindAid($("pbody"));
  }
  /* Live tuning */
  function workshop() {
    const L = { gravity: "Gravity", lift: "Thrust", drillSpeed: "Drill speed", fuelUse: "Fuel use", lamp: "Headlamp reach", prices: "Ore prices", damage: "Damage taken", heat: "Heat", glide: "Glide", zoom: "Zoom" };
    const text = () => "tuning: {\n" + Object.keys(L).map(k => `    ${k}: ${tune[k]}`).join(",\n") + "\n  },";
    panel("Workshop", `<p>Changes apply at once and last until you refresh. To keep them, paste the block below over <code>tuning</code> in config.js.</p>
      <div class="sliders">${Object.keys(L).map(k => `<label>${L[k]}<input type="range" data-t="${k}" min="${["fuelUse", "damage", "heat"].includes(k) ? 0 : k === "zoom" ? .6 : .2}" max="${k === "zoom" ? 1.8 : 4}" step="0.1" value="${tune[k]}"><output>${tune[k]}×</output></label>`).join("")}</div><textarea id="ttext" rows="13" readonly spellcheck="false"></textarea>`,
      [["Add ◈1,000", () => { game.coins += 1000; tone(800, .1); hud(); }], ["Refuel and repair", () => { game.fuel = game.stat("tank"); game.hull = game.stat("hull"); tone(600, .1); hud(); }]]);
    $("ttext").value = text();
    $("pbody").querySelectorAll("[data-t]").forEach(i => i.oninput = () => { tune[i.dataset.t] = +i.value; i.nextElementSibling.textContent = i.value + "×"; $("ttext").value = text(); if (i.dataset.t === "zoom") resize(); });
  }

  const boss = game.boss = window.makeBoss(game, { keys, hurt, burst, tone, boom, say, addHeat, ring, float, jingle });
  const ex = game.ex = window.makeExpansion(game, { keys, hurt, burst, tone, boom, say, addHeat, ring, float, jingle, panel, bind, money, swatch, spend, closePanel, solid, hollow, shops, coreRow, nth: (...a) => run.nth(...a) });
  const run = window.makeSpeedrun(game, { panel, armed, newGame, worldFor });
  const life = game.life = window.makeLife(game, { keys, hurt, burst, tone, say, float, solid, hollow, has, lampReach, busy: () => boss.inside() || ex.fighting(), offLimits: (x, y) => y >= boss.top || game.full && ex.rooms.some(r => y >= r.y0 && y <= r.y1 && x >= r.x0 && x <= r.x1) });

  /* ---------- drawing ---------- */
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const cam = { x: 0, y: 0, w: 0, h: 0, s: 1 };
  function resize() {
    const r = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * r; cv.height = innerHeight * r;
    cam.s = Math.max(innerHeight / 640, innerWidth / 1500) * tune.zoom * r * (cam.wide ? .84 : 1); cam.w = cv.width / cam.s; cam.h = cv.height / cam.s;
    dark.width = Math.ceil(cam.w / 2); dark.height = Math.ceil(cam.h / 2);
  }
  addEventListener("resize", resize);
  const aim = () => [cam.w > W.width * T ? (W.width * T - cam.w) / 2 : clamp(game.p.x - cam.w / 2, 0, W.width * T - cam.w), boss.fighting() ? (boss.top + W.depth - 3) / 2 * T - cam.h / 2 + 45 : ex.fighting() ? (ex.foe.r.y0 + ex.foe.r.y1 + 1) / 2 * T - cam.h / 2 + 10 : Math.min(game.p.y - cam.h * .5, W.depth * T + 80 - cam.h)];
  function snap() { [cam.x, cam.y] = aim(); }

  function draw(dt) {
    if (!!cam.wide !== boss.fighting()) { cam.wide = boss.fighting(); const w = cam.w, h = cam.h; resize(); cam.x += (w - cam.w) / 2; cam.y += (h - cam.h) / 2; } // pull back for the fight
    const p = game.p, t = game.time, [ax, ay] = aim(), k = 1 - Math.pow(.0008, dt);
    cam.x += (ax - cam.x) * k; cam.y += (ay - cam.y) * k; game.shake *= Math.pow(.01, dt);
    const sx = (Math.random() - .5) * game.shake, sy = (Math.random() - .5) * game.shake;
    g.setTransform(cam.s, 0, 0, cam.s, 0, 0);
    if (cam.y < 0) A.sky(g, cam.w, cam.h, cam.x, -cam.y, t);
    g.translate(-cam.x + sx, -cam.y + sy);
    if (cam.y < 60) {
      for (let i = 0; i < 26; i++) if (!TOWN.some(b => Math.abs(b.x * T - i * 71) < 85)) A.crystal(g, i * 71, 2, 14 + A.hash(i, 1) * 24, ["#7fe3f0", "#b79cf0", "#6fd0a8"][i % 3], t);
      TOWN.forEach(b => A.buildings[b.id](g, b.x * T, t, game.cores.length, game.rung, !!game.pad));
    }
    const x0 = Math.floor(cam.x / T) - 1, x1 = Math.ceil((cam.x + cam.w) / T) + 1, y0 = Math.max(0, Math.floor(cam.y / T) - 1), y1 = Math.ceil((cam.y + cam.h) / T) + 1;
    const d = p.dig;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const v = game.tile(x, y), X = x * T, Y = y * T, h = A.hash(x, y), tex = A.ground[A.levelAt(x, y)][h * 4 | 0];
      if (x < 0 || x >= W.width || y >= W.depth) { g.fillStyle = "#0a0f1c"; g.fillRect(X, Y, T + .6, T + .6); continue; }
      const digging = d && d.tx === x && d.ty === y;
      if (hollow(v) || digging) g.drawImage(tex.hollow, X, Y, T + .6, T + .6);
      if (v === RUIN) { A.ruinBack(g, X, Y, h); continue; }
      if (hollow(v)) { if (v === CAVE && h > .45 && solid(x, y + 1)) A.crystal(g, X + 24, Y + T + 1, 10 + h * 22, h > .72 ? "#7fe3f0" : "#b79cf0", t); else if (!game.full && v === EMPTY && y > 0 && x % 3 === 0 && solid(x, y + 1) && solid(x, y - 1)) A.strut(g, X, Y); continue; }
      if (digging) { g.save(); g.beginPath(); if (d.dy) g.rect(X, p.y + HH, T + 1, T * 2); else if (d.dx > 0) g.rect(p.x + HW, Y, T * 2, T + 1); else g.rect(p.x - HW - T * 2, Y, T * 2, T + 1); g.clip(); }
      g.drawImage(tex.solid, X, Y, T + .6, T + .6);
      if (v !== WALL && v !== FOUND && v !== SOIL && game.state !== "title" && !(v === GAS && game.hiss.some(q => q.x === x && q.y === y))) g.globalAlpha = clarity(x, y); // a rupturing pocket always shows
      if (v >= CORE) A.core(g, X, Y, t);
      else if (v >= TREASURE) A.treasure(g, X, Y, (C.treasures[v - TREASURE] || {}).look, t);
      else if (v === WALL) A.ruinWall(g, X, Y, h);
      else if (v >= ORE) { const o = A.oreTex[v - ORE]; if (o) g.drawImage(o[h * 3 | 0], X, Y, T, T); }
      else if (v === BOULDER) A.boulder(g, X, Y, h * 50 | 0);
      else if (v === BRINE) A.brine(g, X, Y, t, h);
      else if (v === GAS) {
        const h = game.hiss.find(q => q.x === x && q.y === y); if (h) { g.fillStyle = `rgba(228,255,120,${.35 + Math.sin(t * 28) * .3})`; g.fillRect(X, Y, T, T); }
        A.gas(g, X, Y, h ? t * 6 : t);
      }
      else if (v === FOUND) { g.fillStyle = "#3a465c"; g.fillRect(X, Y, T + .6, T); g.fillStyle = "#66748d"; g.fillRect(X + 2, Y + 2, 21, 20); g.fillRect(X + 25, Y + 2, 21, 20); g.fillRect(X + 2, Y + 25, 44, 20); }
      g.globalAlpha = 1; if (digging) g.restore();
      // rims where the ground meets open space
      if (y === 0) { g.fillStyle = "#a9b8cc"; g.fillRect(X, Y - 2, T + .6, 6); }
      else if (hollow(game.tile(x, y - 1))) { g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(X, Y, T + .6, 3); }
      g.fillStyle = "rgba(10,6,24,.45)";
      if (hollow(game.tile(x, y + 1))) g.fillRect(X, Y + T - 4, T + .6, 4);
      if (y > 0 && x > 0 && hollow(game.tile(x - 1, y))) g.fillRect(X, Y, 3, T);
      if (y > 0 && x < W.width - 1 && hollow(game.tile(x + 1, y))) g.fillRect(X + T - 3, Y, 3, T);
    }
    const pile = {};
    game.loose.forEach(q => { if (q.y < y0 || q.y > y1) return; const k = q.x + "," + q.y, i = pile[k] = (pile[k] || 0) + 1; if (i > 9) return; g.save(); g.translate(q.x * T + 10 + (i - 1) % 5 * 7, q.y * T + 41 - (i > 5 ? 8 : 0)); A.gem(g, C.ores[q.ore].shape, C.ores[q.ore].color, 6); g.restore(); });
    game.relics.forEach(q => { if (q.y >= y0 && q.y <= y1) A.terminal(g, q.x * T, q.y * T, t, searched(q)); });
    game.wrecks.forEach(q => { if (q.y >= y0 && q.y <= y1 && !solid(q.x, q.y)) A.wreck(g, q.x * T, q.y * T, t); });
    game.ledges.forEach(q => { if (q.y >= y0 && q.y <= y1) A.ledge(g, q.x * T, q.y * T); });
    ex.draw(g, t); life.draw(g, t);
    if (game.pad) A.pad(g, game.pad.x * T, game.pad.y * T, t);
    if (cam.y + cam.h > boss.top * T) boss.draw(g, t);
    if (game.state !== "title") { A.machine(g, p, t); if (game.venting) A.ventShield(g, p.x, p.y, t); }
    game.rings = game.rings.filter(q => (q.life -= dt) > 0);
    game.rings.forEach(q => { const f = 1 - q.life / .45; g.globalAlpha = 1 - f; g.strokeStyle = q.color; g.lineWidth = 10 * (1 - f) + 1; g.beginPath(); g.arc(q.x, q.y, q.max * Math.sqrt(f), 0, 7); g.stroke(); }); g.globalAlpha = 1;
    game.parts = game.parts.filter(q => (q.life -= dt) > 0);
    game.parts.forEach(q => { q.vy += 420 * dt; q.x += q.vx * dt; q.y += q.vy * dt; g.globalAlpha = Math.min(1, q.life * 3); g.fillStyle = q.color; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    // darkness, cut open around the headlamp
    const deep = clamp((p.y - T) / (T * 9), 0, 1) * (boss.fighting() ? .28 : ex.fighting() ? .5 : .93);
    if (deep > 0 && game.state !== "title") {
      const r = lampReach() * (stage === 3 ? .72 + .28 * Math.abs(Math.sin(t * 5) * Math.sin(t * 2.3)) : 1) * (1 + Math.sin(t * 9) * .008), lx = (p.x - cam.x) / 2, ly = (p.y - cam.y) / 2;
      dg.globalCompositeOperation = "source-over"; dg.clearRect(0, 0, dark.width, dark.height);
      dg.fillStyle = `rgba(9,6,22,${deep})`; dg.fillRect(0, Math.max(0, -cam.y / 2), dark.width, dark.height);
      dg.globalCompositeOperation = "destination-out"; const gr = dg.createRadialGradient(lx, ly, r * .12, lx, ly, r / 2);
      gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(.6, "rgba(0,0,0,.8)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      dg.fillStyle = gr; dg.fillRect(0, 0, dark.width, dark.height);
      g.drawImage(dark, cam.x, cam.y, dark.width * 2, dark.height * 2);
      g.globalCompositeOperation = "soft-light"; const w = g.createRadialGradient(p.x, p.y, 5, p.x, p.y, r); w.addColorStop(0, "rgba(255,217,138,.55)"); w.addColorStop(1, "rgba(255,217,138,0)");
      g.fillStyle = w; g.fillRect(cam.x, cam.y, cam.w, cam.h); g.globalCompositeOperation = "source-over";
    }
    if (game.state !== "title" && p.y > 0) {
      life.glow(g, t); const far = game.stat("lamp") * tune.lamp * 1.5;
      for (let y = y0; y < y1; y++) for (let x = Math.max(0, x0); x < Math.min(W.width, x1); x++) { const v = game.tile(x, y); if (v >= TREASURE && v < CORE && Math.hypot((x + .5) * T - p.x, (y + .5) * T - p.y) < far) { g.globalAlpha = clarity(x, y); A.glint(g, x * T, y * T, t); } } g.globalAlpha = 1;
    }
    if (stage > 1 && game.state === "play") { // red closing in, in time with the klaxon
      const beat = still ? .7 : .5 + .5 * Math.sin(t * (stage === 3 ? 8 : 4.2)), e = g.createRadialGradient(cam.x + cam.w / 2, cam.y + cam.h / 2, cam.h * (stage === 3 ? .22 : .36), cam.x + cam.w / 2, cam.y + cam.h / 2, cam.w * .62);
      e.addColorStop(0, "rgba(190,10,25,0)"); e.addColorStop(1, `rgba(190,10,25,${(stage === 3 ? .5 : .28) + beat * .25})`); g.fillStyle = e; g.fillRect(cam.x, cam.y, cam.w, cam.h);
    }
    if (game.heat > 55 && game.state !== "title") { // heat creeping in from the edges
      const q = (game.heat - 55) / 45 * .55, e = g.createRadialGradient(cam.x + cam.w / 2, cam.y + cam.h / 2, cam.h * .35, cam.x + cam.w / 2, cam.y + cam.h / 2, cam.w * .65);
      e.addColorStop(0, "rgba(255,90,40,0)"); e.addColorStop(1, `rgba(255,90,40,${q})`); g.fillStyle = e; g.fillRect(cam.x, cam.y, cam.w, cam.h);
    }
    g.textAlign = "center"; g.font = "700 15px 'Trebuchet MS',sans-serif"; g.lineWidth = 4; g.strokeStyle = "rgba(20,14,34,.8)"; g.lineJoin = "round";
    game.floats = game.floats.filter(f => (f.life -= dt) > 0);
    game.floats.forEach(f => { f.y -= 32 * dt; g.globalAlpha = Math.min(1, f.life * 2); g.strokeText(f.text, f.x, f.y); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y); });
    g.globalAlpha = 1;
  }

  /* ---------- HUD ---------- */
  function hud() {
    const bar = (id, v, m) => { $(id).style.transform = `scaleX(${clamp(v / m, 0, 1)})`; $(id + "n").textContent = `${Math.ceil(v)} / ${m}`; $(id).parentNode.classList.toggle("low", id === "heat" ? v > 75 : ["fuel", "hull"].includes(id) && v < m * .25); };
    bar("fuel", Math.ceil(game.fuel - 1e-6), game.stat("tank")); fuelGauge(); $("fuel").parentNode.style.setProperty("--notch", 100 / Math.ceil(game.stat("tank") / Math.ceil(game.stat("tank") / 12)) + "%"); $("fueln").classList.toggle("tick", fuelTick > 0); bar("hull", Math.max(0, game.hull), game.stat("hull")); bar("cargo", game.cargo.length, game.stat("hold")); bar("air", game.air, game.stat("air")); bar("heat", game.heat, 100);
    if (game.chill > 0) $("heatn").textContent = `Patch ${Math.ceil(game.chill)}s`;
    const foe = boss.fighting() ? { name: "The Tectarch", share: boss.hp / C.boss.health } : ex.bar();
    $("boss").hidden = !foe; if (foe) { $("bossname").textContent = foe.name; $("bosshp").style.transform = `scaleX(${foe.share})`; }
    $("coins").textContent = money(game.coins); run.hud();
    const p = game.p, row = Math.floor((p.y + HH) / T), si = A.stratumAt(0, Math.max(0, row));
    $("depth").textContent = row <= 0 ? "Surface" : row * W.metresPerTile + " m"; $("layer").textContent = row <= 0 ? "Colony Gloam" : C.strata[si].name + (game.lampOff ? ", lamp off" : "");
    $("cores").innerHTML = W.coreRows.map((_, i) => `<i class="${game.cores.includes(i) ? "on" : ""}"></i>`).join("");
    const need = climbHome(), tick = $("homefuel"); tick.style.left = clamp(need / game.stat("tank"), 0, 1) * 100 + "%"; tick.hidden = row <= 0;
    $("home").textContent = p.y < 0 ? unsaved() ? "Not saved. Press K" : "" : row <= 0 ? "" : `Climb home: ${Math.ceil(need)} fuel`;
    const px = Math.floor(p.x / T), lines = [], point = (label, x, y) => {
      const a = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"][(Math.round(Math.atan2(y - row + .5, x - px) / (Math.PI / 4)) + 8) % 8]; lines.push(`${label} ${a} ${Math.round(Math.hypot(y - row, x - px)) * W.metresPerTile} m`);
    };
    if (ex.jobLine()) lines.push(ex.jobLine());
    if (!foe && row > 0) {
      if (!game.bossDead && row > boss.top - 25 && !boss.inside()) lines.push("Something is moving below you");
      ex.signals().forEach(q => point(...q));
      W.coreRows.forEach((_, i) => { const y = coreRow(i); if (game.cores.includes(i) || Math.abs(y - row) >= 28) return; for (let x = 0; x < W.width; x++) if (game.tile(x, y) === CORE + i) point("Core signal", x, y); });
      const wr = game.wrecks.filter(q => Math.abs(q.y - row) < 60).sort((a, b) => Math.abs(a.y - row) - Math.abs(b.y - row))[0]; if (wr) point("Your wreck", wr.x, wr.y);
      game.relics.forEach(q => { if (!searched(q) && Math.abs(q.y - row) < 20) point("Old signal", q.x, q.y); });
      if (has("fork")) { let best = null; for (let y = Math.max(0, row - 14); y <= row + 14; y++) for (let x = 0; x < W.width; x++) { const v = game.tile(x, y), d = Math.hypot(x - px, y - row); if (v >= TREASURE && v < CORE && d < 15 && (!best || d < best[2])) best = [x, y, d]; } if (best) point("The fork hums", best[0], best[1]); }
    }
    const hum = lines.slice(0, 4).join("\n"); if ($("hum").textContent !== hum) $("hum").textContent = hum;
    $("items").innerHTML = items().map(([k, it]) => `<span class="${game.items[k] ? "" : "none"}"><kbd>${it.key}</kbd>${it.label} <b>${game.items[k] || 0}</b></span>`).join("");
    const b = game.state === "play" && near(); $("prompt").textContent = b ? `Press E to ${b.verb}` : ""; $("prompt").hidden = !b;
  }

  // Whole units while there's plenty; in the red it bleeds away one pixel at a time
  let gaugePx = 0;
  function fuelGauge() {
    const share = clamp(game.fuel / game.stat("tank"), 0, 1), box = $("fuel").parentNode, red = share <= C.fuel.alarm[1];
    box.classList.toggle("bleed", red); if (!red) { gaugePx = 0; return; }
    const wide = box.clientWidth || 92, px = Math.ceil(share * wide);
    if (px < gaugePx && game.state === "play" && game.p.y > 0) tone(2100, .012, "square", .035);
    gaugePx = px; $("fuel").style.transform = `scaleX(${px / wide})`; $("fueln").textContent = `${game.fuel.toFixed(1)} / ${game.stat("tank")}`;
  }

  /* ---------- main loop ---------- */
  let last = performance.now(), acc = 0, hudT = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (game.state === "play") {
      acc += dt; while (acc >= 1 / 120) { acc -= 1 / 120; if (game.state === "play") step(1 / 120); }
    } else game.time += dt;
    run.tick();
    music();
    if (ac) { drillGain.gain.setTargetAtTime(game.state === "play" && game.p.dig ? .5 : 0, ac.currentTime, .03); ventGain.gain.setTargetAtTime(game.state === "play" && game.venting ? .22 : 0, ac.currentTime, .04); wingGain.gain.setTargetAtTime(game.state === "play" && game.p.flying ? .16 : 0, ac.currentTime, .05); }
    draw(dt); if (game.state === "play") fuelGauge(); if ((hudT += dt) > .08 && game.state !== "title") { hudT = 0; hud(); }
    requestAnimationFrame(frame);
  }

  game.grid = generate(); game.p.x = 15.5 * T; game.p.y = -110; resize(); snap();
  $("thelp").innerHTML = $("help").innerHTML; $("taid").innerHTML = aidSwitch(); bindAid($("taid"));
  document.querySelectorAll("[data-edition]").forEach(card => {
    const full = card.dataset.edition === "full", s = readSave(SLOTS[card.dataset.edition]), go = card.querySelector(".go"), fresh = card.querySelector(".fresh");
    go.textContent = s ? "Continue" : "Start mining"; go.onclick = () => s ? load(full) : newGame(full); fresh.hidden = !s;
    card.querySelector(".progress").textContent = s ? `${(s.deepest || 0) * W.metresPerTile} m deep, ${(s.cores || []).length} of ${W.coreRows.length} cores, ${money(s.coins || 0)}` : "";
    let sure = false; fresh.onclick = () => { if (sure) return newGame(full); sure = true; fresh.textContent = "Start over?"; };
  });
  { const s = readSave(RUN); run.title(s && s.run ? s : null, () => load(s.run.full, RUN)); }
  document.querySelector(".go").focus();
  requestAnimationFrame(frame);
})();
