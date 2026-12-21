(function (global) {
  'use strict';

  function createS5Audio() {
    var ctx = null;
    var masterGain = null;
    var masterComp = null;
    var sfxBus = null;
    var muted = false;
    var lastStrikeMs = 0;

    function ensureContext() {
      if (ctx) return ctx;
      var Ctor = global.AudioContext || global.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -12;
      masterComp.knee.value = 12;
      masterComp.ratio.value = 8;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;

      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.85;

      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;

      sfxBus.connect(masterComp);
      masterComp.connect(masterGain);
      masterGain.connect(ctx.destination);
      return ctx;
    }

    function unlock() {
      var c = ensureContext();
      if (c && c.state === 'suspended' && !muted) {
        c.resume().catch(function () {});
      }
    }

    function suspend() {
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(function () {});
      }
    }

    function resume() {
      if (ctx && ctx.state === 'suspended' && !muted) {
        ctx.resume().catch(function () {});
      }
    }

    function setMuted(nextMuted) {
      muted = !!nextMuted;
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.015);
      }
      if (muted) {
        suspend();
      } else {
        resume();
      }
      return muted;
    }

    function playStamp(combo) {
      var nowMs = performance.now();
      if (muted || nowMs - lastStrikeMs < 35) return;
      lastStrikeMs = nowMs;
      var c = ensureContext();
      if (!c) return;
      if (c.state === 'suspended') {
        c.resume().catch(function () {});
      }

      var t = c.currentTime;
      var baseFreq = 220 * Math.pow(1.06, Math.min(combo, 12)) * (0.97 + Math.random() * 0.06);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 1.4, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, t + 0.09);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);

      osc.connect(g);
      g.connect(sfxBus);
      osc.start(t);
      osc.stop(t + 0.17);
      osc.onended = function () {
        osc.disconnect();
        g.disconnect();
      };
    }

    return {
      unlock: unlock,
      suspend: suspend,
      resume: resume,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      playStamp: playStamp,
    };
  }

  global.S5StarterAudio = createS5Audio();
})(window);
