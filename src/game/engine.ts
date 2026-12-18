"use client";
// Motor do jogo: renderização, movimentação estilo CS, armas/recoil, partida, ragdolls, granadas, bomba, rede e HUD.
import * as THREE from "three";
import { audio } from "./audio";
import { Actor, GameOpts, HudState } from "./actor";
import { Effects } from "./effects";
import { Ragdoll, poseSkeleton, flinchHit, decayFlinch, P as BP } from "./character";
import { BotBrain, botNames } from "./bots";
import { ViewModel } from "./vm";
import { getEnv } from "./weaponModels";
import { Match, MPlayer, cfgFor, newPlayer, MEvent } from "./shared/match";
import { CELL, GameMap, H_CRATE, H_LOW, H_WALL, CRATE, LOW, WALL, Z_A, Z_B, Z_CT, Z_T, cellCenter, cellHeight, getMap, idx, inMap, N, worldToCell, zoneAt, calloutAt } from "./shared/maps";
import { Team, WEAPONS, calcSpread, cycle, mulberry32, patternAt, WDef } from "./shared/weapons";
import { EYE_CROUCH, EYE_H, RADIUS, V3, applySpread, hitboxes, lineOfSight, resolveBullet, Target } from "./shared/trace";
import { NetSession, NetSnap } from "./net";
import { knifeFor, glovesFor, skinFor } from "./store";
import { SKINS } from "./data";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dirOf = (yaw: number, pitch: number): V3 => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

interface Nade { kind: string; pos: THREE.Vector3; vel: THREE.Vector3; t: number; fuse: number; owner: string; mesh: THREE.Object3D; done: boolean; rest: number; local: boolean; spin: THREE.Vector3 }
export interface Noise { x: number; z: number; r: number; team: Team | "x"; t: number; id: string }

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, repeat = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

export class Game {
  o: GameOpts; map: GameMap; settings: GameOpts["profile"]["settings"];
  renderer!: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(90, 16 / 9, 0.05, 220);
  vm = new ViewModel(); fx!: Effects; sun!: THREE.DirectionalLight;
  match: Match | null = null; mv!: ReturnType<Match["snapshot"]>; evSeq = 0; cfg: ReturnType<typeof cfgFor>;
  actors: Actor[] = []; me!: Actor; time = 0; running = false; paused = false; raf = 0; last = 0; acc = 0;
  keys = new Set<string>(); pressed = new Set<string>(); mdx = 0; mdy = 0; lookDx = 0; lookDy = 0; locked = false; fireHeld = false; firePressed = false; altPressed = false; altHeld = false;
  noises: Noise[] = []; nades: Nade[] = []; fireZones: { x: number; z: number; until: number; owner: string; next: number }[] = [];
  net: NetSession | null = null; lastSnapAt = 0; netLag = 0.1; killfeed: { t: number; text: string; killer: string; victim: string; w: string; hs: boolean; wb: boolean; mine: boolean; me: boolean }[] = [];
  msgs: { t: number; text: string }[] = []; buyOpen = false; hudT = 0; radarT = 0; radarBase!: HTMLCanvasElement; fps = 60; fpsAcc = 0; fpsN = 0;
  hit = { t: 0, head: false, kill: false }; dmgInd: { t: number; ang: number }[] = []; flashT = 0; flashMax = 1; shake = 0; hurtFlash = 0; landT = 0;
  bombMesh: THREE.Object3D | null = null; bombBeep = 0; useProg = 0; usingKind = ""; scopeLevel = 0; curLoc = "";
  intel = { A: -99, B: -99, ex: 0, ez: 0, planted: false, plan: "A" as "A" | "B" | "split", route: 0, tPlanSite: "A" as "A" | "B" };
  spectate: Actor | null = null; deathAt = 0; roundResult: { winner: Team | ""; reason: string } | null = null; endSent = false; stats = { shots: 0, hits: 0, wb: 0, knife: 0, awp: 0, defuses: 0, plants: 0, aces: 0 };
  walls: THREE.Mesh[] = []; ragdolls: Actor[] = []; lastEnemyInfo = 0; netSeq = 0; pendingSpawn = false; lastBuyMsg = "";
  smokeBlock = false; yawVel = 0; spawnedPools = new Set<string>(); trainingBots: Actor[] = []; lastStateSend = 0; zoomT = 0; reloadSoundFor = "";

  constructor(o: GameOpts) {
    this.o = o; this.map = getMap(o.mapId); this.settings = o.profile.settings;
    this.cfg = o.net ? { ...cfgFor(o.mode, o.mapId) } : cfgFor(o.mode, o.mapId);
    if (o.short) this.cfg.maxRounds = 8;
  }

