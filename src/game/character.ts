"use client";
// Personagem: pose procedural, reações a tiros, ragdoll físico (Verlet com restrições) e malha low-poly.
import * as THREE from "three";
import { CELL, GameMap, cellHeight, inMap, worldToCell } from "./shared/maps";
import { cachedWeapon } from "./weaponModels";
import { WEAPONS } from "./shared/weapons";

export const P = { HEAD: 0, NECK: 1, CHEST: 2, PELVIS: 3, LSH: 4, RSH: 5, LEL: 6, REL: 7, LHAND: 8, RHAND: 9, LHIP: 10, RHIP: 11, LKNEE: 12, RKNEE: 13, LFOOT: 14, RFOOT: 15 };
export const NP = 16;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

export interface Flinch { head: THREE.Vector3; chest: THREE.Vector3; lleg: THREE.Vector3; rleg: THREE.Vector3; larm: THREE.Vector3; rarm: THREE.Vector3 }
export const newFlinch = (): Flinch => ({ head: V(), chest: V(), lleg: V(), rleg: V(), larm: V(), rarm: V() });
export function flinchHit(f: Flinch, group: string, dir: THREE.Vector3, amt: number, side = 0) {
  const d = dir.clone().multiplyScalar(amt);
  if (group === "head") { f.head.add(d.multiplyScalar(1.6)); f.chest.addScaledVector(dir, amt * 0.4); }
  else if (group === "leg") (side < 0 ? f.lleg : f.rleg).add(d.multiplyScalar(1.5)), f.chest.addScaledVector(dir, amt * 0.2);
  else if (group === "arm") (side < 0 ? f.larm : f.rarm).add(d.multiplyScalar(1.6)), f.chest.addScaledVector(dir, amt * 0.3);
  else { f.chest.add(d.multiplyScalar(1.2)); f.head.addScaledVector(dir, amt * 0.6); }
}
export function decayFlinch(f: Flinch, dt: number) {
  const k = Math.exp(-dt * 7);
  for (const v of Object.values(f)) { v.multiplyScalar(k); if (v.lengthSq() > 0.09) v.setLength(0.3); }
}

export interface PoseIn {
  x: number; y: number; z: number; yaw: number; pitch: number; crouch: number; vx: number; vz: number; speed: number; phase: number; t: number;
  wtype: string; air?: boolean; kick?: number; headYaw?: number; headPitch?: number; lowReady?: number; inspect?: number; flinch?: Flinch; slash?: number;
}

function ik2(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, outMid: THREE.Vector3, outEnd: THREE.Vector3) {
  const d = t.clone().sub(a); let dist = d.length();
  const reach = (l1 + l2) * 0.999; if (dist > reach) { dist = reach; }
  if (dist < 0.05) dist = 0.05;
  d.normalize();
  const aa = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - aa * aa));
  const perp = pole.clone().addScaledVector(d, -pole.dot(d));
  if (perp.lengthSq() < 1e-6) perp.set(0, 0, 1);
  perp.normalize();
  outMid.copy(a).addScaledVector(d, aa).addScaledVector(perp, h);
  outEnd.copy(a).addScaledVector(d, dist);
}

