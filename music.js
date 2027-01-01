/* The score: everything is synthesised, no sound files. It follows how much trouble you are in.
   `scene` is { tension 0 to 1, fight, surface, low } and the layers come in as tension rises:
   a drone and a ticking clock, then galloping low strings, drums and bursts of drill,
   then shivering high strings, risers and impacts. Running dry strips out the drums.
   The surface and the fights each have a tune of their own. Mining has three, for shallow, middle and
   deep ground, which share chords and a beat so one can melt into the next. */
window.makeMusic = (ctx, out, noise) => {
  const M = window.CONFIG.music || {};
  // Semitones above the root. The flat second and the tritone are what make it uneasy.
  const GALLOP = [[0,0,0,3,0,0,1,0,0,0,0,6,0,0,5,3], [0,0,0,7,0,0,8,7,0,0,0,6,0,0,3,1], [0,0,0,1,0,0,3,1,0,0,0,6,0,0,7,8]];
  const ACCENT = [0, 3, 6, 8, 11, 14], CHORDS = [0, 0, 1, 0, -4, -4, 1, -1], THEME = [12, 13, 15, 13, 12, 11, 8, 7];
  let beat = 0, next = 0, tension = 0, wasFight = false, dest = out;
  const mix = ["shallow", "middle", "deep"].map(() => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; });

  const env = (v, at, len, vol, attack) => { v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + attack); v.gain.exponentialRampToValueAtTime(.0001, at + len); };
  function osc(type, f, at, len, to, cents = 0) { const o = ctx.createOscillator(); o.type = type; o.detune.value = cents; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len); o.start(at); o.stop(at + len + .03); return o; }
  function hiss(at, len, type, f, q = 1) { const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = noise; n.loop = true; b.type = type; b.frequency.setValueAtTime(f, at); b.Q.value = q; n.connect(b); n.start(at, Math.random() * .8); n.stop(at + len + .03); return b; }
  function voice(nodes, at, len, vol, attack = .004) { const v = ctx.createGain(); env(v, at, len, vol, attack); nodes.forEach(n => n.connect(v)); v.connect(dest); }

  function string(f, at, len, vol, bright) { // a short, dug-in bow stroke
    const b = ctx.createBiquadFilter(); b.type = "lowpass"; b.Q.value = 2; b.frequency.setValueAtTime(bright, at); b.frequency.exponentialRampToValueAtTime(220, at + len);
    osc("sawtooth", f, at, len, 0, -7).connect(b); osc("sawtooth", f, at, len, 0, 7).connect(b); voice([b], at, len, vol);
  }
  function swell(f, at, len, vol, bright) { // a long note that leans in
    const b = ctx.createBiquadFilter(), v = ctx.createGain(); b.type = "lowpass"; b.frequency.setValueAtTime(bright * .4, at); b.frequency.linearRampToValueAtTime(bright, at + len * .8);
    osc("sawtooth", f, at, len, 0, -9).connect(b); osc("sawtooth", f, at, len, 0, 8).connect(b);
    v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + len * .7); v.gain.linearRampToValueAtTime(.0001, at + len); b.connect(v).connect(dest);
  }
  const drum = (at, vol, f = 120) => { voice([osc("sine", f, at, .28, 40)], at, .28, .6 * vol); voice([hiss(at, .1, "lowpass", 420)], at, .1, .4 * vol, .002); };
  function drill(at, vol, len = .24) { // a burst of the drill, in time with the band
    const chop = ctx.createGain(), turn = ctx.createOscillator(), d = ctx.createGain(), b = ctx.createBiquadFilter(), soft = ctx.createGain(); soft.gain.value = .12; chop.gain.value = .5; d.gain.value = .5; turn.type = "square"; turn.frequency.value = 34; turn.connect(d).connect(chop.gain); turn.start(at); turn.stop(at + len + .03);
    b.type = "lowpass"; b.frequency.value = 1500; osc("sawtooth", 82, at, len, 124).connect(b).connect(chop); osc("sawtooth", 490, at, len, 700).connect(soft).connect(chop); hiss(at, len, "bandpass", 1700, .8).connect(chop);
    const v = ctx.createGain(); v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(.17 * vol, at + .02); v.gain.setValueAtTime(.17 * vol, at + len * .8); v.gain.linearRampToValueAtTime(.0001, at + len); chop.connect(v).connect(dest);
  }
  const tick = (at, vol, f) => voice([hiss(at, .03, "bandpass", f, 6)], at, .03, vol, .001);
  const impact = (at, vol) => { voice([osc("sine", 92, at, 1.6, 27)], at, 1.6, .7 * vol); voice([hiss(at, .9, "lowpass", 260)], at, .9, .5 * vol, .003); };
  function riser(at, len, vol) { const b = hiss(at, len, "bandpass", 280, 1.6), v = ctx.createGain(); b.frequency.exponentialRampToValueAtTime(5200, at + len); v.gain.setValueAtTime(.0001, at); v.gain.exponentialRampToValueAtTime(vol, at + len * .97); v.gain.linearRampToValueAtTime(.0001, at + len); b.connect(v).connect(dest); }

  const up = (t, n) => (69.3 - 8 * t) * 2 ** (n / 12);
  function bell(f, at, vol) { [0, .31, .62].forEach((d, k) => { const v = vol * .42 ** k; voice([osc("sine", f, at + d, 1.1)], at + d, 1.1, v, .004); voice([osc("sine", f * 2.76, at + d, .35)], at + d, .35, v * .35, .002); }); } // with an echo

  /* ---- shallow ground: nosing about, curious more than afraid. One entry per eighth note ---- */
  const o = null, SNEAK = [0, 0, 5, 0, -4, -4, 5, 7], NOSE = [
    [12,o,o,7,o,10,7,o], [o,5,7,o,3,o,o,o], [12,o,o,8,o,12,14,o], [15,o,14,12,o,o,7,o],
    [12,o,o,8,o,12,15,o], [o,14,12,o,8,o,o,o], [17,o,o,12,o,14,15,o], [14,o,11,o,7,o,o,o]];
  function shallow(at, len, i, bar, t, s) {
    const b = bar % 8, root = SNEAK[b], rest = Math.floor(bar / 8) % 3 === 2;
    if (i === 0) swell(up(t, root), at, len * 16, .07, 320);
    if ([0, 6, 10, 14].includes(i)) { const f = up(t, root + (i === 10 ? 7 : 0)); voice([osc("triangle", f, at, len * 3)], at, len * 3, .3); string(f * 2, at, len * 1.6, .09, 900); }
    if (i % 2 === 0 && !rest && NOSE[b][i / 2] !== o) mallet(up(t, NOSE[b][i / 2]) * 4, at, len * 4, .12);
    if (rest && i % 4 === 2) mallet(up(t, root + [0, 7, 12, 7][(i - 2) / 4]) * 4, at, len * 3, .07);
    if (i === 0 || i === 8 || i === 10) drum(at, i === 10 ? .3 : .5, 100);
    if (i === 4 || i === 12) drill(at, .5, .17);
    if (i % 4 === 2) tick(at, .16, 5200); else if (t > .5 && i % 2 === 0) tick(at, .2, 2600);
  }

  /* ---- middle ground: a hollow place, something is listening. [start, semitones above the chord] ---- */
  const DRIP = [[[0, 12], [6, 19], [12, 18]], [[4, 15], [10, 13]], [[0, 13], [6, 18], [12, 12]], [[4, 11], [12, 12]]];
  function middle(at, len, i, bar, t, s) {
    const chord = CHORDS[bar % 8], push = [0, 3, 6, 10, 13].includes(i);
    if (i === 0) { swell(up(t, chord), at, len * 16, .13, 420); swell(up(t, chord + 6 + bar % 2) * 2, at, len * 16, .035, 900); }
    if (push || i % 2 === 0) string(up(t, chord + (i === 13 ? 1 : 0)) * 2, at, len * (push ? 1.8 : 1), push ? .17 : .07, push ? 1000 : 500);
    for (const [start, n] of DRIP[bar % 4]) if (start === i) bell(up(t, chord + n) * 4, at, .1);
    if (i === 0) drum(at, .9, 90); if (i === 3) drum(at, .45, 80); if (i === 8) { drum(at, .7, 150); tick(at, .3, 1500); } if (bar % 2 && i === 14) drum(at, .5, 110);
    if (i === 12) drill(at, .65, .34); if (i % 4 === 0) tick(at, .24, i % 8 ? 2900 : 2100); else if (t > .6 && i % 2 === 0) tick(at, .12, 5200);
    if (t > .55 && bar % 8 === 7 && i === 0) riser(at, len * 16, .16);
  }
  const ease = (v, [from, to]) => { const q = Math.min(1, Math.max(0, (v - from) / (to - from))); return q * q * (3 - 2 * q); };
  function mine(at, len, i, bar, s) { // nearly out of fuel always sounds like the deep
    const [a, b] = M.blend || [[200, 440], [760, 1040]], x = s.low ? 1 : ease(s.depth, a), y = s.low ? 1 : ease(s.depth, b), share = [1 - x, x * (1 - y), y];
    share.forEach((v, k) => { v = Math.sqrt(v); mix[k].gain.setTargetAtTime(v * [1.2, 1.05, 1][k], at, .25); if (v < .05) return; dest = mix[k]; [shallow, middle, deep][k](at, len, i, bar, tension, s); }); dest = out;
  }

  function deep(at, len, i, bar, t, s) { // one sixteenth note
    const part = Math.floor(bar / 8) % 2, hit = ACCENT.includes(i), drums = !s.low;
    const key = 69.3 - 8 * t, up = n => key * 2 ** (n / 12), chord = CHORDS[bar % 8], bars = len * 16;
    if (i === 0) { swell(up(chord), at, bars * 1.02, .13, 300 + 500 * t); swell(up(chord + 7), at, bars * 1.02, .05 + .03 * t, 500 + 700 * t); }
    if (i === 0 && bar % 2 === 0 && (part || t > .6)) swell(up(THEME[bar / 2 % 8]) * 4, at, bars * 1.9, .03 + .035 * t, 1500 + 1500 * t);
    if (i % 4 === 0) tick(at, .3, i % 8 ? 2900 : 2100); else if (t > .45 && i % 2 === 0 || t > .75) tick(at, .13, 5200);
    const note = GALLOP[bar % 4 === 3 ? 1 : part ? 2 : 0][i];
    if (hit || t > .3) string(up(chord + note) * 2, at, len * (hit ? 1.9 : 1.1), (hit ? .2 : .1) * (.55 + .6 * t), (hit ? 1100 : 600) + 1500 * t);
    if (t > .7 && hit) string(up(chord + note) * 4, at, len * 1.5, .06, 2600);
    if (drums) {
      if (t <= .3) { if (i === 0) drum(at, .6, 90); if (i === 3) drum(at, .4, 80); } // a heartbeat
      else { if (hit && (t > .55 || i === 0 || i === 6 || i === 11)) drum(at, i === 0 ? 1 : .55 + .3 * t); if (i === 4 || i === 12) drill(at, .6 + .5 * t); if (bar % 4 === 3 && i >= 12) drum(at, .35 + .1 * (i - 12), 170); }
    }
    if (t > .5 && bar % 8 >= 4 || s.low) { const v = (.018 + .03 * t) * (.4 + .6 * (beat % 64) / 64); string(up(i % 2 ? 1 : 0) * 8, at, len * .95, v, 4200); } // shivering strings, a semitone apart
    if (t > .3 && bar % 8 === 7 && i === 0) riser(at, bars, .1 + .16 * t);
    if (t > .3 && bar % 8 === 0 && i === 0 && bar) impact(at, .5 + .5 * t);
  }
  /* ---- the surface: a cheerful tune for a day's work. Semitones above D, one entry per eighth note ---- */
  const _ = null, HOME = [0, 7, 9, 5, 0, 7, 5, 0], HOOK = [
    [7,_,4,7,_,9,7,_], [11,_,7,11,_,14,11,_], [12,_,16,12,_,11,9,_], [9,_,12,9,_,7,5,_],
    [7,_,4,7,_,9,12,_], [14,_,11,14,_,16,14,_], [12,_,9,12,_,11,9,_], [12,_,7,_,12,_,_,_]];
  const clap = (at, vol) => voice([hiss(at, .09, "bandpass", 1500, 1.5)], at, .09, vol, .002);
  function mallet(f, at, len, vol) { voice([osc("triangle", f, at, len)], at, len, vol, .003); voice([osc("sine", f * 4, at, len * .3)], at, len * .3, vol * .3, .002); }
  function surface(at, len, i, bar) {
    const b = bar % 8, round = Math.floor(bar / 8) % 4, root = HOME[b], third = root === 9 ? 3 : 4, up = n => 73.4 * 2 ** (n / 12), e = i / 2;
    if (i % 2) { at += len * .2; if (i % 4 === 3) tick(at, .06, 6000); } // a little swing
    if (i === 0 || i === 8) { const f = up(root - (root > 6 ? 12 : 0) + (i ? 7 : 0)); voice([osc("triangle", f, at, len * 5)], at, len * 5, .3); string(f, at, len * 3, .1, 900); drum(at, .4, 100); }
    if (i === 14 && b % 2) string(up(root - 5), at, len * 2, .1, 900);
    if (i === 4 || i === 12) { clap(at, .5); clap(at + .012, .35); }
    if (i % 4 === 2) { [0, third, 7].forEach(n => string(up(root + n - (root > 6 ? 12 : 0)) * 4, at, len * 1.3, .035, 2200)); tick(at, .14, 5200); }
    if (i % 2 === 0 && round !== 2 && HOOK[b][e] !== _) { const n = HOOK[b][e]; mallet(up(n) * 4, at, len * 4, .13); if (round % 2) mallet(up(n) * 8, at, len * 3, .05); }
    if (round === 2 && i % 2 === 0) mallet(up(root + [0, third, 7, 12, 7, third, 7, 12][e] - (root > 6 ? 12 : 0)) * 4, at, len * 3, .08); // the tune takes a breather
  }

  /* ---- fights: full band, brass theme, choir and a wall of drums. Semitones above C: [start, length, note] in sixteenths ---- */
  const MARCH = [0, 0, -4, -4, 3, 3, -2, -2, -4, -2, 0, 0, 5, 3, -4, 7], BRASS = [
    [[0,6,0],[6,6,7],[12,2,8],[14,2,7]], [[0,12,3],[12,4,2]], [[0,6,3],[6,6,8],[12,2,10],[14,2,8]], [[0,12,12],[12,4,10]],
    [[0,6,10],[6,6,7],[12,4,3]], [[0,12,7],[12,2,8],[14,2,10]], [[0,6,14],[6,6,10],[12,4,5]], [[0,8,10],[8,8,11]],
    [[0,8,12],[8,8,15]], [[0,8,14],[8,8,17]], [[0,16,19]], [[0,6,15],[6,6,14],[12,4,12]],
    [[0,6,17],[6,6,20],[12,4,17]], [[0,8,19],[8,8,15]], [[0,8,20],[8,8,15]], [[0,8,19],[8,8,23]]];
  let hall, grind;
  function stage() { // an echoing cavern, and an amp turned up too far
    if (hall) return; const R = ctx.sampleRate, n = Math.floor(R * 2.2), buf = ctx.createBuffer(2, n, R);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    hall = ctx.createGain(); const wet = ctx.createConvolver(), g = ctx.createGain(); wet.buffer = buf; g.gain.value = .5; hall.connect(out); hall.connect(wet).connect(g).connect(out);
    grind = ctx.createGain(); const amp = ctx.createWaveShaper(), cab = ctx.createBiquadFilter(), v = ctx.createGain(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 7); amp.curve = curve; cab.type = "lowpass"; cab.frequency.value = 2600; v.gain.value = .17; grind.connect(amp).connect(cab).connect(v).connect(out);
  }
  function held(types, f, at, len, vol, bright, attack, to) { // brass and choir: holds its note, then lets go
    const b = ctx.createBiquadFilter(), v = ctx.createGain(), end = at + len; b.type = "lowpass"; b.Q.value = 1.2; b.frequency.setValueAtTime(bright * .3, at); b.frequency.linearRampToValueAtTime(bright, at + attack * 2); b.frequency.linearRampToValueAtTime(bright * .6, end);
    types.forEach(c => osc("sawtooth", f, at, len, 0, c).connect(b)); v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + attack); v.gain.setValueAtTime(vol * .9, Math.max(at + attack, end - .07)); v.gain.linearRampToValueAtTime(.0001, end); b.connect(v).connect(to);
  }
  const snare = (at, vol) => { const b = hiss(at, .24, "bandpass", 1900, .6), v = ctx.createGain(); env(v, at, .24, .75 * vol, .002); b.connect(v).connect(hall); voice([osc("triangle", 210, at, .16, 130)], at, .16, .45 * vol); };
  const crash = (at, vol) => { const b = hiss(at, 1.8, "highpass", 4200, .5), v = ctx.createGain(); env(v, at, 1.8, .3 * vol, .003); b.connect(v).connect(hall); };
  function battle(at, len, i, bar) {
    stage(); const intro = bar < 2, b = (bar - 2 + 16) % 16, lift = intro ? 0 : Math.floor((bar - 2) / 16) % 2 * 3, root = intro ? 0 : MARCH[b], third = root === 0 || root === 5 ? 3 : 4, up = n => 65.4 * 2 ** ((n + lift) / 12), whole = len * 16;
    if (i === 0) [0, third, 7, 12].forEach((n, k) => held([-11, 9], up(root + n) * (k ? 4 : 2), at, whole * 1.01, intro ? .07 : .05, 1700, intro ? whole * .5 : .12, hall)); // choir
    if (intro) { // the floor shakes first
      if (i % (bar ? 2 : 4) === 0) drum(at, .7 + .3 * bar, i % 8 ? 130 : 90); if (bar && i >= 8) snare(at, .3 + .08 * (i - 8)); if (bar === 0 && i === 0) { crash(at, 1); riser(at, whole * 2, .3); } return;
    }
    if (i === 0 && b % 4 === 0) { crash(at, 1); impact(at, .8); } else if (i === 0 && b % 2 === 0) crash(at, .5);
    if (i % 4 === 0 || i % 8 === 6 || b >= 8 && i % 2 === 0 || b % 8 === 7) drum(at, i % 4 ? .6 : 1, 135); // double kick
    if (i === 4 || i === 12 || b % 8 === 7 && i >= 8) snare(at, i % 4 ? .6 : 1);
    if (i % 2 === 0) tick(at, i % 4 ? .1 : .2, 6500);
    const stab = [0, 3, 6, 8, 11, 14].includes(i); if (stab || i % 2 === 0) { const v = ctx.createGain(), l = len * (stab ? 1.9 : .9); env(v, at, l, stab ? .5 : .25, .003); [0, 7, 12].forEach(n => osc("sawtooth", up(root + n), at, l, 0, n).connect(v)); v.connect(grind); } // chugging
    string(up(root + [0, 7, 12, 7][i % 4]) * 4, at, len * 1.1, stab ? .07 : .045, 3000);
    for (const [start, l, n] of BRASS[b]) if (start === i) { held([-8, 0, 8], up(n) * 4, at, l * len * .97, .1, 3400, .03, hall); held([-6, 6], up(n) * 2, at, l * len * .97, .08, 1800, .03, hall); if (b >= 8) held([-5, 5], up(n) * 8, at, l * len * .97, .025, 5200, .04, hall); }
  }

  return { // schedules everything due before `until`
    run(until, now, s) {
      if (next < now - .2) next = now + .05; // the tab was asleep
      if (s.fight && !wasFight) { beat = 0; tension = 1; next = Math.max(next, now); impact(next, 1); } wasFight = s.fight;
      while (next < until) {
        tension += (s.tension - tension) * (s.tension > tension ? .08 : .02); // quick to rise, slow to let go
        const len = 60 / (s.fight ? M.fightTempo || 150 : s.surface ? M.surfaceTempo || 112 : (M.tempo || 108) + (M.rush ?? 26) * tension) / 4, tune = s.fight ? battle : s.surface && surface;
        (tune || mine)(next, len, beat % 16, Math.floor(beat / 16), s); beat++; next += len;
      }
    },
    get tension() { return tension; }
  };
};
