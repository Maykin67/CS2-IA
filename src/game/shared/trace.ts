// Raycast, hitboxes e simulação de balas com penetração — compartilhado.
import { BODY_DMG_KEEP, BODY_PEN_COST, HIT_MULT, WDef, WOOD_DMG_KEEP, WOOD_PEN_COST_PER_M, rangeDamage } from "./weapons";
import { CELL, CRATE, GameMap, cellHeight, idx, inMap, N } from "./maps";

export type V3 = [number, number, number];
export type Group = "head" | "chest" | "stomach" | "arm" | "leg";
export interface HB { a: V3; b: V3; r: number; g: Group }

export const PLAYER_H = 1.8, CROUCH_H = 1.3, EYE_H = 1.62, EYE_CROUCH = 1.2, RADIUS = 0.38;

export function hitboxes(pos: V3, yaw: number, crouch: number): HB[] {
  const h = PLAYER_H - (PLAYER_H - CROUCH_H) * crouch;
  const s = h / PLAYER_H;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const P = (ox: number, y: number, of = 0): V3 => [pos[0] + rx * ox + fx * of, pos[1] + y * s, pos[2] + rz * ox + fz * of];
  return [
    { a: P(0, 1.64, 0.02), b: P(0, 1.64, 0.02), r: 0.15, g: "head" },
    { a: P(0, 1.2), b: P(0, 1.38), r: 0.2, g: "chest" },
    { a: P(0, 0.86), b: P(0, 1.1), r: 0.2, g: "stomach" },
    { a: P(-0.3, 1.0, 0.12), b: P(-0.3, 1.42, 0.05), r: 0.085, g: "arm" },
    { a: P(0.3, 1.0, 0.12), b: P(0.3, 1.42, 0.05), r: 0.085, g: "arm" },
    { a: P(-0.1, 0.1), b: P(-0.1, 0.84), r: 0.115, g: "leg" },
    { a: P(0.1, 0.1), b: P(0.1, 0.84), r: 0.115, g: "leg" },
  ];
}

function rayCapsule(o: V3, d: V3, a: V3, b: V3, r: number): number {
  const ba: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const oa: V3 = [o[0] - a[0], o[1] - a[1], o[2] - a[2]];
  const dot = (p: V3, q: V3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const baba = dot(ba, ba);
  const sphere = (c: V3) => {
    const oc: V3 = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
    const bb = dot(d, oc), cc = dot(oc, oc) - r * r, hh = bb * bb - cc;
    if (hh < 0) return -1;
    const t = -bb - Math.sqrt(hh);
    return t > 0 ? t : -1;
  };
  if (baba < 1e-8) return sphere(a);
  const bard = dot(ba, d), baoa = dot(ba, oa), rdoa = dot(d, oa), oaoa = dot(oa, oa);
  const A = baba - bard * bard;
  const B = baba * rdoa - baoa * bard;
  const C = baba * oaoa - baoa * baoa - r * r * baba;
  const H = B * B - A * C;
  if (H >= 0 && A > 1e-9) {
    const t = (-B - Math.sqrt(H)) / A;
    const y = baoa + t * bard;
    if (y > 0 && y < baba && t > 0) return t;
  }
  const t1 = sphere(a), t2 = sphere(b);
  if (t1 < 0) return t2;
  if (t2 < 0) return t1;
  return Math.min(t1, t2);
}

export interface WallSeg { t0: number; t1: number; type: number; normal: V3; cx: number; cz: number }

/** Atravessa a grade e retorna segmentos sólidos ao longo do raio (ordenados). */
export function raySegments(m: GameMap, o: V3, d: V3, maxDist: number): WallSeg[] {
  const out: WallSeg[] = [];
  let cx = Math.floor(o[0] / CELL), cz = Math.floor(o[2] / CELL);
  const sx = d[0] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1;
  const tdx = Math.abs(d[0]) < 1e-9 ? Infinity : Math.abs(CELL / d[0]);
  const tdz = Math.abs(d[2]) < 1e-9 ? Infinity : Math.abs(CELL / d[2]);
  let tmx = Math.abs(d[0]) < 1e-9 ? Infinity : ((d[0] > 0 ? (cx + 1) * CELL - o[0] : o[0] - cx * CELL) / Math.abs(d[0]));
  let tmz = Math.abs(d[2]) < 1e-9 ? Infinity : ((d[2] > 0 ? (cz + 1) * CELL - o[2] : o[2] - cz * CELL) / Math.abs(d[2]));
  let tEnter = 0;
  let nrm: V3 = [0, 0, 0];
  for (let i = 0; i < 400; i++) {
    const tExit = Math.min(tmx, tmz, maxDist);
    if (!inMap(cx, cz)) break;
    const H = cellHeight(m, cx, cz);
    if (H > 0) {
      const yIn = o[1] + d[1] * tEnter, yOut = o[1] + d[1] * tExit;
      if (!(yIn >= H && yOut >= H) && !(yIn < 0 && yOut < 0)) {
        let tin = tEnter, tout = tExit, n = nrm;
        if (yIn >= H) { tin = (H - o[1]) / d[1]; n = [0, 1, 0]; }
        if (yOut >= H) tout = (H - o[1]) / d[1];
        if (tout >= tin) out.push({ t0: tin, t1: tout, type: m.type[idx(cx, cz)], normal: n, cx, cz });
      }
    }
    if (tExit >= maxDist) break;
    tEnter = tExit;
    if (tmx < tmz) { cx += sx; tmx += tdx; nrm = [-sx, 0, 0]; } else { cz += sz; tmz += tdz; nrm = [0, 0, -sz]; }
  }
  return out;
}

export interface Target { id: string; hb: HB[] }
export interface BulletHit { id: string; group: Group; dmg: number; t: number; point: V3 }
export interface Impact { point: V3; normal: V3; kind: "wall" | "wood" | "floor" | "exit" }
export interface BulletResult { hits: BulletHit[]; impacts: Impact[]; end: V3; endT: number }

const at = (o: V3, d: V3, t: number): V3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];

