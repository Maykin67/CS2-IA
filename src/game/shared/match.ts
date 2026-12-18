// Regras da partida: rodadas, economia, bomba, compras. Usado offline (cliente) e online (servidor autoritativo).
import { GEAR, Team, WEAPONS, armorDamage } from "./weapons";

export type Phase = "freeze" | "live" | "planted" | "roundEnd" | "matchEnd";
export type Mode = "competitive" | "casual" | "deathmatch" | "training";

export interface MPlayer {
  id: string; name: string; team: Team; bot: boolean; alive: boolean; connected: boolean;
  hp: number; armor: number; helmet: boolean; kit: boolean; money: number;
  kills: number; deaths: number; assists: number; hs: number; score: number; mvp: number;
  primary: string | null; secondary: string; grenades: string[]; hasBomb: boolean;
  ping: number; respawnIn: number; spawn: number; roundKills: number; roundDmg: number;
  bought: { item: string; price: number }[];
  dmgFrom: Record<string, number>;
  skins?: Record<string, string>;
}

export interface Bomb { state: "none" | "carried" | "dropped" | "planted" | "defused" | "exploded"; x: number; y: number; z: number; site: "A" | "B" | ""; timer: number; carrier: string; planter: string }
export interface MatchCfg { mode: Mode; mapId: string; maxRounds: number; freeze: number; roundTime: number; bombTime: number; startMoney: number; friendlyFire: boolean; dmTime: number }
export type MEvent = { seq: number; t: string; [k: string]: unknown };

export function cfgFor(mode: Mode, mapId: string): MatchCfg {
  if (mode === "competitive") return { mode, mapId, maxRounds: 24, freeze: 15, roundTime: 115, bombTime: 40, startMoney: 800, friendlyFire: true, dmTime: 0 };
  if (mode === "casual") return { mode, mapId, maxRounds: 15, freeze: 10, roundTime: 135, bombTime: 40, startMoney: 1000, friendlyFire: false, dmTime: 0 };
  if (mode === "deathmatch") return { mode, mapId, maxRounds: 0, freeze: 0, roundTime: 0, bombTime: 40, startMoney: 16000, friendlyFire: false, dmTime: 300 };
  return { mode, mapId, maxRounds: 0, freeze: 0, roundTime: 0, bombTime: 40, startMoney: 16000, friendlyFire: false, dmTime: 0 };
}

export const MAX_MONEY = 16000;
const defPistol = (t: Team) => (t === "CT" ? "usp" : "glock");

export function newPlayer(id: string, name: string, team: Team, bot: boolean, money: number): MPlayer {
  return { id, name, team, bot, alive: false, connected: true, hp: 100, armor: 0, helmet: false, kit: false, money, kills: 0, deaths: 0, assists: 0, hs: 0, score: 0, mvp: 0, primary: null, secondary: defPistol(team), grenades: [], hasBomb: false, ping: 0, respawnIn: 0, spawn: 0, roundKills: 0, roundDmg: 0, bought: [], dmgFrom: {} };
}

export class Match {
  cfg: MatchCfg;
  players: MPlayer[] = [];
  phase: Phase = "freeze";
  timer = 0; elapsed = 0; round = 0;
  score = { CT: 0, T: 0 };
  streak = { CT: 0, T: 0 };
  bomb: Bomb = { state: "none", x: 0, y: 0, z: 0, site: "", timer: 0, carrier: "", planter: "" };
  seq = 0; events: MEvent[] = [];
  lastWinner: Team | "" = ""; lastReason = ""; winner: Team | "" | "draw" = "";
  started = false;
  private use: Record<string, { kind: string; prog: number; idle: number }> = {};
  private teamsSwapped = false;

  constructor(cfg: MatchCfg) { this.cfg = cfg; }

  emit(t: string, d: Record<string, unknown> = {}) {
    const e = { seq: ++this.seq, t, ...d } as MEvent;
    this.events.push(e);
    if (this.events.length > 500) this.events.shift();
    return e;
  }
  get(id: string) { return this.players.find((p) => p.id === id); }
  isRounds() { return this.cfg.mode === "competitive" || this.cfg.mode === "casual"; }
  isDM() { return this.cfg.mode === "deathmatch"; }
  buyTime() { return this.cfg.mode === "training" || this.cfg.mode === "deathmatch" || this.phase === "freeze" || (this.phase === "live" && this.elapsed < 20); }

