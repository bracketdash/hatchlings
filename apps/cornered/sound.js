/*
 * Cornered!: sound effects, synthesized with the Web Audio API (no audio files needed).
 */
(function (root) {
  'use strict';
  var ctx = null, master = null, noiseBuf = null;
  var Sound = { enabled: true, volume: 0.6 };

  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = Sound.volume;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; // shared-ok: white noise for the sound effects
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, start, dur, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start;
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, t + dur);
    var peak = opts.gain == null ? 0.3 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function noise(start, dur, opts) {
    opts = opts || {};
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + start;
    src.buffer = noiseBuf;
    f.type = opts.filter || 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 1200, t);
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur);
    g.gain.setValueAtTime(opts.gain || 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  var SFX = {
    click: function () { tone(660, 0, 0.06, { type: 'triangle', gain: 0.12 }); },
    select: function () { tone(520, 0, 0.08, { type: 'triangle', gain: 0.15 }); tone(780, 0.04, 0.08, { type: 'triangle', gain: 0.1 }); },
    deselect: function () { tone(420, 0, 0.07, { type: 'triangle', gain: 0.1 }); },
    place: function () { tone(440, 0, 0.09, { type: 'square', gain: 0.07, slide: 880 }); },
    move: function () { noise(0, 0.18, { freq: 600, sweep: 2400, gain: 0.18, filter: 'bandpass' }); },
    claim: function () { noise(0, 0.14, { freq: 800, sweep: 2600, gain: 0.15, filter: 'bandpass' }); tone(587, 0.08, 0.14, { type: 'triangle', gain: 0.14 }); },
    attack: function () {
      noise(0, 0.25, { freq: 2200, sweep: 200, gain: 0.45 });
      tone(110, 0, 0.25, { type: 'sawtooth', gain: 0.18, slide: 50 });
    },
    capture: function () {
      tone(392, 0, 0.18, { type: 'triangle', gain: 0.2 });
      tone(523, 0.08, 0.2, { type: 'triangle', gain: 0.2 });
      tone(659, 0.16, 0.3, { type: 'triangle', gain: 0.2 });
    },
    repelled: function () { tone(160, 0, 0.3, { type: 'square', gain: 0.12, slide: 70 }); noise(0, 0.12, { freq: 500, gain: 0.25 }); },
    fortify: function () { tone(1200, 0, 0.12, { type: 'square', gain: 0.06 }); tone(1800, 0.05, 0.2, { type: 'sine', gain: 0.1 }); },
    glory: function () { [880, 1108, 1318].forEach(function (f, i) { tone(f, i * 0.06, 0.35, { gain: 0.1 }); }); },
    momentum: function () { tone(660, 0, 0.1, { type: 'sawtooth', gain: 0.07, slide: 1320 }); },
    attrition: function () { tone(300, 0, 0.25, { type: 'sine', gain: 0.12, slide: 180 }); },
    turn: function () { tone(523, 0, 0.25, { gain: 0.14 }); tone(784, 0.1, 0.35, { gain: 0.12 }); },
    error: function () { tone(140, 0, 0.12, { type: 'square', gain: 0.08 }); tone(120, 0.1, 0.14, { type: 'square', gain: 0.08 }); },
    undo: function () { tone(700, 0, 0.08, { type: 'triangle', gain: 0.12, slide: 420 }); },
    victory: function () {
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, i * 0.13, 0.4, { type: 'triangle', gain: 0.22 }); });
      [523, 659, 784].forEach(function (f) { tone(f, 0.6, 1.1, { type: 'sine', gain: 0.12 }); });
    },
    defeat: function () { [392, 349, 311, 262].forEach(function (f, i) { tone(f, i * 0.2, 0.45, { type: 'triangle', gain: 0.18 }); }); }
  };

  Sound.play = function (name) {
    if (!Sound.enabled || !SFX[name]) return;
    if (!ensure()) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
    try { SFX[name](); } catch (e) { /* audio is optional */ }
  };
  Sound.setVolume = function (v) {
    Sound.volume = Math.max(0, Math.min(1, v));
    if (master) master.gain.value = Sound.volume;
  };
  Sound.names = Object.keys(SFX);

  root.Cornered = root.Cornered || {};
  root.Cornered.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
