/* Local two-ear renderer. Angles are clockwise from the forward direction.
 * The source and KEMAR impulses stay at 44.1 kHz. The browser resamples the
 * final stereo buffer for the output device. No audio input is requested. */
(() => {
  'use strict';
  const bank = globalThis.DELTA_AUDIO, rate = 44100;
  const names = ['concrete', 'wood', 'grass', 'snow'];
  const levels = [1, .56, .31];
  const cache = new Map(), decoded = new Map();
  const ready = () => bank?.rate === rate && names.every(n => bank.samples[n]?.length === 4)
    && Array.from({ length: 13 }, (_, i) => bank.impulses[i * 15]).every(Boolean);

  function pcm(str) {
    if (decoded.has(str)) return decoded.get(str);
    const bin = atob(str), buf = new Float32Array(bin.length / 2);
    for (let i = 0; i < buf.length; i++) {
      const n = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
      buf[i] = (n >= 32768 ? n - 65536 : n) / 32768;
    }
    decoded.set(str, buf);
    return buf;
  }
  function impulse(azimuth) {
    const angle = (azimuth + 360) % 360;
    const raw = pcm(bank.impulses[Math.min(angle, 360 - angle)]);
    const h = [new Float32Array(128), new Float32Array(128)];
    const invert = angle > 180 ? 1 : 0;
    for (let i = 0; i < 128; i++) {
      h[0][i] = raw[2 * i + invert];
      h[1][i] = raw[2 * i + 1 - invert];
    }
    return h;
  }
  function filter(clip, taps) {
    const out = new Float32Array(clip.length + taps.length - 1);
    for (let k = 0; k < taps.length; k++) {
      if (taps[k] === 0) continue;
      const c = taps[k];
      for (let i = 0; i < clip.length; i++) out[i + k] += c * clip[i];
    }
    return out;
  }
  function spatialStep(surface, index, turn) {
    const key = surface + ':' + index + ':' + turn;
    if (cache.has(key)) return cache.get(key);
    const dry = pcm(bank.samples[surface][index]);
    const out = impulse(turn).map(taps => filter(dry, taps));
    // A bounded cache also serves the exact same step on a replay.
    if (cache.size >= 40) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    return out;
  }

  // Preserve interaural level and timing differences. Attenuate highs, then
  // add subdued, delayed reflections as the source moves farther away.
  function distanceMix(input, distance) {
    const amount = [0, .42, .75][distance];
    const wet = [.055, .125, .225][distance];
    const a = [1, .28, .18][distance];
    const length = input[0].length + Math.ceil(rate * .133);
    const out = [new Float32Array(length), new Float32Array(length)];
    const energy = [0, 0];
    for (let c = 0; c < 2; c++) {
      const direct = input[c], opposite = input[1 - c], dest = out[c];
      let smooth = 0, reflected = 0;
      for (let i = 0; i < direct.length; i++) {
        smooth += a * (direct[i] - smooth);
        const dry = direct[i] * (1 - amount) + smooth * amount;
        reflected += .32 * (.72 * direct[i] + .28 * opposite[i] - reflected);
        dest[i] += dry;
        const value = reflected * wet;
        dest[i + 987] += value;
        dest[i + 1671] -= value * .77;
        dest[i + 2411] += value * .52;
        dest[i + 3269] += value * .3;
        dest[i + 4197] -= value * .22;
        dest[i + 5257] += value * .12;
      }
      for (const value of dest) energy[c] += value * value;
    }
    // Both ears get one common gain, independent of the surface or azimuth.
    const scale = Math.sqrt(80 / Math.max(energy[0] + energy[1], 1e-9)) * levels[distance];
    for (const channel of out) for (let i = 0; i < length; i++) channel[i] *= scale;
    return out;
  }
  function limit(s) {
    const a = Math.abs(s);
    return a <= .62 ? s : Math.sign(s) * (.62 + .18 * Math.tanh((a - .62) / .18));
  }
  function render({ surface, dir, distance, seed, turn = 0, channel = null }) {
    if (!ready()) throw Error('脚步音效没有加载完整，请刷新页面。');
    if (!names.includes(surface) || !Number.isInteger(dir) || dir < 0 || dir > 7 ||
      ![0, 1, 2].includes(distance) || ![0, 30].includes(turn) || !Number.isInteger(seed) || seed < 0 || seed > 15 ||
      ![null, 0, 1].includes(channel)) throw Error('音效参数无效。');
    const isolated = channel !== null;
    const azimuth = isolated ? 0 : dir * 45 - turn;
    const pace = [.34, .36, .38, .37][seed % 4];
    const starts = isolated ? [0, .36] : [0, pace, 2 * pace + .021, 3 * pace + .008];
    const length = Math.ceil((starts.at(-1) + .5) * rate);
    const tracks = [new Float32Array(length), new Float32Array(length)];
    starts.forEach((t, k) => {
      const index = ((seed >> 2) + k * (seed & 1 ? 3 : 1)) % 4;
      const stereo = distanceMix(spatialStep(surface, index, azimuth), isolated ? 1 : distance);
      const start = Math.round(t * rate), weight = [.97, .91, 1, .95][k];
      for (let c = 0; c < 2; c++) {
        if (isolated && c !== channel) continue;
        const buffer = tracks[c];
        for (let i = 0; i < stereo[c].length; i++) buffer[start + i] += weight * stereo[c][i];
      }
    });
    for (const track of tracks) for (let i = 0; i < length; i++) track[i] = limit(track[i]);
    return { rate, tracks, length };
  }

  class Player {
    constructor() {
      this.context = null;
      this.gain = null;
      this.active = null;
      this.version = 0;
      this.volume = .35;
    }
    setVolume(percent) {
      if (!Number.isFinite(percent)) return;
      this.volume = Math.min(1, Math.max(0, percent / 100));
      if (this.gain) this.gain.gain.setTargetAtTime(this.volume, this.context.currentTime, .009);
      if (!this.volume) this.stop();
    }
    stop() {
      this.version++;
      const current = this.active;
      if (!current) return;
      this.active = null;
      current.done(false);
      const time = this.context.currentTime;
      current.fader.gain.cancelScheduledValues(time);
      current.fader.gain.setTargetAtTime(0, time, .003);
      try { current.node.stop(time + .016); } catch { current.node.disconnect(); }
    }
    async play(spec) {
      this.stop();
      if (!this.volume) throw Error('播放音量为零，请先调到舒适的低音量。');
      const version = this.version;
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) throw Error('浏览器不支持网页音频，请使用新版浏览器。');
      if (!this.context || this.context.state === 'closed') {
        const ctx = this.context = new Audio();
        this.gain = ctx.createGain();
        this.gain.gain.value = this.volume;
        this.gain.connect(ctx.destination);
        ctx.onstatechange = () => {
          if (ctx === this.context && this.active && ctx.state !== 'running') this.stop();
        };
      }
      const ctx = this.context;
      if (ctx.state !== 'running') {
        let timer;
        try {
          await Promise.race([ctx.resume(), new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error('无法开始播放，请检查网页音频权限后再试。')), 2800);
          })]);
        } finally { clearTimeout(timer); }
      }
      if (version !== this.version) return false;
      if (ctx.state !== 'running') throw Error('播放已中断，请点重听。');
      const { tracks, length } = render(spec);
      const buffer = ctx.createBuffer(2, length, rate);
      tracks.forEach((data, i) => buffer.getChannelData(i).set(data));
      const node = ctx.createBufferSource(), fader = ctx.createGain();
      node.buffer = buffer;
      node.connect(fader); fader.connect(this.gain);
      return new Promise((done, reject) => {
        const current = this.active = { node, fader, done };
        node.onended = () => {
          node.disconnect(); fader.disconnect();
          if (this.active === current) { this.active = null; done(true); }
        };
        try { node.start(ctx.currentTime + .02); }
        catch (error) {
          node.disconnect(); fader.disconnect(); this.active = null; reject(error);
        }
      });
    }
  }
  const api = { names, ready, render, Player, rate };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.HearingSound = api;
})();
