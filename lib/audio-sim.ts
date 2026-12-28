// Guitar-tone preview using Web Audio.
// Plucked-string (Karplus-Strong) notes routed through a chain that models the
// pickup voicing (resonant peak + brightness + output level + overdrive), the
// tone pot (low-pass) and the volume pot (gain):
//
//   source -> hp -> voice(peaking) -> drive(waveshaper) -> tone(low-pass) -> master(gain) -> dest
//
// It can strum a chord or loop a style riff so the user hears what a switch
// position, coil-split or a tone/volume sweep actually does, and the real
// difference between a single-coil and a humbucker (level + brightness + breakup).

export interface Voicing {
  peak: number;   // resonant peak frequency (Hz)
  gainDb: number; // peak gain (dB)
  bright: number; // 0..1 brightness for the string model
  level: number;  // 0..1 relative output level
  drive: number;  // 0..~14 overdrive amount (humbucker breaks up more than a single)
}

// ---- style riffs (original patterns, MIDI-like note lists — not song transcriptions) ----
// note frequencies, standard tuning
const E2 = 82.41, Fs2 = 92.50, G2 = 98.00, A2 = 110.00, B2 = 123.47, D2 = 73.42;
const C3 = 130.81, D3 = 146.83, E3 = 164.81, Fs3 = 185.00, G3 = 196.00, A3 = 220.00, B3 = 246.94;
const E4 = 329.63, D4 = 293.66, A1 = 55.00;
const p5 = (root: number) => [root, root * 1.4983]; // power chord: root + fifth
const oct = (root: number) => [root, root * 2];

export interface RiffEvent { f: number | number[]; beat: number; dur: number; gain?: number; mute?: boolean }
export interface Riff { id: string; name: string; bpm: number; events: RiffEvent[] }

export const RIFFS: Riff[] = [
  {
    id: 'chord', name: 'Чистый аккорд (бой)', bpm: 76,
    events: [
      { f: [E2, B2, E3, G3, B3, E4], beat: 0, dur: 0.9, gain: 0.6 },
      { f: [E4, B3, G3, E3], beat: 1, dur: 0.5, gain: 0.4 },
      { f: [E2, B2, E3, G3, B3, E4], beat: 2, dur: 0.9, gain: 0.6 },
      { f: [E4, B3, G3], beat: 3, dur: 0.4, gain: 0.4 },
      { f: [E4, B3, G3], beat: 3.5, dur: 0.4, gain: 0.45 },
    ],
  },
  {
    id: 'metal', name: 'Метал-чаги (в духе Metallica)', bpm: 104,
    events: [
      { f: p5(E2), beat: 0, dur: 0.5, gain: 0.7, mute: true },
      { f: p5(E2), beat: 0.5, dur: 0.5, gain: 0.5, mute: true },
      { f: p5(E2), beat: 1, dur: 0.5, gain: 0.7, mute: true },
      { f: p5(E2), beat: 1.5, dur: 0.5, gain: 0.5, mute: true },
      { f: p5(G2), beat: 2, dur: 0.5, gain: 0.8 },
      { f: p5(Fs2), beat: 2.5, dur: 0.5, gain: 0.7 },
      { f: p5(E2), beat: 3, dur: 0.5, gain: 0.7, mute: true },
      { f: p5(E2), beat: 3.5, dur: 0.5, gain: 0.5, mute: true },
    ],
  },
  {
    id: 'numetal', name: 'Ню-метал грув (в духе Linkin Park)', bpm: 88,
    events: [
      { f: p5(E2), beat: 0, dur: 0.75, gain: 0.85 },
      { f: p5(E2), beat: 0.75, dur: 0.25, gain: 0.5, mute: true },
      { f: p5(E2), beat: 1.5, dur: 0.5, gain: 0.8, mute: true },
      { f: oct(E3), beat: 2, dur: 0.5, gain: 0.6 },
      { f: p5(A2), beat: 2.75, dur: 0.75, gain: 0.85 },
      { f: p5(E2), beat: 3.5, dur: 0.5, gain: 0.6, mute: true },
    ],
  },
  {
    id: 'djent', name: 'Дэт/дум чаг (в духе Doom)', bpm: 76,
    events: [
      { f: p5(D2), beat: 0, dur: 0.5, gain: 0.95, mute: true },
      { f: p5(D2), beat: 0.5, dur: 0.25, gain: 0.6, mute: true },
      { f: p5(D2), beat: 1, dur: 0.5, gain: 0.95, mute: true },
      { f: [A1, D2], beat: 1.75, dur: 0.75, gain: 1.0 },
      { f: p5(D2), beat: 2.5, dur: 0.5, gain: 0.8, mute: true },
      { f: p5(C3 / 2), beat: 3, dur: 0.5, gain: 0.9, mute: true },
      { f: p5(D2), beat: 3.5, dur: 0.5, gain: 0.7, mute: true },
    ],
  },
  {
    id: 'posthc', name: 'Пост-хардкор (октавы)', bpm: 96,
    events: [
      { f: p5(E2), beat: 0, dur: 1, gain: 0.8 },
      { f: oct(B2), beat: 1, dur: 0.75, gain: 0.7 },
      { f: oct(D3), beat: 1.75, dur: 0.75, gain: 0.7 },
      { f: oct(E3), beat: 2.5, dur: 0.75, gain: 0.75 },
      { f: p5(E2), beat: 3.25, dur: 0.75, gain: 0.8, mute: true },
    ],
  },
  {
    id: 'bluesrock', name: 'Блюз-рок (в духе AC/DC)', bpm: 100,
    events: [
      { f: [A2, E3, A3], beat: 0, dur: 0.75, gain: 0.8 },
      { f: [A2, E3, A3], beat: 1, dur: 0.5, gain: 0.5, mute: true },
      { f: [D3, A3, D4], beat: 1.75, dur: 0.75, gain: 0.8 },
      { f: [A2, E3, A3], beat: 2.5, dur: 0.5, gain: 0.6 },
      { f: [E2, B2, E3], beat: 3, dur: 1, gain: 0.85 },
    ],
  },
];