export function poseSkeleton(i: PoseIn, out: THREE.Vector3[]) {
  const fwd = V(-Math.sin(i.yaw), 0, -Math.cos(i.yaw)), right = V(Math.cos(i.yaw), 0, -Math.sin(i.yaw));
  const org = V(i.x, i.y, i.z);
  const sp = i.speed, c = i.crouch;
  const vf = i.vx * fwd.x + i.vz * fwd.z, vr = i.vx * right.x + i.vz * right.z;
  const un = sp > 0.15 ? 1 / sp : 0;
  const S = Math.min(sp * 0.075, 0.42) * (1 - c * 0.4);
  const breath = Math.sin(i.t * 1.8) * 0.004 + Math.sin(i.t * 0.9) * 0.003;
  const lean = Math.min(sp / 6, 1) * 0.1 + c * 0.14;
  const pelvisY = 0.98 - c * 0.4 + (i.air ? 0.04 : 0) + Math.abs(Math.sin(i.phase)) * 0.012 * Math.min(1, sp / 3);
  const at = (f: number, r: number, y: number) => org.clone().addScaledVector(fwd, f).addScaledVector(right, r).add(V(0, y, 0));
  const pelvis = at(-c * 0.1, 0, pelvisY); out[P.PELVIS].copy(pelvis);
  const torsoUp = V(0, Math.cos(lean), 0).addScaledVector(fwd, Math.sin(lean)).normalize();
  const fl = i.flinch;
  out[P.CHEST].copy(pelvis).addScaledVector(torsoUp, 0.34 + breath);
  if (fl) out[P.CHEST].add(fl.chest);
  out[P.NECK].copy(out[P.CHEST]).addScaledVector(torsoUp, 0.19 + breath);
  const aimUp = V(0, 1, 0);
  const hy = i.headYaw ?? 0, hp = i.headPitch ?? i.pitch;
  const hf = V(-Math.sin(i.yaw + hy), 0, -Math.cos(i.yaw + hy));
  out[P.HEAD].copy(out[P.NECK]).addScaledVector(aimUp, 0.13 * Math.cos(hp * 0.6)).addScaledVector(hf, 0.05 + Math.sin(hp * 0.6) * 0.0 + Math.max(0, -hp) * 0.0);
  out[P.HEAD].y += Math.sin(hp * 0.6) * 0.03;
  if (fl) out[P.HEAD].add(fl.head);
  // ombros
  const shBase = out[P.CHEST].clone().addScaledVector(torsoUp, 0.1);
  out[P.LSH].copy(shBase).addScaledVector(right, -0.2); out[P.RSH].copy(shBase).addScaledVector(right, 0.2);
  if (fl) { out[P.LSH].addScaledVector(fl.chest, 0.6).add(fl.larm.clone().multiplyScalar(0.3)); out[P.RSH].addScaledVector(fl.chest, 0.6).add(fl.rarm.clone().multiplyScalar(0.3)); }
  // pernas
  const ph = i.phase;
  const hipL = pelvis.clone().addScaledVector(right, -0.1).addScaledVector(fwd, c * 0.04), hipR = pelvis.clone().addScaledVector(right, 0.1).addScaledVector(fwd, c * 0.04);
  out[P.LHIP].copy(hipL); out[P.RHIP].copy(hipR);
  const footTarget = (side: number, p: number) => {
    const s = Math.sin(p) * S, lift = Math.max(0, Math.cos(p)) * 0.13 * Math.min(1, sp / 3) + (i.air ? 0.18 : 0);
    const stand = i.air ? 0.12 : 0.13 + c * 0.05;
    const f = (vf * un) * s + (c > 0.5 ? 0.03 * side : 0) + (i.air ? 0.1 * side : 0), r = side * stand + (vr * un) * s;
    return at(f + c * 0.0, r, 0.07 + lift);
  };
  const lf = footTarget(-1, ph), rf = footTarget(1, ph + Math.PI);
  if (fl) { lf.add(fl.lleg.clone().multiplyScalar(0.8)); rf.add(fl.rleg.clone().multiplyScalar(0.8)); }
  const pole = fwd.clone();
  ik2(hipL, lf, 0.44, 0.46, pole, out[P.LKNEE], out[P.LFOOT]); ik2(hipR, rf, 0.44, 0.46, pole, out[P.RKNEE], out[P.RFOOT]);
  // braços
  const shMid = shBase.clone();
  const wt = i.wtype; const low = i.lowReady ?? 0; const kick = i.kick ?? 0;
  const pitch = i.pitch * (1 - low) + -0.75 * low;
  const gdir = V(0, 0, 0).addScaledVector(fwd, Math.cos(pitch)).addScaledVector(aimUp, Math.sin(pitch)).normalize();
  const gUp = aimUp.clone().addScaledVector(gdir, -aimUp.dot(gdir)).normalize();
  let rH: THREE.Vector3, lH: THREE.Vector3;
  const bob = Math.sin(ph * 2) * 0.012 * Math.min(1, sp / 3);
  if (wt === "knife" || wt === "grenade" || wt === "c4" || wt === "equip") {
    const sl = i.slash ?? 0;
    rH = shMid.clone().addScaledVector(fwd, 0.28 + sl * 0.3).addScaledVector(right, 0.2 - sl * 0.25).addScaledVector(aimUp, -0.42 + sl * 0.3 + bob);
    lH = shMid.clone().addScaledVector(fwd, 0.04 + Math.sin(ph) * 0.1 * Math.min(1, sp / 4)).addScaledVector(right, -0.26).addScaledVector(aimUp, -0.6);
    if (wt === "c4") lH = shMid.clone().addScaledVector(fwd, 0.3).addScaledVector(right, -0.1).addScaledVector(aimUp, -0.35);
  } else if (wt === "none") {
    rH = shMid.clone().addScaledVector(right, 0.27).addScaledVector(fwd, -Math.sin(ph) * 0.12 * Math.min(1, sp / 3)).addScaledVector(aimUp, -0.56);
    lH = shMid.clone().addScaledVector(right, -0.27).addScaledVector(fwd, Math.sin(ph) * 0.12 * Math.min(1, sp / 3)).addScaledVector(aimUp, -0.56);
  } else if (wt === "pistol") {
    const base = shMid.clone().addScaledVector(gdir, 0.38 - kick * 0.05).addScaledVector(right, 0.08).addScaledVector(gUp, -0.1 + bob + kick * 0.02);
    rH = base; lH = base.clone().addScaledVector(right, -0.07).addScaledVector(gdir, -0.03).addScaledVector(gUp, -0.03);
  } else {
    const long = wt === "sniper" || wt === "lmg" ? 0.02 : 0;
    const base = shMid.clone().addScaledVector(gdir, 0.24 - kick * 0.05).addScaledVector(right, 0.13 - low * 0.03).addScaledVector(gUp, -0.15 + bob + kick * 0.02 - low * 0.08);
    rH = base; lH = base.clone().addScaledVector(gdir, 0.3 + long).addScaledVector(right, -0.1).addScaledVector(gUp, -0.04);
    if (i.inspect) { const k = i.inspect; lH.addScaledVector(gUp, 0.1 * k).addScaledVector(gdir, -0.12 * k); rH.addScaledVector(gUp, 0.05 * k).addScaledVector(gdir, 0.05 * k); }
  }
  if (fl) { rH.add(fl.rarm); lH.add(fl.larm); }
  const downOut = (side: number) => V(0, -1, 0).addScaledVector(right, side * 0.7).addScaledVector(fwd, -0.3).normalize();
  ik2(out[P.LSH], lH, 0.28, 0.27, downOut(-1), out[P.LEL], out[P.LHAND]);
  ik2(out[P.RSH], rH, 0.28, 0.27, downOut(1), out[P.REL], out[P.RHAND]);
}

