/*
 * An original background score, generated in the browser with the Web Audio API (no audio file, nothing to license):
 * a slow pad in A minor (Am – F – C – G) over a low drone, sparse piano-like notes with an echo and a reverb tail,
 * a deep "clunk" for when the lights switch on, and a rising swell before a reveal.
 * Browsers only allow sound after the visitor clicks or presses a key, so start() must follow one of those.
 */

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// [bass, pad notes, arpeggio notes]
const CHORDS: [number, number[], number[]][] = [
  [33, [57, 60, 64], [69, 72, 76]], // Am
  [29, [53, 57, 60], [65, 69, 72]], // F
  [36, [52, 55, 60], [67, 72, 76]], // C
  [31, [50, 55, 59], [67, 71, 74]], // G
];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
const PLAY = [true, false, true, true, false, true, true, false];
const STEP = 0.6; // seconds per note; eight notes per chord
const MUTE_KEY = "book-sound-muted";
const LEVEL = 0.5;

type Listener = (s: { playing: boolean; muted: boolean }) => void;

class BookScore {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: GainNode;
  private echo!: GainNode;
  private timer: number | null = null;
  private stopTimer: number | null = null;
  private step = 0;
  private nodes = new Set<AudioScheduledSourceNode>();
  private listeners = new Set<Listener>();
  playing = false;
  muted = (() => {
    try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
  })();

  private ensure() {
    if (this.ctx) return this.ctx;
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    const ctx = new C();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // reverb: a decaying noise impulse
    const len = Math.floor(ctx.sampleRate * 3.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    verb.connect(wet).connect(this.master);

    this.bus = ctx.createGain();
    this.bus.connect(this.master);
    this.bus.connect(verb);

    // echo for the piano notes
    const delay = ctx.createDelay(2);
    delay.delayTime.value = STEP * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    this.echo = ctx.createGain();
    this.echo.gain.value = 0.28;
    this.echo.connect(delay).connect(fb).connect(delay);
    delay.connect(this.bus);
    return ctx;
  }

  private emit() {
    this.listeners.forEach((l) => l({ playing: this.playing, muted: this.muted }));
  }

  subscribe(l: Listener) {
    this.listeners.add(l);
    l({ playing: this.playing, muted: this.muted });
    return () => { this.listeners.delete(l); };
  }

  private track<T extends AudioScheduledSourceNode>(n: T, stopAt: number) {
    this.nodes.add(n);
    n.onended = () => this.nodes.delete(n);
    n.start();
    n.stop(stopAt);
    return n;
  }

  private pad(t: number, chord: [number, number[], number[]]) {
    const ctx = this.ctx!;
    const dur = STEP * 8;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.09, t + 1.6);
    env.gain.setValueAtTime(0.09, t + dur - 0.4);
    env.gain.linearRampToValueAtTime(0, t + dur + 1.8);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 850;
    lp.Q.value = 0.6;
    lp.connect(env).connect(this.bus);
    for (const m of chord[1]) {
      for (const cents of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz(m);
        o.detune.value = cents;
        o.connect(lp);
        this.track(o, t + dur + 2);
      }
    }
    // low drone
    const b = ctx.createOscillator();
    b.type = "sine";
    b.frequency.value = hz(chord[0]);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.22, t + 1.2);
    bg.gain.linearRampToValueAtTime(0, t + dur + 1.2);
    b.connect(bg).connect(this.bus);
    this.track(b, t + dur + 1.4);
  }

  private pluck(t: number, midi: number, vol = 0.16) {
    const ctx = this.ctx!;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2800;
    env.connect(lp);
    lp.connect(this.bus);
    lp.connect(this.echo);
    const o1 = ctx.createOscillator();
    o1.type = "triangle";
    o1.frequency.value = hz(midi);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = hz(midi + 12);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o1.connect(env);
    o2.connect(g2).connect(env);
    this.track(o1, t + 1.9);
    this.track(o2, t + 1.9);
  }

  private tick = () => {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    const n = this.step % 8;
    const chord = CHORDS[Math.floor(this.step / 8) % CHORDS.length];
    if (n === 0) this.pad(t, chord);
    // the piano comes in after the first chord, so the music opens on the pad alone
    if (this.step >= 8 && PLAY[n]) this.pluck(t, chord[2][ARP[n]], n === 0 ? 0.18 : 0.12);
    this.step++;
  };

  /** Fade the score in. Safe to call again while it is playing. */
  start() {
    const ctx = this.ensure();
    if (!ctx) return;
    void ctx.resume();
    if (this.stopTimer !== null) { clearTimeout(this.stopTimer); this.stopTimer = null; }
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : LEVEL, now + 2.5);
    if (!this.playing) {
      this.playing = true;
      this.step = 0;
      this.tick();
      this.timer = window.setInterval(this.tick, STEP * 1000);
    }
    this.emit();
  }

  /** Fade out, then stop everything. */
  stop(fade = 1.8) {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + fade);
    this.playing = false;
    this.emit();
    this.stopTimer = window.setTimeout(() => {
      if (this.timer !== null) clearInterval(this.timer);
      this.timer = null;
      this.nodes.forEach((n) => { try { n.stop(); } catch { /* already stopped */ } });
      this.nodes.clear();
      void ctx.suspend();
    }, fade * 1000 + 100);
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch { /* private mode */ }
    const ctx = this.ctx;
    if (ctx && this.playing) {
      const now = ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.master.gain.value, now);
      this.master.gain.linearRampToValueAtTime(m ? 0 : LEVEL, now + 0.6);
    }
    this.emit();
  }

  /** A deep thump with a burst of air: the sound of big lights switching on. */
  hit(strength = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const t = ctx.currentTime + 0.02;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7 * strength, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(this.bus);
    this.track(o, t + 1);

    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1400;
    const ng = ctx.createGain();
    ng.gain.value = 0.35 * strength;
    src.connect(lp).connect(ng).connect(this.bus);
    this.track(src, t + 0.6);
  }

  /** Filtered noise that sweeps upward and swells, ending on the next hit. */
  rise(seconds = 2.6) {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    const t = ctx.currentTime + 0.02;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(250, t);
    bp.frequency.exponentialRampToValueAtTime(5000, t + seconds);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + seconds * 0.95);
    g.gain.linearRampToValueAtTime(0, t + seconds);
    src.connect(bp).connect(g).connect(this.bus);
    this.track(src, t + seconds);
  }
}

let score: BookScore | null = null;
/** One shared score, so the intro and the trailer hand the music to each other instead of playing twice. */
export const getScore = () => (score ??= new BookScore());