  addPlayer(p: MPlayer) {
    if (this.get(p.id)) return;
    p.money = Math.min(p.money, MAX_MONEY);
    this.players.push(p);
    if (this.started && this.isDM()) this.respawn(p);
  }
  removePlayer(id: string) {
    const p = this.get(id);
    if (!p) return;
    if (p.hasBomb) this.dropBomb(p, 0, 0, 0);
    this.players = this.players.filter((q) => q.id !== id);
    if (this.started && this.isRounds() && (this.phase === "live" || this.phase === "planted")) this.checkElim();
  }

  start() {
    this.started = true;
    if (this.isRounds()) this.startRound();
    else {
      this.phase = "live"; this.timer = this.cfg.dmTime; this.elapsed = 0; this.round = 1;
      for (const p of this.players) this.respawn(p, true);
    }
  }

  respawn(p: MPlayer, first = false) {
    p.alive = true; p.hp = 100; p.respawnIn = 0; p.spawn = Math.floor(Math.random() * 1000);
    if (this.isDM() || this.cfg.mode === "training") { p.armor = 100; p.helmet = true; p.money = this.cfg.startMoney; if (!p.primary) p.primary = null; }
    this.emit("respawn", { id: p.id, spawn: p.spawn, first });
  }

  // ----------------- Rodadas -----------------
  startRound() {
    this.round++;
    const half = this.cfg.maxRounds / 2;
    if (this.round === half + 1 && !this.teamsSwapped) this.halftime();
    this.phase = "freeze"; this.timer = this.cfg.freeze; this.elapsed = 0;
    this.bomb = { state: "none", x: 0, y: 0, z: 0, site: "", timer: 0, carrier: "", planter: "" };
    this.use = {};
    const idxs: Record<string, number> = { CT: 0, T: 0 };
    const spawns: Record<string, number> = {};
    for (const p of this.players) {
      if (!p.alive || this.round === 1 || this.round === half + 1) {
        // morto na rodada anterior: perde equipamento
        if (!p.alive) { p.armor = 0; p.helmet = false; p.kit = false; p.primary = null; p.secondary = defPistol(p.team); p.grenades = []; }
      }
      p.alive = true; p.hp = 100; p.hasBomb = false; p.roundKills = 0; p.roundDmg = 0; p.bought = []; p.dmgFrom = {}; p.respawnIn = 0;
      if (p.team === "T") p.kit = false;
      p.spawn = idxs[p.team]++; spawns[p.id] = p.spawn;
      if (p.secondary !== defPistol(p.team) && WEAPONS[p.secondary]?.team !== "both" && WEAPONS[p.secondary]?.team !== p.team) p.secondary = defPistol(p.team);
      if (p.primary && WEAPONS[p.primary].team !== "both" && WEAPONS[p.primary].team !== p.team) p.primary = null;
    }
    const ts = this.players.filter((p) => p.team === "T");
    if (ts.length) { const c = ts[Math.floor(Math.random() * ts.length)]; c.hasBomb = true; this.bomb.state = "carried"; this.bomb.carrier = c.id; }
    this.emit("roundStart", { round: this.round, spawns, carrier: this.bomb.carrier });
  }

  halftime() {
    this.teamsSwapped = true;
    [this.score.CT, this.score.T] = [this.score.T, this.score.CT];
    [this.streak.CT, this.streak.T] = [0, 0];
    for (const p of this.players) {
      p.team = p.team === "CT" ? "T" : "CT";
      p.money = this.cfg.startMoney; p.armor = 0; p.helmet = false; p.kit = false; p.primary = null; p.secondary = defPistol(p.team); p.grenades = [];
    }
    this.emit("halftime", { score: { ...this.score } });
  }

