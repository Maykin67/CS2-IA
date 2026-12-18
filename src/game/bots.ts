"use client";
// IA dos bots: navegação A*, percepção (visão/audição), tempo de reação, erros de mira, controle de spray, cobertura, estratégia por equipe.
import * as THREE from "three";
import type { Actor } from "./actor";
import type { Game } from "./engine";
import { CELL, GameMap, Z_A, Z_B, cellCenter, idx, inMap, worldToCell } from "./shared/maps";
import { WEAPONS, patternAt, cycle } from "./shared/weapons";
import { lineOfSight, raySegments } from "./shared/trace";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rad = (d: number) => (d * Math.PI) / 180;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.75;
export const botNames = () => ["Viper", "Nomad", "Falcon", "Ghost", "Raven", "Sabre", "Echo", "Titan", "Blaze", "Onyx", "Cobra", "Drift"].sort(() => Math.random() - 0.5);

interface Diff { react: [number, number]; err: number; turn: number; ctrl: number; hear: number; hs: number }
const DIFFS: Diff[] = [
  { react: [0.6, 0.95], err: 7, turn: 150, ctrl: 0.2, hear: 0.6, hs: 0.1 },
  { react: [0.38, 0.62], err: 4.2, turn: 240, ctrl: 0.45, hear: 0.8, hs: 0.2 },
  { react: [0.24, 0.42], err: 2.4, turn: 380, ctrl: 0.7, hear: 1.0, hs: 0.32 },
  { react: [0.15, 0.27], err: 1.3, turn: 560, ctrl: 0.9, hear: 1.2, hs: 0.45 },
];

// ---------- A* na grade ----------
const pass = (m: GameMap, x: number, z: number) => inMap(x, z) && m.type[idx(x, z)] === 0;
function nearWall(m: GameMap, x: number, z: number) { for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!pass(m, x + dx, z + dz)) return true; return false; }
export function findPath(m: GameMap, sx: number, sz: number, gx: number, gz: number): [number, number][] {
  let s = [worldToCell(sx), worldToCell(sz)], g = [worldToCell(gx), worldToCell(gz)];
  const fix = (c: number[]) => { if (pass(m, c[0], c[1])) return c; for (let r = 1; r < 5; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (pass(m, c[0] + dx, c[1] + dz)) return [c[0] + dx, c[1] + dz]; return c; };
  s = fix(s); g = fix(g);
  const N = 64; const gs = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), closed = new Uint8Array(N * N);
  const open: [number, number][] = []; const push = (f: number, i: number) => { open.push([f, i]); let k = open.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (open[p][0] <= open[k][0]) break; [open[p], open[k]] = [open[k], open[p]]; k = p; } };
  const pop = () => { const t = open[0]; const l = open.pop()!; if (open.length) { open[0] = l; let k = 0; for (;;) { let a = k * 2 + 1, b = a + 1, c = k; if (a < open.length && open[a][0] < open[c][0]) c = a; if (b < open.length && open[b][0] < open[c][0]) c = b; if (c === k) break; [open[c], open[k]] = [open[k], open[c]]; k = c; } } return t; };
  const si = idx(s[0], s[1]), gi = idx(g[0], g[1]); gs[si] = 0; push(0, si);
  while (open.length) {
    const [, ci] = pop(); if (closed[ci]) continue; closed[ci] = 1; if (ci === gi) break;
    const cx = ci % N, cz = (ci / N) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (!pass(m, nx, nz)) continue;
      if (dx && dz && (!pass(m, cx + dx, cz) || !pass(m, cx, cz + dz))) continue;
      const ni = idx(nx, nz); const cost = gs[ci] + (dx && dz ? 1.414 : 1) + (nearWall(m, nx, nz) ? 0.7 : 0); if (cost < gs[ni]) { gs[ni] = cost; from[ni] = ci; const h = Math.max(Math.abs(nx - g[0]), Math.abs(nz - g[1])) + 0.414 * Math.min(Math.abs(nx - g[0]), Math.abs(nz - g[1])); push(cost + h, ni); }
    }
  }
  if (from[gi] < 0 && gi !== si) return [];
  const cells: [number, number][] = []; for (let c = gi; c !== -1; c = from[c]) { cells.push([cellCenter(c % N), cellCenter((c / N) | 0)]); if (c === si) break; }
  cells.reverse();
  // string pulling
  const clear = (x: number, z: number) => { for (const [ox, oz] of [[0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) if (!pass(m, worldToCell(x + ox), worldToCell(z + oz))) return false; return true; };
  const walk = (a: [number, number], b: [number, number]) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.ceil(d / 0.4); for (let i = 1; i <= n; i++) { const t = i / n; if (!clear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; } return true; };
  const out: [number, number][] = []; let i = 0;
  while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !walk(cells[i], cells[j])) j--; out.push(cells[j]); i = j; }
  return out;
}

