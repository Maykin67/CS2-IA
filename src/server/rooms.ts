// Servidor de salas multiplayer (autoritativo para dano, economia, rodadas e bomba).
import { Match, MPlayer, cfgFor, newPlayer, Mode } from "@/game/shared/match";
import { WEAPONS, calcSpread, cycle, mulberry32 } from "@/game/shared/weapons";
import { HB, Target, V3, applySpread, hitboxes, lineOfSight, resolveBullet } from "@/game/shared/trace";
import { getMap } from "@/game/shared/maps";
import type { Team } from "@/game/shared/weapons";

interface Hist { t: number; pos: V3; yaw: number; cr: number }
export interface NetPlayer {
  id: string; name: string; team: Team; host: boolean; last: number;
  pos: V3; yaw: number; pitch: number; cr: number; wid: string; air: boolean; scoped: boolean; firing: boolean; speed: number;
  hist: Hist[]; lastShot: number; teleport: boolean; ping: number;
}
interface Fire { x: number; z: number; until: number; owner: string; next: number }
export interface Room {
  code: string; name: string; mapId: string; mode: Mode; max: number; status: "lobby" | "playing";
  players: Map<string, NetPlayer>; match: Match | null; lastTick: number; created: number; fires: Fire[]; priv: boolean; lastExpl: number;
}

const g = globalThis as unknown as { __rooms?: Map<string, Room>; __invites?: Map<string, { from: string; fromName: string; code: string; ts: number }[]>; __pidRoom?: Map<string, string>; __loop?: boolean };
export type Invite = { from: string; fromName: string; code: string; ts: number };
export const rooms: Map<string, Room> = (g.__rooms ??= new Map<string, Room>());
export const invites: Map<string, Invite[]> = (g.__invites ??= new Map<string, Invite[]>());
export const pidRoom: Map<string, string> = (g.__pidRoom ??= new Map<string, string>());

const now = () => Date.now() / 1000;
const rcode = () => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 5; i++) s += c[Math.floor(Math.random() * c.length)]; return s; };

function ensureLoop() {
  if (g.__loop) return;
  g.__loop = true;
  setInterval(() => { for (const r of rooms.values()) tickRoom(r); }, 50);
}

export function tickRoom(r: Room) {
  const t = now();
  const dt = Math.min(0.25, t - r.lastTick);
  r.lastTick = t;
  // remove players inativos
  for (const p of [...r.players.values()]) if (t - p.last > 10) removeFromRoom(r, p.id);
  if (!rooms.has(r.code)) return;
  if (r.match && r.status === "playing") {
    r.match.tick(dt);
    for (const ev of r.match.events.slice(-12)) {
      if (ev.t === "explode" && ev.seq > r.lastExpl) {
        r.lastExpl = ev.seq;
        for (const p of r.players.values()) {
          const d = Math.hypot(p.pos[0] - (ev.x as number), p.pos[2] - (ev.z as number));
          const dmg = 500 * Math.exp(-(d * d) / (2 * 9 * 9));
          if (dmg > 1 && r.match.get(p.id)?.alive) r.match.hurt(p.id, "", dmg, "chest", "bomb", { x: p.pos[0], y: p.pos[1] + 1, z: p.pos[2], dx: (p.pos[0] - (ev.x as number)) / (d + 0.1), dy: 0.6, dz: (p.pos[2] - (ev.z as number)) / (d + 0.1), force: 22 });
        }
      }
    }
    for (const ev of r.match.events.slice(-30)) {
      if (ev.t === "roundStart" || ev.t === "respawn") for (const p of r.players.values()) p.teleport = true;
    }
    // fogo (molotov)
    for (const f of r.fires) {
      if (t >= f.next) {
        f.next = t + 0.5;
        for (const p of r.players.values()) {
          const mp = r.match.get(p.id);
          if (!mp?.alive) continue;
          if (Math.hypot(p.pos[0] - f.x, p.pos[2] - f.z) < 3) r.match.hurt(p.id, f.owner, 7, "chest", "fire", { x: p.pos[0], y: p.pos[1] + 1, z: p.pos[2], dx: 0, dy: 1, dz: 0, force: 0.5 });
        }
      }
    }
    r.fires = r.fires.filter((f) => f.until > t);
  }
  if (r.players.size === 0 || t - r.created > 60 * 60 * 5) rooms.delete(r.code);
}

export function removeFromRoom(r: Room, pid: string) {
  const p = r.players.get(pid);
  if (!p) return;
  r.players.delete(pid);
  pidRoom.delete(pid);
  r.match?.removePlayer(pid);
  if (p.host) { const n = [...r.players.values()][0]; if (n) n.host = true; }
  if (r.players.size === 0) rooms.delete(r.code);
}