// ---- tone / effect models ----
// Each is a full sound: `drive` is the ABSOLUTE amount of overdrive/distortion
// (the amp now dominates so clean vs OD vs dist are obviously different, the
// pickup only nudges it a little); `palmMute` forces every note short & damped
// (chug); `reverb` is the wet send (0..1); cabHz = speaker low-pass, bodyHz/Db
// shape the low-mids.
export interface Amp { id: string; name: string; drive: number; palmMute: boolean; reverb: number; cabHz: number; bodyHz: number; bodyDb: number; outTrim: number }
export const AMPS: Amp[] = [
  { id: 'clean',       name: 'Чистый (реальный клин)',  drive: 0.3, palmMute: false, reverb: 0,    cabHz: 7200, bodyHz: 520, bodyDb: 2,   outTrim: 1.1 },
  { id: 'clean_pm',    name: 'Клин + палм-мьют',         drive: 0.3, palmMute: true,  reverb: 0,    cabHz: 6400, bodyHz: 560, bodyDb: 2.5, outTrim: 1.1 },
  { id: 'overdrive',   name: 'Овердрайв',                drive: 6,   palmMute: false, reverb: 0,    cabHz: 5000, bodyHz: 650, bodyDb: 3.5, outTrim: 0.92 },
  { id: 'distortion',  name: 'Дистошн',                  drive: 22,  palmMute: false, reverb: 0,    cabHz: 4000, bodyHz: 480, bodyDb: -2,  outTrim: 0.8 },
  { id: 'dist_pm',     name: 'Дистошн + палм-мьют',      drive: 22,  palmMute: true,  reverb: 0,    cabHz: 3700, bodyHz: 440, bodyDb: -2,  outTrim: 0.8 },
  { id: 'clean_rev',   name: 'Клин + ревер',             drive: 0.3, palmMute: false, reverb: 0.42, cabHz: 7200, bodyHz: 520, bodyDb: 2,   outTrim: 1.05 },
];

