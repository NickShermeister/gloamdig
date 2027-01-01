/* Speedrun leaderboard. Keeps a name, a time and its splits, and nothing else about players.
     GET    /times?goal=&edition=&world=&version=   best time per name, top 20
     POST   /times                                  add a finished run
     GET    /admin                                  page for deleting entries
     GET    /recent, DELETE /times/<id>             need the ADMIN_KEY secret */
import { DurableObject } from "cloudflare:workers";

const MINIMUM = { core: 20e3, depth: 60e3, signal: 900e3 }; // nobody can be faster than this
const LAST = { core: "Core 1", depth: "500 m", signal: "Signal" }, SPLIT = /^(500 m|Core [1-5]|Tectarch|Signal)$/;
const PER_HOUR = 10, PER_DAY = 1000, MAX_BODY = 4000, MAX_TIME = 30 * 864e5;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { ...CORS, "cache-control": "no-store", ...headers } });
const fail = (status, error) => json({ error }, status);

const cleanName = s => String(s ?? "").normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ").trim();
function board(q) { // the four things that must match for times to be comparable
  const b = { goal: String(q.goal), edition: String(q.edition), world: String(q.world), version: String(q.version) };
  return Object.hasOwn(MINIMUM, b.goal) && /^(base|full)$/.test(b.edition) && /^[A-Z0-9]{1,12}$/.test(b.world) && /^[A-Z0-9]{5}$/.test(b.version) ? b : null;
}
function readRun(q) {
  if (!q || typeof q !== "object") return "That isn't a run.";
  const b = board(q), name = cleanName(q.name), { ms, splits } = q;
  if (!b) return "That isn't a run.";
  if (!name || [...name].length > 16) return "Use a name of 1 to 16 characters.";
  if (!/^[a-z0-9-]{8,40}$/i.test(String(q.run))) return "That isn't a run.";
  if (!Number.isInteger(ms) || ms < MINIMUM[b.goal] || ms > MAX_TIME) return "That time isn't possible.";
  const good = Array.isArray(splits) && splits.length >= 1 && splits.length <= 8 && new Set(splits.map(s => s?.name)).size === splits.length
    && splits.every((s, i) => SPLIT.test(s?.name) && Number.isInteger(s.t) && s.t >= (i ? splits[i - 1].t : 0) && s.t <= ms)
    && splits.some(s => s.name === LAST[b.goal] && s.t === ms) && (b.goal !== "signal" || splits.length >= 7);
  return good ? { ...b, name, ms, run: String(q.run), splits: JSON.stringify(splits.map(s => ({ name: s.name, t: s.t }))) } : "Those splits don't add up.";
}
async function same(a, b) { // compares without giving away how much matched
  const h = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)), [x, y] = await Promise.all([h(a), h(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.recent = new Map(); // addresses stay in memory for an hour at most
    this.sql.exec(`CREATE TABLE IF NOT EXISTS times (id INTEGER PRIMARY KEY, run TEXT UNIQUE NOT NULL, goal TEXT NOT NULL, edition TEXT NOT NULL, world TEXT NOT NULL, version TEXT NOT NULL, name TEXT NOT NULL, who TEXT NOT NULL, ms INTEGER NOT NULL, splits TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS boards ON times (goal, edition, world, version, who, ms)`);
  }
  limited(what, ip) {
    const now = Date.now(); for (const [k, v] of this.recent) { const keep = v.filter(t => now - t < 36e5); keep.length ? this.recent.set(k, keep) : this.recent.delete(k); }
    return (this.recent.get(`${what} ${ip}`) || []).length >= PER_HOUR;
  }
  count(what, ip) { const k = `${what} ${ip}`; this.recent.set(k, [...this.recent.get(k) || [], Date.now()]); }
  best(b) { // one row per name, fastest first, earlier entry wins a tie
    return this.sql.exec(`SELECT id, name, ms, at, who FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY who ORDER BY ms, id) AS n FROM times WHERE goal = ? AND edition = ? AND world = ? AND version = ?) WHERE n = 1 ORDER BY ms, id`, b.goal, b.edition, b.world, b.version).toArray();
  }
  async fetch(req) {
    const url = new URL(req.url), ip = req.headers.get("cf-connecting-ip") || "local";
    if (url.pathname === "/times" && req.method === "GET") {
      const b = board(Object.fromEntries(url.searchParams)); if (!b) return fail(400, "Unknown leaderboard.");
      const all = this.best(b); return json({ total: all.length, times: all.slice(0, 20).map(({ name, ms, at }) => ({ name, ms, at })) });
    }
    if (url.pathname === "/times" && req.method === "POST") {
      const text = await req.text(); if (text.length > MAX_BODY) return fail(413, "That's too big.");
      let q; try { q = JSON.parse(text); } catch { return fail(400, "That isn't a run."); }
      const r = readRun(q); if (typeof r === "string") return fail(400, r);
      const who = r.name.toLowerCase(), known = this.sql.exec("SELECT who FROM times WHERE run = ?", r.run).toArray()[0];
      if (!known) {
        if (this.limited("add", ip) || this.sql.exec("SELECT COUNT(*) AS n FROM times WHERE at > ?", Date.now() - 864e5).one().n >= PER_DAY) return fail(429, "Too many times sent. Try again in an hour.");
        this.count("add", ip);
        this.sql.exec("INSERT INTO times (run, goal, edition, world, version, name, who, ms, splits, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", r.run, r.goal, r.edition, r.world, r.version, r.name, who, r.ms, r.splits, Date.now());
      }
      const all = this.best(r); return json({ rank: all.findIndex(t => t.who === (known ? known.who : who)) + 1, total: all.length }, known ? 200 : 201);
    }
    const one = url.pathname.match(/^\/times\/(\d{1,15})$/);
    if (url.pathname === "/recent" && req.method === "GET" || one && req.method === "DELETE") {
      if (!this.env.ADMIN_KEY) return fail(503, "Set the ADMIN_KEY secret in Cloudflare first.");
      if (this.limited("key", ip)) return fail(429, "Too many wrong passwords. Try again in an hour."); // even if this one is right
      if (!await same(req.headers.get("authorization") || "", `Bearer ${this.env.ADMIN_KEY}`)) { this.count("key", ip); return fail(401, "Wrong password."); }
      if (one) return json({ deleted: this.sql.exec("DELETE FROM times WHERE id = ?", +one[1]).rowsWritten > 0 });
      return json({ times: this.sql.exec("SELECT id, name, goal, edition, world, version, ms, splits, at FROM times ORDER BY id DESC LIMIT 200").toArray() });
    }
    return fail(404, "Nothing here.");
  }
}

const ADMIN = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gloamdig leaderboard</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 16px;background:#0b1322;color:#e9eef5}table{width:100%;border-collapse:collapse}td{padding:8px 8px 8px 0;border-bottom:1px solid #34466a}input,button{font:inherit;padding:8px 12px;border-radius:8px;border:0}button{background:#7fe3f0;cursor:pointer}</style>
<h1>Leaderboard entries</h1><form id="f"><label>Password <input id="k" type="password" autocomplete="current-password" required></label> <button>Show entries</button></form><p id="m" role="status"></p><table id="t"></table>
<script>
const $=i=>document.getElementById(i),call=async(p,method)=>{const r=await fetch(p,{method,headers:{authorization:"Bearer "+$("k").value}}),d=await r.json();if(!r.ok)throw Error(d.error);return d};
const time=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/3600)+":"+String(Math.floor(s/60)%60).padStart(2,"0")+":"+String(s%60).padStart(2,"0")};
async function show(){try{const d=await call("/recent","GET");$("t").textContent="";$("m").textContent=d.times.length?"Newest first.":"No times yet.";
for(const q of d.times){const r=$("t").insertRow();for(const v of [q.name,time(q.ms),q.goal+", "+q.edition+", "+q.world,"version "+q.version,new Date(q.at).toLocaleString()])r.insertCell().textContent=v;
const b=document.createElement("button");b.textContent="Delete";b.onclick=async()=>{if(!b.sure){b.sure=1;b.textContent="Really delete?";return}try{await call("/times/"+q.id,"DELETE");r.remove()}catch(e){$("m").textContent=e.message}};r.insertCell().append(b)}}catch(e){$("m").textContent=e.message}}
$("f").onsubmit=e=>{e.preventDefault();show()};
</script></html>`;

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "access-control-max-age": "86400" } });
    if (pathname === "/admin" && req.method === "GET") return new Response(ADMIN, { headers: { "content-type": "text/html;charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", "referrer-policy": "no-referrer" } });
    if (+req.headers.get("content-length") > MAX_BODY) return fail(413, "That's too big.");
    return env.BOARD.get(env.BOARD.idFromName("all")).fetch(req);
  }
};