// ---------------- Ragdoll (Verlet) ----------------
const MASS = [5, 2, 24, 16, 4, 4, 2, 2, 1.2, 1.2, 7, 7, 3.5, 3.5, 2, 2];
const RAD = [0.12, 0.06, 0.15, 0.15, 0.07, 0.07, 0.06, 0.06, 0.06, 0.06, 0.1, 0.1, 0.08, 0.08, 0.07, 0.07];
type Con = { a: number; b: number; len: number; min?: number; max?: number; k: number };
const REST = (() => {
  const t = new Array<THREE.Vector3>(NP);
  const s = (i: number, x: number, y: number) => (t[i] = V(x, y, 0));
  s(P.HEAD, 0, 1.64); s(P.NECK, 0, 1.5); s(P.CHEST, 0, 1.32); s(P.PELVIS, 0, 0.98); s(P.LSH, -0.2, 1.42); s(P.RSH, 0.2, 1.42);
  s(P.LEL, -0.22, 1.15); s(P.REL, 0.22, 1.15); s(P.LHAND, -0.23, 0.9); s(P.RHAND, 0.23, 0.9);
  s(P.LHIP, -0.1, 0.92); s(P.RHIP, 0.1, 0.92); s(P.LKNEE, -0.1, 0.5); s(P.RKNEE, 0.1, 0.5); s(P.LFOOT, -0.1, 0.07); s(P.RFOOT, 0.1, 0.07);
  return t;
})();
const CON: Con[] = [];
const link = (a: number, b: number, k = 1, min?: number, max?: number) => CON.push({ a, b, len: REST[a].distanceTo(REST[b]), k, min, max });
link(P.HEAD, P.NECK); link(P.NECK, P.CHEST); link(P.CHEST, P.PELVIS);
link(P.LSH, P.NECK); link(P.RSH, P.NECK); link(P.LSH, P.CHEST); link(P.RSH, P.CHEST); link(P.LSH, P.RSH);
link(P.LSH, P.PELVIS); link(P.RSH, P.PELVIS); link(P.LHIP, P.PELVIS); link(P.RHIP, P.PELVIS); link(P.LHIP, P.RHIP);
link(P.LHIP, P.CHEST); link(P.RHIP, P.CHEST); link(P.LSH, P.LHIP, 0.6); link(P.RSH, P.RHIP, 0.6);
link(P.LSH, P.LEL); link(P.LEL, P.LHAND); link(P.RSH, P.REL); link(P.REL, P.RHAND);
link(P.LHIP, P.LKNEE); link(P.LKNEE, P.LFOOT); link(P.RHIP, P.RKNEE); link(P.RKNEE, P.RFOOT);
link(P.HEAD, P.CHEST, 0.5, 0.31, 0.37); link(P.HEAD, P.LSH, 0.3, 0.26, 0.4); link(P.HEAD, P.RSH, 0.3, 0.26, 0.4);
// limites articulares: joelhos e cotovelos não dobram totalmente; pernas/braços não cruzam
link(P.LHIP, P.LFOOT, 1, 0.3, 0.9); link(P.RHIP, P.RFOOT, 1, 0.3, 0.9); link(P.LSH, P.LHAND, 1, 0.2, 0.55); link(P.RSH, P.RHAND, 1, 0.2, 0.55);
link(P.LKNEE, P.RKNEE, 1, 0.16, 2); link(P.LFOOT, P.RFOOT, 1, 0.14, 2); link(P.LHAND, P.CHEST, 1, 0.14, 2); link(P.RHAND, P.CHEST, 1, 0.14, 2);
link(P.LHAND, P.PELVIS, 1, 0.14, 2); link(P.RHAND, P.PELVIS, 1, 0.14, 2); link(P.LKNEE, P.PELVIS, 1, 0.2, 2); link(P.RKNEE, P.PELVIS, 1, 0.2, 2);
link(P.HEAD, P.PELVIS, 0.4, 0.6, 0.78);

