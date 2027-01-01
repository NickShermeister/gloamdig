/* The score: everything is synthesised, no sound files. It follows how much trouble you are in.
   `scene` is { tension 0 to 1, fight, surface, low } and the layers come in as tension rises:
   a drone and a ticking clock, then galloping low strings, drums and the crew's picks,
   then shivering high strings, risers and impacts. Running dry strips out the drums. */
window.makeMusic = (ctx, out, noise) => {
  const M = window.CONFIG.music || {};
  // Semitones above the root. The flat second and the tritone are what make it uneasy.
  const GALLOP = [[0,0,0,3,0,0,1,0,0,0,0,6,0,0,5,3], [0,0,0,7,0,0,8,7,0,0,0,6,0,0,3,1], [0,0,0,1,0,0,3,1,0,0,0,6,0,0,7,8]];
  const ACCENT = [0, 3, 6, 8, 11, 14], CHORDS = [0, 0, 1, 0, -4, -4, 1, -1], THEME = [12, 13, 15, 13, 12, 11, 8, 7];
  let beat = 0, next = 0, tension = 0, wasFight = false;

  const env = (v, at, len, vol, attack) => { v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + attack); v.gain.exponentialRampToValueAtTime(.0001, at + len); };
  function osc(type, f, at, len, to, cents = 0) { const o = ctx.createOscillator(); o.type = type; o.detune.value = cents; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len); o.start(at); o.stop(at + len + .03); return o; }
  function hiss(at, len, type, f, q = 1) { const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = noise; n.loop = true; b.type = type; b.frequency.setValueAtTime(f, at); b.Q.value = q; n.connect(b); n.start(at, Math.random() * .8); n.stop(at + len + .03); return b; }
  function voice(nodes, at, len, vol, attack = .004) { const v = ctx.createGain(); env(v, at, len, vol, attack); nodes.forEach(n => n.connect(v)); v.connect(out); }

  function string(f, at, len, vol, bright) { // a short, dug-in bow stroke
    const b = ctx.createBiquadFilter(); b.type = "lowpass"; b.Q.value = 2; b.frequency.setValueAtTime(bright, at); b.frequency.exponentialRampToValueAtTime(220, at + len);
    osc("sawtooth", f, at, len, 0, -7).connect(b); osc("sawtooth", f, at, len, 0, 7).connect(b); voice([b], at, len, vol);
  }
  function swell(f, at, len, vol, bright) { // a long note that leans in
    const b = ctx.createBiquadFilter(), v = ctx.createGain(); b.type = "lowpass"; b.frequency.setValueAtTime(bright * .4, at); b.frequency.linearRampToValueAtTime(bright, at + len * .8);
    osc("sawtooth", f, at, len, 0, -9).connect(b); osc("sawtooth", f, at, len, 0, 8).connect(b);
    v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + len * .7); v.gain.linearRampToValueAtTime(.0001, at + len); b.connect(v).connect(out);
  }
  const drum = (at, vol, f = 120) => { voice([osc("sine", f, at, .28, 40)], at, .28, .6 * vol); voice([hiss(at, .1, "lowpass", 420)], at, .1, .4 * vol, .002); };
  const pick = (at, vol) => { voice([osc("triangle", 1830, at, .22, 1790)], at, .22, .06 * vol); voice([osc("square", 2710, at, .12, 2680)], at, .12, .03 * vol); voice([hiss(at, .05, "bandpass", 3600)], at, .05, .25 * vol, .002); };
  const tick = (at, vol, f) => voice([hiss(at, .03, "bandpass", f, 6)], at, .03, vol, .001);
  const impact = (at, vol) => { voice([osc("sine", 92, at, 1.6, 27)], at, 1.6, .7 * vol); voice([hiss(at, .9, "lowpass", 260)], at, .9, .5 * vol, .003); };
  function riser(at, len, vol) { const b = hiss(at, len, "bandpass", 280, 1.6), v = ctx.createGain(); b.frequency.exponentialRampToValueAtTime(5200, at + len); v.gain.setValueAtTime(.0001, at); v.gain.exponentialRampToValueAtTime(vol, at + len * .97); v.gain.linearRampToValueAtTime(.0001, at + len); b.connect(v).connect(out); }

  function play(at, len, s) { // one sixteenth note
    const i = beat % 16, bar = Math.floor(beat / 16), part = Math.floor(bar / 8) % 2, t = tension, hit = ACCENT.includes(i), drums = !s.low;
    const key = s.fight ? 65.4 : s.surface ? 73.4 : 69.3 - 8 * t, up = n => key * 2 ** (n / 12), chord = CHORDS[bar % 8], bars = len * 16;
    if (i === 0) { swell(up(chord), at, bars * 1.02, .13, 300 + 500 * t); swell(up(chord + 7), at, bars * 1.02, .05 + .03 * t, 500 + 700 * t); }
    if (i === 0 && bar % 2 === 0 && (part || t > .6)) swell(up(THEME[bar / 2 % 8]) * 4, at, bars * 1.9, .03 + .035 * t, 1500 + 1500 * t);
    if (i % 4 === 0) tick(at, .3, i % 8 ? 2900 : 2100); else if (t > .45 && i % 2 === 0 || t > .75) tick(at, .13, 5200);
    const note = GALLOP[s.fight ? bar % 3 : bar % 4 === 3 ? 1 : part ? 2 : 0][i];
    if (hit || t > .3) string(up(chord + note) * 2, at, len * (hit ? 1.9 : 1.1), (hit ? .2 : .1) * (.55 + .6 * t), (hit ? 1100 : 600) + 1500 * t);
    if (t > .7 && hit) string(up(chord + note) * 4, at, len * 1.5, .06, 2600);
    if (drums) {
      if (t <= .3) { if (i === 0) drum(at, .6, 90); if (i === 3) drum(at, .4, 80); } // a heartbeat
      else { if (hit && (t > .55 || i === 0 || i === 6 || i === 11)) drum(at, i === 0 ? 1 : .55 + .3 * t); if (i === 4 || i === 12) pick(at, .6 + .5 * t); if (bar % 4 === 3 && i >= 12) drum(at, .35 + .1 * (i - 12), 170); }
      if (s.fight && i % 4 === 2) drum(at, .5, 150);
    }
    if (t > .5 && bar % 8 >= 4 || s.low) { const v = (.018 + .03 * t) * (.4 + .6 * (beat % 64) / 64); string(up(i % 2 ? 1 : 0) * 8, at, len * .95, v, 4200); } // shivering strings, a semitone apart
    if (t > .3 && bar % 8 === 7 && i === 0) riser(at, bars, .1 + .16 * t);
    if (t > .3 && bar % 8 === 0 && i === 0 && bar) impact(at, .5 + .5 * t);
  }
  return { // schedules everything due before `until`
    run(until, now, s) {
      if (next < now - .2) next = now + .05; // the tab was asleep
      if (s.fight && !wasFight) { beat = 0; tension = 1; impact(Math.max(next, now), 1); } wasFight = s.fight;
      while (next < until) {
        tension += (s.tension - tension) * (s.tension > tension ? .08 : .02); // quick to rise, slow to let go
        const len = 60 / (s.fight ? M.fightTempo || 150 : (M.tempo || 108) + (M.rush ?? 26) * tension) / 4; play(next, len, s); beat++; next += len;
      }
    },
    get tension() { return tension; }
  };
};
