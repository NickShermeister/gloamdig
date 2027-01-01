/* Speedruns: a clock, splits, worlds everyone can share by code, and a result to copy.
   A run has its own save and never touches the two normal ones. */
window.makeSpeedrun = (game, api) => {
  const C = window.CONFIG, W = C.world, { panel, armed, newGame, worldFor } = api, $ = id => document.getElementById(id);
  const SITE = "https://nickshermeister.github.io/gloamdig/", BESTS = "gloamdig-bests", NAME = "gloamdig-name", STANDARD = "GLOAM";
  const GOALS = { core: { label: "First core", split: "Core 1" }, depth: { label: "Reach 500 m", split: "500 m" }, signal: { label: "Send the signal", split: "Signal" } };
  const run = {}, stock = { ...C.tuning };

  /* ---------- shared worlds: the same code always gives the same dice ---------- */
  const mix = (h, n) => Math.imul(h ^ n, 16777619);
  const digest = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = mix(h, s.charCodeAt(i)); return h; };
  // Runs fn with Math.random replaced by dice that depend only on the world code and `what`
  run.seeded = (what, fn) => {
    if (!game.run) return fn();
    let s = digest(`${game.run.seed}/${what}`); const real = Math.random;
    Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    try { return fn(); } finally { Math.random = real; }
  };
  // For things rolled again and again, such as contracts: the nth one is the same for everyone
  run.nth = (what, fn) => { const r = game.run; if (!r) return fn(); r.rolls[what] = (r.rolls[what] || 0) + 1; return run.seeded(`${what}/${r.rolls[what]}`, fn); };
  // Times compare only if the map and the numbers in config.js match. This sums both up.
  // Settings that can't affect a time are left out. Music is pinned to what it was when boards began.
  const fingerprint = (grid = game.grid) => { let h = digest(JSON.stringify({ ...C, leaderboard: undefined, music: { volume: 1, tempo: 104, fightTempo: 132 } })); for (const v of grid) h = mix(h, v); return (h >>> 0).toString(36).toUpperCase().slice(-5).padStart(5, "0"); };
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), v => v.toString(16).padStart(2, "0")).join("");
  const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

  /* ---------- the clock: real time, running through menus, reloads and time away ---------- */
  const elapsed = r => r.done || Math.max(0, Date.now() - r.startedAt);
  const show = (ms, digits = 2) => {
    const k = 10 ** digits, n = Math.floor(ms / 1000 * k), s = Math.floor(n / k), pad = q => String(q).padStart(2, "0"), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return `${h ? h + ":" + pad(m) : m}:${pad(s % 60)}.${String(n % k).padStart(digits, "0")}`;
  };
  run.start = ({ full, goal, seed }) => {
    Object.assign(C.tuning, stock); // Workshop sliders go back to normal
    newGame(!!full, { full: !!full, goal: GOALS[goal] ? goal : "core", seed: cleanCode(seed) || STANDARD, startedAt: Date.now(), splits: [], rolls: {}, done: 0, check: "", id: newId() });
    game.run.check = fingerprint();
  };
  run.again = () => run.start(game.run);
  run.tick = () => {
    const r = game.run; if (!r || game.over) return;
    if (!r.done) {
      const marks = [["500 m", game.deepest * W.metresPerTile >= 500], ...game.cores.map((_, i) => [`Core ${i + 1}`, true]), ["Tectarch", game.bossDead], ["Signal", game.rung]];
      for (const [name, hit] of marks) if (hit && !r.splits.some(q => q.name === name)) r.splits.push({ name, t: elapsed(r) });
      const end = r.splits.find(q => q.name === GOALS[r.goal].split);
      if (end) { r.done = Math.max(1, end.t); r.splits = r.splits.filter(q => q.t <= end.t); r.old = best(r); if (!r.old || r.done < r.old.t) keep(r); r.unseen = true; }
    }
    if (r.unseen && game.state === "play") { r.unseen = false; run.result(); }
  };
  run.hud = () => {
    const r = game.run, el = $("runtime"); el.hidden = !r; if (!r) return;
    const last = r.splits[r.splits.length - 1], text = show(elapsed(r), r.done ? 2 : 1); $("runclock").textContent = text; $("runsplit").textContent = r.done ? "Finished" : last ? `${last.name} at ${show(last.t, 1)}` : GOALS[r.goal].label;
  };

  /* ---------- personal bests and results ---------- */
  const key = r => [r.goal, r.full ? "full" : "base", r.seed, r.check].join("|");
  const bests = () => { try { return JSON.parse(localStorage.getItem(BESTS)) || {}; } catch (e) { return {}; } };
  const best = r => bests()[key(r)];
  function keep(r) { try { localStorage.setItem(BESTS, JSON.stringify({ ...bests(), [key(r)]: { t: r.done, splits: r.splits } })); } catch (e) { /* not kept */ } }
  const edition = r => r.full ? "Fault Lines" : "Base game";
  const link = r => `${SITE}?${new URLSearchParams({ world: r.seed, goal: r.goal, edition: r.full ? "full" : "base" })}`;
  const share = r => [`Gloamdig speedrun: ${GOALS[r.goal].label} in ${show(r.done)}`, `${edition(r)}, world ${r.seed}, version ${r.check}`, ...(r.splits.length > 1 ? [r.splits.map(q => `${q.name} ${show(q.t)}`).join(", ")] : []), `Beat it: ${link(r)}`].join("\n");
  /* ---------- leaderboard: the game plays on as normal if it is off or out of reach ---------- */
  const online = () => !!C.leaderboard, el = (tag, text, parent) => { const q = document.createElement(tag); if (text !== undefined) q.textContent = text; if (parent) parent.append(q); return q; };
  async function call(path, options) {
    let r, d; try { r = await fetch(C.leaderboard.replace(/\/+$/, "") + path, { ...options, signal: AbortSignal.timeout(10000) }); d = await r.json(); } catch (e) { throw Error("Can't reach the leaderboard right now."); }
    if (!r.ok) throw Error(d.error || "The leaderboard had a problem."); return d;
  }
  let asked = 0;
  async function table(box, r, version) { // newest request wins if several are in flight
    const mine = ++asked; if (!box.children.length) box.textContent = "Loading times…";
    let d, problem; try { d = await call("/times?" + new URLSearchParams({ goal: r.goal, edition: r.full ? "full" : "base", world: r.seed, version })); } catch (e) { problem = e.message; }
    if (mine !== asked) return; box.textContent = ""; if (problem) return void el("p", problem, box);
    if (!d.times.length) return void el("p", "No times yet. Be the first.", box);
    const t = el("table", undefined, box); d.times.slice(0, 10).forEach((q, i) => { const row = t.insertRow(); [`${i + 1}. ${q.name}`, show(q.ms)].forEach(v => { row.insertCell().textContent = v; }); });
  }
  function submitForm(r) {
    const form = $("sendtime"), name = $("sendname"), b = $("sendgo"), note = $("sendnote"), times = $("sendboard");
    try { name.value = localStorage.getItem(NAME) || ""; } catch (e) { /* type it again */ }
    const sent = text => { note.textContent = text; form.hidden = true; };
    if (r.sent) sent("You've submitted this time.");
    form.onsubmit = async e => {
      e.preventDefault(); if (b.disabled) return; b.disabled = true; note.textContent = "Sending…"; r.id = r.id || newId();
      try { localStorage.setItem(NAME, name.value.trim()); } catch (err) { /* not remembered */ }
      try {
        const d = await call("/times", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ run: r.id, name: name.value, goal: r.goal, edition: r.full ? "full" : "base", world: r.seed, version: r.check, ms: r.done, splits: r.splits }) });
        r.sent = true; if (form.isConnected) { sent(`Submitted. ${name.value.trim()} is number ${d.rank} of ${d.total}.`); table(times, r, r.check); }
      } catch (err) { note.textContent = err.message; b.disabled = false; }
    };
    table(times, r, r.check);
  }
  run.summary = () => { const r = game.run; return r ? `<p><b>Speedrun: ${GOALS[r.goal].label}.</b> ${edition(r)}, world ${r.seed}. The clock doesn't stop in menus.</p>` : ""; };
  run.result = () => {
    const r = game.run, old = r.old, gap = (a, b) => `${a < b ? "−" : "+"}${show(Math.abs(a - b))}`;
    const rows = r.splits.map(q => { const o = old && old.splits.find(k => k.name === q.name); return `<tr><td>${q.name}</td><td>${o ? gap(q.t, o.t) : ""}</td><td>${show(q.t)}</td></tr>`; }).join("");
    panel("Run complete", `<p class="runtotal">${show(r.done)}</p><p>${GOALS[r.goal].label}, ${edition(r)}, world ${r.seed}. ${!old ? "Your first time on this run." : r.done < old.t ? `A new best, by ${show(old.t - r.done)}.` : `Your best is ${show(old.t)}.`}</p><table>${rows}</table><textarea id="shared" rows="5" readonly spellcheck="false" aria-label="Result to share"></textarea>${online() ? `<h3>Leaderboard</h3><form id="sendtime"><label>Your name, shown to everyone<input id="sendname" maxlength="16" required autocomplete="off"></label><button id="sendgo">Submit time</button></form><p id="sendnote" role="status"></p><div id="sendboard"></div>` : ""}`,
      [["Copy result", async e => {
        const b = e.target, t = $("shared"); let done = false;
        try { await navigator.clipboard.writeText(t.value); done = true; } catch (err) { t.select(); try { done = document.execCommand("copy"); } catch (err2) { /* left selected */ } }
        b.textContent = done ? "Copied" : "Press Ctrl or ⌘ and C";
      }], ["Run it again", run.again]]);
    $("shared").value = share(r); if (online()) submitForm(r);
  };
  run.buttons = () => [...(game.run.done ? [["Run result", run.result]] : []), armed("Restart run", "Start the clock again?", run.again)];

  /* ---------- title screen ---------- */
  run.title = (saved, resume) => {
    const box = $("runs"), ed = $("runed"), goal = $("rungoal"), code = $("runcode"), q = new URLSearchParams(location.search);
    goal.innerHTML = Object.entries(GOALS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("");
    const want = () => ({ full: ed.value === "full", goal: goal.value, seed: cleanCode(code.value) || STANDARD });
    const line = () => { const w = want(), mine = Object.entries(bests()).filter(([k]) => k.startsWith([w.goal, w.full ? "full" : "base", w.seed, ""].join("|"))).map(([, b]) => b.t); $("runbest").textContent = mine.length ? `Your best: ${show(Math.min(...mine))}` : "No time on this one yet."; refresh(); };
    let wait = 0; const times = $("runboard"); times.hidden = !online();
    const refresh = () => { clearTimeout(wait); if (online() && box.open && game.state === "title") wait = setTimeout(() => { if (game.state !== "title") return; const w = want(); table(times, w, fingerprint(worldFor(w))); }, 400); };
    box.ontoggle = refresh;
    code.value = cleanCode(q.get("world")) || STANDARD; if (GOALS[q.get("goal")]) goal.value = q.get("goal"); if (q.get("edition") === "full") ed.value = "full";
    [ed, goal].forEach(k => k.onchange = line); code.oninput = line; code.onblur = () => { code.value = want().seed; };
    $("runrandom").onclick = () => { code.value = Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.random() * 32 | 0]).join(""); line(); };
    $("rungo").onclick = () => run.start(want());
    const c = $("runresume"); c.hidden = !saved; if (saved) { c.textContent = `Continue run, ${show(elapsed(saved.run), 0).replace(/\..*$/, "")}`; c.onclick = resume; }
    box.open = !!saved || q.has("world"); line();
  };
  return run;
};