function teamCounts(r: Room) { let ct = 0, t = 0; for (const p of r.players.values()) p.team === "CT" ? ct++ : t++; return { ct, t }; }

export function createRoom(pid: string, name: string, mapId: string, mode: Mode, roomName: string, priv: boolean) {
  ensureLoop();
  leaveAll(pid);
  let code = rcode(); while (rooms.has(code)) code = rcode();
  const r: Room = { code, name: roomName || `${name}'s sala`, mapId, mode, max: mode === "deathmatch" ? 16 : 10, status: "lobby", players: new Map(), match: null, lastTick: now(), created: now(), fires: [], priv, lastExpl: 0 };
  rooms.set(code, r);
  joinRoom(pid, name, code, true);
  return r;
}

export function leaveAll(pid: string) {
  const c = pidRoom.get(pid);
  if (c) { const r = rooms.get(c); if (r) removeFromRoom(r, pid); }
}

export function joinRoom(pid: string, name: string, code: string, host = false): Room | string {
  ensureLoop();
  const r = rooms.get(code.toUpperCase());
  if (!r) return "Sala não encontrada";
  if (r.players.has(pid)) { r.players.get(pid)!.last = now(); return r; }
  if (r.players.size >= r.max) return "Sala cheia";
  leaveAll(pid);
  const c = teamCounts(r);
  const team: Team = c.ct <= c.t ? "CT" : "T";
  const p: NetPlayer = { id: pid, name, team, host, last: now(), pos: [0, 0, 0], yaw: 0, pitch: 0, cr: 0, wid: "knife", air: false, scoped: false, firing: false, speed: 0, hist: [], lastShot: 0, teleport: true, ping: 0 };
  r.players.set(pid, p);
  pidRoom.set(pid, r.code);
  if (r.match && r.status === "playing") {
    const mp = newPlayer(pid, name, team, false, r.match.cfg.startMoney);
    if (r.match.round > 1 && r.match.isRounds()) { mp.money = 1500; }
    r.match.addPlayer(mp);
  }
  return r;
}

export function setTeam(r: Room, pid: string, team: Team) {
  const p = r.players.get(pid); if (!p || r.status !== "lobby") return;
  p.team = team;
}

export function startRoom(r: Room, pid: string) {
  const p = r.players.get(pid);
  if (!p || !p.host || r.status !== "lobby") return false;
  const m = new Match(cfgFor(r.mode, r.mapId));
  for (const q of r.players.values()) m.addPlayer(newPlayer(q.id, q.name, q.team, false, m.cfg.startMoney));
  r.match = m; r.status = "playing";
  m.start();
  return true;
}

export function publicRooms() {
  return [...rooms.values()].filter((r) => !r.priv).map((r) => ({ code: r.code, name: r.name, mapId: r.mapId, mode: r.mode, players: r.players.size, max: r.max, status: r.status }));
}

export function lobbyInfo(r: Room) {
  return { code: r.code, name: r.name, mapId: r.mapId, mode: r.mode, status: r.status, max: r.max, players: [...r.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, host: p.host })) };
}

interface ShotIn { w: string; o: V3; d: V3; seed: number; lag: number; alt?: boolean; n: number }
export interface SyncIn {
  st?: { pos: V3; yaw: number; pitch: number; cr: number; wid: string; air: boolean; sc: boolean; fire: boolean; sp: number };
  shots?: ShotIn[];
  acts?: { t: string; [k: string]: unknown }[];
  since: number; ping?: number;
}

function rewound(p: NetPlayer, t: number): { pos: V3; yaw: number; cr: number } {
  const h = p.hist;
  if (!h.length) return { pos: p.pos, yaw: p.yaw, cr: p.cr };
  if (t >= h[h.length - 1].t) { const l = h[h.length - 1]; return l; }
  for (let i = h.length - 1; i > 0; i--) {
    if (h[i - 1].t <= t) {
      const a = h[i - 1], b = h[i], f = (t - a.t) / Math.max(1e-4, b.t - a.t);
      return { pos: [a.pos[0] + (b.pos[0] - a.pos[0]) * f, a.pos[1] + (b.pos[1] - a.pos[1]) * f, a.pos[2] + (b.pos[2] - a.pos[2]) * f], yaw: b.yaw, cr: b.cr };
    }
  }
  return h[0];
}

