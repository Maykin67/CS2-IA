"use client";
import * as THREE from "three";
import { CharacterMesh, Flinch, Ragdoll, newFlinch, NP } from "./character";
import type { GameMap } from "./shared/maps";
import type { MPlayer, Mode } from "./shared/match";
import type { Team } from "./shared/weapons";
import type { Profile } from "./data";
import type { NetSession } from "./net";
import type { BotBrain } from "./bots";

export interface NB { t: number; pos: THREE.Vector3; yaw: number; pitch: number; cr: number }
export interface WS { ammo: number; reserve: number }

export class Actor {
  id: string; local: boolean; bot: boolean; remote: boolean;
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); yaw = 0; pitch = 0; crouch = 0; onGround = true; speed = 0; phase = 0; stepAcc = 0; seedT = Math.random() * 20;
  mesh: CharacterMesh; flinch: Flinch = newFlinch();
  pts: THREE.Vector3[] = Array.from({ length: NP }, () => new THREE.Vector3()); prev: THREE.Vector3[] = Array.from({ length: NP }, () => new THREE.Vector3());
  rag: Ragdoll | null = null; deathAt = 0;
  ws: Record<string, WS> = {}; cur = "knife"; last = ""; drawEnd = 0; nextFire = 0; reloading = false; reloadEnd = 0; shellT = 0; recoilIdx = 0; lastShot = -9; seq = 0;
  punch = new THREE.Vector2(); scoped = false; keep = new Set<string>(); primed = false; primedAlt = false;
  jumpedAt = 0; jumpPress = 0; landPenalty = 0; wish = new THREE.Vector3(); wantWalk = false; wantCrouch = false; wantJump = false;
  kickT = 0; slash = 0; recent: { t: number; point: THREE.Vector3; dir: THREE.Vector3; dv: number; group: string }[] = [];
  blindUntil = 0; ai: BotBrain | null = null; netBuf: NB[] = []; netW = "knife"; netF = false; netSc = false; netSp = 0; netAir = false;
  constructor(public p: MPlayer, local: boolean, bot: boolean, public map: GameMap) {
    this.id = p.id; this.local = local; this.bot = bot; this.remote = !local && !bot;
    this.mesh = new CharacterMesh(p.team, Math.floor(Math.random() * 3));
    this.cur = "knife";
  }
  get alive() { return this.p.alive && !this.rag; }
  set alive(_v: boolean) { /* derivado */ }
  get team(): Team { return this.p.team; }
}

export interface HudState {
  alive: boolean; hp: number; armor: number; helmet: boolean; kit: boolean; money: number; team: Team; name: string;
  weapon: { id: string; name: string; type: string; ammo: number; reserve: number; mag: number; reloading: boolean; reloadProg: number; zoom: boolean } | null;
  slots: { id: string; name: string; slot: number; cur: boolean; count: number }[];
  phase: string; timer: number; round: number; score: { CT: number; T: number }; aliveCT: number; aliveT: number;
  bomb: { state: string; site: string; timer: number }; hasBomb: boolean; canUse: string; useProg: number; usingKind: string;
  killfeed: { t: number; killer: string; victim: string; w: string; hs: boolean; wb: boolean; mine: boolean; me: boolean }[]; msgs: string[]; buyOpen: boolean; buyLeft: number;
  mates: { name: string; money: number; alive: boolean; primary: string | null; secondary: string; hp: number }[];
  scoreboard: { id: string; name: string; team: Team; kills: number; deaths: number; assists: number; score: number; mvp: number; money: number; alive: boolean; ping: number; bot: boolean; hs: number; me: boolean }[];
  hit: { head: boolean; kill: boolean } | null; dmg: { ang: number; a: number }[]; flash: number; hurt: number; scoped: boolean; spread: number; speed: number; loc: string; fps: number; ping: number;
  mode: string; map: string; roundResult: { winner: Team | ""; reason: string } | null; spectating: string; locked: boolean; matchEnd: boolean; shake: number; online: boolean; recoilIdx: number; round1: number; maxRounds: number; canBuy: boolean;
}

export interface EndResult { result: "win" | "loss" | "draw"; scoreCT: number; scoreT: number; kills: number; deaths: number; assists: number; hs: number; mode: string; mapId: string; team: Team; score: HudState["scoreboard"] }

export interface GameOpts {
  canvas: HTMLCanvasElement; radar: { current: HTMLCanvasElement | null }; mode: Mode; mapId: string; team: Team; difficulty: number; profile: Profile; net?: NetSession; short?: boolean;
  onHud: (h: HudState) => void; onEnd: (r: EndResult) => void; onLock: (l: boolean) => void; onBuy: (b: boolean) => void; onStat?: (k: string, v: number) => void; onTrainingToggle?: () => void;
}