function pickHold(m: GameMap, site: "A" | "B"): { x: number; z: number; yaw: number } {
  const zn = site === "A" ? Z_A : Z_B; const cand: [number, number][] = [];
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) if (m.zone[idx(x, z)] === zn && m.type[idx(x, z)] === 0) { let wall = 0; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (!pass(m, x + dx, z + dz)) wall++; if (wall >= 2) cand.push([x, z]); }
  const c = cand.length ? cand[Math.floor(Math.random() * cand.length)] : [m.sites[site].x, m.sites[site].z];
  const px = cellCenter(c[0]), pz = cellCenter(c[1]); let best = 0, bd = -1;
  for (let k = 0; k < 16; k++) { const yaw = (k / 16) * Math.PI * 2; const s = raySegments(m, [px, 1.5, pz], [-Math.sin(yaw), 0, -Math.cos(yaw)], 60); const d = s.length ? s[0].t0 : 60; const sc = d * (0.7 + Math.random() * 0.6); if (sc > bd) { bd = sc; best = yaw; } }
  return { x: px, z: pz, yaw: best };
}

export class BotBrain {
  d: Diff; dummy = 0; engaged = false; relaxed = true;
  path: [number, number][] = []; goal: [number, number] | null = null; repathT = 0;
  target: Actor | null = null; seenT = 0; lostT = 0; reactAt = 0; lastKnown: THREE.Vector3 | null = null; percT = 0;
  aim = { yaw: 0, pitch: 0 }; err = { y: 0, p: 0, t: 0 };
  role: "A" | "B" | "mid" = "A"; hold: { x: number; z: number; yaw: number } | null = null; routeIdx = 0; routePts: [number, number][] = []; stage = 0; startDelay = 0; planSite: "A" | "B" = "A";
  strafe = 1; strafeT = 0; burst = 0; pauseT = 0; peekT = 0; stuckT = 0; lastP = V(); alert: { x: number; z: number; t: number } | null = null; glanceT = 0; glanceYaw = 0; nadeT = 0; usedFlash = false; crouchT = 0; dumT = 0; nextShotAt = 0; planting = false;
  constructor(diff: number, public a: Actor) { this.d = DIFFS[Math.max(0, Math.min(3, diff))]; this.aim.yaw = a.yaw; }