/** Dispara uma bala (com penetração de paredes de madeira e corpos). `power`/`dmgScale` permitem múltiplos pellets. */
export function resolveBullet(m: GameMap, w: WDef, o: V3, d: V3, targets: Target[], maxDist = 120, dmgScale = 1): BulletResult {
  const segs = raySegments(m, o, d, maxDist);
  type Ev = { t: number; k: "p" | "w"; id?: string; g?: Group; seg?: WallSeg };
  const evs: Ev[] = [];
  for (const tg of targets) {
    let best = -1, bg: Group = "chest"; let headT = -1;
    for (const b of tg.hb) {
      const t = rayCapsule(o, d, b.a, b.b, b.r);
      if (t > 0 && t < maxDist) { if (b.g === "head") headT = t; if (best < 0 || t < best) { best = t; bg = b.g; } }
    }
    if (headT > 0) { best = headT; bg = "head"; } // cabeça tem prioridade sobre hitboxes sobrepostas
    if (best > 0) evs.push({ t: best, k: "p", id: tg.id, g: bg });
  }
  for (const s of segs) evs.push({ t: s.t0, k: "w", seg: s });
  // chão
  let tFloor = maxDist;
  if (d[1] < -1e-6) tFloor = Math.min(maxDist, -o[1] / d[1]);
  evs.sort((a, b) => a.t - b.t);

  const hits: BulletHit[] = [], impacts: Impact[] = [];
  let power = w.pen, dmg = w.dmg * dmgScale;
  let endT = tFloor, stopped = false;
  for (const e of evs) {
    if (e.t > tFloor) break;
    if (e.k === "p") {
      const g = e.g as Group;
      const dd = dmg * rangeDamage(w, e.t);
      hits.push({ id: e.id as string, group: g, dmg: dd * HIT_MULT[g], t: e.t, point: at(o, d, e.t) });
      power -= BODY_PEN_COST; dmg *= BODY_DMG_KEEP;
      if (power <= 0 || dmg < 4) { endT = e.t; stopped = true; break; }
    } else {
      const s = e.seg as WallSeg;
      impacts.push({ point: at(o, d, s.t0), normal: s.normal, kind: s.type === CRATE ? "wood" : "wall" });
      if (s.type !== CRATE || w.pen <= 0) { endT = s.t0; stopped = true; break; }
      const thick = Math.max(0.05, s.t1 - s.t0);
      power -= thick * WOOD_PEN_COST_PER_M * 2.2; dmg *= WOOD_DMG_KEEP;
      if (power <= 0 || dmg < 4) { endT = s.t0 + Math.min(thick, 0.3); stopped = true; break; }
      impacts.push({ point: at(o, d, s.t1), normal: [-s.normal[0], -s.normal[1], -s.normal[2]], kind: "exit" });
    }
  }
  if (!stopped && tFloor < maxDist) { const p = at(o, d, tFloor); impacts.push({ point: p, normal: [0, 1, 0], kind: "floor" }); endT = tFloor; }
  return { hits, impacts, end: at(o, d, endT), endT };
}

/** Linha de visão (sem penetração). Retorna true se livre. `blockers`: esferas de fumaça. */
export function lineOfSight(m: GameMap, a: V3, b: V3, smokes?: { x: number; y: number; z: number; r: number }[]): boolean {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return true;
  const d: V3 = [dx / len, dy / len, dz / len];
  if (raySegments(m, a, d, len).length) return false;
  if (smokes) for (const s of smokes) {
    const t = Math.max(0, Math.min(len, (s.x - a[0]) * d[0] + (s.y - a[1]) * d[1] + (s.z - a[2]) * d[2]));
    const px = a[0] + d[0] * t - s.x, py = a[1] + d[1] * t - s.y, pz = a[2] + d[2] * t - s.z;
    if (px * px + py * py + pz * pz < s.r * s.r) return false;
  }
  return true;
}

export function solidAt(m: GameMap, x: number, z: number, y = 0.5): boolean {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  if (!inMap(cx, cz)) return true;
  return cellHeight(m, cx, cz) > y;
}
export { N };

/** Aplica cone de imprecisão (graus) à direção, usando rng determinístico. */
export function applySpread(d: V3, deg: number, rng: () => number): V3 {
  if (deg <= 0) return d;
  const r = Math.tan((deg * Math.PI) / 180) * Math.sqrt(rng());
  const a = rng() * Math.PI * 2;
  // base ortonormal
  const up: V3 = Math.abs(d[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0];
  let rx = d[1] * up[2] - d[2] * up[1], ry = d[2] * up[0] - d[0] * up[2], rz = d[0] * up[1] - d[1] * up[0];
  const rl = Math.hypot(rx, ry, rz); rx /= rl; ry /= rl; rz /= rl;
  const ux = ry * d[2] - rz * d[1], uy = rz * d[0] - rx * d[2], uz = rx * d[1] - ry * d[0];
  const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
  const o: V3 = [d[0] + rx * ca + ux * sa, d[1] + ry * ca + uy * sa, d[2] + rz * ca + uz * sa];
  const l = Math.hypot(o[0], o[1], o[2]);
  return [o[0] / l, o[1] / l, o[2] / l];
}