export class Ragdoll {
  p: THREE.Vector3[] = []; o: THREE.Vector3[] = [];
  age = 0; asleep = false; still = 0; contact = 0; map: GameMap;
  constructor(map: GameMap, pts: THREE.Vector3[], prev: THREE.Vector3[] | null, vel: THREE.Vector3, dt = 1 / 60) {
    this.map = map;
    for (let i = 0; i < NP; i++) {
      this.p.push(pts[i].clone());
      const o = prev ? prev[i].clone() : pts[i].clone().addScaledVector(vel, -dt);
      this.o.push(o);
    }
  }
  /** Aplica impulso Δv total distribuído por proximidade ao ponto atingido (conservação de momento por massa). */
  hit(point: THREE.Vector3, dir: THREE.Vector3, dv: number, group: string) {
    const d = dir.clone().normalize();
    const w = new Array<number>(NP).fill(0); let sum = 0;
    for (let i = 0; i < NP; i++) { const dist = this.p[i].distanceTo(point); w[i] = Math.exp(-(dist * dist) / 0.12); sum += w[i]; }
    if (sum < 1e-6) { w[P.CHEST] = 1; sum = 1; }
    const tot = MASS.reduce((a, b) => a + b, 0);
    const J = dv * tot * (group === "head" ? 0.55 : group === "leg" ? 0.5 : group === "arm" ? 0.45 : 0.9);
    const dt = 1 / 60;
    for (let i = 0; i < NP; i++) {
      const jv = (J * (w[i] / sum)) / MASS[i];
      this.o[i].addScaledVector(d, -jv * dt);
    }
    if (group === "head") { // cabeça é lançada para trás: rotação em torno do pescoço
      const back = d.clone(); back.y += 0.35;
      this.o[P.HEAD].addScaledVector(back, -dv * 0.6 * dt);
      this.o[P.PELVIS].addScaledVector(d, dv * 0.04 * dt);
    } else if (group === "leg") {
      const side = point.distanceTo(this.p[P.LKNEE]) < point.distanceTo(this.p[P.RKNEE]) ? P.LFOOT : P.RFOOT;
      this.o[side].addScaledVector(d, -dv * 0.9 * dt); this.o[side].y += dv * 0.15 * dt * -1;
    }
    this.asleep = false; this.still = 0;
  }
  private collide(i: number) {
    const p = this.p[i], r = RAD[i], m = this.map;
    let touched = false;
    if (p.y < r) { p.y = r; touched = true; const o = this.o[i]; o.x = p.x - (p.x - o.x) * 0.78; o.z = p.z - (p.z - o.z) * 0.78; if (o.y < p.y) o.y = p.y; }
    const cx = worldToCell(p.x), cz = worldToCell(p.z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, z = cz + dz; if (!inMap(x, z)) continue;
      const H = cellHeight(m, x, z); if (H <= 0 || p.y - r > H) continue;
      const x0 = x * CELL, x1 = x0 + CELL, z0 = z * CELL, z1 = z0 + CELL;
      // topo (cobre caixas baixas)
      const inside = p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
      if (inside && p.y > H - 0.2 && H < 2) { p.y = H + r; touched = true; continue; }
      const qx = Math.max(x0, Math.min(p.x, x1)), qz = Math.max(z0, Math.min(p.z, z1));
      let ddx = p.x - qx, ddz = p.z - qz; let dist = Math.hypot(ddx, ddz);
      let nx: number, nz: number, pen: number;
      if (inside) {
        const l = p.x - x0, rr = x1 - p.x, t = p.z - z0, b = z1 - p.z; const mn = Math.min(l, rr, t, b);
        if (mn === l) { nx = -1; nz = 0; } else if (mn === rr) { nx = 1; nz = 0; } else if (mn === t) { nx = 0; nz = -1; } else { nx = 0; nz = 1; }
        pen = mn + r;
      } else if (dist < r) { if (dist < 1e-6) { ddx = 1; dist = 1; } nx = ddx / dist; nz = ddz / dist; pen = r - dist; } else continue;
      p.x += nx * pen; p.z += nz * pen; touched = true;
      const o = this.o[i]; const vx = p.x - o.x, vz = p.z - o.z; const vn = vx * nx + vz * nz;
      if (vn < 0) { o.x = p.x - (vx - nx * vn * 1.15) * 0.9; o.z = p.z - (vz - nz * vn * 1.15) * 0.9; }
    }
    if (touched) this.contact++;
  }
  step(dt: number) {
    if (this.asleep) return;
    this.age += dt;
    const sub = 2, h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < NP; i++) {
        const p = this.p[i], o = this.o[i];
        const vx = (p.x - o.x) * 0.992, vy = (p.y - o.y) * 0.995, vz = (p.z - o.z) * 0.992;
        o.copy(p);
        p.x += vx; p.y += vy - 9.8 * h * h; p.z += vz;
      }
      for (let it = 0; it < 8; it++) {
        for (const c of CON) {
          const a = this.p[c.a], b = this.p[c.b];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const d = Math.hypot(dx, dy, dz) || 1e-6;
          let target = c.len;
          if (c.min !== undefined || c.max !== undefined) { if (c.min !== undefined && d < c.min) target = c.min; else if (c.max !== undefined && d > c.max) target = c.max; else continue; }
          const diff = (d - target) / d;
          const wa = 1 / MASS[c.a], wb = 1 / MASS[c.b]; const ws = wa + wb;
          const k = c.k * diff / ws;
          a.x += dx * k * wa; a.y += dy * k * wa; a.z += dz * k * wa;
          b.x -= dx * k * wb; b.y -= dy * k * wb; b.z -= dz * k * wb;
        }
        for (let i = 0; i < NP; i++) this.collide(i);
      }
      this.poles();
    }
    // sono quando parado
    let e = 0; for (let i = 0; i < NP; i++) e += this.p[i].distanceToSquared(this.o[i]);
    if (e < 0.00006 && this.age > 1.2) { this.still += dt; if (this.still > 0.8) this.asleep = true; } else this.still = 0;
    if (this.age > 14) this.asleep = true;
  }
  /** Joelhos dobram para frente, cotovelos para trás (evita posições impossíveis). */
  private poles() {
    const p = this.p;
    const right = p[P.RSH].clone().sub(p[P.LSH]), up = p[P.CHEST].clone().sub(p[P.PELVIS]);
    const fwd = up.clone().cross(right).normalize(); // frente do corpo
    const fix = (hip: number, knee: number, foot: number, sign: number) => {
      const mid = p[hip].clone().add(p[foot]).multiplyScalar(0.5);
      const d = p[knee].clone().sub(mid).dot(fwd) * sign;
      if (d < 0.02) { const push = (0.02 - d) * 0.35; p[knee].addScaledVector(fwd, push * sign); }
    };
    fix(P.LHIP, P.LKNEE, P.LFOOT, 1); fix(P.RHIP, P.RKNEE, P.RFOOT, 1);
    fix(P.LSH, P.LEL, P.LHAND, -1); fix(P.RSH, P.REL, P.RHAND, -1);
  }
}