  reset(g: Game) {
    const a = this.a; this.path = []; this.goal = null; this.target = null; this.engaged = false; this.alert = null; this.stage = 0; this.usedFlash = false; this.lastKnown = null; this.planting = false; this.aim.yaw = a.yaw; this.aim.pitch = 0;
    if (this.dummy) return; const m = g.map;
    this.startDelay = rnd(0.5, 4);
    const mates = g.actors.filter((x) => x.p.team === a.p.team && x.bot).map((x) => x.id).sort(); const i = Math.max(0, mates.indexOf(a.id));
    if (a.p.team === "CT") { this.role = i % 5 < 2 ? "A" : i % 5 < 4 ? "B" : "mid"; const site = this.role === "mid" ? (Math.random() < 0.5 ? "A" : "B") : this.role; this.hold = pickHold(m, site); }
    else {
      const plan = g.intel.plan; this.planSite = plan === "split" ? (i % 2 ? "A" : "B") : plan === "A" ? "A" : "B"; if (plan === "split" && a.p.hasBomb) this.planSite = g.intel.tPlanSite;
      if (a.p.hasBomb && plan !== "split") this.planSite = plan === "A" ? "A" : "B";
      const rs = m.routes.filter((r) => r.site === this.planSite); const r = rs[(g.intel.route + i) % rs.length]; this.routePts = r.via.map(([x, z]) => [cellCenter(x), cellCenter(z)] as [number, number]); this.routeIdx = 0; this.hold = pickHold(m, this.planSite);
    }
  }
  setGoal(g: Game, x: number, z: number) { const a = this.a; if (this.goal && Math.hypot(this.goal[0] - x, this.goal[1] - z) < 1.2 && this.path.length) return; this.goal = [x, z]; this.path = findPath(g.map, a.pos.x, a.pos.z, x, z); }

  onHurt(at: Actor, g: Game) { if (!this.engaged && at.alive && at.p.team !== this.a.p.team) { this.alert = { x: at.pos.x, z: at.pos.z, t: g.time }; this.reactAt = Math.min(this.reactAt || 1e9, g.time + 0.2); } }
  onTeamDown(v: Actor, k: Actor | null, g: Game) { if (k && k.alive) { const dist = Math.hypot(v.pos.x - this.a.pos.x, v.pos.z - this.a.pos.z); if (dist < 45) this.alert = { x: v.pos.x + rnd(-3, 3), z: v.pos.z + rnd(-3, 3), t: g.time }; } }
  onPlant(site: "A" | "B", g: Game) { this.stage = 10; this.planSite = site; g.intel.planted = true; this.goal = null; this.path = []; }

