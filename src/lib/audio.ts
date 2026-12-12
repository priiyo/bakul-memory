"use client";
/**
 * Soft, fully generated soundscape (no files required):
 *  - wind through leaves (filtered noise with slow gusts)
 *  - distant birds
 *  - a gentle ambient score (warm pad + sparse music-box notes)
 *  - delicate chimes for falling / picked flowers
 * If /audio/ambient.mp3 exists it is used as the music instead of the generated score.
 * Nothing plays until the visitor clicks "Enter".
 */
import { MUSIC_SRC } from "./constants";

class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  musicBus!: GainNode;
  fxBus!: GainNode;
  windGain!: GainNode;
  windFilter!: BiquadFilterNode;
  rustleGain!: GainNode;
  reverb!: ConvolverNode;
  started = false;
  muted = false;
  private timers: number[] = [];
  private musicEl: HTMLAudioElement | null = null;
  private padStep = 0;

  async start() {
    if (this.started) {
      this.ctx?.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.started = true;
    await ctx.resume().catch(() => {});

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(comp).connect(ctx.destination);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, ctx.currentTime, 1.5);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.2);
    const revGain = ctx.createGain();
    revGain.gain.value = 0.55;
    this.reverb.connect(revGain).connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.32;
    this.musicBus.connect(this.master);
    this.musicBus.connect(this.reverb);

    this.fxBus = ctx.createGain();
    this.fxBus.gain.value = 0.5;
    this.fxBus.connect(this.master);
    this.fxBus.connect(this.reverb);

    this.startWind();
    this.scheduleBirds();
    const hasFile = await this.tryMusicFile();
    if (!hasFile) this.startScore();
  }

  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  private noiseBuffer(seconds = 4) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099;
      b1 = 0.963 * b1 + w * 0.2965;
      b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    return buf;
  }

  private startWind() {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(6);
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.22;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);

    const src2 = ctx.createBufferSource();
    src2.buffer = this.noiseBuffer(5);
    src2.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3200;
    this.rustleGain = ctx.createGain();
    this.rustleGain.gain.value = 0.035;
    src2.connect(hp).connect(this.rustleGain).connect(this.master);
    src.start();
    src2.start();

    const drift = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.windGain.gain.setTargetAtTime(0.12 + Math.random() * 0.2, now, 1.6);
      this.windFilter.frequency.setTargetAtTime(300 + Math.random() * 380, now, 2);
      this.rustleGain.gain.setTargetAtTime(0.02 + Math.random() * 0.045, now, 1.2);
      this.timers.push(window.setTimeout(drift, 2200 + Math.random() * 2200));
    };
    drift();
  }

  gust() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.windGain.gain.cancelScheduledValues(now);
    this.windGain.gain.setTargetAtTime(0.45, now, 0.25);
    this.windGain.gain.setTargetAtTime(0.18, now + 1.2, 1.2);
    this.rustleGain.gain.setTargetAtTime(0.11, now, 0.2);
    this.rustleGain.gain.setTargetAtTime(0.03, now + 1, 1);
  }

  private scheduleBirds() {
    const chirp = () => {
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(this.fxBus);
      const notes = 2 + Math.floor(Math.random() * 4);
      const base = 2600 + Math.random() * 1600;
      for (let i = 0; i < notes; i++) {
        const t0 = now + i * (0.09 + Math.random() * 0.06);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.25), t0);
        o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), t0 + 0.06);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(0.025, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
        o.connect(g).connect(pan);
        o.start(t0);
        o.stop(t0 + 0.12);
      }
      this.timers.push(window.setTimeout(chirp, 4500 + Math.random() * 9000));
    };
    this.timers.push(window.setTimeout(chirp, 3000));
  }

  private async tryMusicFile() {
    if (!MUSIC_SRC) return false;
    try {
      const res = await fetch(MUSIC_SRC, { method: "HEAD" });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || type.includes("text/html")) return false;
      const el = new Audio(MUSIC_SRC);
      el.loop = true;
      el.volume = 1;
      el.crossOrigin = "anonymous";
      const node = this.ctx!.createMediaElementSource(el);
      node.connect(this.musicBus);
      this.musicBus.gain.value = 0.6;
      await el.play();
      this.musicEl = el;
      return true;
    } catch {
      return false;
    }
  }

  private tone(freq: number, start: number, dur: number, peak: number, type: OscillatorType, dest: AudioNode, attack = 1.4) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1400;
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = (Math.random() - 0.5) * 8;
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(peak, start + attack);
    g.gain.setTargetAtTime(0, start + dur - 1.2, 0.9);
    o.connect(f).connect(g).connect(dest);
    o.start(start);
    o.stop(start + dur + 3);
  }

  private startScore() {
    // D major pentatonic world — calm, nostalgic, unresolved
    const chords = [
      [146.83, 220.0, 277.18, 329.63], // D  A  C# E   (Dmaj9-ish)
      [123.47, 185.0, 246.94, 293.66], // B  F# B  D   (Bm)
      [98.0, 196.0, 246.94, 293.66], //   G  G  B  D   (G)
      [110.0, 164.81, 220.0, 293.66], //  A  E  A  D   (Asus4)
    ];
    const bells = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
    const playChord = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + 0.05;
      const ch = chords[this.padStep % chords.length];
      ch.forEach((f, i) => {
        this.tone(f, now + i * 0.18, 9.5, 0.05 - i * 0.006, i === 0 ? "sine" : "triangle", this.musicBus, 2.2);
      });
      this.padStep++;
      this.timers.push(window.setTimeout(playChord, 8000));
    };
    const playBell = () => {
      if (!this.ctx) return;
      const f = bells[Math.floor(Math.random() * bells.length)];
      this.bell(f, 0.045, this.musicBus);
      this.timers.push(window.setTimeout(playBell, 1400 + Math.random() * 2600));
    };
    playChord();
    this.timers.push(window.setTimeout(playBell, 2500));
  }

  private bell(freq: number, peak: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    [1, 2.01, 3.98].forEach((m, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq * m;
      const p = peak / (1 + i * 2.2);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(p, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 / (1 + i));
      o.connect(g).connect(dest);
      o.start(now);
      o.stop(now + 2.6);
    });
  }

  chime() {
    if (!this.ctx) return;
    const notes = [1174.66, 1318.51, 1479.98, 1760];
    this.bell(notes[Math.floor(Math.random() * notes.length)], 0.06, this.fxBus);
  }

  pick() {
    if (!this.ctx) return;
    this.bell(880, 0.05, this.fxBus);
    window.setTimeout(() => this.bell(1318.51, 0.035, this.fxBus), 140);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.3);
    if (this.musicEl) {
      if (m) this.musicEl.pause();
      else this.musicEl.play().catch(() => {});
    }
  }

  /** Called every frame-ish from the experience to soften audio for the ending. */
  setEnding(amount: number) {
    if (!this.ctx || !this.windGain) return;
    this.musicBus.gain.setTargetAtTime(0.32 + amount * 0.12, this.ctx.currentTime, 1);
  }
}

export const audio = new AudioEngine();