  endRound(winner: Team, reason: string) {
    if (this.phase === "roundEnd" || this.phase === "matchEnd") return;
    this.phase = "roundEnd"; this.timer = 6; this.lastWinner = winner; this.lastReason = reason;
    this.score[winner]++;
    const loser: Team = winner === "CT" ? "T" : "CT";
    this.streak[winner] = Math.max(0, this.streak[winner] - 1);
    this.streak[loser] = Math.min(5, this.streak[loser] + 1);
    const lossBonus = 1400 + 500 * Math.max(0, this.streak[loser] - 1);
    const planted = this.bomb.state === "planted" || this.bomb.state === "exploded" || this.bomb.state === "defused";
    for (const p of this.players) {
      if (p.team === winner) p.money += reason === "time" && winner === "T" ? 3250 : 3250;
      else p.money += lossBonus + (p.team === "T" && planted ? 800 : 0);
      p.money = Math.min(MAX_MONEY, p.money);
      if (this.cfg.mode === "casual") p.money = Math.min(MAX_MONEY, p.money + 400);
    }
    // MVP: mais kills da equipe vencedora
    const w = this.players.filter((p) => p.team === winner).sort((a, b) => b.roundKills - a.roundKills)[0];
    if (w) { w.mvp++; }
    this.emit("roundEnd", { winner, reason, score: { ...this.score }, mvp: w?.id ?? "", loss: lossBonus });
    const need = this.cfg.maxRounds / 2 + 1;
    if (this.score.CT >= need || this.score.T >= need || this.round >= this.cfg.maxRounds) {
      this.winner = this.score.CT === this.score.T ? "draw" : this.score.CT > this.score.T ? "CT" : "T";
    }
  }

  checkElim() {
    if (!this.isRounds()) return;
    if (this.phase !== "live" && this.phase !== "planted") return;
    const ct = this.players.some((p) => p.team === "CT" && p.alive);
    const t = this.players.some((p) => p.team === "T" && p.alive);
    const hasCT = this.players.some((p) => p.team === "CT"), hasT = this.players.some((p) => p.team === "T");
    if (hasCT && !ct) this.endRound("T", "elim");
    else if (hasT && !t && this.phase === "live") this.endRound("CT", "elim");
  }

