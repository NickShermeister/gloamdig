/* Sound effects, all synthesised. `out` is where they play and `noise` is a second of hiss. */
window.makeSfx = (ctx, out, noise) => {
  const env = (at, len, vol, attack = .002) => { const v = ctx.createGain(); v.gain.setValueAtTime(.0001, at); v.gain.linearRampToValueAtTime(vol, at + attack); v.gain.exponentialRampToValueAtTime(.0001, at + len); v.connect(out); return v; };
  function note(type, f, to, at, len, vol) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + len); o.connect(env(at, len, vol)); o.start(at); o.stop(at + len + .02); }
  function grit(type, f, to, q, at, len, vol) { const n = ctx.createBufferSource(), b = ctx.createBiquadFilter(); n.buffer = noise; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, at); b.frequency.exponentialRampToValueAtTime(to, at + len); n.connect(b).connect(env(at, len, vol)); n.start(at, Math.random() * .8); n.stop(at + len + .02); }
  const R = Math.random, SCALE = [0, 2, 4, 7, 9], now = () => ctx.currentTime;
  const rubble = (at, n, spread, vol) => { for (let i = 0; i < n; i++) grit("bandpass", 500 + R() * 1800, 300, 2, at + R() * spread, .05 + R() * .07, vol * (.4 + R() * .6)); };

  // The drill runs all the time and is simply turned up while it bites: motor, gear whine and grinding rock, chopped by the turning bit
  const drill = ctx.createGain(), chop = ctx.createGain(), turn = ctx.createOscillator(), depth = ctx.createGain(), body = ctx.createBiquadFilter(), motor = ctx.createOscillator(), whine = ctx.createOscillator(), wv = ctx.createGain(), rock = ctx.createBufferSource(), rf = ctx.createBiquadFilter(), rv = ctx.createGain();
  drill.gain.value = 0; chop.gain.value = .6; turn.type = "square"; turn.frequency.value = 27; depth.gain.value = .4; turn.connect(depth).connect(chop.gain);
  motor.type = "sawtooth"; motor.frequency.value = 74; body.type = "lowpass"; body.frequency.value = 900; body.Q.value = 2; motor.connect(body).connect(chop);
  whine.type = "sawtooth"; whine.frequency.value = 410; wv.gain.value = .09; whine.connect(wv).connect(chop);
  rock.buffer = noise; rock.loop = true; rf.type = "bandpass"; rf.frequency.value = 1100; rf.Q.value = .8; rv.gain.value = .55; rock.connect(rf).connect(rv).connect(chop);
  chop.connect(drill).connect(out); [turn, motor, whine, rock].forEach(n => n.start());

  let lastBoom = -1;
  return {
    // on: biting into something. through: 0 to 1 of the way in. hard: 0 soft soil to 1 the toughest rock. metal: against armour
    drill(on, through = 0, hard = 0, metal = false) {
      const t = now(), p = (1.12 - .3 * hard) * (.86 + .3 * through) * (metal ? 1.5 : 1), set = (a, v, k = .03) => a.setTargetAtTime(v, t, k);
      set(drill.gain, on ? .34 : 0, on ? .02 : .05); if (!on) { set(motor.frequency, 45, .12); set(whine.frequency, 230, .12); return; } // winds down
      set(motor.frequency, 74 * p); set(whine.frequency, (metal ? 620 : 410) * p); set(turn.frequency, 27 * p); set(rf.frequency, metal ? 3200 : 1300 - 500 * hard); set(wv.gain, metal ? .22 : .09);
    },
    crumble() { const t = now(); grit("lowpass", 700, 160, 1, t, .12, .5); rubble(t + .02, 3, .09, .25); },
    ore(i) { // rock cracks, then the ore rings: rarer is higher and brighter
      const t = now(), f = n => 392 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12); grit("bandpass", 2600, 900, 1, t, .07, .6); rubble(t, 3, .08, .2);
      [0, 2, 4].forEach((k, j) => { note("triangle", f(i + k), f(i + k), t + .03 + j * .055, .3 + i * .02, .28); note("sine", f(i + k) * 2.76, f(i + k) * 2.76, t + .03 + j * .055, .14, .09); });
    },
    clank() { const t = now(); note("square", 310, 290, t, .09, .07); note("triangle", 1270, 1240, t, .22, .1); note("triangle", 1910, 1890, t, .13, .06); grit("bandpass", 3000, 1800, 2, t, .05, .3); },
    land(hard) { const t = now(); note("sine", 130, 42, t, .18, .18 + .5 * hard); grit("lowpass", 500, 120, 1, t, .12, .15 + .35 * hard); if (hard > .5) { note("triangle", 620, 560, t, .2, .08); rubble(t + .03, 3, .15, .15); } },
    hit(hard) { const t = now(); note("sawtooth", 190, 48, t, .24, .14 + .12 * hard); note("square", 540, 470, t, .12, .05); grit("bandpass", 1500, 400, 1, t, .14, .3); },
    sizzle() { const t = now(); grit("highpass", 2600, 6500, .8, t, .8, .25); for (let i = 0; i < 6; i++) note("sine", 300 + R() * 500, 900 + R() * 600, t + i * .09 + R() * .05, .07, .07); },
    boom(size = 1) { // crack, thump, long rumble, falling rubble
      const t = now(); if (t - lastBoom < .07) return; lastBoom = t; const s = Math.min(1.6, size);
      grit("highpass", 1800, 900, .7, t, .07, .45); note("sine", 120, 26, t, .55 + .3 * s, .75); note("triangle", 74, 30, t, .3, .35);
      grit("lowpass", 1500, 55, .8, t, .8 + .6 * s, .8); rubble(t + .25, 4 + Math.round(4 * s), .5 + .5 * s, .2);
    }
  };
};
