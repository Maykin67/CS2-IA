"use client";
// Áudio procedural (WebAudio): tiros por arma, recargas, passos, explosões, UI e música ambiente.
import { WEAPONS } from "./shared/weapons";

interface Vol { master: number; weapons: number; steps: number; ui: number; music: number; voices: number }
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

class AudioEngine {
  ctx: AudioContext | null = null;
  out!: GainNode; noise!: AudioBuffer; reverb!: ConvolverNode; rev!: GainNode;
  vol: Vol = { master: 0.7, weapons: 0.9, steps: 0.7, ui: 0.6, music: 0.4, voices: 0.8 };
  listener = { x: 0, z: 0, yaw: 0 };
  musicNodes: { g: GainNode; stop: () => void } | null = null;
  deaf = 0;

  init() {
    if (this.ctx || typeof window === "undefined") return;
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new C();
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = this.vol.master;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.out.connect(comp); comp.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = n;
    const len = c.sampleRate * 1.4, imp = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = imp.getChannelData(ch); for (let i = 0; i < len; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.reverb = c.createConvolver(); this.reverb.buffer = imp;
    this.rev = c.createGain(); this.rev.gain.value = 0.35;
    this.reverb.connect(this.rev); this.rev.connect(this.out);
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === "suspended") this.ctx.resume(); }
  setVol(v: Vol) { this.vol = v; if (this.out) this.out.gain.value = v.master; if (this.musicNodes) this.musicNodes.g.gain.value = v.music * 0.12; }
  setListener(x: number, z: number, yaw: number) { this.listener = { x, z, yaw }; }