  update(g: Game, dt: number) {
    const a = this.a; const t = g.time; const m = g.mv;
    a.wantJump = false; a.wantWalk = false; a.wantCrouch = false; a.wish.set(0, 0, 0);
    if (this.dummy) { this.dumpFace(g, dt); return; }
    const rounds = g.cfg.mode === "competitive" || g.cfg.mode === "casual";
    if (rounds && m.phase === "freeze") { this.faceTo(a.yaw, dt); this.aimApply(a, dt); return; }
    if (t < a.blindUntil) { this.aimApply(a, dt); return; }
    if (rounds && m.phase === "roundEnd") return;
    this.perceive(g, dt);
    const w = WEAPONS[a.cur];
    if (this.engaged && this.target) this.combat(g, dt);
    else this.engaged = false;
    if (!this.engaged) { this.relaxed = !this.alert; this.navigate(g, dt); this.maintain(g, dt, w); }
    this.aimApply(a, dt);
    // desatolar
    if (a.wish.lengthSq() > 0.1) { this.stuckT += dt; if (this.stuckT > 0.8) { if (a.pos.distanceTo(this.lastP) < 0.25) { a.wantJump = a.onGround; this.path = []; this.goal = null; this.strafe = -this.strafe; } this.lastP.copy(a.pos); this.stuckT = 0; } } else { this.stuckT = 0; this.lastP.copy(a.pos); }
  }
  dumpFace(g: Game, dt: number) { const a = this.a; if (this.dummy === 2) { this.dumT -= dt; if (this.dumT <= 0) { this.dumT = rnd(0.8, 1.8); this.strafe = -this.strafe; } const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw); a.wish.set(rx * this.strafe, 0, rz * this.strafe); a.wantWalk = false; } void g; }

  // ---------- percepção ----------
  perceive(g: Game, dt: number) {
    const a = this.a; this.percT -= dt; const t = g.time;
    if (this.percT <= 0) {
      this.percT = 0.1;
      const eye = g.eyePos(a); let best: Actor | null = null, bd = 1e9;
      const fwd = [-Math.sin(a.yaw), -Math.cos(a.yaw)]; const smokes = g.fx.smokeSpheres;
      for (const e of g.actors) {
        if (!e.alive || e.p.team === a.p.team && g.cfg.mode !== "deathmatch" && e.p.team === a.p.team) continue; if (e.p.team === a.p.team) continue;
        const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z; const dist = Math.hypot(dx, dz); if (dist > 70) continue;
        const cosA = (fwd[0] * dx + fwd[1] * dz) / Math.max(0.01, dist); const fov = this.engaged ? -0.3 : 0.45; if (cosA < fov && dist > 3) continue;
        const ee = g.eyePos(e); if (!lineOfSight(g.map, [eye.x, eye.y, eye.z], [e.pos.x, e.pos.y + 1.3 - e.crouch * 0.3, e.pos.z], smokes) && !lineOfSight(g.map, [eye.x, eye.y, eye.z], [ee.x, ee.y, ee.z], smokes)) continue;
        if (dist < bd) { bd = dist; best = e; }
      }
      if (best) {
        if (best !== this.target) { this.target = best; this.seenT = 0; this.reactAt = t + rnd(this.d.react[0], this.d.react[1]) * (this.alert ? 0.7 : 1); }
        this.lostT = 0; this.lastKnown = best.pos.clone();
        const z = g.map.zone[idx(worldToCell(best.pos.x), worldToCell(best.pos.z))]; if (z === Z_A) g.intel.A = t; if (z === Z_B) g.intel.B = t;
      } else if (this.target) { this.lostT += 0.1; if (this.lostT > 0.4) { if (this.lastKnown) this.alert = { x: this.lastKnown.x, z: this.lastKnown.z, t }; this.target = null; this.engaged = false; } }
      // audição
      if (!this.engaged) for (const n of g.noises) {
        if (n.team === a.p.team || n.id === a.id) continue; const d = Math.hypot(n.x - a.pos.x, n.z - a.pos.z); if (d > n.r * this.d.hear) continue;
        if (Math.random() < 0.5 * dt * 10) { this.alert = { x: n.x + gauss() * Math.min(4, d * 0.12), z: n.z + gauss() * Math.min(4, d * 0.12), t }; }
      }
      if (this.alert && t - this.alert.t > 8) this.alert = null;
    }
    if (this.target && this.target.alive) { if (t >= this.reactAt && this.lostT < 0.4) this.engaged = true; this.seenT += dt; } else if (this.target && !this.target.alive) { this.target = null; this.engaged = false; }
  }

  // ---------- combate ----------
  combat(g: Game, dt: number) {
    const a = this.a, tg = this.target!; const t = g.time; const w = WEAPONS[a.cur];
    if (!w || w.slot > 1 || w.type === "knife") { const id = a.p.primary ?? a.p.secondary; g.switchTo(a, id); }
    const eye = g.eyePos(a); const dist = Math.hypot(tg.pos.x - a.pos.x, tg.pos.z - a.pos.z);
    const sniper = w?.type === "sniper";
    // ponto de mira (cabeça ou peito)
    const head = Math.random() < 0.01 ? true : this.d.hs > 0 && (this.err.t < 0 ? false : (tg.crouch < 0.5 && (this.aimHead ??= Math.random() < this.d.hs)));
    const ty = tg.pos.y + (head ? 1.58 - tg.crouch * 0.4 : 1.2 - tg.crouch * 0.3);
    const px = tg.pos.x + tg.vel.x * 0.05, pz = tg.pos.z + tg.vel.z * 0.05;
    const dx = px - eye.x, dy = ty - eye.y, dz = pz - eye.z;
    this.err.t -= dt; if (this.err.t <= 0) { this.err.t = rnd(0.15, 0.35); const base = this.d.err * (1 + tg.speed * 0.12) * Math.max(0.3, 1 - this.seenT * 0.3) * (1 + dist * 0.008); this.err.y = gauss() * base; this.err.p = gauss() * base * 0.6; if (Math.random() < 0.3) this.aimHead = null; }
    this.aim.yaw = this.aim.yaw; const wantYaw = Math.atan2(-dx, -dz) + rad(this.err.y); const wantPitch = Math.atan2(dy, Math.hypot(dx, dz)) + rad(this.err.p);
    this.turnTo(wantYaw, wantPitch, dt, 1);
    // movimento
    const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    const ready = Math.abs(this.angDiff(a.yaw, wantYaw)) < rad(1.8 + 14 / Math.max(3, dist)) && Math.abs(a.pitch - wantPitch) < rad(2.5 + 10 / Math.max(3, dist));
    this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = rnd(0.35, 0.9); this.strafe = Math.random() < 0.5 ? 1 : -1; this.crouchT = Math.random() < (dist > 20 ? 0.35 : 0.1) ? rnd(0.4, 1.2) : 0; }
    const still = a.speed < 1.4; const shooting = this.burst > 0;
    const hold = !!this.hold && a.p.team === "CT" && !g.intel.planted;
    if (dist > 14 || sniper || w?.type === "pistol" && dist > 10) { // contra-strafe: para antes de atirar
      if (!ready || !still) { /* para */ } else a.wish.set(0, 0, 0);
      if (!shooting && ready && !still) a.wish.set(-a.vel.x * 0.3, 0, -a.vel.z * 0.3);
      if (this.pauseT <= 0 && !ready) a.wish.set(rx * this.strafe * 0.5, 0, rz * this.strafe * 0.5);
    } else { a.wish.set(rx * this.strafe, 0, rz * this.strafe); if (dist > 6 && !hold && a.p.team === "T" && !shooting) a.wish.add(V(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)).multiplyScalar(0.4)); }
    a.wantCrouch = this.crouchT > 0 && still; this.crouchT -= dt;
    if (a.wantCrouch) a.wish.set(0, 0, 0);
    // tiro
    this.pauseT -= dt;
    if (a.reloading) return;
    const ws = a.ws[a.cur]; if (ws && ws.ammo <= 0 && ws.reserve > 0) { g.startReload(a); return; }
    if (ready && t >= a.nextFire && this.pauseT <= 0 && t >= a.drawEnd && w) {
      if (sniper) { if (!a.scoped && w.zoom.length) { a.scoped = true; this.nextShotAt = t + 0.25; } if (t < this.nextShotAt || !still) return; }
      const okMove = w.type === "smg" || w.type === "shotgun" || dist < 8 || still || w.type === "lmg"; if (!okMove) return;
      if (w.type === "shotgun" && dist > 12) return;
      const pat = patternAt(w, a.recoilIdx); const c = this.d.ctrl;
      const dir = this.dirFrom(a.yaw - rad(pat[0]) * (1 - c) * -1 * -1, a.pitch + rad(pat[1]) * (1 - c) - rad(pat[1]) * 0);
      // compensação: o bot puxa a mira para baixo proporcionalmente ao controle de spray
      const comp = a.recoilIdx > 0 ? rad(patternAt(w, a.recoilIdx)[1] - patternAt(w, Math.max(0, a.recoilIdx - 1))[1]) * c : 0;
      if (g.fire(a, false, dir, this.d.err * 0.12)) { a.pitch -= comp; a.punch.set(0, 0); }
      if (this.burst === 0) this.burst = w.type === "pistol" ? 1 + (Math.random() < 0.4 ? 1 : 0) : w.type === "sniper" || w.type === "shotgun" ? 1 : Math.floor(rnd(3, 7));
      this.burst--; if (this.burst <= 0) { this.pauseT = w.type === "sniper" ? rnd(0.9, 1.6) : w.type === "pistol" ? rnd(0.22, 0.5) : rnd(0.18, 0.5); this.burst = 0; }
    }
  }
  aimHead: boolean | null = null;
  dirFrom(yaw: number, pitch: number): [number, number, number] { return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]; }
  angDiff(a: number, b: number) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  turnTo(yaw: number, pitch: number, dt: number, mul: number) {
    const a = this.a; const max = rad(this.d.turn) * dt * mul; const dy = this.angDiff(a.yaw, yaw); const sc = Math.min(1, Math.abs(dy) / rad(12) + 0.25);
    a.yaw += Math.max(-max * sc * 1.4, Math.min(max * sc * 1.4, dy)); const dp = pitch - a.pitch; a.pitch += Math.max(-max, Math.min(max, dp)); a.pitch = Math.max(-1.4, Math.min(1.4, a.pitch));
  }
  faceTo(yaw: number, dt: number) { this.turnTo(yaw, 0, dt, 0.6); }
  aimApply(a: Actor, dt: number) { void dt; void a; }

  // ---------- navegação e estratégia ----------
  navigate(g: Game, dt: number) {
    const a = this.a, m = g.mv, t = g.time, map = g.map; const rounds = g.cfg.mode === "competitive" || g.cfg.mode === "casual";
    let go: [number, number] | null = null; let lookYaw: number | null = null; let walk = false; let wait = false;
    const b = m.bomb;
    if (g.cfg.mode === "deathmatch" || g.cfg.mode === "training") {
      if (this.alert && t - this.alert.t < 6) go = [this.alert.x, this.alert.z]; else { if (!this.goal || this.path.length === 0 || Math.hypot(this.goal[0] - a.pos.x, this.goal[1] - a.pos.z) < 2) { this.goal = null; const cx = 4 + Math.floor(Math.random() * 56), cz = 4 + Math.floor(Math.random() * 56); if (pass(map, cx, cz)) go = [cellCenter(cx), cellCenter(cz)]; } else go = this.goal; }
    } else if (a.p.team === "T") {
      if (t - (g.time - dt) >= 0 && this.startDelay > 0) { if (m.phase === "live") this.startDelay -= dt; wait = this.startDelay > 0 && !a.p.hasBomb; }
      if (b.state === "dropped" && !this.someoneGetting(g)) { go = [b.x, b.z]; if (Math.hypot(b.x - a.pos.x, b.z - a.pos.z) < 1.8 && g.match) { g.match.pickBomb(a.id); g.ensureWeapons(a); } }
      else if (m.phase === "planted") {
        this.hold ??= pickHold(map, this.planSite); const bx = b.x, bz = b.z; if (!this.postHold) this.postHold = this.pickPost(g, bx, bz);
        go = [this.postHold.x, this.postHold.z]; lookYaw = Math.atan2(-(bx - this.postHold.x), -(bz - this.postHold.z)); walk = Math.hypot(this.postHold.x - a.pos.x, this.postHold.z - a.pos.z) < 6;
      } else if (a.p.hasBomb) {
        if (this.stage < this.routePts.length) { go = this.routePts[this.stage]; if (Math.hypot(go[0] - a.pos.x, go[1] - a.pos.z) < 3) this.stage++; }
        else { const s = map.sites[this.planSite]; go = [cellCenter(s.x), cellCenter(s.z)]; const zn = map.zone[idx(worldToCell(a.pos.x), worldToCell(a.pos.z))]; const inSite = zn === (this.planSite === "A" ? Z_A : Z_B);
          if (inSite && g.match && m.phase === "live") { a.wish.set(0, 0, 0); g.match.useBomb(a.id, dt, this.planSite, a.pos.x, a.pos.y, a.pos.z); g.consumeEvents(); this.planting = true; return; } }
      } else if (this.stage < this.routePts.length) { go = this.routePts[this.stage]; if (Math.hypot(go[0] - a.pos.x, go[1] - a.pos.z) < 3.5) this.stage++; if (this.stage >= 1 && !this.usedFlash && a.p.grenades.includes("flash") && this.stage === this.routePts.length) { this.usedFlash = true; const s = map.sites[this.planSite]; this.throwAt(g, "flash", cellCenter(s.x), cellCenter(s.z)); } }
      else if (this.hold) { go = [this.hold.x, this.hold.z]; lookYaw = this.hold.yaw; walk = true; if (!this.usedFlash && a.p.grenades.includes("smoke") && Math.random() < 0.01) { this.usedFlash = true; const s = map.sites[this.planSite]; this.throwAt(g, "smoke", cellCenter(s.x), cellCenter(s.z) + (this.planSite === "A" ? 3 : 0)); } }
    } else {
      if (m.phase === "planted" && b.state === "planted") {
        const bx = b.x, bz = b.z; const near = Math.hypot(bx - a.pos.x, bz - a.pos.z);
        const kitters = g.actors.filter((x) => x.alive && x.p.team === "CT" && x.p.kit); const mine = a.p.kit || kitters.length === 0 ? true : false; const me = a.p.kit || (kitters.length === 0 && g.actors.filter((x) => x.alive && x.p.team === "CT").sort((p, q) => Math.hypot(p.pos.x - bx, p.pos.z - bz) - Math.hypot(q.pos.x - bx, q.pos.z - bz))[0] === a);
        if (me && mine) { go = [bx, bz]; if (near < 2.0 && g.match) { a.wish.set(0, 0, 0); g.match.useBomb(a.id, dt, "", a.pos.x, a.pos.y, a.pos.z); g.consumeEvents(); return; } }
        else { this.postHold ??= this.pickPost(g, bx, bz); go = [this.postHold.x, this.postHold.z]; lookYaw = Math.atan2(-(bx - this.postHold.x), -(bz - this.postHold.z)); walk = true; }
      } else if (this.hold) {
        let hold = this.hold;
        if (this.role === "mid" && (t - g.intel.A < 12 || t - g.intel.B < 12)) { const s = t - g.intel.A < t - g.intel.B ? "A" : "B"; this.mid ??= pickHold(map, s); hold = this.mid; }
        if (this.alert && t - this.alert.t < 5 && Math.hypot(this.alert.x - a.pos.x, this.alert.z - a.pos.z) < 14 && Math.hypot(hold.x - a.pos.x, hold.z - a.pos.z) < 3) { lookYaw = Math.atan2(-(this.alert.x - a.pos.x), -(this.alert.z - a.pos.z)); this.peekT -= dt; if (this.peekT < -1.5) { this.peekT = 0.6; } if (this.peekT > 0) { const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw); a.wish.set(rx * this.strafe * 0.6, 0, rz * this.strafe * 0.6); } if (!this.nadeT && a.p.grenades.includes("he") && Math.hypot(this.alert.x - a.pos.x, this.alert.z - a.pos.z) > 8) { this.nadeT = 1; this.throwAt(g, "he", this.alert.x, this.alert.z); } }
        else { go = [hold.x, hold.z]; lookYaw = hold.yaw; }
        if (Math.hypot(hold.x - a.pos.x, hold.z - a.pos.z) < 1.5) { go = null; wait = true; walk = true; lookYaw = hold.yaw + Math.sin(t * 0.7 + a.seedT) * 0.35; }
      }
    }
    if (rounds && m.phase === "live" && this.alert && !go && t - this.alert.t < 3 && a.p.team === "T") go = [this.alert.x, this.alert.z];
    // reação a alerta fora de posição (patrulha curta)
    if (this.alert && !this.engaged && !lookYaw) lookYaw = Math.atan2(-(this.alert.x - a.pos.x), -(this.alert.z - a.pos.z));
    if (go && !wait) {
      if (this.repathT <= 0 || !this.goal || Math.hypot(this.goal[0] - go[0], this.goal[1] - go[1]) > 1.5) { this.goal = go; this.path = findPath(map, a.pos.x, a.pos.z, go[0], go[1]); this.repathT = 1.5; }
      this.repathT -= dt;
      while (this.path.length && Math.hypot(this.path[0][0] - a.pos.x, this.path[0][1] - a.pos.z) < 0.7) this.path.shift();
      if (this.path.length) { const [wx, wz] = this.path[0]; const dx = wx - a.pos.x, dz = wz - a.pos.z; const d = Math.hypot(dx, dz) || 1; a.wish.set(dx / d, 0, dz / d); const wantYaw = lookYaw !== null && Math.hypot(go[0] - a.pos.x, go[1] - a.pos.z) < 3 ? lookYaw : Math.atan2(-dx, -dz); this.glanceT -= dt; if (this.glanceT <= 0) { this.glanceT = rnd(1.2, 3); this.glanceYaw = rnd(-0.7, 0.7); } this.turnTo(wantYaw + (this.alert ? 0 : this.glanceYaw * 0.4), 0, dt, 0.9); a.wantWalk = walk; }
      else if (lookYaw !== null) this.turnTo(lookYaw, 0, dt, 0.7);
    } else if (lookYaw !== null) { this.turnTo(lookYaw, 0, dt, 0.7); a.wantWalk = true; }
    else this.turnTo(a.yaw, 0, dt, 0.5);
  }
  postHold: { x: number; z: number } | null = null; mid: { x: number; z: number; yaw: number } | null = null;
  pickPost(g: Game, bx: number, bz: number) { const m = g.map; let best = { x: bx, z: bz }, bs = -1; for (let i = 0; i < 30; i++) { const cx = worldToCell(bx) + Math.floor(rnd(-9, 9)), cz = worldToCell(bz) + Math.floor(rnd(-9, 9)); if (!pass(m, cx, cz)) continue; const x = cellCenter(cx), z = cellCenter(cz); const d = Math.hypot(x - bx, z - bz); if (d < 5 || d > 14) continue; if (!lineOfSight(m, [x, 1.5, z], [bx, 0.3, bz])) continue; const s = 20 - Math.abs(d - 9) + Math.random() * 4; if (s > bs) { bs = s; best = { x, z }; } } return best; }
  someoneGetting(g: Game) { return g.actors.some((x) => x !== this.a && x.alive && x.p.team === "T" && x.bot && x.ai && Math.hypot(g.mv.bomb.x - x.pos.x, g.mv.bomb.z - x.pos.z) < Math.hypot(g.mv.bomb.x - this.a.pos.x, g.mv.bomb.z - this.a.pos.z) - 2); }
  maintain(g: Game, dt: number, w: ReturnType<typeof getW>) {
    const a = this.a; void dt;
    if (!w) return; const ws = a.ws[a.cur];
    if (w.slot <= 1 && w.type !== "knife" && ws && ws.ammo < w.mag * 0.3 && ws.reserve > 0 && !a.reloading) g.startReload(a);
    if ((w.type === "knife" || w.type === "grenade" || w.id === "c4") && a.p.primary && !this.planting) g.switchTo(a, a.p.primary);
    else if (w.type === "knife" && !a.p.primary) g.switchTo(a, a.p.secondary);
    void cycle;
  }
  throwAt(g: Game, kind: string, tx: number, tz: number) {
    const a = this.a; if (!a.p.grenades.includes(kind) || g.time < a.drawEnd) return; const dx = tx - a.pos.x, dz = tz - a.pos.z; const d = Math.hypot(dx, dz); if (d > 40 || d < 4) return;
    const th = rad(38); const v = Math.sqrt((13 * d) / Math.sin(2 * th)); const vel = V(dx / d * v * Math.cos(th), v * Math.sin(th), dz / d * v * Math.cos(th));
    a.yaw = Math.atan2(-dx, -dz); a.cur = kind; g.throwFrom(a, false, vel);
  }
}
const getW = (id: string) => WEAPONS[id];