  // ---------------------------------------------------------------- setup
  async init() {
    const s = this.settings, T = this.map.theme;
    const q = s.video.quality;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.o.canvas, antialias: s.video.msaa && q !== "low", powerPreference: "high-performance" });
    this.renderer.autoClear = false; this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = s.video.shadows > 0; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(T.sky); this.scene.fog = new THREE.Fog(T.fog, 40, q === "low" ? 90 : 170);
    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x8a7a5a, 1.05)); this.scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    this.sun = new THREE.DirectionalLight(T.sun, 2.4); this.sun.position.set(40, 70, 20); this.sun.castShadow = s.video.shadows > 0;
    const ss = [0, 1024, 2048, 4096][s.video.shadows] || 1024; this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.buildMap();
    this.fx = new Effects(this.scene, this.map, this.cam, s.video.decals); this.fx.setScale(s.video.particles, s.video.decals);
    this.vm.init(this.renderer); getEnv(this.renderer);
    this.applySettings();
    this.resize();
    this.setupInput();
    // partida
    if (this.o.net) this.initOnline(); else this.initOffline();
    this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }

  applySettings() {
    const s = this.settings;
    audio.setVol(s.audio);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * s.video.scale);
    this.fx?.setScale(s.video.particles, s.video.decals);
  }
  resize() {
    const c = this.o.canvas; const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.vFov(this.settings.fov, w / h); this.cam.updateProjectionMatrix();
    this.vm.resize(w / h, this.vFov(this.settings.vmFov, w / h));
  }
  vFov(hfov: number, _aspect: number) { return (2 * Math.atan(Math.tan(rad(hfov) / 2) / (4 / 3)) * 180) / Math.PI; }

  private boxUV(g: THREE.BoxGeometry, w: number, h: number, d: number, s = 3) {
    const uv = g.attributes.uv as THREE.BufferAttribute; const sc: [number, number][] = [[d / s, h / s], [d / s, h / s], [w / s, d / s], [w / s, d / s], [w / s, h / s], [w / s, h / s]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * sc[f][0], uv.getY(i) * sc[f][1]); }
  }
  buildMap() {
    const m = this.map, T = m.theme;
    const floorTex = canvasTex(1024, 1024, (x) => {
      x.fillStyle = T.floor; x.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 9000; i++) { x.fillStyle = Math.random() < 0.5 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.05)"; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 5, 2 + Math.random() * 5); }
      for (let z = 0; z < N; z++) for (let c = 0; c < N; c++) { const zn = m.zone[idx(c, z)]; if (m.type[idx(c, z)] === WALL) continue; if (zn === Z_A) { x.fillStyle = T.siteA; x.fillRect(c * 16, z * 16, 16, 16); } else if (zn === Z_B) { x.fillStyle = T.siteB; x.fillRect(c * 16, z * 16, 16, 16); } else if (zn === Z_T) { x.fillStyle = "rgba(180,120,40,.22)"; x.fillRect(c * 16, z * 16, 16, 16); } else if (zn === Z_CT) { x.fillStyle = "rgba(60,110,200,.22)"; x.fillRect(c * 16, z * 16, 16, 16); } }
      x.strokeStyle = "rgba(0,0,0,.05)"; x.lineWidth = 1; for (let i = 0; i <= N; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 1024); x.moveTo(0, i * 16); x.lineTo(1024, i * 16); x.stroke(); }
      x.font = "bold 150px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "rgba(230,60,40,.5)";
      x.fillText("A", m.sites.A.x * 16 + 8, m.sites.A.z * 16 + 8); x.fillText("B", m.sites.B.x * 16 + 8, m.sites.B.z * 16 + 8);
    }, false);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(N * CELL, N * CELL), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((N * CELL) / 2, 0, (N * CELL) / 2); floor.receiveShadow = true; this.scene.add(floor);
    const wallTex = (c1: string, c2: string, brick: boolean) => canvasTex(256, 256, (x) => {
      x.fillStyle = c1; x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { x.fillStyle = Math.random() < 0.5 ? "rgba(0,0,0,.06)" : "rgba(255,255,255,.07)"; x.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 8, 2 + Math.random() * 6); }
      if (brick) { x.strokeStyle = c2; x.lineWidth = 2; for (let r = 0; r < 8; r++) { x.beginPath(); x.moveTo(0, r * 32); x.lineTo(256, r * 32); x.stroke(); for (let c = 0; c < 4; c++) { x.beginPath(); const o = r % 2 ? 32 : 0; x.moveTo(c * 64 + o, r * 32); x.lineTo(c * 64 + o, r * 32 + 32); x.stroke(); } } }
      else { x.strokeStyle = "rgba(0,0,0,.09)"; x.lineWidth = 3; for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(Math.random() * 256, 0); x.lineTo(Math.random() * 256, 256); x.stroke(); } }
    });
    const mk = (map: THREE.Texture, color = 0xffffff) => new THREE.MeshStandardMaterial({ map, color, roughness: 0.95, flatShading: true });
    const wA = mk(wallTex(T.wall, T.wall2, false)), wB = mk(wallTex(T.wall2, T.wall, true)), top = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.wall).multiplyScalar(1.15), roughness: 1 });
    const crateTex = canvasTex(256, 256, (x) => { x.fillStyle = T.crate; x.fillRect(0, 0, 256, 256); x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = 6; x.strokeRect(3, 3, 250, 250); for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(0, i * 51); x.lineTo(256, i * 51); x.lineWidth = 2; x.stroke(); } x.beginPath(); x.moveTo(0, 0); x.lineTo(256, 256); x.moveTo(256, 0); x.lineTo(0, 256); x.lineWidth = 8; x.stroke(); });
    const crateM = mk(crateTex), lowTex = canvasTex(128, 128, (x) => { x.fillStyle = "#8d8d86"; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},.08)`; x.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); } x.fillStyle = T.accent; x.fillRect(0, 0, 128, 12); });
    const lowM = mk(lowTex);
    const done = new Uint8Array(N * N);
    for (const typ of [WALL, CRATE, LOW]) {
      done.fill(0);
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        if (done[idx(x, z)] || m.type[idx(x, z)] !== typ) continue;
        let w = 1; while (x + w < N && !done[idx(x + w, z)] && m.type[idx(x + w, z)] === typ && (typ === WALL || w < 2)) w++;
        let h = 1; outer: while (z + h < N && (typ === WALL || h < 2)) { for (let k = 0; k < w; k++) if (done[idx(x + k, z + h)] || m.type[idx(x + k, z + h)] !== typ) break outer; h++; }
        for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) done[idx(x + b, z + a)] = 1;
        const H = typ === WALL ? H_WALL : typ === CRATE ? H_CRATE : H_LOW;
        const g = new THREE.BoxGeometry(w * CELL, H, h * CELL); this.boxUV(g, w * CELL, H, h * CELL, typ === WALL ? 3.5 : 1.6);
        const side = typ === WALL ? ((x * 7 + z * 13) % 3 === 0 ? wB : wA) : typ === CRATE ? crateM : lowM;
        const mesh = new THREE.Mesh(g, typ === WALL ? [side, side, top, side, side, side] : side);
        mesh.position.set((x + w / 2) * CELL, H / 2, (z + h / 2) * CELL); mesh.castShadow = true; mesh.receiveShadow = true; this.scene.add(mesh);
        if (typ === WALL && (x + z) % 3 === 0) { const trim = new THREE.Mesh(new THREE.BoxGeometry(w * CELL + 0.1, 0.18, h * CELL + 0.1), new THREE.MeshStandardMaterial({ color: T.accent, roughness: 0.8 })); trim.position.set((x + w / 2) * CELL, 3.3, (z + h / 2) * CELL); this.scene.add(trim); }
      }
    }
    // base do radar
    const rc = document.createElement("canvas"); rc.width = rc.height = 256; const rx = rc.getContext("2d")!;
    rx.fillStyle = "#1b2230"; rx.fillRect(0, 0, 256, 256);
    for (let z = 0; z < N; z++) for (let c = 0; c < N; c++) { const t = m.type[idx(c, z)], zn = m.zone[idx(c, z)]; if (t === WALL) continue; rx.fillStyle = t === CRATE ? "#6b5a3a" : t === LOW ? "#59616d" : zn === Z_A || zn === Z_B ? "#4a5a74" : "#3a465a"; rx.fillRect(c * 4, z * 4, 4, 4); }
    rx.font = "bold 28px sans-serif"; rx.fillStyle = "rgba(255,255,255,.35)"; rx.textAlign = "center"; rx.textBaseline = "middle"; rx.fillText("A", m.sites.A.x * 4 + 2, m.sites.A.z * 4 + 2); rx.fillText("B", m.sites.B.x * 4 + 2, m.sites.B.z * 4 + 2);
    this.radarBase = rc;
    this.bombMesh = null;
  }

  // ---------------------------------------------------------------- partida
  initOffline() {
    const o = this.o, mode = o.mode;
    this.match = new Match(this.cfg); const pl = o.profile;
    const myTeam = o.team;
    const me = newPlayer("me", pl.name, myTeam, false, this.cfg.startMoney);
    this.applyLoadout(me);
    this.match.addPlayer(me); this.me = this.addActor(me, true, false);
    const names = botNames();
    const per = mode === "deathmatch" ? 0 : 5;
    const nT = mode === "deathmatch" ? 8 : mode === "training" ? 0 : per, nCT = mode === "deathmatch" || mode === "training" ? 0 : per;
    let ally = 0, enemy = 0;
    const enemyTeam: Team = myTeam === "CT" ? "T" : "CT";
    const allyN = (myTeam === "CT" ? nCT : nT) - 1, enemyN = myTeam === "CT" ? nT : nCT;
    if (mode === "deathmatch") { for (let i = 0; i < 8; i++) { const b = newPlayer("bot" + i, names[i], enemyTeam, true, this.cfg.startMoney); this.match.addPlayer(b); this.addActor(b, false, true); } }
    else { for (; ally < allyN; ally++) { const b = newPlayer("bota" + ally, names[ally], myTeam, true, this.cfg.startMoney); this.match.addPlayer(b); this.addActor(b, false, true); } for (; enemy < enemyN; enemy++) { const b = newPlayer("bote" + enemy, names[5 + enemy], enemyTeam, true, this.cfg.startMoney); this.match.addPlayer(b); this.addActor(b, false, true); } }
    this.match.start(); this.mv = this.match.snapshot();
    this.consumeEvents();
    if (mode === "training") { this.say("Modo treino: use o painel de comandos (T) para criar alvos."); this.match.respawn(this.match.get("me")!, true); this.consumeEvents(); }
  }
  applyLoadout(p: MPlayer) {
    const lo = this.o.profile.loadout[p.team];
    p.secondary = lo.pistol || p.secondary;
    if (WEAPONS[p.secondary] && WEAPONS[p.secondary].team !== "both" && WEAPONS[p.secondary].team !== p.team) p.secondary = p.team === "CT" ? "usp" : "glock";
  }
  initOnline() {
    this.net = this.o.net!; this.mv = { cfg: this.cfg, phase: "freeze", timer: 0, elapsed: 0, round: 0, score: { CT: 0, T: 0 }, streak: { CT: 0, T: 0 }, bomb: { state: "none", x: 0, y: 0, z: 0, site: "", timer: 0, carrier: "", planter: "" }, lastWinner: "", lastReason: "", winner: "", players: [], seq: 0, started: false };
    this.net.getState = () => this.me?.alive ? { pos: [this.me.pos.x, this.me.pos.y, this.me.pos.z], yaw: this.me.yaw, pitch: this.me.pitch, cr: +this.me.crouch.toFixed(2), wid: this.me.cur, air: !this.me.onGround, sc: this.scopeLevel > 0, fire: this.fireHeld && !!this.me.p, sp: Math.hypot(this.me.vel.x, this.me.vel.z) } : this.me ? { pos: [this.me.pos.x, this.me.pos.y, this.me.pos.z], yaw: this.me.yaw, pitch: this.me.pitch, cr: 0, wid: "knife", air: false, sc: false, fire: false, sp: 0 } : null;
    this.net.onSnap = (s) => this.onNetSnap(s);
    this.net.onLost = () => this.say("Conexão com o servidor perdida");
    const pl = this.o.profile;
    const first = newPlayer(pl.id, pl.name, this.o.team, false, 800); this.me = this.addActor(first, true, false); this.me.p = first; this.me.alive = false;
    this.net.start();
  }
  addActor(p: MPlayer, local: boolean, bot: boolean): Actor {
    const a = new Actor(p, local, bot, this.map);
    if (bot) a.ai = new BotBrain(this.o.difficulty, a);
    a.mesh.group.visible = !local; this.scene.add(a.mesh.group); this.actors.push(a); return a;
  }
  removeActor(a: Actor) { this.scene.remove(a.mesh.group); this.actors = this.actors.filter((x) => x !== a); this.ragdolls = this.ragdolls.filter((x) => x !== a); }

  onNetSnap(s: NetSnap) {
    this.lastSnapAt = performance.now();
    if (!s.match) return;
    this.mv = s.match as unknown as typeof this.mv; this.cfg = s.match.cfg as typeof this.cfg;
    const ids = new Set<string>();
    for (const p of this.mv.players) {
      ids.add(p.id); let a = this.actors.find((x) => x.id === p.id);
      if (!a) { a = this.addActor(p, p.id === this.o.profile.id, false); if (p.id === this.o.profile.id) this.me = a; a.mesh.setVisible(p.id !== this.o.profile.id); }
      a.p = p;
    }
    for (const a of [...this.actors]) if (!ids.has(a.id)) this.removeActor(a);
    const nowT = performance.now();
    for (const r of s.players) { const a = this.actors.find((x) => x.id === r.id); if (a) { a.netBuf.push({ t: nowT, pos: V(r.p[0], r.p[1], r.p[2]), yaw: r.y, pitch: r.pt, cr: r.c }); a.netW = r.w; a.netF = r.f; a.netSc = r.sc; a.netSp = r.sp; a.netAir = r.a; while (a.netBuf.length > 12) a.netBuf.shift(); } }
    for (const e of s.events) if (e.seq > this.evSeq) { this.evSeq = e.seq; this.handleEvent(e); }
    this.mv.players.forEach((p) => { const a = this.actors.find((x) => x.id === p.id); if (a) { a.p = p; if (a.alive !== p.alive && !a.local && !p.alive && !a.rag) { /* morte tratada por evento */ } } });
  }

  // ---------------------------------------------------------------- entrada
  private kd = (e: KeyboardEvent) => {
    if (!this.running) return;
    const guard = this.locked || this.buyOpen;
    if (guard && (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code) || e.code === "Tab" || e.code === "Backspace" || e.code === "Space" || e.code === "Slash" || e.code === "Quote")) e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code); this.pressed.add(e.code);
    const K = this.settings.keys;
    if (e.code === K.buy && this.locked) { this.toggleBuy(); }
    if (e.code === "KeyT" && this.o.mode === "training") this.o.onTrainingToggle?.();
  };
  private ku = (e: KeyboardEvent) => { this.keys.delete(e.code); };
  private md = (e: MouseEvent) => {
    if (!this.locked) return;
    e.preventDefault(); this.keys.add("Mouse" + e.button); this.pressed.add("Mouse" + e.button);
    if (e.button === 0) { this.fireHeld = true; this.firePressed = true; }
    if (e.button === 2) { this.altHeld = true; this.altPressed = true; }
  };
  private mu = (e: MouseEvent) => { this.keys.delete("Mouse" + e.button); if (e.button === 0) this.fireHeld = false; if (e.button === 2) this.altHeld = false; };
  private mm = (e: MouseEvent) => { if (!this.locked) return; this.mdx += e.movementX; this.mdy += e.movementY; };
  private wheel = (e: WheelEvent) => { if (!this.locked) return; e.preventDefault(); this.cycleWeapon(e.deltaY > 0 ? 1 : -1); };
  private plc = () => {
    const l = document.pointerLockElement === this.o.canvas; this.locked = l;
    if (!l) { this.keys.clear(); this.fireHeld = false; this.altHeld = false; if (!this.o.net) this.paused = !this.buyOpen && !this.endSent; }
    else this.paused = false;
    this.o.onLock(l);
  };
  private ctx = (e: Event) => e.preventDefault();
  private unload = (e: BeforeUnloadEvent) => { if (this.running && !this.endSent) { e.preventDefault(); e.returnValue = ""; } };
  private rs = () => this.resize();
  setupInput() {
    window.addEventListener("keydown", this.kd, true); window.addEventListener("keyup", this.ku, true);
    window.addEventListener("mousedown", this.md, true); window.addEventListener("mouseup", this.mu, true); window.addEventListener("mousemove", this.mm, true);
    window.addEventListener("wheel", this.wheel, { passive: false, capture: true }); window.addEventListener("contextmenu", this.ctx); window.addEventListener("beforeunload", this.unload);
    document.addEventListener("pointerlockchange", this.plc); window.addEventListener("resize", this.rs);
  }
  async requestLock() {
    audio.resume();
    try { await (this.o.canvas.requestPointerLock as unknown as (o?: object) => Promise<void> | void)({ unadjustedMovement: this.settings.rawInput }); } catch { try { this.o.canvas.requestPointerLock(); } catch { /* */ } }
    try { const kb = (navigator as unknown as { keyboard?: { lock: (k?: string[]) => Promise<void> } }).keyboard; if (kb && document.fullscreenElement) await kb.lock(); } catch { /* */ }
  }
  dispose() {
    this.running = false; cancelAnimationFrame(this.raf); this.net?.stop();
    window.removeEventListener("keydown", this.kd, true); window.removeEventListener("keyup", this.ku, true); window.removeEventListener("mousedown", this.md, true); window.removeEventListener("mouseup", this.mu, true); window.removeEventListener("mousemove", this.mm, true);
    window.removeEventListener("wheel", this.wheel, true); window.removeEventListener("contextmenu", this.ctx); window.removeEventListener("beforeunload", this.unload); document.removeEventListener("pointerlockchange", this.plc); window.removeEventListener("resize", this.rs);
    if (document.pointerLockElement) document.exitPointerLock();
    this.renderer.dispose();
  }
  down(act: string) { return this.keys.has(this.settings.keys[act]); }
  was(act: string) { return this.pressed.has(this.settings.keys[act]); }

  // ---------------------------------------------------------------- loop
  frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const cap = this.settings.video.fpsCap; if (cap > 0 && now - this.last < 1000 / cap - 1) return;
    let dt = (now - this.last) / 1000; this.last = now; dt = Math.min(dt, 0.05);
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
    if (!this.paused) {
      this.acc += dt; let n = 0;
      while (this.acc >= 1 / 64 && n < 4) { this.tick(1 / 64); this.acc -= 1 / 64; n++; }
      if (n === 4) this.acc = 0;
    }
    this.render(dt);
    this.pressed.clear(); this.firePressed = false; this.altPressed = false;
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.08; this.o.onHud(this.buildHud()); }
    this.radarT -= dt; if (this.radarT <= 0) { this.radarT = 0.05; this.drawRadar(); }
  };

  tick(dt: number) {
    this.time += dt;
    if (this.match) { this.match.tick(dt); this.mv = this.match.snapshot(); this.consumeEvents(); }
    this.handleLook();
    const me = this.me;
    if (me && me.alive) this.localUpdate(me, dt);
    for (const a of this.actors) {
      if (a.local) continue;
      if (a.ai && a.alive) { a.ai.update(this, dt); this.moveActor(a, dt); this.recoilRecover(a, dt); this.reloadTick(a); }
      else if (a.remote) this.interpRemote(a);
      this.updateActorVisual(a, dt);
    }
    if (me) this.updateActorVisual(me, dt);
    this.updateNades(dt); this.updateBomb(dt); this.updateFire(dt);
    this.noises = this.noises.filter((n) => this.time - n.t < 0.6);
    for (const r of this.ragdolls) if (r.rag) { r.rag.step(dt); if (r.rag.asleep && !this.spawnedPools.has(r.id + r.deathAt)) { this.spawnedPools.add(r.id + r.deathAt); this.fx.bloodPool(r.rag.p[BP.PELVIS], 1.2); } }
    if (this.ragdolls.length > this.settings.video.ragdolls) { const old = this.ragdolls.shift()!; old.mesh.setVisible(false); old.rag = null; }
    this.cleanup();
    this.shake = Math.max(0, this.shake - dt * 4); this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6); this.flashT = Math.max(0, this.flashT - dt); this.landT = Math.max(0, this.landT - dt * 4);
    this.msgs = this.msgs.filter((m) => this.time - m.t < 4); this.killfeed = this.killfeed.filter((k) => this.time - k.t < 6); this.dmgInd = this.dmgInd.filter((d) => this.time - d.t < 1.6);
    if (this.o.mode === "training" && me && !me.alive && this.time - me.deathAt > 2) { this.match!.respawn(this.match!.get("me")!); this.consumeEvents(); }
    this.checkEnd();
  }
  cleanup() { /* reservado */ }

  consumeEvents() {
    if (!this.match) return;
    for (const e of this.match.events) if (e.seq > this.evSeq) { this.evSeq = e.seq; this.handleEvent(e); }
  }

  say(text: string) { this.msgs.push({ t: this.time, text }); if (this.msgs.length > 5) this.msgs.shift(); }

  // ---------------------------------------------------------------- spawn e equipamentos
  spawnPoint(a: Actor): [number, number] {
    const m = this.map, list = m.spawns[a.p.team];
    if (this.cfg.mode === "deathmatch" || this.cfg.mode === "training") {
      let best: [number, number] = [list[0][0], list[0][1]], bd = -1;
      for (let i = 0; i < 30; i++) { const cx = 4 + Math.floor(Math.random() * (N - 8)), cz = 4 + Math.floor(Math.random() * (N - 8)); if (m.type[idx(cx, cz)] !== 0) continue; let md = 999; for (const e of this.actors) if (e !== a && e.alive) md = Math.min(md, Math.hypot(e.pos.x - cellCenter(cx), e.pos.z - cellCenter(cz))); if (md > bd) { bd = md; best = [cx, cz]; } }
      return best;
    }
    return list[a.p.spawn % list.length];
  }
  placeAtSpawn(a: Actor) {
    const [cx, cz] = this.spawnPoint(a); a.pos.set(cellCenter(cx), 0, cellCenter(cz)); a.vel.set(0, 0, 0); a.onGround = true;
    const tx = (N * CELL) / 2 - a.pos.x, tz = (N * CELL) / 2 - a.pos.z; a.yaw = Math.atan2(-tx, -tz); a.pitch = 0; a.crouch = 0;
    a.netBuf = [];
  }
  resetActor(a: Actor) {
    a.alive = true; a.rag = null; a.mesh.setVisible(!a.local); a.flinch = a.flinch; a.recent = []; a.blindUntil = 0; a.recoilIdx = 0; a.punch.set(0, 0); a.reloading = false;
    a.alive = a.p.alive; this.placeAtSpawn(a); this.ensureWeapons(a, true); a.ai?.reset(this);
    this.ragdolls = this.ragdolls.filter((r) => r !== a);
  }
  ensureWeapons(a: Actor, fresh = false) {
    const p = a.p; const list: string[] = [];
    if (p.primary) list.push(p.primary); list.push(p.secondary, "knife"); for (const g of new Set(p.grenades)) list.push(g); if (p.hasBomb) list.push("c4");
    for (const id of list) if (!a.ws[id] || (fresh && !a.keep.has(id))) { const w = WEAPONS[id]; a.ws[id] = { ammo: w.mag, reserve: w.reserve }; }
    for (const k of Object.keys(a.ws)) if (!list.includes(k)) delete a.ws[k];
    a.keep = new Set(list);
    if (!list.includes(a.cur) || fresh) this.switchTo(a, p.primary ?? p.secondary, true);
  }
  inv(a: Actor): string[] { const p = a.p; const l: string[] = []; if (p.primary) l.push(p.primary); l.push(p.secondary, "knife"); const g = [...new Set(p.grenades)]; l.push(...g); if (p.hasBomb) l.push("c4"); return l; }
  switchTo(a: Actor, id: string, instant = false) {
    if (!WEAPONS[id] || a.cur === id && !instant) return;
    if (!this.inv(a).includes(id)) return;
    a.last = a.cur; a.cur = id; a.reloading = false; a.recoilIdx = 0; a.scoped = false;
    const w = WEAPONS[id]; a.drawEnd = this.time + (instant ? 0.5 : w.draw); a.nextFire = Math.max(a.nextFire, a.drawEnd);
    if (a.local) { this.setVm(a); this.scopeLevel = 0; audio.deploy(); }
  }
  setVm(a: Actor) {
    const p = this.o.profile; const id = a.cur; let ref: string | null = null, wear = 0.1, vid = id;
    if (id === "knife") { const k = knifeFor(p, a.p.team); if (k.kind !== "knife") { vid = "knife_" + k.kind; ref = k.ref; wear = k.wear; } }
    else { const s = skinFor(p, id); if (s) { ref = s.ref; wear = s.wear; } }
    this.vm.setWeapon(vid, ref, wear, glovesFor(p, a.p.team), a.p.team);
  }
  cycleWeapon(d: number) { const a = this.me; if (!a?.alive) return; const l = this.inv(a); const i = l.indexOf(a.cur); this.switchTo(a, l[(i + d + l.length) % l.length]); }
  slotWeapon(a: Actor, n: number) {
    const p = a.p; let id: string | null = null;
    if (n === 1) id = p.primary ?? p.secondary; else if (n === 2) id = p.secondary; else if (n === 3) id = "knife";
    else if (n === 4) { const g = [...new Set(p.grenades)]; if (!g.length) return; const i = g.indexOf(a.cur); id = g[(i + 1) % g.length]; }
    else if (n === 5) id = p.hasBomb ? "c4" : null;
    if (id) this.switchTo(a, id);
  }

  // ---------------------------------------------------------------- compras
  toggleBuy(force?: boolean) {
    const b = force ?? !this.buyOpen; if (b && !this.canBuyNow()) { this.say("Fora do período de compra"); return; }
    this.buyOpen = b; this.o.onBuy(b);
    if (b) { document.exitPointerLock(); this.paused = false; } else this.requestLock();
  }
  canBuyNow() { return !!this.me?.alive && (this.match ? this.match.buyTime() : this.mv.phase === "freeze" || (this.mv.phase === "live" && this.mv.elapsed < 20) || this.cfg.mode === "deathmatch" || this.cfg.mode === "training"); }
  buy(item: string) {
    const a = this.me; if (!a) return { ok: false, reason: "" };
    if (this.match) {
      const r = this.match.buy(a.id, item); this.consumeEvents(); this.mv = this.match.snapshot();
      if (r.ok) { audio.ui("buy"); this.ensureWeapons(a); const w = WEAPONS[item]; if (w && w.slot === 0) this.switchTo(a, item); else if (w && w.slot === 1 && !a.p.primary) this.switchTo(a, item); } else audio.ui("error");
      return r;
    }
    const c = this.mv.players.find((p) => p.id === a.id);
    this.net?.queueAct({ t: "buy", item }); audio.ui("buy");
    void c; setTimeout(() => this.ensureWeapons(a), 300); setTimeout(() => { const w = WEAPONS[item]; if (w && w.slot === 0) this.switchTo(a, item); }, 400);
    return { ok: true, reason: "" };
  }
  refund(item: string) { if (this.match) { const ok = this.match.refund(this.me.id, item); this.mv = this.match.snapshot(); if (ok) { audio.ui("tick"); this.ensureWeapons(this.me); } return ok; } this.net?.queueAct({ t: "refund", item }); return true; }
  quickBuy() {
    const lo = this.o.profile.loadout[this.me.p.team]; const t = this.me.p.team; const m = this.me.p.money;
    const order = m >= 3700 ? [lo.rifle, "kevlar_helmet", t === "CT" ? "defuse" : "", "smoke", "flash", "he"] : m >= 2000 ? [lo.smg, "kevlar"] : [lo.pistol, "kevlar"];
    for (const it of order) if (it) this.buy(it);
  }

  // ---------------------------------------------------------------- olhar e movimento
  handleLook() {
    const a = this.me; this.lookDx = this.mdx; this.lookDy = this.mdy;
    if (a && a.alive && this.locked && !this.buyOpen) {
      let sens = this.settings.sens * 0.022 * (Math.PI / 180);
      if (this.scopeLevel > 0) sens *= this.settings.zoomSens / this.zoomFactor();
      a.yaw -= this.mdx * sens; a.pitch += (this.settings.invert ? 1 : -1) * this.mdy * sens;
      a.pitch = clamp(a.pitch, rad(-89), rad(89));
    }
    this.mdx = 0; this.mdy = 0;
  }
  zoomFactor() { const w = WEAPONS[this.me.cur]; return w?.zoom.length ? w.zoom[Math.min(this.scopeLevel, w.zoom.length) - 1] ?? 1 : 1; }

  floorAt(x: number, z: number, y: number) { const cx = worldToCell(x), cz = worldToCell(z); const H = inMap(cx, cz) ? cellHeight(this.map, cx, cz) : H_WALL; return H <= y + 0.45 ? H : 0; }
  pushOut(a: Actor): boolean {
    let hit = false; const p = a.pos;
    for (let it = 0; it < 2; it++) {
      const cx = worldToCell(p.x), cz = worldToCell(p.z);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz; const H = inMap(x, z) ? cellHeight(this.map, x, z) : H_WALL; if (H <= p.y + 0.45) continue;
        const x0 = x * CELL, x1 = x0 + CELL, z0 = z * CELL, z1 = z0 + CELL;
        const qx = clamp(p.x, x0, x1), qz = clamp(p.z, z0, z1); let ddx = p.x - qx, ddz = p.z - qz; const d = Math.hypot(ddx, ddz);
        if (d >= RADIUS) continue;
        hit = true;
        if (d < 1e-5) { const l = p.x - x0, r = x1 - p.x, t = p.z - z0, b = z1 - p.z, mn = Math.min(l, r, t, b); if (mn === l) p.x = x0 - RADIUS; else if (mn === r) p.x = x1 + RADIUS; else if (mn === t) p.z = z0 - RADIUS; else p.z = z1 + RADIUS; }
        else { ddx /= d; ddz /= d; p.x = qx + ddx * RADIUS; p.z = qz + ddz * RADIUS; }
      }
    }
    return hit;
  }
  /** Movimento estilo Quake/CS: atrito, aceleração, ar com cap de 0.76m/s, bhop, counter-strafe. */
  moveActor(a: Actor, dt: number) {
    const w = WEAPONS[a.cur]; const maxSpeed = (w?.speed ?? 6.2) * (a.crouch > 0.5 ? 0.34 : a.wantWalk ? 0.52 : 1);
    a.crouch += ((a.wantCrouch ? 1 : 0) - a.crouch) * Math.min(1, dt * 12);
    const wish = a.wish; const wl = Math.hypot(wish.x, wish.z); const wd = wl > 0 ? V(wish.x / wl, 0, wish.z / wl) : V();
    const wishSpeed = maxSpeed * Math.min(1, wl);
    const old = a.pos.clone();
    if (a.onGround && a.wantJump) { a.vel.y = 7.4; a.onGround = false; a.jumpedAt = this.time; a.jumpPress = -10; this.noise(a, 14); }
    if (a.onGround) {
      const sp = Math.hypot(a.vel.x, a.vel.z);
      if (sp > 0.01) { const control = Math.max(sp, 2.0); const drop = control * 5.2 * dt; const ns = Math.max(sp - drop, 0) / sp; a.vel.x *= ns; a.vel.z *= ns; }
      if (wl > 0) { const cur = a.vel.x * wd.x + a.vel.z * wd.z; const add = wishSpeed - cur; if (add > 0) { const as = Math.min(5.5 * dt * maxSpeed, add); a.vel.x += wd.x * as; a.vel.z += wd.z * as; } }
    } else {
      a.vel.y -= 20.3 * dt;
      if (wl > 0) { const cur = a.vel.x * wd.x + a.vel.z * wd.z; const add = Math.min(wishSpeed, 0.76) - cur; if (add > 0) { const as = Math.min(12 * dt * wishSpeed, add); a.vel.x += wd.x * as; a.vel.z += wd.z * as; } }
    }
    a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt; a.pos.y += a.vel.y * dt;
    const pushed = this.pushOut(a);
    if (pushed) { const rx = (a.pos.x - old.x) / dt, rz = (a.pos.z - old.z) / dt; if (Math.hypot(rx, rz) < Math.hypot(a.vel.x, a.vel.z)) { a.vel.x = rx; a.vel.z = rz; } }
    const fl = this.floorAt(a.pos.x, a.pos.z, a.pos.y);
    if (a.pos.y <= fl + 1e-4) {
      if (!a.onGround && a.vel.y < -3) { const fallSpeed = -a.vel.y; if (a.local) { this.landT = Math.min(1, fallSpeed / 8); audio.land(); } this.noise(a, 16); a.landPenalty = this.time; if (fallSpeed > 14.5 && !this.o.net) this.match?.hurt(a.id, a.id, (fallSpeed - 14) * 9, "leg", "fall", { x: a.pos.x, y: a.pos.y, z: a.pos.z, dx: 0, dy: 1, dz: 0, force: 0 }); else if (fallSpeed > 14.5) this.net?.queueAct({ t: "fall", dmg: (fallSpeed - 14) * 9 }); }
      a.pos.y = fl; a.vel.y = 0; a.onGround = true;
    } else a.onGround = false;
    // limites do mapa
    a.pos.x = clamp(a.pos.x, 0.5, N * CELL - 0.5); a.pos.z = clamp(a.pos.z, 0.5, N * CELL - 0.5);
    const sp = Math.hypot(a.vel.x, a.vel.z); a.speed = sp;
    // passos
    if (a.onGround && sp > 0.5) {
      a.phase += sp * dt * 2.3; a.stepAcc += sp * dt;
      if (a.stepAcc > 2.0) { a.stepAcc = 0; if (!a.wantWalk && a.crouch < 0.5 && sp > maxSpeed * 0.55) { this.noise(a, 20, true); audio.step(a.local ? undefined : { x: a.pos.x, z: a.pos.z }, a.local ? 0.7 : 1); } }
    } else if (sp < 0.2) a.phase += dt * 0.4;
    a.wantJump = false;
  }
  noise(a: Actor, r: number, step = false) { this.noises.push({ x: a.pos.x, z: a.pos.z, r, team: a.p.team, t: this.time, id: a.id }); void step; }

  localUpdate(a: Actor, dt: number) {
    const frozen = this.mv.phase === "freeze" && this.cfg.mode !== "deathmatch" && this.cfg.mode !== "training";
    const ctl = this.locked && !this.buyOpen;
    let f = 0, s = 0;
    if (ctl && !frozen) { if (this.down("forward")) f++; if (this.down("back")) f--; if (this.down("right")) s++; if (this.down("left")) s--; }
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    a.wish.set((fx * f + rx * s), 0, (fz * f + rz * s)); const l = Math.hypot(a.wish.x, a.wish.z); if (l > 1) a.wish.multiplyScalar(1 / l);
    a.wantWalk = ctl && this.down("walk"); a.wantCrouch = ctl && this.down("crouch"); if (ctl && this.was("jump")) a.jumpPress = this.time;
    a.wantJump = ctl && !frozen && this.time - a.jumpPress < 0.09;
    this.moveActor(a, dt);
    // pegar bomba
    const b = this.mv.bomb;
    if (b.state === "dropped" && a.p.team === "T" && Math.hypot(b.x - a.pos.x, b.z - a.pos.z) < 1.8) { if (this.match) { this.match.pickBomb(a.id); this.ensureWeapons(a); } else if (this.time - this.lastEnemyInfo > 0.5) { this.net?.queueAct({ t: "pickbomb" }); this.lastEnemyInfo = this.time; } }
    // armas
    if (ctl) {
      const K = this.settings.keys;
      for (let n = 1; n <= 5; n++) if (this.pressed.has(K["slot" + n])) this.slotWeapon(a, n);
      if (this.pressed.has(K.last) && a.last && this.inv(a).includes(a.last)) this.switchTo(a, a.last);
      if (this.pressed.has(K.reload)) this.startReload(a);
      if (this.pressed.has(K.inspect)) this.inspect(a);
      this.weaponUpdate(a, dt, true);
      this.bombUse(a, dt);
    } else this.recoilRecover(a, dt);
    // zoom
    const w = WEAPONS[a.cur];
    if (ctl && w?.zoom.length && this.altPressed && this.time > a.drawEnd) { this.scopeLevel = this.scopeLevel >= w.zoom.length ? 0 : this.scopeLevel + 1; audio.clicks([0], 0.2); }
    if (!w?.zoom.length) this.scopeLevel = 0;
    a.scoped = this.scopeLevel > 0;
    // localização
    this.curLoc = calloutAt(this.map, a.pos.x, a.pos.z);
    audio.setListener(a.pos.x, a.pos.z, a.yaw);
  }

  // ---------------------------------------------------------------- armas
  recoilRecover(a: Actor, dt: number) {
    const w = WEAPONS[a.cur]; if (!w) return;
    if (this.time - a.lastShot > cycle(w) * 1.25 + 0.04) { const rate = w.type === "sniper" || w.type === "shotgun" ? 2.8 : w.type === "pistol" ? (w.id === "deagle" ? 3.6 : 8) : 15; a.recoilIdx = Math.max(0, a.recoilIdx - dt * rate); }
    const tgt = patternAt(w, a.recoilIdx); const k = 1 - Math.exp(-dt * (this.time - a.lastShot < cycle(w) * 1.3 ? 30 : 12));
    a.punch.x += (rad(tgt[0]) - a.punch.x) * k; a.punch.y += (rad(tgt[1]) - a.punch.y) * k;
  }
  weaponUpdate(a: Actor, dt: number, local: boolean) {
    const w = WEAPONS[a.cur]; if (!w) return; const ws = a.ws[a.cur];
    this.recoilRecover(a, dt);
    if (a.reloading && this.time >= a.reloadEnd) this.finishReload(a);
    if (a.reloading && w.type === "shotgun" && this.time >= a.shellT) { a.shellT += w.reload; if (ws.reserve > 0 && ws.ammo < w.mag) { ws.ammo++; ws.reserve--; audio.clicks([0], 0.3); this.vm.play("reload", this.vm.anim.dur); this.vm.anim.t = Math.min(this.vm.anim.t, this.vm.anim.dur * 0.98); } if (ws.ammo >= w.mag || ws.reserve <= 0) { a.reloading = false; this.vm.play("pump", 0.5); audio.clicks([0.05, 0.25], 0.4); } }
    if (this.time < a.drawEnd || a.reloading && w.type !== "shotgun") return;
    const fireNow = w.auto ? this.fireHeld : this.firePressed;
    if (w.type === "knife") { if (this.firePressed || (this.fireHeld && this.time >= a.nextFire)) this.knifeAttack(a, false); else if (this.altPressed || this.altHeld && this.time >= a.nextFire) this.knifeAttack(a, true); return; }
    if (w.type === "grenade") { if (this.fireHeld === false && a.primed) { this.throwFrom(a, a.primedAlt); a.primed = false; } if (this.firePressed || this.altPressed) { a.primed = true; a.primedAlt = this.altPressed; this.vm.play("throw", 1.1); } return; }
    if (w.id === "c4") return;
    if (fireNow && this.time >= a.nextFire) { if (a.reloading && w.type === "shotgun") { a.reloading = false; } this.fire(a, local); }
    if (ws && ws.ammo <= 0 && !a.reloading && this.settings.autoReload && ws.reserve > 0 && this.time >= a.nextFire) this.startReload(a);
  }
  reloadTick(a: Actor) {
    const w = WEAPONS[a.cur]; const ws = a.ws[a.cur]; if (!a.reloading || !ws || !w) return;
    if (w.type === "shotgun") { if (this.time >= a.shellT) { a.shellT += w.reload; if (ws.reserve > 0 && ws.ammo < w.mag) { ws.ammo++; ws.reserve--; } if (ws.ammo >= w.mag || ws.reserve <= 0) a.reloading = false; } }
    else if (this.time >= a.reloadEnd) this.finishReload(a);
  }
  startReload(a: Actor) {
    const w = WEAPONS[a.cur]; const ws = a.ws[a.cur]; if (!w || !ws || w.type === "knife" || w.type === "grenade" || a.reloading || this.time < a.drawEnd) return;
    if (ws.ammo >= w.mag || ws.reserve <= 0) return;
    a.reloading = true; a.scoped = false; if (a.local) this.scopeLevel = 0;
    const pos = a.local ? undefined : { x: a.pos.x, z: a.pos.z };
    if (w.type === "shotgun") { a.shellT = this.time + 0.45; a.reloadEnd = this.time + 999; if (a.local) this.vm.play("reload", 0.55 * 1.0); }
    else { a.reloadEnd = this.time + w.reload; if (a.local) this.vm.play("reload", w.reload); }
    audio.reload(w.type, w.reload, pos); this.noise(a, 10);
    if (a.local && this.o.net) this.net?.queueAct({ t: "reloadfx" });
  }
  finishReload(a: Actor) {
    const w = WEAPONS[a.cur]; const ws = a.ws[a.cur]; a.reloading = false; if (!ws || w.type === "shotgun") return;
    const need = w.mag - ws.ammo, take = Math.min(need, ws.reserve); ws.ammo += take; ws.reserve -= take;
  }
  inspect(a: Actor) {
    if (this.vm.busy || a.reloading || this.time < a.drawEnd) return; const w = WEAPONS[a.cur]; if (!w) return;
    this.vm.play("inspect", w.type === "knife" ? 4.6 : w.type === "pistol" ? 3.6 : 4.4); audio.clicks([0.8, 1.9, 2.6, 3.4], 0.2);
  }
  /** Retorna a imprecisão atual em graus (para o crosshair dinâmico e tiro) */
  spreadNow(a: Actor, w: WDef) {
    return calcSpread(w, a.speed, !a.onGround, a.crouch > 0.5, a.scoped, this.time - a.lastShot);
  }
  eyePos(a: Actor, out = V()) { return out.set(a.pos.x, a.pos.y + EYE_H + (EYE_CROUCH - EYE_H) * a.crouch, a.pos.z); }

  fire(a: Actor, local: boolean, aimDir?: V3, aimNoise = 0) {
    const w = WEAPONS[a.cur]; const ws = a.ws[a.cur]; if (!w || !ws) return false;
    if (ws.ammo <= 0) { a.nextFire = this.time + 0.25; if (local) { audio.empty(); this.firePressed = false; } return false; }
    ws.ammo--; a.nextFire = this.time + cycle(w); const since = this.time - a.lastShot;
    const eye = this.eyePos(a); let base: V3;
    const pat = patternAt(w, a.recoilIdx);
    if (aimDir) base = aimDir;
    else base = dirOf(a.yaw + rad(pat[0]) * -1, a.pitch + rad(pat[1]));
    const spread = this.spreadNow(a, w) + aimNoise; void since;
    a.recoilIdx += 1; a.lastShot = this.time; a.seq++;
    const seed = (Math.random() * 1e9) | 0;
    if (a.local) this.stats.shots++;
    // jogador local: aplica ao viewmodel e câmera
    if (local) { this.vm.fire(!!w.sil); this.shake = Math.min(1, this.shake + 0.12 * w.rs * (w.type === "sniper" ? 3 : 1)); if (w.type === "sniper" && w.mag <= 10 && w.rpm < 100) { this.vm.play("bolt", 1.2); setTimeout(() => { if (this.scopeLevel > 0 && this.me.cur === w.id) { /* mantém zoom */ } }, 0); } if (w.id === "nova" || w.id === "mag7") this.vm.play("pump", 0.5); }
    audio.shot(w.id, local ? undefined : { x: a.pos.x, z: a.pos.z }, local);
    this.noises.push({ x: a.pos.x, z: a.pos.z, r: w.sil ? 22 : 70, team: a.p.team, t: this.time, id: a.id });
    const origin: V3 = [eye.x, eye.y, eye.z];
    const mz = local ? this.vm.muzzleWorld(V()) : a.mesh.weapon ? a.mesh.weapon.localToWorld(V(0, 0.03, -w.pen * 0 - 0.5)) : eye.clone();
    // muzzle fx no mundo
    if (!local) this.fx.flash(mz, 0xffb060, 3, 0.05, 8); else this.fx.flash(eye.clone().add(V(0, 0, 0)), 0xffb060, 1.5, 0.04, 6);
    this.fx.muzzleSmoke(mz, V(base[0], base[1], base[2]), !!w.sil);
    const ej = local ? this.vm.ejectWorld(V()) : mz.clone();
    if (w.type !== "shotgun" || true) this.fx.shell(ej, V(rnd(1.2, 2.2) * Math.cos(a.yaw), rnd(1.2, 2.2), -rnd(1.2, 2.2) * Math.sin(a.yaw)).add(V(Math.cos(a.yaw) * 1.4, 0, -Math.sin(a.yaw) * 1.4)));
    if (this.o.net && a.local) {
      this.net!.queueShot({ w: w.id, o: origin, d: base, seed, lag: this.netLag * 1000 + this.net!.ping * 0.5, n: a.seq });
      // trilha local apenas contra o mundo (para feedback)
      const rng = mulberry32(seed); const res0 = Math.min(w.pellets, 6);
      for (let i = 0; i < res0; i++) { const d = applySpread(base, spread, rng); const r = resolveBullet(this.map, w, origin, d, [], 120); this.bulletFx(mz, r.end, r.impacts, w, true); }
      return true;
    }
    const rng = mulberry32(seed);
    const targets = this.targetsFor(a);
    for (let i = 0; i < w.pellets; i++) {
      const d = applySpread(base, spread, rng);
      const r = resolveBullet(this.map, w, origin, d, targets, 120);
      this.bulletFx(mz, r.end, r.impacts, w, local);
      let first = true; let wood = false;
      for (const h of r.hits) {
        wood = r.impacts.some((im) => im.kind === "wood" && Math.hypot(im.point[0] - origin[0], im.point[2] - origin[2]) < h.t);
        const tgt = this.actors.find((x) => x.id === h.id)!;
        this.match!.hurt(h.id, a.id, h.dmg, h.group, w.id, { x: h.point[0], y: h.point[1], z: h.point[2], dx: d[0], dy: d[1], dz: d[2], force: (w.force / Math.sqrt(w.pellets)) * (first ? 1 : 0.6), wb: wood, pen: !first });
        if (a.local) { this.stats.hits++; }
        void tgt; first = false;
      }
    }
    this.consumeEvents();
    return true;
  }
  targetsFor(a: Actor): Target[] {
    const t: Target[] = [];
    for (const x of this.actors) { if (x === a || !x.alive) continue; t.push({ id: x.id, hb: hitboxes([x.pos.x, x.pos.y, x.pos.z], x.yaw, x.crouch) }); }
    return t;
  }
  bulletFx(from: THREE.Vector3, end: V3, impacts: { point: V3; normal: V3; kind: string }[], w: WDef, local: boolean) {
    const e = V(end[0], end[1], end[2]);
    if (!w.sil || true) this.fx.tracer(local ? from : from, e);
    for (const im of impacts) {
      if (im.kind === "exit") continue;
      const p = V(im.point[0], im.point[1], im.point[2]), n = V(im.normal[0], im.normal[1], im.normal[2]);
      this.fx.impact(p, n, im.kind); audio.impact(im.kind, { x: p.x, z: p.z });
    }
  }
  knifeAttack(a: Actor, alt: boolean) {
    const gap = alt ? 1.0 : 0.45; if (this.time < a.nextFire) return; a.nextFire = this.time + gap;
    if (a.local) this.vm.play(alt ? "attack2" : "attack1", gap * 0.9);
    a.slash = 1;
    const eye = this.eyePos(a); const d = dirOf(a.yaw, a.pitch);
    const w = WEAPONS.knife;
    if (this.o.net && a.local) { this.net!.queueShot({ w: "knife", o: [eye.x, eye.y, eye.z], d, seed: 1, lag: this.netLag * 1000, alt, n: 0 }); audio.knife(false); return; }
    const r = resolveBullet(this.map, { ...w, pen: 0 }, [eye.x, eye.y, eye.z], d, this.targetsFor(a), 2.3);
    const h = r.hits[0];
    if (h) {
      const v = this.actors.find((x) => x.id === h.id)!; const fwd = [-Math.sin(v.yaw), -Math.cos(v.yaw)]; const back = fwd[0] * d[0] + fwd[1] * d[2] > 0.5;
      this.match!.hurt(h.id, a.id, back ? 180 : alt ? 65 : 40, "chest", "knife", { x: h.point[0], y: h.point[1], z: h.point[2], dx: d[0], dy: d[1], dz: d[2], force: 5 });
      audio.knife(true, { x: v.pos.x, z: v.pos.z }); this.consumeEvents();
    } else { audio.knife(false, a.local ? undefined : { x: a.pos.x, z: a.pos.z }); if (r.impacts[0] && r.endT < 2.3) { this.fx.impact(V(...r.impacts[0].point), V(...r.impacts[0].normal), "wall"); } }
  }

  // ---------------------------------------------------------------- granadas
  throwFrom(a: Actor, gentle: boolean, targetVel?: THREE.Vector3) {
    const kind = a.cur; const i = a.p.grenades.indexOf(kind); if (i < 0) return;
    const d = dirOf(a.yaw, a.pitch + rad(8)); const sp = targetVel ? targetVel.length() : gentle ? 7 : 16;
    const vel = targetVel ? targetVel.clone() : V(d[0], d[1], d[2]).multiplyScalar(sp).add(V(a.vel.x * 0.5, 0, a.vel.z * 0.5));
    const pos = this.eyePos(a).add(V(d[0] * 0.4, -0.15, d[2] * 0.4));
    if (this.match) { a.p.grenades.splice(i, 1); } else { a.p.grenades.splice(i, 1); this.net?.queueAct({ t: "nade", kind, p: [pos.x, pos.y, pos.z], v: [vel.x, vel.y, vel.z] }); }
    this.spawnNade(kind, pos, vel, a.id, a.local);
    if (a.local) { this.vm.play("draw", 0.5); }
    this.noise(a, 12);
    this.ensureWeapons(a); if (!a.p.grenades.includes(kind)) this.switchTo(a, a.p.primary ?? a.p.secondary);
  }
  spawnNade(kind: string, pos: THREE.Vector3, vel: THREE.Vector3, owner: string, local: boolean) {
    const g = new THREE.Group(); const body = new THREE.Mesh(kind === "he" ? new THREE.SphereGeometry(0.045, 10, 8) : new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10), new THREE.MeshStandardMaterial({ color: ({ he: 0x3c4a2a, flash: 0xb9bdc2, smoke: 0x5d6a74, molotov: 0xc86a2a, incendiary: 0xc03a1a, decoy: 0x353a35 } as Record<string, number>)[kind] ?? 0x555555, metalness: 0.5, roughness: 0.4 })); g.add(body); g.position.copy(pos); this.scene.add(g);
    const fuse = ({ he: 1.65, flash: 1.5, smoke: 2.6, molotov: 2.4, incendiary: 2.4, decoy: 2.0 } as Record<string, number>)[kind] ?? 2;
    this.nades.push({ kind, pos: pos.clone(), vel: vel.clone(), t: 0, fuse, owner, mesh: g, done: false, rest: 0, local, spin: V(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)) });
  }
  updateNades(dt: number) {
    for (const n of this.nades) {
      if (n.done) continue; n.t += dt;
      if (n.rest < 1) {
        n.vel.y -= 13 * dt; const np = n.pos.clone().addScaledVector(n.vel, dt);
        const cx = worldToCell(np.x), cz = worldToCell(np.z); const H = inMap(cx, cz) ? cellHeight(this.map, cx, cz) : 5;
        if (H > np.y) {
          const ocx = worldToCell(n.pos.x), ocz = worldToCell(n.pos.z);
          if (ocx !== cx) { n.vel.x *= -0.45; } if (ocz !== cz) { n.vel.z *= -0.45; } if (ocx === cx && ocz === cz) { n.vel.y = Math.abs(n.vel.y) * 0.3; }
          audio.grenadeBounce({ x: n.pos.x, z: n.pos.z }); n.vel.multiplyScalar(0.8);
        } else n.pos.copy(np);
        if (n.pos.y < 0.05) { n.pos.y = 0.05; if (Math.abs(n.vel.y) > 1.5) audio.grenadeBounce({ x: n.pos.x, z: n.pos.z }); n.vel.y *= -0.35; n.vel.x *= 0.75; n.vel.z *= 0.75; if (n.kind === "molotov" || n.kind === "incendiary") n.fuse = Math.min(n.fuse, n.t + 0.05); if (Math.hypot(n.vel.x, n.vel.z) < 0.6 && Math.abs(n.vel.y) < 1) { n.rest = 1; if (n.kind === "smoke") n.fuse = Math.min(n.fuse, n.t + 0.4); } }
        n.mesh.position.copy(n.pos); n.mesh.rotation.x += n.spin.x * dt * Math.min(1, n.vel.length() / 5); n.mesh.rotation.z += n.spin.z * dt * Math.min(1, n.vel.length() / 5);
      }
      if (n.t >= n.fuse) this.detonate(n);
      if (n.kind === "decoy" && n.t > n.fuse && n.t < n.fuse + 6 && Math.random() < dt * 5) audio.shot(["ak47", "m4a4", "awp"][Math.floor(Math.random() * 3)], { x: n.pos.x, z: n.pos.z });
      if (n.kind === "decoy" && n.t > n.fuse + 6) { this.scene.remove(n.mesh); n.done = true; }
    }
    this.nades = this.nades.filter((n) => !n.done || n.kind === "decoy" && false);
  }
  detonate(n: Nade) {
    const pos = n.pos; const here = { x: pos.x, z: pos.z };
    if (n.kind !== "decoy") { n.done = true; this.scene.remove(n.mesh); } else { n.fuse = 9999; setTimeout(() => (n.done = true), 6000); n.t = n.fuse - 0.001 - 9998; }
    if (n.kind === "he") {
      this.fx.explosion(pos, 0.7); audio.explosion(here, 0.7); this.shakeNear(pos, 14, 0.5);
      if (this.match) this.explodeDamage(pos, 7, 98, n.owner, "he", 14); else if (n.local) this.net?.queueAct({ t: "boom", kind: "he", p: [pos.x, pos.y, pos.z] });
    } else if (n.kind === "flash") {
      this.fx.flash(pos, 0xffffff, 40, 0.25, 40); audio.flashBang(here);
      for (const a of this.actors) { if (!a.alive) continue; const eye = this.eyePos(a); const to = pos.clone().sub(eye); const dist = to.length(); if (dist > 38) continue; if (!lineOfSight(this.map, [pos.x, pos.y, pos.z], [eye.x, eye.y, eye.z])) continue; to.normalize(); const look = V(...dirOf(a.yaw, a.pitch)); const dot = look.dot(to); const blind = clamp((dot + 0.35) / 1.35, 0.05, 1) * clamp(1.1 - dist / 38, 0.15, 1) * 4.6; if (a.local) { this.flashT = this.settings.access.reduceFlash ? blind * 0.4 : blind; this.flashMax = this.flashT; audio.ring(Math.min(blind, 4)); } else a.blindUntil = this.time + blind; }
    } else if (n.kind === "smoke") { this.fx.smoke(pos); audio.smoke(here); }
    else if (n.kind === "molotov" || n.kind === "incendiary") { this.fx.fire(pos, 7); audio.explosion(here, 0.2); this.fireZones.push({ x: pos.x, z: pos.z, until: this.time + 7, owner: n.owner, next: this.time }); }
  }
  shakeNear(p: THREE.Vector3, r: number, amt: number) { const d = p.distanceTo(this.eyePos(this.me)); if (d < r) this.shake = Math.min(1, this.shake + amt * (1 - d / r)); }
  explodeDamage(pos: THREE.Vector3, radius: number, maxD: number, owner: string, weapon: string, force: number) {
    for (const a of this.actors) {
      if (!a.alive) continue; const c = V(a.pos.x, a.pos.y + 1, a.pos.z); const d = c.distanceTo(pos); if (d > radius) continue;
      if (!lineOfSight(this.map, [pos.x, pos.y + 0.3, pos.z], [c.x, c.y, c.z])) continue;
      const dmg = maxD * Math.pow(1 - d / radius, 1.3); if (dmg < 1) continue;
      const dir = c.clone().sub(pos).normalize(); dir.y = Math.max(dir.y, 0.5); dir.normalize();
      this.match!.hurt(a.id, owner, dmg, "chest", weapon, { x: c.x, y: c.y, z: c.z, dx: dir.x, dy: dir.y, dz: dir.z, force: force * Math.max(0.3, 1 - d / radius) });
    }
    this.consumeEvents();
  }
  updateFire(dt: number) {
    if (!this.match) return; void dt;
    for (const f of this.fireZones) if (this.time >= f.next) { f.next = this.time + 0.5; for (const a of this.actors) if (a.alive && Math.hypot(a.pos.x - f.x, a.pos.z - f.z) < 3 && a.pos.y < 1) { this.match.hurt(a.id, f.owner, 7, "chest", "fire", { x: a.pos.x, y: a.pos.y + 1, z: a.pos.z, dx: 0, dy: 1, dz: 0, force: 0.5 }); } this.consumeEvents(); }
    this.fireZones = this.fireZones.filter((f) => f.until > this.time);
  }

  // ---------------------------------------------------------------- bomba
  bombUse(a: Actor, dt: number) {
    const wantUse = this.down("use") && a.alive && this.mv.phase !== "freeze"; const m = this.mv;
    const zn = zoneAt(this.map, a.pos.x, a.pos.z); const site: "A" | "B" | "" = zn === Z_A ? "A" : zn === Z_B ? "B" : "";
    let can = false, kind = "";
    if (a.p.team === "T" && a.p.hasBomb && m.phase === "live" && site && a.onGround) { can = true; kind = "plant"; }
    if (a.p.team === "CT" && m.phase === "planted" && Math.hypot(m.bomb.x - a.pos.x, m.bomb.z - a.pos.z) < 2.4) { can = true; kind = "defuse"; }
    this.canUse = can ? kind : "";
    if (wantUse && can && a.speed < 1.2) {
      this.usingKind = kind;
      if (this.match) { this.useProg = this.match.useBomb(a.id, dt, site, a.pos.x, a.pos.y, a.pos.z); this.consumeEvents(); }
      else { this.useAcc += dt; const need = kind === "plant" ? 3.2 : a.p.kit ? 5 : 10; this.useProg = Math.min(1, this.useAcc / need); this.net?.queueAct({ t: "use", dt, site }); }
      if (kind === "plant") a.vel.multiplyScalar(0);
    } else { this.useProg = 0; this.useAcc = 0; this.usingKind = ""; }
  }
  canUse = ""; useAcc = 0;
  updateBomb(dt: number) {
    const b = this.mv.bomb;
    if (!this.bombMesh && b.state !== "none") { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0x2a2d2a, roughness: 0.7 })); m.position.y = 0.06; g.add(m); const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0.1, 0.13, 0); led.name = "led"; g.add(led); const l = new THREE.PointLight(0xff2020, 0, 6); l.name = "l"; l.position.y = 0.3; g.add(l); this.scene.add(g); this.bombMesh = g; }
    if (!this.bombMesh) return;
    this.bombMesh.visible = b.state === "planted" || b.state === "dropped";
    if (this.bombMesh.visible) {
      this.bombMesh.position.set(b.x, b.state === "dropped" ? 0 : b.y, b.z);
      if (b.state === "planted") {
        const t = b.timer; const interval = t > 20 ? 1 : t > 10 ? 0.6 : t > 5 ? 0.35 : 0.15; this.bombBeep -= dt;
        if (this.bombBeep <= 0) { this.bombBeep = interval; audio.beep(t < 5 ? 2400 : 1800, { x: b.x, z: b.z }); (this.bombMesh.getObjectByName("l") as THREE.PointLight).intensity = 4; }
        const l = this.bombMesh.getObjectByName("l") as THREE.PointLight; l.intensity *= 0.85;
      }
    }
  }

  // ---------------------------------------------------------------- eventos de partida
  handleEvent(e: MEvent) {
    const me = this.me; const A = (id: unknown) => this.actors.find((x) => x.id === id);
    switch (e.t) {
      case "roundStart": {
        this.fx.clear(); this.nades.forEach((n) => this.scene.remove(n.mesh)); this.nades = []; this.fireZones = []; this.spawnedPools.clear();
        this.planTeams(); this.intel.A = this.intel.B = -99; this.intel.planted = false;
        for (const a of this.actors) { a.recent = []; a.punch.set(0, 0); this.resetActor(a); }
        this.roundResult = null; this.ragdolls = []; this.dmgInd = [];
        if (!this.o.net) for (const a of this.actors) if (a.bot) this.botBuy(a);
        this.ensureWeapons(me, true);
        if (me.alive) { this.setVm(me); if (this.cfg.mode !== "deathmatch" && this.cfg.mode !== "training") { this.toggleBuy(true); } }
        audio.ui("round"); this.say(`Rodada ${e.round}`);
        break;
      }
      case "respawn": { const a = A(e.id); if (a) { a.p.spawn = (e.spawn as number) ?? a.p.spawn; this.resetActor(a); if (a.local) { this.setVm(a); this.ensureWeapons(a, true); if (this.cfg.mode === "deathmatch") this.toggleBuy(false); } else if (a.bot && !this.o.net) this.botBuy(a); } break; }
      case "freezeEnd": if (this.buyOpen) this.toggleBuy(false); this.say("Rodada em andamento"); audio.ui("tick"); break;
      case "hurt": {
        const v = A(e.victim), at = A(e.attacker); if (!v) break; const dir = V(e.dx as number ?? 0, e.dy as number ?? 0, e.dz as number ?? 0); const pt = V(e.x as number ?? v.pos.x, e.y as number ?? v.pos.y + 1.2, e.z as number ?? v.pos.z);
        const killed = (e.hp as number) <= 0; const wdef = WEAPONS[e.weapon as string];
        if (e.weapon !== "fall" && e.weapon !== "bomb" && e.weapon !== "fire") this.fx.bloodHit(pt, dir.lengthSq() > 0 ? dir : V(0, 0.2, 0), e.group as string, clamp(((e.dmg as number) ?? 20) / 60, 0.3, 1.6), killed);
        else if (e.weapon === "fire" || e.weapon === "bomb") this.fx.bloodHit(pt, V(0, 1, 0), "chest", 0.4, false);
        const side = pt.clone().sub(v.pos); const rightV = V(Math.cos(v.yaw), 0, -Math.sin(v.yaw)); flinchHit(v.flinch, e.group as string, dir.clone().setY(dir.y * 0.4), 0.09 * Math.min(2, ((e.dmg as number) ?? 20) / 30), side.dot(rightV) > 0 ? 1 : -1);
        v.recent.push({ t: this.time, point: pt.clone(), dir: dir.clone(), dv: ((wdef?.force ?? (e.force as number ?? 5)) * 0.55), group: e.group as string });
        if (v.recent.length > 6) v.recent.shift();
        if (v.local) { this.hurtFlash = Math.min(1, ((e.dmg as number) ?? 10) / 50 + 0.2); this.shake = Math.min(1, this.shake + 0.3); audio.hurt(); if (at && at !== v) { const ang = Math.atan2(at.pos.x - v.pos.x, at.pos.z - v.pos.z); this.dmgInd.push({ t: this.time, ang }); } }
        else audio.hurt({ x: v.pos.x, z: v.pos.z });
        if (at?.local && v !== at) { this.hit = { t: this.time, head: e.group === "head", kill: killed }; if (this.settings.access.hitSound) audio.hit(e.group === "head", killed); }
        if (v.ai && at) v.ai.onHurt(at, this);
        break;
      }
      case "kill": {
        const v = A(e.victim), k = A(e.killer); if (!v) break;
        const wdef = WEAPONS[e.weapon as string];
        if (v.alive || v.rag === null) this.killActor(v, e);
        const fm = { t: this.time, text: "", killer: k?.p.name ?? "", victim: v.p.name, w: e.weapon as string, hs: !!e.hs, wb: !!e.wb, mine: k?.local ?? false, me: v.local };
        this.killfeed.push(fm); if (this.killfeed.length > 6) this.killfeed.shift();
        audio.death(v.local ? undefined : { x: v.pos.x, z: v.pos.z });
        if (k?.local && k !== v) { const pr = this.o.profile; void pr; this.o.onStat?.("kills", 1); if (e.hs) this.o.onStat?.("headshots", 1); if (e.wb || e.pen) { this.o.onStat?.("wallbangs", 1); this.stats.wb++; } if (e.weapon === "knife") this.o.onStat?.("knifeKills", 1); if (e.weapon === "awp") this.o.onStat?.("awpKills", 1); if (k.p.roundKills === 5) this.o.onStat?.("aces", 1); }
        if (v.local) { this.deathAt = this.time; this.scopeLevel = 0; this.buyOpen && this.toggleBuy(false); }
        void wdef;
        // bots: alerta de equipe
        for (const a of this.actors) if (a.ai && a.alive && a.p.team === v.p.team && v !== a) a.ai.onTeamDown(v, k ?? null, this);
        break;
      }
      case "plantStart": { const a = A(e.id); if (a && !a.local) audio.clicks([0, 0.4, 0.8, 1.2], 0.3, { x: a.pos.x, z: a.pos.z }, 2000); break; }
      case "plant": { this.intel.planted = true; this.say(`Bomba plantada no bombsite ${e.site}`); audio.ui("round"); const a = A(e.id); if (a?.local) this.o.onStat?.("plants", 1); for (const b of this.actors) if (b.ai && b.p.team === "CT") b.ai.onPlant(e.site as "A" | "B", this); this.noises.push({ x: e.x as number, z: e.z as number, r: 50, team: "T", t: this.time, id: "plant" }); break; }
      case "defuseStart": { const a = A(e.id); if (a && !a.local) audio.clicks([0, 0.3, 0.6, 0.9], 0.3, { x: a.pos.x, z: a.pos.z }, 1800); this.noises.push({ x: a?.pos.x ?? 0, z: a?.pos.z ?? 0, r: 25, team: "CT", t: this.time, id: "defuse" }); break; }
      case "defuse": { this.say("A bomba foi desarmada"); const a = A(e.id); if (a?.local) this.o.onStat?.("defuses", 1); break; }
      case "explode": { const p = V(e.x as number, 0.5, e.z as number); this.fx.explosion(p, 2.2); audio.explosion({ x: p.x, z: p.z }, 2); this.shakeNear(p, 60, 1); if (this.match) this.explodeDamage(p, 28, 500, "", "bomb", 22); break; }
      case "bombDrop": this.say("A bomba foi derrubada"); break;
      case "bombPick": { const a = A(e.id); if (a) this.say(`${a.p.name} pegou a bomba`); break; }
      case "roundEnd": {
        this.roundResult = { winner: e.winner as Team, reason: e.reason as string }; const mine = me.p.team === e.winner;
        audio.ui(mine ? "win" : "lose");
        const reasons: Record<string, string> = { elim: "Todos os inimigos eliminados", time: "Tempo esgotado", explode: "A bomba explodiu", defuse: "A bomba foi desarmada" };
        this.say(`${e.winner === "CT" ? "Contra-Terroristas" : "Terroristas"} venceram: ${reasons[e.reason as string] ?? ""}`);
        break;
      }
      case "halftime": this.say("Troca de lados!"); for (const a of this.actors) a.ai?.reset(this); break;
      case "matchEnd": this.finish(e); break;
      case "shot": { const a = A(e.id); if (a && !a.local) { const w = WEAPONS[e.w as string]; if (!w) break; a.lastShot = this.time; a.kickT = 1; audio.shot(w.id, { x: a.pos.x, z: a.pos.z }); const o = e.o as V3; const mz = V(o[0], o[1] - 0.1, o[2]); this.fx.flash(mz, 0xffb060, 3, 0.05, 8); this.fx.shell(mz.clone(), V(Math.cos(a.yaw) * 2, 1.5, -Math.sin(a.yaw) * 2)); for (const tr of (e.tr as { e: V3; imp: [V3, V3, string][] }[])) { this.fx.tracer(mz, V(...tr.e)); for (const im of tr.imp) { if (im[2] === "exit") continue; this.fx.impact(V(...im[0]), V(...im[1]), im[2]); audio.impact(im[2], { x: im[0][0], z: im[0][2] }); } } } else if (a?.local) { for (const tr of (e.tr as { e: V3; imp: [V3, V3, string][] }[])) void tr; } break; }
      case "nade": { const a = A(e.id); if (a && !a.local) { const p = e.p as V3, v = e.v as V3; this.spawnNade(e.kind as string, V(...p), V(...v), a.id, false); } break; }
      case "knife": { const a = A(e.id); if (a && !a.local) { a.slash = 1; } break; }
      default: break;
    }
  }

  killActor(v: Actor, e: MEvent) {
    v.alive = false; v.deathAt = this.time; v.cur = v.cur; v.reloading = false;
    v.rag = new Ragdoll(this.map, v.pts, v.prev, V(v.vel.x, v.vel.y, v.vel.z));
    const dir = V((e.dx as number) ?? 0, (e.dy as number) ?? 0.2, (e.dz as number) ?? 0); if (dir.lengthSq() < 0.01) dir.set(0, 0.3, 0);
    const pt = V((e.x as number) ?? v.pts[BP.CHEST].x, (e.y as number) ?? v.pts[BP.CHEST].y, (e.z as number) ?? v.pts[BP.CHEST].z);
    const w = WEAPONS[e.weapon as string]; let force = (e.force as number) ?? w?.force ?? 5;
    if (e.weapon === "he" || e.weapon === "bomb") force *= 1.4;
    for (const h of v.recent) if (this.time - h.t < 1.5 && h.dv > 0) v.rag.hit(h.point, h.dir.clone().setLength(1), h.dv * 0.7, h.group);
    v.rag.hit(pt, dir, force * 0.75, (e.group as string) ?? "chest");
    this.ragdolls.push(v); v.mesh.setVisible(true); v.mesh.group.visible = true;
    if (v.local) { this.me.mesh.setVisible(true); }
    this.fx.bloodHit(pt, dir, (e.group as string) ?? "chest", 1.2, true);
    if (v.mesh.weapon) { /* arma permanece na mão */ }
  }

  planTeams() {
    const m = this.map; this.intel.plan = Math.random() < 0.4 ? "A" : Math.random() < 0.6 ? "B" : "split"; this.intel.route = Math.floor(Math.random() * 3); this.intel.tPlanSite = Math.random() < 0.5 ? "A" : "B";
    void m;
  }
  botBuy(a: Actor) {
    if (!this.match) return; const mt = this.match; const p = a.p; const team = this.mv.players.filter((q) => q.team === p.team); const avg = team.reduce((s, q) => s + q.money, 0) / Math.max(1, team.length);
    const pistolRound = mt.round === 1 || mt.round === mt.cfg.maxRounds / 2 + 1;
    const lo = p.team === "CT" ? ["m4a4", "m4a1s", "famas"] : ["ak47", "galil", "sg553"]; const rifle = Math.random() < 0.7 ? lo[0] : lo[1];
    const buy = (id: string) => mt.buy(p.id, id);
    if (mt.cfg.mode === "deathmatch") { const pool = ["ak47", "m4a4", "awp", "p90", "mp9", "famas", "galil", "nova", "ump45"]; p.primary = null; const w = pool[Math.floor(Math.random() * pool.length)]; if (WEAPONS[w].team === "both" || WEAPONS[w].team === p.team) p.primary = w; this.ensureWeapons(a); return; }
    if (pistolRound) { if (p.money >= 800) { if (Math.random() < 0.6) buy("kevlar"); if (p.team === "CT" && Math.random() < 0.4) buy("defuse"); if (Math.random() < 0.5) buy("p250"); else if (Math.random() < 0.5) buy("flash"); } }
    else if (avg >= 4200 && p.money >= 3300) { if (Math.random() < 0.12 && p.money >= 5750) buy("awp"); else buy(rifle); if (!p.primary) buy(lo[2]); buy("kevlar_helmet"); if (p.team === "CT") buy("defuse"); buy("smoke"); if (p.money > 600) buy("flash"); if (p.money > 400) buy("he"); }
    else if (avg >= 2300 && p.money >= 1300) { if (p.money >= 2800 && Math.random() < 0.5) buy(lo[2]); else buy(["mp9", "mac10"][p.team === "CT" ? 0 : 1]); buy("kevlar"); if (p.money > 900) buy("flash"); }
    else if (p.money >= 1000 && Math.random() < 0.35) { buy("p250"); buy("kevlar"); }
    this.ensureWeapons(a);
  }

  // ---------------------------------------------------------------- fim de partida
  checkEnd() { /* tratado em handleEvent('matchEnd') */ }
  finish(e: MEvent) {
    if (this.endSent) return; this.endSent = true;
    const me = this.me.p; const sc = this.mv.score; let result: "win" | "loss" | "draw" = "draw";
    if (this.cfg.mode === "deathmatch") { const top = [...this.mv.players].sort((a, b) => b.kills - a.kills)[0]; result = top?.id === me.id ? "win" : "loss"; }
    else { const w = this.mv.winner || (e.winner as string); result = w === "draw" ? "draw" : w === me.team ? "win" : "loss"; }
    document.exitPointerLock?.();
    this.o.onEnd({ result, scoreCT: sc.CT, scoreT: sc.T, kills: me.kills, deaths: me.deaths, assists: me.assists, hs: me.hs, mode: this.cfg.mode, mapId: this.o.mapId, team: me.team, score: this.scoreboard() });
  }

  // ---------------------------------------------------------------- treinamento
  command(cmd: string) {
    if (this.cfg.mode !== "training" || !this.match) return;
    const me = this.me;
    const spawn = (x: number, z: number, faceYaw: number, move = false) => {
      const id = "dummy" + Math.floor(Math.random() * 1e6); const p = newPlayer(id, "Alvo " + (this.trainingBots.length + 1), me.p.team === "CT" ? "T" : "CT", true, 0); p.alive = true; p.armor = 0; p.primary = null; this.match!.addPlayer(p);
      const a = this.addActor(p, false, true); a.ai = new BotBrain(0, a); a.ai.dummy = move ? 2 : 1; a.pos.set(x, 0, z); a.yaw = faceYaw; a.alive = true; this.match!.respawn(p); p.hp = 100; p.armor = 0; a.p = p; this.ensureWeapons(a, true); this.trainingBots.push(a); return a;
    };
    const eye = this.eyePos(me); const f = V(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); const yawBack = me.yaw;
    const free = (x: number, z: number) => { const cx = worldToCell(x), cz = worldToCell(z); return inMap(cx, cz) && this.map.type[idx(cx, cz)] === 0; };
    if (cmd === "clear") { for (const a of this.trainingBots) { this.match.removePlayer(a.id); this.removeActor(a); } this.trainingBots = []; this.fx.clear(); this.ragdolls = []; this.say("Alvos removidos"); }
    else if (cmd === "wall") {
      const r = resolveBullet(this.map, { ...WEAPONS.knife, pen: 0 }, [eye.x, 1.2, eye.z], [f.x, 0, f.z], [], 40); const d = Math.max(2.5, r.endT - 0.8); const x = eye.x + f.x * d, z = eye.z + f.z * d;
      if (r.endT > 40) { this.say("Nenhuma parede à frente"); return; }
      spawn(x, z, yawBack); this.say("Bot colocado colado na parede — atire nele para ver o sangue na parede");
    } else if (cmd === "row") {
      let n = 0; for (let i = 0; i < 5; i++) { const d = 5 + i * 1.5; const x = eye.x + f.x * d, z = eye.z + f.z * d; if (!free(x, z)) break; spawn(x, z, yawBack); n++; }
      this.say(`${n} bots em fileira — atire na direção deles para testar a penetração`);
    } else if (cmd === "moving") { for (let i = 0; i < 4; i++) { const ang = me.yaw + (i - 1.5) * 0.35; const d = 9 + (i % 2) * 4; const x = eye.x - Math.sin(ang) * d, z = eye.z - Math.cos(ang) * d; if (free(x, z)) spawn(x, z, me.yaw, true); } this.say("Alvos em movimento"); }
    else if (cmd === "static") { for (let i = 0; i < 4; i++) { const ang = me.yaw + (i - 1.5) * 0.4; const d = 8 + i * 3; const x = eye.x - Math.sin(ang) * d, z = eye.z - Math.cos(ang) * d; if (free(x, z)) spawn(x, z, me.yaw); } }
    else if (cmd === "heal") { me.p.hp = 100; me.p.armor = 100; me.p.helmet = true; }
    else if (cmd === "ammo") { for (const k of Object.keys(me.ws)) { me.ws[k].ammo = WEAPONS[k].mag; me.ws[k].reserve = WEAPONS[k].reserve * 2; } }
    else if (cmd === "money") { me.p.money = 16000; }
    else if (cmd === "ragdolls") { for (const r of this.ragdolls) r.rag = null; this.ragdolls = []; }
    else if (cmd === "decals") { this.fx.blood.clear(); this.fx.holes.clear(); }
    this.mv = this.match.snapshot();
  }

  // ---------------------------------------------------------------- visuais
  interpRemote(a: Actor) {
    const rt = performance.now() - this.settings.net.interp; const b = a.netBuf; if (b.length === 0) return;
    let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
    if (i === 0 || b.length === 1) { const s = b[0]; a.pos.copy(s.pos); a.yaw = s.yaw; a.pitch = s.pitch; a.crouch = s.cr; }
    else { const s0 = b[i - 1], s1 = b[i]; const f = clamp((rt - s0.t) / Math.max(1, s1.t - s0.t), 0, 1.3); a.vel.copy(s1.pos).sub(s0.pos).multiplyScalar(1000 / Math.max(1, s1.t - s0.t)); a.pos.copy(s0.pos).lerp(s1.pos, f); let dy = s1.yaw - s0.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; a.yaw = s0.yaw + dy * f; a.pitch = s0.pitch + (s1.pitch - s0.pitch) * f; a.crouch = s0.cr + (s1.cr - s0.cr) * f; }
    a.speed = a.netSp; a.onGround = !a.netAir; if (a.alive && a.netW && a.cur !== a.netW && WEAPONS[a.netW]) a.cur = a.netW;
    a.phase += a.speed * (1 / 64) * 2.3;
    if (a.alive && a.speed > 4 && !a.netAir) { a.stepAcc += a.speed / 64; if (a.stepAcc > 2.2) { a.stepAcc = 0; audio.step({ x: a.pos.x, z: a.pos.z }); } }
  }
  updateActorVisual(a: Actor, dt: number) {
    if (a.rag) { for (let i = 0; i < 16; i++) a.pts[i].copy(a.rag.p[i]); a.mesh.setPoints(a.pts); a.mesh.setVisible(true); return; }
    if (!a.alive) { a.mesh.setVisible(a.local ? false : !!a.rag); return; }
    decayFlinch(a.flinch, dt); a.slash = Math.max(0, a.slash - dt * 3); a.kickT = Math.max(0, a.kickT - dt * 6);
    const w = WEAPONS[a.cur]; const wt = w ? (w.type === "grenade" ? "grenade" : w.id === "c4" ? "c4" : w.type) : "none";
    for (let i = 0; i < 16; i++) a.prev[i].copy(a.pts[i]);
    poseSkeleton({ x: a.pos.x, y: a.pos.y, z: a.pos.z, yaw: a.yaw, pitch: a.local ? a.pitch : a.pitch, crouch: a.crouch, vx: a.vel.x, vz: a.vel.z, speed: a.speed, phase: a.phase, t: this.time + a.seedT, wtype: wt, air: !a.onGround, kick: Math.max(a.kickT, this.time - a.lastShot < 0.08 ? 1 : 0), flinch: a.flinch, slash: a.slash, lowReady: a.ai && !a.ai.engaged && a.ai.relaxed ? 0.6 : 0 }, a.pts);
    a.mesh.setWeapon(a.cur); a.mesh.setPoints(a.pts); a.mesh.group.visible = !a.local; void a.local;
  }

  // ---------------------------------------------------------------- render
  render(dt: number) {
    const me = this.me; if (!me) return; const r = this.renderer;
    // câmera
    let eye: THREE.Vector3; let yaw = me.yaw, pitch = me.pitch; let roll = 0;
    const spec = !me.alive ? this.pickSpectate() : null; this.spectate = spec;
    if (me.alive) {
      eye = this.eyePos(me);
      const w = WEAPONS[me.cur]; const k = this.settings.access.reduceShake ? 0.2 : 1;
      pitch += me.punch.y * 0.45 * k + (Math.random() - 0.5) * this.shake * 0.012 * k; yaw += -me.punch.x * 0.45 * k + (Math.random() - 0.5) * this.shake * 0.012 * k;
      const sideV = me.vel.x * Math.cos(me.yaw) - me.vel.z * Math.sin(me.yaw); roll = -sideV * 0.0025 * k; void w;
    } else if (spec && spec.alive) { eye = this.eyePos(spec); yaw = spec.yaw; pitch = spec.pitch; eye.add(V(Math.sin(yaw) * 0.0, 0, 0)); spec.mesh.group.visible = false; }
    else if (me.rag) { const h = me.rag.p[BP.HEAD]; const c = me.rag.p[BP.PELVIS]; const dirV = h.clone().sub(c).setY(0); if (dirV.lengthSq() < 0.01) dirV.set(0, 0, 1); dirV.normalize(); eye = h.clone().add(V(0, 1.4, 0)).addScaledVector(dirV, 2.4); const lookD = h.clone().sub(eye); yaw = Math.atan2(-lookD.x, -lookD.z); pitch = Math.atan2(lookD.y, Math.hypot(lookD.x, lookD.z)); }
    else eye = this.eyePos(me);
    this.cam.position.copy(eye); this.cam.rotation.order = "YXZ"; this.cam.rotation.set(pitch, yaw, roll);
    // zoom
    const baseV = this.vFov(this.settings.fov, this.cam.aspect); const zf = me.alive && this.scopeLevel > 0 ? this.zoomFactor() : 1; this.zoomT += ((1 / zf) - this.zoomT) * Math.min(1, dt * 14); if (this.zoomT === 0) this.zoomT = 1;
    this.cam.fov = baseV * (1 / zf) + (baseV - baseV * (1 / zf)) * 0; this.cam.updateProjectionMatrix();
    // viewmodel
    if (me.alive) { this.vm.hidden = false; this.vm.update(dt, { speed: me.speed, phase: me.phase, air: !me.onGround, crouch: me.crouch, lookDx: this.lookDx, lookDy: this.lookDy, bob: this.settings.bobbing, scoped: this.scopeLevel > 0 && !!WEAPONS[me.cur]?.zoom.length && (WEAPONS[me.cur].type === "sniper" || true) && this.scopeLevel > 0, vmX: this.settings.vmX, vmY: this.settings.vmY, vmZ: this.settings.vmZ, landT: this.landT }); } else this.vm.hidden = true;
    // sol segue o jogador
    this.sun.position.set(eye.x + 40, 70, eye.z + 22); this.sun.target.position.set(eye.x, 0, eye.z); this.sun.target.updateMatrixWorld();
    this.fx.update(dt, this.cam);
    this.renderer.clear(); this.renderer.render(this.scene, this.cam);
    if (me.alive) { this.renderer.clearDepth(); this.renderer.render(this.vm.scene, this.vm.cam); }
    audio.setListener(eye.x, eye.z, yaw);
  }
  pickSpectate(): Actor | null {
    const me = this.me; const mates = this.actors.filter((a) => a.alive && a.p.team === me.p.team && a !== me);
    if (this.cfg.mode === "deathmatch" || this.cfg.mode === "training") return null;
    return mates.find((a) => a === this.spectate) ?? mates[0] ?? null;
  }

  // ---------------------------------------------------------------- HUD / radar / placar
  scoreboard() {
    return [...this.mv.players].map((p) => ({ id: p.id, name: p.name, team: p.team, kills: p.kills, deaths: p.deaths, assists: p.assists, score: p.score, mvp: p.mvp, money: p.money, alive: p.alive, ping: p.bot ? 0 : p.ping, bot: p.bot, hs: p.hs, me: p.id === this.me.id })).sort((a, b) => b.score - a.score);
  }
  buildHud(): HudState {
    const a = this.me; const p = a.p; const w = WEAPONS[a.cur]; const ws = a.ws[a.cur]; const m = this.mv;
    const mates = this.mv.players.filter((q) => q.team === p.team && q.id !== p.id).map((q) => ({ name: q.name, money: q.money, alive: q.alive, primary: q.primary, secondary: q.secondary, hp: q.hp }));
    const slots = this.inv(a).map((id) => ({ id, name: WEAPONS[id].name, slot: WEAPONS[id].slot, cur: id === a.cur, count: WEAPONS[id].slot === 3 ? p.grenades.filter((g) => g === id).length : 1 }));
    const spreadDeg = w && w.slot <= 1 && w.type !== "knife" ? this.spreadNow(a, w) : 0;
    const buyLeft = m.phase === "freeze" ? m.timer + 20 : Math.max(0, 20 - m.elapsed);
    return {
      alive: a.alive, hp: Math.max(0, Math.round(p.hp)), armor: Math.round(p.armor), helmet: p.helmet, kit: p.kit, money: p.money, team: p.team, name: p.name,
      weapon: w ? { id: w.id, name: w.name, type: w.type, ammo: ws?.ammo ?? 0, reserve: ws?.reserve ?? 0, mag: w.mag, reloading: a.reloading, reloadProg: a.reloading ? clamp(1 - (a.reloadEnd - this.time) / Math.max(0.1, w.reload), 0, 1) : 0, zoom: w.zoom.length > 0 } : null,
      slots, phase: m.phase, timer: Math.max(0, m.timer), round: m.round, score: { ...m.score }, aliveCT: m.players.filter((q) => q.team === "CT" && q.alive).length, aliveT: m.players.filter((q) => q.team === "T" && q.alive).length,
      bomb: { state: m.bomb.state, site: m.bomb.site, timer: Math.max(0, m.bomb.timer) }, hasBomb: p.hasBomb, canUse: this.canUse, useProg: this.useProg, usingKind: this.usingKind,
      killfeed: this.killfeed.map((k) => ({ ...k })), msgs: this.msgs.map((x) => x.text), buyOpen: this.buyOpen, buyLeft, mates, scoreboard: this.scoreboard(),
      hit: this.time - this.hit.t < 0.25 ? this.hit : null, dmg: this.dmgInd.map((d) => ({ ang: a.yaw + Math.PI - d.ang, a: 1 - (this.time - d.t) / 1.6 })), flash: this.flashMax > 0 ? clamp(this.flashT / Math.max(0.01, this.flashMax) * 1.6, 0, 1) * (this.flashT > 0 ? 1 : 0) : 0, hurt: this.hurtFlash,
      scoped: this.scopeLevel > 0 && !!w?.zoom.length, spread: spreadDeg, speed: a.speed, loc: this.curLoc, fps: Math.round(this.fps), ping: this.net ? Math.round(this.net.ping) : 0, mode: this.cfg.mode, map: this.map.name,
      roundResult: this.roundResult, spectating: this.spectate ? this.spectate.p.name : "", locked: this.locked, matchEnd: this.endSent, shake: this.shake, online: !!this.net, recoilIdx: a.recoilIdx, round1: m.round, maxRounds: this.cfg.maxRounds, canBuy: this.canBuyNow(),
    };
  }
  drawRadar() {
    const cv = this.o.radar.current; if (!cv) return; const x = cv.getContext("2d")!; const W = cv.width; const me = this.me; if (!me) return;
    const sc = this.settings.hud.radar * 1.0; const ppm = (4 / CELL) * (1.7 * sc); // pixels por metro
    x.save(); x.clearRect(0, 0, W, W); x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 1, 0, 7); x.clip(); x.fillStyle = "#0d121b"; x.fillRect(0, 0, W, W);
    x.translate(W / 2, W / 2); if (this.settings.hud.rotate) x.rotate(me.yaw); x.scale(ppm / (4 / CELL), ppm / (4 / CELL)); x.translate(-me.pos.x * (4 / CELL), -me.pos.z * (4 / CELL));
    x.imageSmoothingEnabled = false; x.drawImage(this.radarBase, 0, 0);
    const k = 4 / CELL;
    const dot = (px: number, pz: number, col: string, r = 3) => { x.fillStyle = col; x.beginPath(); x.arc(px * k, pz * k, r / (ppm / k), 0, 7); x.fill(); };
    const b = this.mv.bomb; if (b.state === "planted" || b.state === "dropped") dot(b.x, b.z, b.state === "planted" ? "#ff3030" : "#ffd23a", 5);
    for (const a of this.actors) {
      if (!a.alive || a === me) continue; const mate = a.p.team === me.p.team;
      if (!mate) { const eyeA = this.eyePos(a); let seen = false; for (const t of this.actors) { if (!t.alive || t.p.team !== me.p.team) continue; const e2 = this.eyePos(t); if (Math.hypot(a.pos.x - t.pos.x, a.pos.z - t.pos.z) < 55 && lineOfSight(this.map, [e2.x, e2.y, e2.z], [eyeA.x, eyeA.y - 0.3, eyeA.z], this.fx.smokeSpheres)) { seen = true; break; } } if (!seen) continue; }
      dot(a.pos.x, a.pos.z, mate ? "#4ea1ff" : "#ff4d4d", 4);
      x.strokeStyle = mate ? "#4ea1ff" : "#ff4d4d"; x.lineWidth = 1 / (ppm / k); x.beginPath(); x.moveTo(a.pos.x * k, a.pos.z * k); x.lineTo((a.pos.x - Math.sin(a.yaw) * 2.2) * k, (a.pos.z - Math.cos(a.yaw) * 2.2) * k); x.stroke();
    }
    x.restore();
    x.save(); x.translate(W / 2, W / 2); if (!this.settings.hud.rotate) x.rotate(-me.yaw); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(0, -8); x.lineTo(5.5, 6); x.lineTo(0, 3); x.lineTo(-5.5, 6); x.closePath(); x.fill(); x.restore();
    x.strokeStyle = "rgba(255,255,255,.35)"; x.lineWidth = 2; x.beginPath(); x.arc(W / 2, W / 2, W / 2 - 1, 0, 7); x.stroke();
  }
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export { Z_CT, Z_T, H_LOW, CRATE, LOW };