// ---------------- Malha ----------------
export interface Outfit { top: string; pants: string; vest: string; head: string; skin: string; boots: string; accent: string; mask: boolean }
export const OUTFITS: Record<"CT" | "T", Outfit[]> = {
  CT: [
    { top: "#2d3e5e", pants: "#232d42", vest: "#161b26", head: "#27344f", skin: "#c99a76", boots: "#101216", accent: "#4f8bd6", mask: false },
    { top: "#3a4a64", pants: "#20283a", vest: "#10141c", head: "#1c2638", skin: "#8d5e3f", boots: "#101216", accent: "#5aa0e8", mask: false },
    { top: "#26334a", pants: "#2a3040", vest: "#1a2030", head: "#2f4060", skin: "#e0b48e", boots: "#15171b", accent: "#3f78c4", mask: true },
  ],
  T: [
    { top: "#6d5b3a", pants: "#4b4531", vest: "#2e2a20", head: "#1d1b17", skin: "#b98a64", boots: "#2a2118", accent: "#d9a441", mask: true },
    { top: "#55603e", pants: "#3e3a2a", vest: "#34301f", head: "#8c7a52", skin: "#8d5e3f", boots: "#241c14", accent: "#c98b2c", mask: true },
    { top: "#4b3c2c", pants: "#2f2b22", vest: "#26231a", head: "#161412", skin: "#d2a07a", boots: "#1b150f", accent: "#e0a03a", mask: true },
  ],
};

