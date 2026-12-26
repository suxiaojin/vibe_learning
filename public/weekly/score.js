// 向光而行 · 16 bars in D major, 75 bpm (51.2 seconds).
(() => {
  "use strict";

  // Left-hand voicing, followed by [beat, MIDI pitch] for the melody.
  const bars = [
    [[38, 45, 54, 57], [[0, 66], [1.5, 69], [2, 74], [3.5, 76]]],
    [[37, 45, 52, 57], [[0, 73], [2, 71], [2.5, 69]]],
    [[35, 42, 50, 57], [[0.5, 66], [1, 69], [2, 74], [3, 73]]],
    [[43, 50, 54, 59], [[0, 71], [1.5, 69], [2, 66]]],
    [[42, 49, 54, 57], [[0, 69], [1.5, 73], [2, 76], [3.5, 78]]],
    [[40, 47, 55, 62], [[0, 74], [1.5, 71], [2.5, 67]]],
    [[43, 50, 54, 59], [[0, 66], [1, 67], [1.5, 69], [2.5, 71]]],
    [[45, 52, 57, 61], [[0, 69], [2.5, 64], [3.5, 66]]],
    [[35, 42, 50, 57], [[0, 69], [1.5, 74], [2, 78], [3, 76]]],
    [[42, 45, 50, 57], [[0, 74], [1.5, 69], [2, 66], [3.5, 69]]],
    [[43, 50, 54, 59], [[0, 71], [1, 74], [1.5, 78], [2.5, 81]]],
    [[45, 52, 57, 61], [[0, 76], [2, 73], [3, 69]]],
    [[42, 45, 50, 57], [[0, 66], [1.5, 69], [2, 74], [3.5, 76]]],
    [[43, 50, 54, 59], [[0, 71], [2, 69], [2.5, 67]]],
    [[40, 47, 55, 62], [[0, 64], [1, 66], [1.5, 67], [2.5, 71]]],
    [[45, 52, 57, 61], [[0, 69], [2, 64]]]
  ];

  const rate = 24000;
  const beat = rate * 0.8;

  // A damped resonator per partial, with a second string and a soft attack.
  function voice(note, pad) {
    const hz = 440 * 2 ** ((note - 69) / 12);
    const samples = new Float32Array(beat * 6);
    const partials = pad
      ? [[0.998, 0.6, 0], [1.002, 0.5, 0], [2, 0.13, 0]]
      : [[1, 0.72, 1.18], [1.001, 0.28, 1.6], [2.001, 0.34, 2.2],
         [3.003, 0.14, 3.2], [4.009, 0.082, 6], [5.017, 0.045, 12]];
    for (const [ratio, amplitude, decay] of partials) {
      const step = 2 * Math.PI * hz * ratio / rate;
      const r = Math.exp(-decay / rate);
      const a = 2 * r * Math.cos(step);
      const b = r * r;
      let prev = -amplitude * Math.sin(step);
      let x = 0;
      for (let i = 0; i < samples.length; i++) {
        samples[i] += x;
        const next = a * x - b * prev;
        prev = x;
        x = next;
      }
    }
    const attack = pad ? beat * 2 : rate * 0.012;
    const release = pad ? beat * 2 : rate * 0.42;
    for (let i = 0; i < samples.length; i++) {
      const t = Math.min(1, i / attack, (samples.length - i) / release);
      samples[i] *= t * t * (3 - 2 * t);
    }
    return samples;
  }

  async function render(context) {
    const buffer = context.createBuffer(2, bars.length * 4 * beat, rate);
    const left = buffer.getChannelData(0);
    const right = buffer.getChannelData(1);
    const voices = new Map();
    function add(time, pitch, strength, pad = false) {
      const key = pad ? -pitch : pitch;
      if (!voices.has(key)) voices.set(key, voice(pitch, pad));
      const samples = voices.get(key);
      const pan = pad ? (pitch % 2 ? 0.2 : -0.2) : (pitch - 58) * 0.009;
      const l = strength * (1 - pan), r = strength * (1 + pan);
      // Wrap sustained notes back to the start, including the final chord.
      let at = Math.round(time * beat + buffer.length) % buffer.length;
      for (let i = 0; i < samples.length; i++) {
        left[at] += samples[i] * l;
        right[at] += samples[i] * r;
        if (++at === buffer.length) at = 0;
      }
    }

    for (const [bar, [chord, melody]] of bars.entries()) {
      const start = bar * 4;
      chord.forEach((pitch, i) => {
        add(start + [0, 0.51, 1.02, 2.03][i], pitch, [0.42, 0.26, 0.25, 0.22][i]);
        if (i) add(start - 1, pitch, 0.073, true);
      });
      if (bar % 4 !== 3) add(start + 3.02, chord[2], 0.16);
      for (const [offset, pitch] of melody) {
        const touch = offset === 0 ? 0.69 : (offset % 1 ? 0.5 : 0.6);
        add(start + offset + 0.023, pitch, touch * (bar < 8 ? 0.92 : 1));
      }
      // Yield during first-time synthesis so the report remains interactive.
      if (bar < 4 || bar % 3 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return buffer;
  }

  let context, master, loopReady;
  let playing = false, revision = 0;

  async function startLoop() {
    const source = context.createBufferSource();
    source.buffer = await render(context);
    source.loop = true;
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    source.connect(master);

    // A small stereo room. The reverb continues naturally across the seam.
    const room = context.createConvolver();
    const impulse = context.createBuffer(2, Math.floor(context.sampleRate * 2), context.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let noise = 0;
      for (let i = 0; i < data.length; i++) {
        noise = 0.78 * noise + 0.22 * (Math.random() * 2 - 1);
        data[i] = noise * (1 - i / data.length) ** 4;
      }
    }
    room.buffer = impulse;
    const wet = context.createGain();
    wet.gain.value = 0.24;
    source.connect(room).connect(wet).connect(master);
    source.start();
  }

  async function play() {
    const ticket = ++revision;
    playing = true;
    try {
      if (!context || context.state === "closed") {
        context = new (window.AudioContext || window.webkitAudioContext)();
        master = null;
        loopReady = null;
      }
      await context.resume();
      if (ticket !== revision) return;
      if (!loopReady) loopReady = startLoop().catch(error => {
        loopReady = null;
        throw error;
      });
      await loopReady;
      if (ticket !== revision) return;
      master.gain.setTargetAtTime(0.115, context.currentTime, 0.12);
    } catch (error) {
      if (ticket !== revision) return;
      playing = false;
      throw error;
    }
  }

  async function pause() {
    const ticket = ++revision;
    playing = false;
    if (!context || context.state === "closed") return;
    if (master) {
      master.gain.setTargetAtTime(0, context.currentTime, 0.025);
      await new Promise(resolve => setTimeout(resolve, 190));
    }
    if (ticket === revision) await context.suspend();
  }

  window.weeklyScore = Object.freeze({ play, pause, get playing() { return playing; } });
})();
