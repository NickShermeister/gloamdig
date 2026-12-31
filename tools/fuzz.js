// Random input, item spam, menu clicks, teleports, saves and reloads, checking invariants throughout.
// node tools/fuzz.js <sessions per edition>. Every line should end in "clean".
const { chromium } = require('playwright'),fs=require('fs');
const path = require('path'), os = require('os'), ROOT = path.join(__dirname, '..') + '/', TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'gloamdig-')) + '/';
const copyGame = dir => { fs.mkdirSync(dir, { recursive: true }); for (const f of fs.readdirSync(ROOT)) if (/\.(js|html)$/.test(f)) fs.copyFileSync(ROOT + f, dir + f); };
const dir=TMP+'game/';copyGame(dir);
let g=fs.readFileSync(dir+'game.js','utf8');g=g.replace('  requestAnimationFrame(frame);\n})();','  game._x = { step, keys, use, shops, newGame, closePanel, load, save, draw, hud, near, solid, eject, manifest, pause, workshop, journal, goHome, music };\n})();');fs.writeFileSync(dir+'game.js',g);
(async()=>{const b=await chromium.launch();const tot={};
const run=async(full,seed)=>{const p=await b.newPage({viewport:{width:1000,height:640}}),e=[];p.on('pageerror',x=>e.push(x.stack.slice(0,500)));p.on('console',m=>m.type()==='error'&&e.push(m.text().slice(0,300)));await p.goto('file://'+dir+'index.html');
const r=await p.evaluate(async([full,seed,N])=>{let s=seed;const R=Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const G=game,X=G._x,p=G.p,bad={},c={deaths:0,reload:0,panels:0,clicks:0,cave:0,wrecks:0,guard:0,boss:0,nohome:0};const note=(k,x)=>{(bad[k]=bad[k]||[]).push(x);};
X.newGame(full);G.coins=5000;const pick=a=>a[R()*a.length|0];let lastState='',ev=[];const lg=x=>{ev.push(x);if(ev.length>6)ev.shift()};for(const q of ['use','load','save'])0;const ou=X.use;const os=X.step;let prev=null;X.step=d=>{const a=[p.x/48,p.y/48,p.vx,p.vy,!!p.dig,p.dig&&p.dig.tx,p.dig&&p.dig.ty,G.state,G.boss.mode,G.boss.fighting()];os(d);if(!window.first&&G.state==='play'&&p.y>=0&&!p.dig&&X.solid(Math.floor(p.x/48),Math.floor(p.y/48))){window.first=JSON.stringify({before:a,after:[p.x/48,p.y/48,p.vx,p.vy]})}};
for(let n=0;n<N;n++){
 try{
 if(G.state==='panel'){ if(lastState!=='panel')c.panels++; if(!document.querySelector('#pfoot button:not(:disabled)'))note('panel with no exit',document.querySelector('#ptitle').textContent);
  const title=document.querySelector('#ptitle').textContent;const bs=[...document.querySelectorAll('#panel button:not(:disabled)')].filter(q=>!/Title screen/.test(q.textContent));if(R()<.75&&bs.length){const q=pick(bs);c.clicks++;q.click()}else if(!/dry|breach|Relaunch|Buried|Caught|cooked|Acid|landed|Picked|Swallowed|Cut|Spored|Crushed|Flattened|Shredded|Cooked/.test(title))X.closePanel();else document.querySelector('#pfoot button').click();
 } else {
  const k={};for(const q of 'lrudq')X.keys[q]=R()<(q==='q'?.1:q==='d'?.45:q==='u'?.3:.35);
  if(R()<.12){for(const q in CONFIG.items)G.items[q]=3;X.use(pick(Object.keys(CONFIG.items).filter(q=>full||q!=='prop')))}
  if(R()<.05)X.eject();if(R()<.02)X.manifest();if(R()<.01)X.journal();if(R()<.01)X.pause();if(R()<.01)G.lampOff=!G.lampOff;
  if(R()<.25){const q=X.near();if(q)X.shops[q.id]()}
  if(R()<.02&&G.state==='play'){const y=R()*CONFIG.world.depth|0,x=R()*36|0;if(![5].includes(G.tile(x,y))&&G.tile(x,y)<100&&!G.boss.fighting()){G.setTile(x,y,0);Object.assign(p,{x:(x+.5)*48,y:(y+1)*48-17,vx:0,vy:0,dig:null})}}
  if(R()<.012&&G.state==='play'){const q=pick([...G.relics,...G.wrecks,...(full?G.ex.rooms.map(r=>({x:12,y:r.y1})):[]),...(G.job&&G.job.kind==='crate'?[G.job]:[]),{x:10,y:G.boss.top+3}]);G.setTile(q.x,q.y,0);Object.assign(p,{x:(q.x+.5)*48,y:(q.y+1)*48-17,vx:0,vy:0,dig:null})}
  if(R()<.01&&G.state==='play'){const t=pick([[2.5],[6.5],[12.5],[18.5],[24.5],[30.5]])[0];Object.assign(p,{x:t*48,y:-17,vx:0,vy:0,dig:null})}
  if(R()<.01)G.coins+=20000;if(R()<.02)G.fuel=G.stat('tank');if(R()<.004)G.up[pick(Object.keys(G.up))]=R()*6|0,G.fuel=Math.min(G.fuel,G.stat('tank')),G.hull=Math.min(G.hull,G.stat('hull'));
  const m=10+R()*60|0;for(let i=0;i<m&&G.state==='play';i++)X.step(1/120);
  if(G.state==='panel'&&document.querySelector('#pfoot').textContent==='Relaunch')c.deaths++;
  if(G.ex.falling.length)c.cave++;if(G.ex.foe)c.guard++;if(G.boss.fighting())c.boss++;if(G.wrecks.length)c.wrecks++;
 }
 lastState=G.state;
 if(n%6===0){X.draw(.03);X.hud()}
 if(R()<.004&&G.state!=='title'){const a=JSON.stringify([G.coins,G.cores,G.cargo,G.wrecks,G.props,G.found,G.built,G.paidIn,G.ledges,G.fauna.woken.length,G.up,G.items,G.alloys,G.gear,G.slain]);const st=G.state;X.save();X.load(full);const z=JSON.stringify([G.coins,G.cores,G.cargo,G.wrecks,G.props,G.found,G.built,G.paidIn,G.ledges,G.fauna.woken.length,G.up,G.items,G.alloys,G.gear,G.slain]);if(a!==z)note('save mismatch',[st,a.slice(0,300),z.slice(0,300)]);c.reload++}
 }catch(err){note('exception',String(err.stack).slice(0,400));if(bad.exception.length>5)break}
 // invariants
 const t=[p.x,p.y,p.vx,p.vy,G.fuel,G.hull,G.coins,G.heat,G.air,G.boss.hp];if(t.some(q=>!Number.isFinite(q))){note('NaN',t.join());break}
 if(G.coins<0)note('coins<0',G.coins);if(!Number.isInteger(Math.round(G.coins*1000)/1000)&&0)0;
 if(G.fuel>G.stat('tank')+.01)note('fuel>tank',G.fuel);if(G.hull>G.stat('hull')+.01)note('hull>max',[G.hull,G.stat('hull')]);if(G.state==='play'&&G.hull<=0)note('alive with no hull',G.hull);
 if(G.cargo.length>G.stat('hold'))note('cargo over',[G.cargo.length,G.stat('hold')]);if(G.cargo.some(i=>!CONFIG.ores[i]))note('bad ore',G.cargo.join());
 if(p.y>=0&&!p.dig&&X.solid(Math.floor(p.x/48),Math.floor(p.y/48)))note('inside rock',[n,p.x/48,p.y/48,G.tile(p.x/48|0,p.y/48|0)]);
 if(p.x<0||p.x>36*48||p.y>CONFIG.world.depth*48)note('out of world',[p.x,p.y]);
 if(new Set(G.cores).size!==G.cores.length)note('dup core',G.cores.join());if(new Set(G.gear).size!==G.gear.length||new Set(G.found).size!==G.found.length||new Set(G.built).size!==G.built.length)note('dup gear',1);
 if(Object.values(G.items).some(q=>q<0)||Object.values(G.stock).some(q=>q<0)||Object.values(G.alloys).some(q=>q<0))note('negative stock',JSON.stringify([G.items,G.stock,G.alloys]));
 if(G.wrecks.length>3)note('wrecks>3',G.wrecks.length);
 for(let i=0;i<5;i++)if(!G.cores.includes(i)&&!G.ex.guards(i)){const y=Math.min(CONFIG.world.depth-20,CONFIG.world.coreRows[i]);let f=0;for(let x=0;x<36;x++)if(G.tile(x,y)===200+i)f=1;if(!f){note('core '+i+' missing',n);G.cores.push(i)}}
 if(n%500===0)await new Promise(q=>setTimeout(q));
}
if(window.first)note('first entry to rock',window.first);const out={};for(const k in bad)out[k]=[bad[k].length,bad[k][0],bad[k][1]];c.time=G.time|0;c.loose=G.loose.length;c.cores=G.cores.length;return{out,c}},[full,seed,9000]);
console.log(full?'full':'base',seed,JSON.stringify(r.c),Object.keys(r.out).length?'\n  PROBLEMS '+JSON.stringify(r.out):'clean',e.length?'\n  ERR '+e.slice(0,3).join('\n'):'');if(Object.keys(r.out).length||e.length)process.exitCode=1;await p.close()};
const jobs=[];const n=+process.argv[2]||3;for(let s=1;s<=n;s++)jobs.push([false,s*7],[true,s*7]);const w=async()=>{for(let j;(j=jobs.shift());)await run(...j)};await Promise.all([w(),w(),w()]);await b.close()})()
