/* Local two-ear renderer. Angles are clockwise from the forward direction.
 * The source and KEMAR impulses stay at 44.1 kHz. The browser resamples the
 * final stereo buffer for the output device. No audio input is requested. */
(() => {
  'use strict';
  const bank = globalThis.DELTA_AUDIO, rate = 44100;
  const names = ['concrete', 'wood', 'grass', 'snow', 'metal'];
  const levels = [1, .56, .31];
  // Early reflection delay in milliseconds and relative gain. Synthetic
  // acoustic profiles, deliberately independent of the identity of the walker.
  const rooms = {
    admin:   [[8, .29], [14, -.20], [25, .17], [42, -.12], [59, .08], [81, .06]],
    plant:   [[21, .23], [41, -.19], [58, .15], [83, .13], [108, -.09], [129, .07]],
    station: [[14, .17], [23, -.13], [52, .08], [65, -.04]],
    camp:    [[39, .048], [79, -.022]],
    visitor: [[14, .23], [29, .17], [45, -.14], [63, .105], [78, -.065], [95, .047]],
    pipe:    [[5, .36], [10, -.30], [15, .23], [21, -.19], [32, .15], [48, -.11], [79, .08], [113, -.05]]
  };
  // Matched pairs of fictional movement patterns. Same number of footfalls,
  // surface samples, total duration and target energy for either identity.
  // Each row specifies the inter-step intervals, accents and a listening cue.
  const patterns = {
    player: [
      [[50, 45, 33, 27, 26, 26], [.70, .68, .8, .95, 1, .92, .99], '慢走转快跑', '先听两步慢走，随后步距收紧，落脚也更重。'],
      [[26, 26, 29, 62, 40, 47], [1, .93, 1.03, 1.12, .58, .51, .63], '急停后轻走', '前段快跑，停顿后脚步放轻，步频也慢了下来。', 3],
      [[31, 32, 66, 32, 29], [.88, .86, 1, 1.32, .85, .94], '跃起后落地', '中间一段腾空，紧接着有一声较重的双脚落地。', -1, 3],
      [[41, 26, 27, 54, 25, 32], [.62, .84, 1.03, .99, .57, .84, 1.08], '探步再加速', '两次起步都从轻到重，停顿前后的间隔有变化。'],
      [[25, 27, 46, 43, 29, 27, 26], [1, .86, 1.04, .61, .57, .92, .98, 1], '跑走切换', '开头和结尾步频快，中间两步变慢、变轻。', 2],
      [[43, 44, 28, 32, 56], [.62, .73, .83, 1.01, 1.07, .52], '变速收步', '慢步后短暂发力，末尾停了一下，再轻落一步。', 4]
    ],
    bot: [
      [[35, 35, 35, 35, 35, 35], [.92, .89, .94, .9, .93, .89, .93], '匀速巡逻', '连续七步的间隔接近，每次落脚的轻重也相近。'],
      [[31, 31, 31, 70, 31, 31], [.96, .92, .95, .93, .97, .92, .96], '停步再巡逻', '中间有短暂停顿，听停下前后是否回到相同的步频。', 3],
      [[31, 31, 66, 31, 31], [.94, .90, .95, .94, .9, .95], '两段巡逻', '同样是中途停顿，前后三步几乎一样，没有明显的落地重音。', 2],
      [[32, 39, 32, 39, 32, 39], [.97, .85, .97, .85, .97, .85, .97], '成对迈步', '一短一长反复出现，轻重也跟着这两步循环。'],
      [[28, 28, 28, 47, 28, 28, 28], [.97, .93, .96, .96, .97, .93, .96, .96], '快步短停', '两组各四步的快步，中间略停，重新起步的速度基本不变。', 3],
      [[42, 42, 42, 42, 42], [.96, .88, .94, .88, .95, .89], '慢速巡逻', '慢步始终保持相近间隔，左右脚重音交替重复。', 5]
    ]
  };
  function rhythm(actor, seed) {
    const variant = seed % 6, salt = Math.floor(seed / 6);
    const [gaps, accents, label, cue, drag = -1, landing = -1] = patterns[actor][variant];
    const span = [2.10, 2.23, 1.94, 2.08, 2.21, 2.06][variant] * (.93 + (salt % 15) * .01);
    let state = salt + 109;
    const rand = () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296 - .5);
    const times = gaps.map(g => g * (1 + rand() * (actor === 'bot' ? .04 : .10)));
    const scale = span / times.reduce((a, b) => a + b);
    const starts = [0];
    for (const t of times) starts.push(starts.at(-1) + t * scale);
    starts[starts.length - 1] = span;
    const weights = accents.map(a => a * (1 + rand() * .064));
    return { starts, weights, drag, landing, label, cue };
  }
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
  function distanceMix(input, distance, zone) {
    const amount = [0, .42, .75][distance];
    const wet = [.055, .125, .225][distance] * (zone ? .48 : 1);
    const a = [1, .28, .18][distance];
    const length = input[0].length + Math.ceil(rate * .133);
    const out = [new Float32Array(length), new Float32Array(length)];
    const energy = [0, 0];
    for (let c = 0; c < 2; c++) {
      const direct = input[c], opposite = input[1 - c], dest = out[c];
      const echoes = zone ? new Float32Array(direct.length) : null;
      let smooth = 0, reflected = 0;
      for (let i = 0; i < direct.length; i++) {
        smooth += a * (direct[i] - smooth);
        const dry = direct[i] * (1 - amount) + smooth * amount;
        reflected += .32 * (.72 * direct[i] + .28 * opposite[i] - reflected);
        if (echoes) echoes[i] = reflected;
        dest[i] += dry;
        const value = reflected * wet;
        dest[i + 987] += value;
        dest[i + 1671] -= value * .77;
        dest[i + 2411] += value * .52;
        dest[i + 3269] += value * .3;
        dest[i + 4197] -= value * .22;
        dest[i + 5257] += value * .12;
      }
      if (echoes) {
        for (const [ms, gain] of rooms[zone]) {
          const offset = Math.round(ms * rate / 1000), strength = (.84 + .22 * distance) * gain;
          for (let i = 0; i < echoes.length; i++) dest[i + offset] += strength * echoes[i];
        }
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
  function render({ surface, dir, distance, seed, zone, actor, turn = 0, channel = null }) {
    if (!ready()) throw Error('脚步音效没有加载完整，请刷新页面。');
    if (!names.includes(surface) || !Number.isInteger(dir) || dir < 0 || dir > 7 ||
      (zone !== undefined && !Object.hasOwn(rooms, zone)) || (actor !== undefined && !Object.hasOwn(patterns, actor)) ||
      ![0, 1, 2].includes(distance) || ![0, 30].includes(turn) ||
      !Number.isInteger(seed) || seed < 0 || seed >= (actor ? 60000 : 16) ||
      ![null, 0, 1].includes(channel)) throw Error('音效参数无效。');
    const isolated = channel !== null;
    const azimuth = isolated ? 0 : dir * 45 - turn;
    const pace = [.34, .36, .38, .37][seed % 4];
    const movement = !isolated && actor ? rhythm(actor, seed) : null;
    const starts = isolated ? [0, .36] : movement ? movement.starts : [0, pace, 2 * pace + .021, 3 * pace + .008];
    const length = Math.ceil((starts.at(-1) + (movement ? .68 : .5)) * rate);
    const tracks = [new Float32Array(length), new Float32Array(length)];
    const steps = [];
    starts.forEach((t, k) => {
      const index = ((seed >> 2) + k * (seed & 1 ? 3 : 1)) % 4;
      const stereo = steps[index] ??= distanceMix(spatialStep(surface, index, azimuth), isolated ? 1 : distance, zone);
      const start = Math.round(t * rate), weight = movement ? movement.weights[k] : [.97, .91, 1, .95][k];
      for (let c = 0; c < 2; c++) {
        if (isolated && c !== channel) continue;
        const buffer = tracks[c], foot = stereo[c];
        for (let i = 0; i < foot.length; i++) buffer[start + i] += weight * foot[i];
        if (movement?.landing === k) {
          const offset = start + Math.round(.048 * rate);
          for (let i = 0; i < foot.length; i++) buffer[offset + i] += .56 * foot[i];
        }
        if (movement?.drag === k) {
          // A soft sole scrape on an abrupt stop in either movement family.
          const offset = start + Math.round(.066 * rate);
          let low = 0;
          for (let i = 0; i < foot.length; i++) {
            low += .16 * (foot[i] - low);
            buffer[offset + i] += .38 * (foot[i] - low);
          }
        }
      }
    });
    let gain = 1;
    if (movement) {
      let energy = 0;
      for (const track of tracks) for (const v of track) energy += v * v;
      gain = Math.sqrt(65 * starts.length / Math.max(1e-9, energy)) * levels[distance];
    }
    for (const track of tracks) for (let i = 0; i < length; i++) track[i] = limit(track[i] * gain);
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
    play(spec) {
      return this.playBuffer(ctx => {
        const { tracks, length } = render(spec);
        const buffer = ctx.createBuffer(2, length, rate);
        tracks.forEach((data, i) => buffer.getChannelData(i).set(data));
        return buffer;
      });
    }
    async playBuffer(makeBuffer) {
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
      const buffer = makeBuffer(ctx);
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
  const api = { names, ready, render, rhythm, Player, rate };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.HearingSound = api;
})();