function processShot(r: Room, p: NetPlayer, s: ShotIn) {
  const m = r.match!;
  const mp = m.get(p.id);
  if (!mp || !mp.alive) return;
  if (m.isRounds() && m.phase !== "live" && m.phase !== "planted") return;
  const w = WEAPONS[s.w];
  if (!w) return;
  const owns = w.id === "knife" || w.id === mp.primary || w.id === mp.secondary;
  if (!owns) return;
  const t = now();
  const minGap = w.id === "knife" ? 0.3 : cycle(w) * 0.7;
  if (t - p.lastShot < minGap) return;
  const since = t - p.lastShot;
  p.lastShot = t;
  const eye: V3 = [p.pos[0], p.pos[1] + (p.cr > 0.5 ? 1.2 : 1.62), p.pos[2]];
  const o: V3 = Math.hypot(s.o[0] - eye[0], s.o[1] - eye[1], s.o[2] - eye[2]) < 1.5 ? s.o : eye;
  const dl = Math.hypot(...s.d); if (dl < 0.5) return;
  const d0: V3 = [s.d[0] / dl, s.d[1] / dl, s.d[2] / dl];
  const lag = Math.max(0, Math.min(0.28, (s.lag || 0) / 1000));
  const targets: Target[] = [];
  for (const q of r.players.values()) {
    if (q.id === p.id) continue;
    const mq = m.get(q.id); if (!mq?.alive) continue;
    const rw = rewound(q, t - lag);
    targets.push({ id: q.id, hb: hitboxes(rw.pos, rw.yaw, rw.cr) as HB[] });
  }
  if (w.type === "knife") {
    const res = resolveBullet(m.cfg.mapId ? getMap(r.mapId) : getMap("dust2"), { ...w, pen: 0 }, o, d0, targets, 2.3);
    const h = res.hits[0];
    if (h) {
      const v = r.players.get(h.id)!;
      const fwd: V3 = [-Math.sin(v.yaw), 0, -Math.cos(v.yaw)];
      const back = fwd[0] * d0[0] + fwd[2] * d0[2] > 0.5;
      const dmg = back ? 180 : s.alt ? 65 : 40;
      m.hurt(h.id, p.id, dmg, "chest", "knife", { x: h.point[0], y: h.point[1], z: h.point[2], dx: d0[0], dy: d0[1], dz: d0[2], force: 5 });
    }
    m.emit("knife", { id: p.id, alt: !!s.alt });
    return;
  }
  const map = getMap(r.mapId);
  const sp = calcSpread(w, p.speed, p.air, p.cr > 0.5, p.scoped, since);
  const rng = mulberry32(s.seed | 0);
  const pellets = Math.min(w.pellets, 12);
  const trails: unknown[] = [];
  for (let i = 0; i < pellets; i++) {
    const d = applySpread(d0, sp, rng);
    const res = resolveBullet(map, w, o, d, targets, 120, 1);
    trails.push({ e: res.end, imp: res.impacts.slice(0, 4).map((q) => [q.point, q.normal, q.kind]) });
    let first = true; let wood = false;
    for (const h of res.hits) {
      wood = res.impacts.some((im) => im.kind === "wood" && im.point && Math.hypot(im.point[0] - o[0], im.point[2] - o[2]) < h.t);
      m.hurt(h.id, p.id, h.dmg, h.group, w.id, { x: h.point[0], y: h.point[1], z: h.point[2], dx: d[0], dy: d[1], dz: d[2], force: w.force / Math.sqrt(pellets) * (first ? 1 : 0.6), wb: wood, pen: !first });
      first = false;
    }
  }
  m.emit("shot", { id: p.id, w: w.id, o, tr: trails });
}

function throwNade(r: Room, p: NetPlayer, a: Record<string, unknown>) {
  const m = r.match!; const mp = m.get(p.id);
  if (!mp?.alive) return;
  const kind = a.kind as string;
  const i = mp.grenades.indexOf(kind);
  if (i < 0) return;
  mp.grenades.splice(i, 1);
  m.emit("nade", { id: p.id, kind, p: a.p, v: a.v });
}