  private route(gain: number, pos?: { x: number; z: number }, wet = 0.25, maxD = 70): AudioNode | null {
    const c = this.ctx; if (!c) return null;
    const g = c.createGain();
    let pan = 0, att = 1;
    if (pos) {
      const dx = pos.x - this.listener.x, dz = pos.z - this.listener.z, dist = Math.hypot(dx, dz);
      att = Math.max(0, 1 - dist / maxD) ** 1.6;
      const ang = Math.atan2(dx, -dz) - (-this.listener.yaw) ; // relativo
      const rel = Math.atan2(dx * Math.cos(this.listener.yaw) - dz * Math.sin(this.listener.yaw), -(dx * Math.sin(this.listener.yaw) + dz * Math.cos(this.listener.yaw)));
      pan = Math.max(-1, Math.min(1, Math.sin(rel))) * (dist > 1 ? 1 : dist);
      void ang;
    }
    g.gain.value = gain * att * (this.deaf > 0 ? 0.3 : 1);
    const p = c.createStereoPanner(); p.pan.value = pan;
    g.connect(p); p.connect(this.out);
    if (wet > 0) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.reverb); }
    return g;
  }
  private nz(dest: AudioNode, t0: number, dur: number, f0: number, f1: number, type: BiquadFilterType, q: number, gain: number, atk = 0.002) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }
  private osc(dest: AudioNode, t0: number, dur: number, f0: number, f1: number, type: OscillatorType, gain: number) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
  }

  shot(id: string, pos?: { x: number; z: number }, local = false) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const w = WEAPONS[id]; if (!w) return;
    const h = hash(id), v = 0.85 + ((h % 30) / 100); // variação por arma
    const gain = this.vol.weapons * (local ? 0.9 : 0.8);
    const sil = !!w.sil;
    let big = 1, tail = 0.35, crack = 4500, low = 120;
    switch (w.type) {
      case "rifle": big = 1; low = 95; crack = 4800; break;
      case "sniper": big = 2.1; low = 55; crack = 3000; tail = 1.1; break;
      case "smg": big = 0.7; low = 150; crack = 6000; tail = 0.25; break;
      case "pistol": big = 0.75; low = 130; crack = 5200; tail = 0.3; break;
      case "shotgun": big = 1.7; low = 70; crack = 2400; tail = 0.6; break;
      case "lmg": big = 1.2; low = 85; crack = 4200; break;
      default: big = 0.4;
    }
    if (id === "ak47") { low = 80; crack = 4000; big = 1.15; }
    if (id === "deagle") { low = 60; big = 1.6; tail = 0.7; crack = 3500; }
    if (id === "awp") { big = 2.4; }
    const g = this.route(gain * (sil ? 0.35 : 1), pos, sil ? 0.1 : 0.4, sil ? 30 : 110); if (!g) return;
    this.nz(g, t, 0.05 + 0.03 * big, crack * v, 800, "bandpass", 0.8, 0.9 * big, 0.001);
    this.nz(g, t, 0.14 * big + 0.05, 3200 * v, 200, "lowpass", 0.7, 0.7 * big, 0.002);
    this.osc(g, t, 0.12 * big + 0.05, low * v * 1.6, low * 0.45, "sine", 0.9 * big);
    if (!sil) this.nz(g, t + 0.01, tail, 1800, 120, "lowpass", 0.5, 0.25 * big, 0.01);
    else this.nz(g, t, 0.09, 2200, 900, "bandpass", 1.2, 0.45, 0.001);
    if (w.type === "shotgun") this.nz(g, t + 0.45, 0.12, 2400, 600, "bandpass", 2, 0.5);
    if (id === "awp" || id === "ssg08") { this.nz(g, t + 0.55, 0.07, 3500, 1200, "bandpass", 3, 0.5); this.osc(g, t + 0.62, 0.06, 900, 500, "square", 0.12); }
  }
  /** Sons mecânicos curtos (clicks metálicos) em sequência. */
  clicks(times: number[], gain = 0.5, pos?: { x: number; z: number }, f = 3000) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const g = this.route(gain * this.vol.weapons, pos, 0.1, 35); if (!g) return;
    times.forEach((dt, i) => { this.nz(g, t + dt, 0.05, f * (0.8 + (i % 3) * 0.25), f * 0.4, "bandpass", 4, 0.8, 0.001); this.osc(g, t + dt, 0.04, 800 + i * 120, 300, "square", 0.08); });
  }
  reload(type: string, dur: number, pos?: { x: number; z: number }) {
    const d = dur;
    if (type === "shotgun") { this.clicks([0.1, 0.3, 0.5, 0.7].filter((x) => x < d), 0.35, pos, 2200); return; }
    this.clicks([d * 0.18, d * 0.38, d * 0.62, d * 0.84], 0.5, pos, 2600);
  }
  deploy(pos?: { x: number; z: number }) { this.clicks([0.03, 0.2], 0.35, pos, 2400); }
  empty() { this.clicks([0], 0.4); }
  step(pos?: { x: number; z: number }, run = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const g = this.route(this.vol.steps * 0.5 * run, pos, 0.05, 28); if (!g) return;
    this.nz(g, t, 0.08, 500 + Math.random() * 300, 120, "lowpass", 0.8, 0.8, 0.004);
    this.osc(g, t, 0.06, 90, 50, "sine", 0.35);
  }
  land(pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.steps * 0.8, pos, 0.1, 30); if (g) { this.nz(g, t, 0.14, 700, 90, "lowpass", 0.7, 0.9); this.osc(g, t, 0.1, 80, 40, "sine", 0.5); } }
  hit(head: boolean, kill = false) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const g = this.route(this.vol.ui * 0.7, undefined, 0); if (!g) return;
    if (head) { this.osc(g, t, 0.12, 1700, 1300, "triangle", 0.6); this.osc(g, t + 0.02, 0.12, 2300, 1800, "triangle", 0.4); }
    else this.osc(g, t, 0.06, 1100, 800, "triangle", 0.45);
    if (kill) this.osc(g, t, 0.25, 600, 300, "sawtooth", 0.15);
  }
  hurt(pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.voices * 0.7, pos, 0.1, 40); if (g) { this.nz(g, t, 0.2, 900, 300, "bandpass", 1.5, 0.5); this.osc(g, t, 0.18, 320, 180, "sawtooth", 0.2); } }
  death(pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.voices * 0.9, pos, 0.2, 50); if (g) { this.osc(g, t, 0.5, 300, 90, "sawtooth", 0.3); this.nz(g, t, 0.4, 800, 150, "bandpass", 1, 0.4); } }
  impact(kind: string, pos: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 0.35, pos, 0.1, 40); if (g) this.nz(g, t, kind === "wood" ? 0.1 : 0.07, kind === "wood" ? 900 : 2800, 400, "bandpass", 2, 0.7); }
  knife(hit: boolean, pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 0.7, pos, 0.05, 30); if (g) { if (hit) { this.nz(g, t, 0.1, 1800, 300, "bandpass", 2, 0.9); this.osc(g, t, 0.08, 220, 90, "sine", 0.5); } else this.nz(g, t, 0.25, 600, 3000, "bandpass", 1.5, 0.35, 0.08); } }
  grenadeBounce(pos: { x: number; z: number }) { this.clicks([0], 0.4, pos, 1500); }
  explosion(pos: { x: number; z: number }, big = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 1.3, pos, 0.6, 140 * big); if (!g) return;
    this.osc(g, t, 0.9 * big, 90, 25, "sine", 1.4); this.nz(g, t, 1.4 * big, 2500, 80, "lowpass", 0.6, 1.2, 0.004); this.nz(g, t + 0.05, 0.6, 6000, 600, "highpass", 0.5, 0.3);
  }
  flashBang(pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 0.9, pos, 0.5, 80); if (g) { this.nz(g, t, 0.3, 7000, 3000, "highpass", 0.7, 0.9); this.osc(g, t, 0.15, 400, 100, "sine", 0.7); } }
  ring(dur: number) { if (!this.ctx) return; this.deaf = dur; const t = this.ctx.currentTime; const g = this.route(0.2 * this.vol.master, undefined, 0); if (g) { this.osc(g, t, dur, 5200, 4800, "sine", 0.6); } setTimeout(() => (this.deaf = 0), dur * 600); }
  smoke(pos: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 0.6, pos, 0.2, 60); if (g) this.nz(g, t, 1.2, 3000, 500, "bandpass", 0.5, 0.5, 0.05); }
  beep(freq = 1800, pos?: { x: number; z: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.weapons * 0.6, pos, 0.1, 50); if (g) this.osc(g, t, 0.08, freq, freq, "square", 0.25); }
  ui(kind: "click" | "hover" | "buy" | "error" | "round" | "win" | "lose" | "open" | "tick" | "reveal") {
    if (!this.ctx) return; const t = this.ctx.currentTime; const g = this.route(this.vol.ui, undefined, kind === "round" || kind === "win" ? 0.3 : 0); if (!g) return;
    switch (kind) {
      case "click": this.osc(g, t, 0.06, 900, 600, "square", 0.12); this.nz(g, t, 0.03, 4000, 1500, "highpass", 1, 0.2); break;
      case "hover": this.osc(g, t, 0.03, 1400, 1200, "sine", 0.07); break;
      case "buy": this.osc(g, t, 0.08, 1200, 1500, "triangle", 0.25); this.osc(g, t + 0.08, 0.12, 1800, 2200, "triangle", 0.25); this.nz(g, t + 0.1, 0.08, 6000, 3000, "highpass", 1, 0.15); break;
      case "error": this.osc(g, t, 0.15, 200, 150, "sawtooth", 0.25); break;
      case "tick": this.osc(g, t, 0.03, 2000, 1800, "square", 0.1); break;
      case "open": this.nz(g, t, 0.3, 500, 4000, "bandpass", 1, 0.3, 0.1); this.osc(g, t, 0.3, 200, 600, "sawtooth", 0.1); break;
      case "reveal": this.osc(g, t, 0.9, 300, 1200, "sawtooth", 0.2); this.osc(g, t + 0.3, 0.8, 600, 1800, "triangle", 0.25); this.nz(g, t, 1, 800, 7000, "highpass", 0.7, 0.3, 0.3); break;
      case "round": [0, 0.12, 0.24].forEach((d, i) => this.osc(g, t + d, 0.12, 440 * (1 + i * 0.25), 440 * (1 + i * 0.25), "square", 0.15)); break;
      case "win": [0, 0.15, 0.3, 0.5].forEach((d, i) => this.osc(g, t + d, 0.3, 330 * [1, 1.25, 1.5, 2][i], 330 * [1, 1.25, 1.5, 2][i], "triangle", 0.25)); break;
      case "lose": [0, 0.2, 0.4].forEach((d, i) => this.osc(g, t + d, 0.35, 300 * [1, 0.84, 0.7][i], 280 * [1, 0.84, 0.7][i], "sawtooth", 0.18)); break;
    }
  }
  startMusic() {
    if (!this.ctx || this.musicNodes) return;
    const c = this.ctx; const g = c.createGain(); g.gain.value = this.vol.music * 0.12; g.connect(this.out);
    const oscs: OscillatorNode[] = [];
    const lfo = c.createOscillator(); lfo.frequency.value = 0.12; const lg = c.createGain(); lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain); lfo.start();
    [55, 82.4, 110, 164.8, 130.8].forEach((f, i) => {
      const o = c.createOscillator(); o.type = i < 2 ? "sawtooth" : "triangle"; o.frequency.value = f; o.detune.value = (i - 2) * 4;
      const fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 500 + i * 120; o.connect(fl); fl.connect(g); o.start(); oscs.push(o);
    });
    this.musicNodes = { g, stop: () => { oscs.forEach((o) => o.stop()); lfo.stop(); g.disconnect(); } };
  }
  stopMusic() { this.musicNodes?.stop(); this.musicNodes = null; }
}
export const audio = new AudioEngine();