  // ----------------- Tick -----------------
  tick(dt: number) {
    if (!this.started || dt <= 0) return;
    if (this.isDM()) {
      this.timer -= dt; this.elapsed += dt;
      for (const p of this.players) if (!p.alive) { p.respawnIn -= dt; if (p.respawnIn <= 0) this.respawn(p); }
      if (this.timer <= 0 && this.phase !== "matchEnd") {
        this.phase = "matchEnd";
        const top = [...this.players].sort((a, b) => b.kills - a.kills)[0];
        this.emit("matchEnd", { winner: top?.id ?? "", dm: true });
      }
      return;
    }
    if (!this.isRounds()) return;
    for (const k of Object.keys(this.use)) { this.use[k].idle += dt; if (this.use[k].idle > 0.3) { this.emit("useCancel", { id: k, kind: this.use[k].kind }); delete this.use[k]; } }
    if (this.phase === "freeze") {
      this.timer -= dt;
      if (this.timer <= 0) { this.phase = "live"; this.timer = this.cfg.roundTime; this.elapsed = 0; this.emit("freezeEnd"); }
    } else if (this.phase === "live") {
      this.timer -= dt; this.elapsed += dt;
      if (this.timer <= 0) this.endRound("CT", "time");
    } else if (this.phase === "planted") {
      this.elapsed += dt;
      this.bomb.timer -= dt;
      if (this.bomb.timer <= 0) { this.bomb.state = "exploded"; this.emit("explode", { x: this.bomb.x, z: this.bomb.z, site: this.bomb.site }); this.endRound("T", "explode"); }
    } else if (this.phase === "roundEnd") {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.winner) { this.phase = "matchEnd"; this.emit("matchEnd", { winner: this.winner, score: { ...this.score } }); }
        else this.startRound();
      }
    }
  }

  // ----------------- Compras -----------------
  canBuy(p: MPlayer, item: string): { ok: boolean; reason: string } {
    if (!p.alive) return { ok: false, reason: "Você está morto" };
    if (!this.buyTime()) return { ok: false, reason: "Tempo de compra acabou" };
    const w = WEAPONS[item]; const g = GEAR.find((x) => x.id === item);
    const price = w ? w.price : g ? g.price : -1;
    if (price < 0 || item === "knife" || item === "c4") return { ok: false, reason: "Item inválido" };
    const team = w ? w.team : g!.team;
    if (team !== "both" && team !== p.team) return { ok: false, reason: "Indisponível para sua equipe" };
    if (p.money < price) return { ok: false, reason: "Dinheiro insuficiente" };
    if (item === "kevlar" && p.armor >= 100) return { ok: false, reason: "Já possui colete" };
    if (item === "kevlar_helmet" && p.armor >= 100 && p.helmet) return { ok: false, reason: "Já possui colete e capacete" };
    if (item === "defuse" && p.kit) return { ok: false, reason: "Já possui kit" };
    if (w && w.slot === 0 && p.primary === item) return { ok: false, reason: "Já equipado" };
    if (w && w.slot === 1 && p.secondary === item) return { ok: false, reason: "Já equipado" };
    if (w && w.slot === 3) {
      const cnt = p.grenades.length;
      if (cnt >= 4) return { ok: false, reason: "Máximo de granadas" };
      const same = p.grenades.filter((x) => x === item).length;
      const lim = item === "flash" ? 2 : 1;
      const fire = (item === "molotov" || item === "incendiary") && p.grenades.some((x) => x === "molotov" || x === "incendiary");
      if (same >= lim || fire) return { ok: false, reason: "Limite do item atingido" };
    }
    return { ok: true, reason: "" };
  }

  buy(id: string, item: string) {
    const p = this.get(id); if (!p) return { ok: false, reason: "?" };
    const c = this.canBuy(p, item);
    if (!c.ok) return c;
    const w = WEAPONS[item]; const g = GEAR.find((x) => x.id === item);
    const price = w ? w.price : g!.price;
    p.money -= price;
    if (item === "kevlar") p.armor = 100;
    else if (item === "kevlar_helmet") { p.armor = 100; p.helmet = true; }
    else if (item === "defuse") p.kit = true;
    else if (w!.slot === 0) p.primary = item;
    else if (w!.slot === 1) p.secondary = item;
    else if (w!.slot === 3) p.grenades.push(item);
    p.bought.push({ item, price });
    this.emit("buy", { id, item });
    return { ok: true, reason: "" };
  }

  refund(id: string, item: string) {
    const p = this.get(id); if (!p || !this.buyTime()) return false;
    const i = p.bought.findIndex((b) => b.item === item);
    if (i < 0) return false;
    const b = p.bought.splice(i, 1)[0];
    p.money = Math.min(MAX_MONEY, p.money + b.price);
    const w = WEAPONS[item];
    if (item === "kevlar") p.armor = 0;
    else if (item === "kevlar_helmet") { p.armor = 0; p.helmet = false; }
    else if (item === "defuse") p.kit = false;
    else if (w.slot === 0 && p.primary === item) p.primary = null;
    else if (w.slot === 1 && p.secondary === item) p.secondary = defPistol(p.team);
    else if (w.slot === 3) { const gi = p.grenades.indexOf(item); if (gi >= 0) p.grenades.splice(gi, 1); }
    return true;
  }

  // ----------------- Dano -----------------
  hurt(victimId: string, attackerId: string, rawDmg: number, group: string, weaponId: string, extra: Record<string, unknown> = {}) {
    const v = this.get(victimId), a = this.get(attackerId);
    if (!v || !v.alive) return { killed: false, hp: 0 };
    if (this.phase === "freeze" && this.isRounds()) return { killed: false, hp: v.hp };
    if (a && a.team === v.team && a.id !== v.id && !this.cfg.friendlyFire) return { killed: false, hp: v.hp };
    const w = WEAPONS[weaponId];
    let hpD = rawDmg, arD = 0;
    if (w) [hpD, arD] = armorDamage(rawDmg, w.armor, v.armor, group, v.helmet);
    else if (weaponId === "he" || weaponId === "bomb" || weaponId === "fire") { if (v.armor > 0) { hpD = rawDmg * 0.5; arD = (rawDmg - hpD) * 0.5; } }
    hpD = Math.max(1, Math.round(hpD));
    v.armor = Math.max(0, v.armor - Math.round(arD));
    if (v.armor <= 0) v.helmet = false;
    const dealt = Math.min(v.hp, hpD);
    v.hp -= hpD;
    if (a && a.id !== v.id) { v.dmgFrom[a.id] = (v.dmgFrom[a.id] ?? 0) + dealt; a.roundDmg += dealt; }
    this.emit("hurt", { victim: v.id, attacker: attackerId, dmg: hpD, hp: Math.max(0, v.hp), group, weapon: weaponId, ...extra });
    if (v.hp <= 0) { this.kill(v, a, weaponId, group, extra); return { killed: true, hp: 0 }; }
    return { killed: false, hp: v.hp };
  }

  kill(v: MPlayer, a: MPlayer | undefined, weaponId: string, group: string, extra: Record<string, unknown> = {}) {
    if (!v.alive) return;
    v.alive = false; v.hp = 0; v.deaths++;
    if (this.isDM()) v.respawnIn = 2.5;
    let assist = "";
    for (const [id, d] of Object.entries(v.dmgFrom)) if (d >= 40 && id !== a?.id) { const as = this.get(id); if (as && as.team !== v.team) { as.assists++; assist = id; } }
    const w = WEAPONS[weaponId];
    if (a && a.id !== v.id) {
      if (a.team === v.team) { a.money = Math.max(0, a.money - 300); a.kills = Math.max(0, a.kills - 1); a.score -= 1; }
      else {
        a.kills++; a.roundKills++; a.score += 2; if (group === "head") a.hs++;
        a.money = Math.min(MAX_MONEY, a.money + (w ? w.reward : 300));
      }
    }
    if (v.hasBomb) this.dropBomb(v, ((extra.x as number) ?? 0), ((extra.y as number) ?? 0), ((extra.z as number) ?? 0));
    this.emit("kill", { victim: v.id, killer: a?.id ?? "", assist, weapon: weaponId, hs: group === "head", group, ...extra });
    this.checkElim();
  }

  // ----------------- Bomba -----------------
  dropBomb(p: MPlayer, x: number, y: number, z: number) {
    p.hasBomb = false; this.bomb.state = "dropped"; this.bomb.carrier = ""; this.bomb.x = x; this.bomb.y = y; this.bomb.z = z;
    this.emit("bombDrop", { x, y, z });
  }
  pickBomb(id: string) {
    const p = this.get(id);
    if (!p || p.team !== "T" || !p.alive || this.bomb.state !== "dropped") return;
    p.hasBomb = true; this.bomb.state = "carried"; this.bomb.carrier = id;
    this.emit("bombPick", { id });
  }
  /** Chamado a cada frame enquanto o jogador segura E. site = zona A/B atual (plant) ou "" */
  useBomb(id: string, dt: number, site: "A" | "B" | "", bx: number, by: number, bz: number) {
    const p = this.get(id);
    if (!p || !p.alive || this.phase === "freeze") return 0;
    dt = Math.min(dt, 0.2);
    if (p.team === "T" && p.hasBomb && this.phase === "live" && site) {
      const u = (this.use[id] ??= { kind: "plant", prog: 0, idle: 0 });
      if (u.prog === 0) this.emit("plantStart", { id, x: bx, z: bz });
      u.idle = 0; u.prog += dt;
      if (u.prog >= 3.2) {
        delete this.use[id];
        p.hasBomb = false; this.bomb = { state: "planted", x: bx, y: by, z: bz, site, timer: this.cfg.bombTime, carrier: "", planter: id };
        this.phase = "planted"; this.timer = this.cfg.bombTime; this.elapsed = 0;
        p.money = Math.min(MAX_MONEY, p.money + 300); p.score += 3;
        this.emit("plant", { id, site, x: bx, y: by, z: bz });
      }
      return Math.min(1, u.prog / 3.2);
    }
    if (p.team === "CT" && this.phase === "planted" && this.bomb.state === "planted") {
      const need = p.kit ? 5 : 10;
      const u = (this.use[id] ??= { kind: "defuse", prog: 0, idle: 0 });
      if (u.prog === 0) this.emit("defuseStart", { id, kit: p.kit });
      u.idle = 0; u.prog += dt;
      if (u.prog >= need && this.bomb.timer > 0) {
        delete this.use[id];
        this.bomb.state = "defused"; p.money = Math.min(MAX_MONEY, p.money + 300); p.score += 3;
        this.emit("defuse", { id });
        this.endRound("CT", "defuse");
      }
      return Math.min(1, u.prog / need);
    }
    return 0;
  }
  useProgress(id: string) { const u = this.use[id]; return u ? u.prog : 0; }

  snapshot() {
    return {
      cfg: this.cfg, phase: this.phase, timer: this.timer, elapsed: this.elapsed, round: this.round, score: this.score,
      streak: this.streak, bomb: this.bomb, lastWinner: this.lastWinner, lastReason: this.lastReason, winner: this.winner,
      players: this.players, seq: this.seq, started: this.started,
    };
  }
}
export type MatchView = ReturnType<Match["snapshot"]>;