function nadeBoom(r: Room, p: NetPlayer, a: Record<string, unknown>) {
  const m = r.match!;
  const kind = a.kind as string; const pos = a.p as V3;
  if (!pos || !Array.isArray(pos)) return;
  const map = getMap(r.mapId);
  if (kind === "he") {
    for (const q of r.players.values()) {
      const mq = m.get(q.id); if (!mq?.alive) continue;
      const c: V3 = [q.pos[0], q.pos[1] + 1, q.pos[2]];
      const dist = Math.hypot(c[0] - pos[0], c[1] - pos[1], c[2] - pos[2]);
      if (dist > 7 || !lineOfSight(map, [pos[0], pos[1] + 0.3, pos[2]], c)) continue;
      const dmg = 98 * Math.max(0, 1 - dist / 7) ** 1.3;
      if (dmg >= 1) m.hurt(q.id, p.id, dmg, "chest", "he", { x: c[0], y: c[1], z: c[2], dx: (c[0] - pos[0]) / (dist + 0.01), dy: 0.6, dz: (c[2] - pos[2]) / (dist + 0.01), force: 14 * Math.max(0.2, 1 - dist / 7) });
    }
  } else if (kind === "molotov" || kind === "incendiary") {
    r.fires.push({ x: pos[0], z: pos[2], until: now() + 7, owner: p.id, next: now() });
  }
  m.emit("boom", { kind, p: pos, id: p.id });
}

export function syncRoom(r: Room, pid: string, inp: SyncIn) {
  const p = r.players.get(pid);
  if (!p) return null;
  const t = now();
  const dt = Math.max(0.001, t - p.last);
  p.last = t;
  if (inp.ping !== undefined) p.ping = inp.ping;
  const m = r.match;
  if (inp.st) {
    const s = inp.st;
    const mp = m?.get(pid);
    const frozen = m && m.isRounds() && m.phase === "freeze";
    if (!m || (mp && mp.alive)) {
      const dist = Math.hypot(s.pos[0] - p.pos[0], s.pos[2] - p.pos[2]);
      const lim = 14 * Math.min(dt, 0.5) + 1.2;
      if (p.teleport || dist < lim) {
        p.speed = p.teleport ? 0 : dist / dt;
        if (!(frozen && !p.teleport)) { p.pos = s.pos; }
        p.teleport = false;
      } else {
        const k = lim / dist;
        p.pos = [p.pos[0] + (s.pos[0] - p.pos[0]) * k, s.pos[1], p.pos[2] + (s.pos[2] - p.pos[2]) * k];
      }
    }
    p.yaw = s.yaw; p.pitch = s.pitch; p.cr = s.cr; p.wid = s.wid; p.air = s.air; p.scoped = s.sc; p.firing = s.fire;
    p.hist.push({ t, pos: p.pos, yaw: p.yaw, cr: p.cr });
    while (p.hist.length > 40 || (p.hist.length && t - p.hist[0].t > 1.2)) p.hist.shift();
  }
  if (m && r.status === "playing") {
    if (inp.shots) for (const s of inp.shots.slice(0, 6)) processShot(r, p, s);
    if (inp.acts) for (const a of inp.acts.slice(0, 12)) {
      if (a.t === "buy") m.buy(pid, a.item as string);
      else if (a.t === "refund") m.refund(pid, a.item as string);
      else if (a.t === "use") {
        const site = (a.site as "A" | "B" | "") || "";
        m.useBomb(pid, Math.min(0.2, Number(a.dt) || 0.05), site, p.pos[0], p.pos[1], p.pos[2]);
      } else if (a.t === "pickbomb") {
        if (m.bomb.state === "dropped" && Math.hypot(m.bomb.x - p.pos[0], m.bomb.z - p.pos[2]) < 2.5) m.pickBomb(pid);
      } else if (a.t === "nade") throwNade(r, p, a);
      else if (a.t === "boom") nadeBoom(r, p, a);
      else if (a.t === "fall") { const mp = m.get(pid); if (mp?.alive) m.hurt(pid, pid, Math.min(60, Number(a.dmg) || 10), "leg", "fall", { x: p.pos[0], y: p.pos[1], z: p.pos[2], dx: 0, dy: 1, dz: 0, force: 0 }); }
      else if (a.t === "drop") { /* sem drop de armas nesta versão */ }
    }
    const mp = m.get(pid);
    if (mp) mp.ping = p.ping;
    // bomba largada: posição acompanha chão
  }
  const snap = m
    ? (() => {
        const s = m.snapshot();
        return { ...s, players: s.players.map((q) => ({ ...q, bought: [], dmgFrom: {} })) };
      })()
    : null;
  return {
    ts: t, lobby: lobbyInfo(r), match: snap,
    events: m ? m.events.filter((e) => e.seq > inp.since) : [],
    players: [...r.players.values()].filter((q) => q.id !== pid).map((q) => ({ id: q.id, p: q.pos, y: q.yaw, pt: q.pitch, c: q.cr, w: q.wid, f: q.firing, sc: q.scoped, sp: q.speed, a: q.air })),
  };
}