const unitBox = new THREE.BoxGeometry(1, 1, 1);
export class CharacterMesh {
  group = new THREE.Group();
  limbs: Record<string, THREE.Mesh> = {};
  torso = new THREE.Group(); head = new THREE.Group(); pelvisM: THREE.Mesh;
  weapon: THREE.Group | null = null; weaponId = ""; roll = 0;
  hands: THREE.Mesh[] = [];
  team: "CT" | "T";
  constructor(team: "CT" | "T", variant = 0) {
    this.team = team;
    const o = OUTFITS[team][variant % 3];
    const mat = (c: string, r = 0.8, m = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true });
    const top = mat(o.top), pants = mat(o.pants), vest = mat(o.vest, 0.7), skin = mat(o.skin, 0.65), boots = mat(o.boots, 0.6), head = mat(o.head, 0.7), acc = mat(o.accent, 0.4, 0.2);
    const mk = (name: string, m: THREE.Material, w: number, d: number) => { const s = new THREE.Mesh(unitBox, m); s.castShadow = true; s.userData = { w, d }; this.limbs[name] = s; this.group.add(s); return s; };
    mk("lUA", top, 0.095, 0.095); mk("rUA", top, 0.095, 0.095); mk("lFA", top, 0.08, 0.08); mk("rFA", top, 0.08, 0.08);
    mk("lTh", pants, 0.15, 0.15); mk("rTh", pants, 0.15, 0.15); mk("lSh", pants, 0.115, 0.115); mk("rSh", pants, 0.115, 0.115);
    mk("lFt", boots, 0.11, 0.26); mk("rFt", boots, 0.11, 0.26);
    const hm = new THREE.MeshStandardMaterial({ color: o.skin, roughness: 0.65, flatShading: true });
    for (let i = 0; i < 2; i++) { const h = new THREE.Mesh(unitBox, o.mask || team === "T" ? mat("#1c1c1c", 0.9) : hm); h.scale.set(0.085, 0.085, 0.1); h.castShadow = true; this.group.add(h); this.hands.push(h); }
    // tronco
    const tm = new THREE.Mesh(unitBox, top); tm.scale.set(0.4, 0.34, 0.2); tm.position.y = 0.0; tm.castShadow = true; this.torso.add(tm);
    const vm = new THREE.Mesh(unitBox, vest); vm.scale.set(0.43, 0.36, 0.24); vm.position.y = 0.01; vm.castShadow = true; this.torso.add(vm);
    const pouch = new THREE.Mesh(unitBox, acc); pouch.scale.set(0.12, 0.08, 0.05); pouch.position.set(-0.1, -0.1, -0.13); this.torso.add(pouch);
    const pouch2 = pouch.clone(); pouch2.position.x = 0.1; this.torso.add(pouch2);
    const bp = new THREE.Mesh(unitBox, vest); bp.scale.set(0.3, 0.3, 0.12); bp.position.set(0, 0.02, 0.17); this.torso.add(bp);
    const sh1 = new THREE.Mesh(unitBox, top); sh1.scale.set(0.12, 0.12, 0.14); sh1.position.set(-0.22, 0.14, 0); this.torso.add(sh1);
    const sh2 = sh1.clone(); sh2.position.x = 0.22; this.torso.add(sh2);
    const nk = new THREE.Mesh(unitBox, skin); nk.scale.set(0.08, 0.1, 0.08); nk.position.set(0, 0.22, 0); this.torso.add(nk);
    this.group.add(this.torso);
    this.pelvisM = new THREE.Mesh(unitBox, pants); this.pelvisM.scale.set(0.34, 0.2, 0.2); this.pelvisM.castShadow = true; this.group.add(this.pelvisM);
    const belt = new THREE.Mesh(unitBox, vest); belt.scale.set(0.36, 0.04, 0.22); belt.position.y = 0.09; this.pelvisM.add(belt);
    // cabeça
    const hd = new THREE.Mesh(unitBox, skin); hd.scale.set(0.2, 0.24, 0.22); hd.castShadow = true; this.head.add(hd);
    if (team === "CT") {
      const hel = new THREE.Mesh(unitBox, head); hel.scale.set(0.24, 0.13, 0.27); hel.position.set(0, 0.08, 0.01); this.head.add(hel);
      const vis = new THREE.Mesh(unitBox, mat("#0d1018", 0.2, 0.6)); vis.scale.set(0.2, 0.05, 0.03); vis.position.set(0, 0.04, -0.13); this.head.add(vis);
      const band = new THREE.Mesh(unitBox, acc); band.scale.set(0.245, 0.02, 0.275); band.position.set(0, 0.02, 0.01); this.head.add(band);
      if (o.mask) { const mk2 = new THREE.Mesh(unitBox, mat("#14181f", 0.9)); mk2.scale.set(0.205, 0.1, 0.225); mk2.position.set(0, -0.06, 0); this.head.add(mk2); }
    } else {
      const bal = new THREE.Mesh(unitBox, head); bal.scale.set(0.215, 0.26, 0.235); bal.position.y = 0.0; this.head.add(bal);
      const eye = new THREE.Mesh(unitBox, skin); eye.scale.set(0.17, 0.045, 0.02); eye.position.set(0, 0.03, -0.115); this.head.add(eye);
      const scarf = new THREE.Mesh(unitBox, acc); scarf.scale.set(0.23, 0.05, 0.25); scarf.position.set(0, 0.1, 0.0); this.head.add(scarf);
    }
    this.group.add(this.head);
  }
  private limb(name: string, a: THREE.Vector3, b: THREE.Vector3) {
    const m = this.limbs[name]; const d = b.clone().sub(a); const l = d.length() || 0.01;
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / l));
    m.scale.set(m.userData.w, l, m.userData.d);
  }
  /** Posiciona todas as peças a partir dos 16 pontos do esqueleto. */
  setPoints(pts: THREE.Vector3[]) {
    const right = pts[P.RSH].clone().sub(pts[P.LSH]).normalize();
    const up = pts[P.NECK].clone().sub(pts[P.PELVIS]).normalize();
    const back = right.clone().cross(up).normalize(); const r2 = up.clone().cross(back).normalize();
    const mat = new THREE.Matrix4().makeBasis(r2, up, back);
    this.torso.position.copy(pts[P.CHEST]).addScaledVector(up, 0.05); this.torso.quaternion.setFromRotationMatrix(mat);
    this.pelvisM.position.copy(pts[P.PELVIS]); this.pelvisM.quaternion.setFromRotationMatrix(mat);
    // cabeça: orientação a partir de pescoço->cabeça
    const hUp = pts[P.HEAD].clone().sub(pts[P.NECK]).normalize();
    const hBack = r2.clone().cross(hUp).normalize(); const hR = hUp.clone().cross(hBack).normalize();
    this.head.position.copy(pts[P.HEAD]).addScaledVector(hUp, 0.03);
    this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(hR, hUp, hBack));
    this.limb("lUA", pts[P.LSH], pts[P.LEL]); this.limb("lFA", pts[P.LEL], pts[P.LHAND]);
    this.limb("rUA", pts[P.RSH], pts[P.REL]); this.limb("rFA", pts[P.REL], pts[P.RHAND]);
    this.limb("lTh", pts[P.LHIP], pts[P.LKNEE]); this.limb("lSh", pts[P.LKNEE], pts[P.LFOOT]);
    this.limb("rTh", pts[P.RHIP], pts[P.RKNEE]); this.limb("rSh", pts[P.RKNEE], pts[P.RFOOT]);
    // botas
    for (const [n, k, f] of [["lFt", P.LKNEE, P.LFOOT], ["rFt", P.RKNEE, P.RFOOT]] as const) {
      const m = this.limbs[n]; m.position.copy(pts[f]).addScaledVector(back, -0.07).add(V(0, -0.03, 0));
      const shin = pts[f].clone().sub(pts[k]); const fw = back.clone().multiplyScalar(-1); fw.y = 0; fw.normalize();
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fw.clone().cross(UP).multiplyScalar(-1).normalize(), UP, fw.clone().multiplyScalar(-1)));
      m.scale.set(0.11, 0.1, 0.26); void shin;
    }
    this.hands[0].position.copy(pts[P.LHAND]); this.hands[1].position.copy(pts[P.RHAND]);
    if (this.weapon) this.attachWeapon(pts, up);
  }
  private attachWeapon(pts: THREE.Vector3[], up: THREE.Vector3) {
    const w = this.weapon!;
    const rH = pts[P.RHAND], lH = pts[P.LHAND];
    const wd = WEAPONS[this.weaponId];
    let fwd = lH.clone().sub(rH);
    if (!wd || wd.slot >= 2 || fwd.length() < 0.05) {
      // faca/granada: orientação a partir do antebraço
      fwd = rH.clone().sub(pts[P.REL]).normalize(); fwd.y += 0.25; fwd.normalize();
    } else if (wd.type === "pistol") fwd = rH.clone().sub(pts[P.RSH]).normalize();
    else fwd.normalize();
    const z = fwd.clone().multiplyScalar(-1);
    const x = up.clone().cross(z).normalize(); let y = z.clone().cross(x).normalize();
    if (this.roll) { const q = new THREE.Quaternion().setFromAxisAngle(fwd, this.roll); x.applyQuaternion(q); y.applyQuaternion(q); }
    const rot = new THREE.Matrix4().makeBasis(x, y, z);
    w.quaternion.setFromRotationMatrix(rot);
    const off = V(0, wd && wd.slot < 2 ? 0.06 : 0.0, wd && wd.slot < 2 ? -0.04 : 0).applyQuaternion(w.quaternion);
    w.position.copy(rH).add(off);
  }
  setWeapon(id: string | null) {
    if (id === this.weaponId && this.weapon) return;
    if (this.weapon) { this.group.remove(this.weapon); this.weapon = null; }
    this.weaponId = id ?? "";
    if (!id) return;
    const g = cachedWeapon(id); this.weapon = g; this.group.add(g);
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
  }
  setVisible(v: boolean) { this.group.visible = v; }
}