export class GuitarAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private voice: BiquadFilterNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private makeup: GainNode | null = null;
  private hp: BiquadFilterNode | null = null;
  private body: BiquadFilterNode | null = null;
  private cab: BiquadFilterNode | null = null;
  private pre: GainNode | null = null;
  private revSend: GainNode | null = null;
  private conv: ConvolverNode | null = null;

  private curBright = 0.3;
  private curDrive = 3;
  private curBaseDrive = 3;
  private ampDrive = 6;
  private forceMute = false;
  private ampTrim = 0.98;
  private playing = false;
  private loopTimer: number | null = null;
  private nextStart = 0;
  private active: { src: AudioBufferSourceNode; g: GainNode }[] = [];

  private ensure() {
    if (this.ctx) return;
    const AC: typeof AudioContext =
      (window as unknown as { AudioContext: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 12000;
    tone.Q.value = 0.7;
    const makeup = ctx.createGain();
    makeup.gain.value = 0.7;
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '4x';
    shaper.curve = this.makeCurve(3);
    const voice = ctx.createBiquadFilter();
    voice.type = 'peaking';
    voice.frequency.value = 2600;
    voice.Q.value = 1.4;
    voice.gain.value = 4;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 70;
    const body = ctx.createBiquadFilter();
    body.type = 'peaking'; body.frequency.value = 600; body.Q.value = 0.8; body.gain.value = 3;
    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass'; cab.frequency.value = 5000; cab.Q.value = 0.7; // speaker-cab sim: tames fizz
    const pre = ctx.createGain(); pre.gain.value = 1; // pushes the waveshaper harder for distortion
    // reverb send (parallel): master -> revSend -> convolver -> dest
    const revSend = ctx.createGain(); revSend.gain.value = 0;
    const conv = ctx.createConvolver(); conv.buffer = this.makeIR(ctx, 1.9, 2.6);
    const revReturn = ctx.createGain(); revReturn.gain.value = 0.9;
    // chain
    hp.connect(body);
    body.connect(voice);
    voice.connect(pre);
    pre.connect(shaper);
    shaper.connect(makeup);
    makeup.connect(cab);
    cab.connect(tone);
    tone.connect(master);
    master.connect(ctx.destination);
    master.connect(revSend);
    revSend.connect(conv);
    conv.connect(revReturn);
    revReturn.connect(ctx.destination);
    this.ctx = ctx; this.master = master; this.tone = tone; this.voice = voice;
    this.shaper = shaper; this.makeup = makeup; this.hp = hp;
    this.body = body; this.cab = cab; this.pre = pre; this.revSend = revSend; this.conv = conv;
  }

  private makeIR(ctx: AudioContext, dur: number, decay: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private makeCurve(amount: number): Float32Array {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = Math.max(0, amount);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
    }
    return curve;
  }

  async resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
  }

  setVoicing(v: Voicing) {
    this.ensure();
    if (!this.ctx || !this.voice || !this.shaper || !this.makeup) return;
    const t = this.ctx.currentTime;
    this.voice.frequency.setTargetAtTime(v.peak, t, 0.03);
    this.voice.gain.setTargetAtTime(v.gainDb, t, 0.03);
    this.curBright = v.bright;
    this.curBaseDrive = v.drive;
    this.applyDrive();
  }

  // effective drive: the amp sets the amount, the pickup only nudges it (hotter
  // pickups push a bit harder). pre-gain drives the waveshaper; makeup tames the output.
  private applyDrive() {
    if (!this.ctx || !this.shaper || !this.makeup || !this.pre) return;
    const eff = Math.max(0, this.ampDrive * (1 + this.curBaseDrive * 0.03));
    if (Math.abs(eff - this.curDrive) > 0.12) {
      const t = this.ctx.currentTime;
      this.curDrive = eff;
      this.shaper.curve = this.makeCurve(eff);
      this.pre.gain.setTargetAtTime(1 + eff * 0.45, t, 0.03);
      this.makeup.gain.setTargetAtTime(this.ampTrim * 0.6 / (1 + eff * 0.12), t, 0.03);
    }
  }

  setAmp(amp: Amp) {
    this.ensure();
    if (!this.ctx || !this.body || !this.cab) return;
    const t = this.ctx.currentTime;
    this.body.frequency.setTargetAtTime(amp.bodyHz, t, 0.04);
    this.body.gain.setTargetAtTime(amp.bodyDb, t, 0.04);
    this.cab.frequency.setTargetAtTime(amp.cabHz, t, 0.04);
    this.ampDrive = amp.drive;
    this.ampTrim = amp.outTrim;
    this.forceMute = amp.palmMute;
    if (this.revSend) this.revSend.gain.setTargetAtTime(amp.reverb, t, 0.05);
    // force a curve refresh even when the drive number is unchanged (e.g. switching
    // between distortion and dist+palm-mute) so trim/pre update
    this.curDrive = -1;
    this.applyDrive();
  }

  // tone 0..10 -> cutoff; volume 0..10 -> gain; muted => silence
  setControls(tone10: number, vol10: number, muted: boolean, level = 1) {
    this.ensure();
    if (!this.ctx || !this.tone || !this.master) return;
    const t = this.ctx.currentTime;
    const tn = Math.max(0, Math.min(10, tone10)) / 10;
    const cutoff = 300 * Math.pow(13000 / 300, tn); // 300Hz .. 13kHz log
    this.tone.frequency.setTargetAtTime(cutoff, t, 0.02);
    const vn = Math.max(0, Math.min(10, vol10)) / 10;
    const g = muted ? 0 : Math.pow(vn, 1.6) * 0.9 * level;
    this.master.gain.setTargetAtTime(g, t, 0.02);
  }

  private ksBuffer(freq: number, dur: number, bright: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const N = Math.max(2, Math.round(sr / freq));
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    const damp = 0.46 + bright * 0.04; // brighter pickup sustains highs longer
    let idx = 0; let prev = 0;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx];
      const out = damp * (cur + prev);
      ring[idx] = out;
      prev = out;
      const env = Math.exp(-decay * (i / len));
      d[i] = out * env;
      idx = (idx + 1) % N;
    }
    return buf;
  }

  private pluck(freq: number, when: number, dur: number, bright: number, gain: number, decay: number) {
    const ctx = this.ctx!;
    const buf = this.ksBuffer(freq, dur, bright, decay);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(this.hp!);
    src.start(when);
    src.stop(when + dur + 0.05);
    const rec = { src, g };
    this.active.push(rec);
    src.onended = () => { const i = this.active.indexOf(rec); if (i >= 0) this.active.splice(i, 1); };
  }

  // strum an E chord with the current voicing
  strum() {
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime + 0.02;
    const notes = [82.41, 123.47, 164.81, 207.65, 246.94, 329.63];
    notes.forEach((f, i) => this.pluck(f, now + i * 0.04, 2.6, this.curBright, 0.5 - i * 0.03, 3));
  }

  // play a style riff, optionally looping, at the given tempo
  playRiff(riff: Riff, bpm: number, loop: boolean) {
    this.ensure();
    if (!this.ctx) return;
    this.stopRiff();
    this.playing = true;
    const spb = 60 / bpm;
    const total = Math.max(...riff.events.map((e) => e.beat + e.dur)) + 0.25;
    const scheduleBatch = () => {
      if (!this.playing || !this.ctx) return;
      const start = Math.max(this.ctx.currentTime + 0.06, this.nextStart);
      for (const e of riff.events) {
        const when = start + e.beat * spb;
        const fs = Array.isArray(e.f) ? e.f : [e.f];
        const mute = this.forceMute || e.mute;
        const durSec = mute ? Math.min(0.22, e.dur * spb) : e.dur * spb * 1.4;
        const decay = mute ? 9 : 2.6;
        const bright = mute ? this.curBright * 0.6 : this.curBright;
        fs.forEach((f, i) => this.pluck(f, when + i * 0.012, durSec, bright, (e.gain ?? 0.5) * (1 - i * 0.08), decay));
      }
      this.nextStart = start + total * spb;
      if (loop && this.playing) {
        this.loopTimer = window.setTimeout(scheduleBatch, total * spb * 1000 - 130);
      } else {
        this.loopTimer = window.setTimeout(() => { this.playing = false; }, total * spb * 1000 + 300);
      }
    };
    this.nextStart = this.ctx.currentTime + 0.1;
    scheduleBatch();
  }

  stopRiff() {
    this.playing = false;
    if (this.loopTimer != null) { clearTimeout(this.loopTimer); this.loopTimer = null; }
    // fade out & stop anything still scheduled or ringing so a restart never layers
    if (this.ctx) {
      const t = this.ctx.currentTime;
      for (const a of this.active) {
        try { a.g.gain.cancelScheduledValues(t); a.g.gain.setTargetAtTime(0.0001, t, 0.015); a.src.stop(t + 0.06); } catch { /* already stopped */ }
      }
    }
    this.active = [];
  }

  get isPlaying() { return this.playing; }
}

let singleton: GuitarAudio | null = null;
export function getGuitarAudio(): GuitarAudio {
  if (!singleton) singleton = new GuitarAudio();
  return singleton;
}
