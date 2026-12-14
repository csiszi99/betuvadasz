/* Betűvadász hangeffektek – WebAudio szintézis, külső fájl és könyvtár nélkül.
   Visszafogott hangzás: rövid, halk, pentaton-jellegű hangok. Egy kapcsolóval némítható (hang + rezgés). */
(() => {
'use strict';
const KEY = 'bv_snd';
let ctx = null, master = null, on = true;
try { on = JSON.parse(localStorage.getItem(KEY)) !== false; } catch {}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = .85;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
    } catch { ctx = null; return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
/* a böngésző csak felhasználói művelet után engedi a hangot */
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, ensure, {passive: true});

function tone(f, at, dur, o = {}) {
  if (!on || document.hidden) return;
  const c = ensure(); if (!c || c.state !== 'running') return;
  const t = c.currentTime + at, v = o.gain ?? .07;
  const voice = (freq, gain) => {
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * freq / f, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (o.attack ?? .005));
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + .04);
  };
  voice(f, v);
  if (o.harm) voice(f * 2, v * o.harm);
}
const jit = () => 1 + (Math.random() - .5) * .06;

const SFX = {
  get on() { return on; },
  toggle() {
    on = !on;
    try { localStorage.setItem(KEY, JSON.stringify(on)); } catch {}
    if (on) { ensure(); setTimeout(() => tone(660, 0, .12, {harm: .25, gain: .06}), 30); }
    return on;
  },
  key()  { tone(540 * jit(), 0, .035, {type: 'triangle', gain: .05}); },
  del()  { tone(360, 0, .035, {type: 'triangle', gain: .045}); },
  /* csempe-felfordulás: a hang a találat fajtáját követi (nincs / máshol / jó helyen) */
  flip(s) {
    if (s === 2) tone(783.99, 0, .22, {harm: .3, gain: .07});
    else if (s === 1) tone(523.25, 0, .17, {harm: .2, gain: .06});
    else tone(196, 0, .12, {gain: .055});
  },
  bad() {
    tone(233, 0, .12, {type: 'triangle', to: 190, gain: .07});
    tone(185, .11, .17, {type: 'triangle', to: 150, gain: .07});
  },
  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * .085, .4, {harm: .3, gain: .07}));
    [523.25, 783.99, 1046.5].forEach(f => tone(f, .36, .6, {harm: .2, gain: .035}));
  },
  lose() { [440, 349.23, 293.66].forEach((f, i) => tone(f, i * .16, .32, {type: 'triangle', gain: .06})); },
  tick() { tone(660, 0, .06, {gain: .05}); },
  go()   { tone(880, 0, .2, {harm: .3, gain: .07}); tone(1318.5, .07, .24, {harm: .2, gain: .04}); },
  warn() { tone(1175, 0, .035, {type: 'triangle', gain: .03}); },
  other(){ tone(698.46, 0, .13, {gain: .04}); },
  reveal(){ tone(392, 0, .14, {harm: .2, gain: .05}); tone(523.25, .09, .22, {harm: .2, gain: .05}); },
  end()  { tone(523.25, 0, .2, {harm: .2, gain: .05}); tone(659.25, .12, .3, {harm: .2, gain: .05}); },
  haptic(p) { try { if (on && navigator.vibrate) navigator.vibrate(p); } catch {} }
};
window.SFX = SFX;
})();
