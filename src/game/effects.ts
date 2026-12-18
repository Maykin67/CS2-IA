"use client";
// Efeitos: partículas instanciadas, decalques persistentes (sangue direcional/furos), traçantes, cápsulas, fumaça, fogo, explosões.
import * as THREE from "three";
import { CELL, GameMap, cellHeight, inMap, worldToCell } from "./shared/maps";
import { V3, raySegments } from "./shared/trace";

const MAXP = 1400;
function tex(draw: (x: CanvasRenderingContext2D, s: number) => void, s = 128) { const c = document.createElement("canvas"); c.width = c.height = s; draw(c.getContext("2d")!, s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

class Decals {
  mesh: THREE.InstancedMesh; n = 0; cap: number; next = 0; m = new THREE.Matrix4();
  constructor(scene: THREE.Scene, cap: number, texture: THREE.Texture, order: number) {
    this.cap = cap;
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, cap);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = order; this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);
  }
  add(pos: THREE.Vector3, normal: THREE.Vector3, sx: number, sy: number, along: THREE.Vector3 | null, color: THREE.Color) {
    const n = normal.clone().normalize();
    let t = along ? along.clone().addScaledVector(n, -along.dot(n)) : new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    if (!along) t.addScaledVector(n, -t.dot(n));
    if (t.lengthSq() < 1e-5) t.set(n.y > 0.9 ? 1 : 0, n.y > 0.9 ? 0 : 1, 0);
    t.normalize(); const b = n.clone().cross(t).normalize();
    this.m.makeBasis(t.multiplyScalar(sx), b.multiplyScalar(sy), n);
    this.m.setPosition(pos.x + n.x * 0.012, pos.y + n.y * 0.012, pos.z + n.z * 0.012);
    const i = this.next; this.next = (this.next + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1);
    this.mesh.setMatrixAt(i, this.m); this.mesh.setColorAt(i, color);
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.next = 0; this.mesh.count = 0; }
  setCap(c: number) { this.cap = Math.min(c, this.mesh.instanceMatrix.count); }
}

interface Smoke { x: number; y: number; z: number; r: number; t: number; dur: number }
export class Effects {
  scene: THREE.Scene; map: GameMap; cam: THREE.Camera;
  // partículas SoA
  px = new Float32Array(MAXP * 3); pv = new Float32Array(MAXP * 3); life = new Float32Array(MAXP); maxLife = new Float32Array(MAXP); size = new Float32Array(MAXP); size1 = new Float32Array(MAXP);
  col = new Float32Array(MAXP * 3); grav = new Float32Array(MAXP); drag = new Float32Array(MAXP); flags = new Uint8Array(MAXP); // 1=colide,2=sangue,4=aditivo-like(fogo)
  alive = 0; partMesh: THREE.InstancedMesh; aAlpha: THREE.InstancedBufferAttribute;
  blood: Decals; holes: Decals; scorch: Decals;
  tracers: { m: THREE.Mesh; t: number }[] = []; shells: { m: THREE.Mesh; v: THREE.Vector3; t: number; w: THREE.Vector3; rest: boolean }[] = [];
  smokes: Smoke[] = []; fires: { x: number; z: number; t: number; dur: number; light: THREE.PointLight }[] = [];
  lights: { l: THREE.PointLight; t: number; max: number }[] = [];
  particleScale = 1; mt = new THREE.Matrix4(); q = new THREE.Quaternion(); sc = new THREE.Vector3(); c = new THREE.Color();
  onBloodDrip?: (p: THREE.Vector3) => void;

  constructor(scene: THREE.Scene, map: GameMap, cam: THREE.Camera, decalCap = 400) {
    this.scene = scene; this.map = map; this.cam = cam;
    const soft = tex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.5, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, s, s); });
    const mat = new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false });
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(MAXP), 1);
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aAlpha;\nvarying float vAlpha;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlpha = aAlpha;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAlpha;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vAlpha;");
    };
    const geo = new THREE.PlaneGeometry(1, 1); geo.setAttribute("aAlpha", this.aAlpha);
    this.partMesh = new THREE.InstancedMesh(geo, mat, MAXP); this.partMesh.frustumCulled = false; this.partMesh.count = 0; this.partMesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.partMesh.renderOrder = 5;
    scene.add(this.partMesh);
    const splat = tex((x, s) => {
      x.clearRect(0, 0, s, s); x.fillStyle = "#fff";
      x.beginPath(); x.ellipse(s / 2, s / 2, s * 0.22, s * 0.16, 0, 0, 7); x.fill();
      for (let i = 0; i < 26; i++) { const a = Math.random() * 7, d = s * (0.1 + Math.random() * 0.38); const rr = 2 + Math.random() * 8 * (1 - d / (s * 0.5)); x.beginPath(); x.ellipse(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d * 0.75, rr * 1.5, rr, a, 0, 7); x.fill(); }
      x.lineWidth = 2; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; x.beginPath(); x.moveTo(s / 2, s / 2); x.lineTo(s / 2 + Math.cos(a) * s * (0.25 + Math.random() * 0.22), s / 2 + Math.sin(a) * s * (0.2 + Math.random() * 0.18)); x.stroke(); }
    }, 256);
    const hole = tex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "rgba(10,10,10,1)"); g.addColorStop(0.35, "rgba(20,20,20,.9)"); g.addColorStop(0.6, "rgba(40,35,30,.35)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, s, s); });
    const sco = tex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, "rgba(0,0,0,.9)"); g.addColorStop(0.6, "rgba(15,10,5,.6)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, s, s); });
    this.blood = new Decals(scene, 700, splat, 2); this.holes = new Decals(scene, 400, hole, 3); this.scorch = new Decals(scene, 24, sco, 1);
    this.blood.cap = decalCap; this.holes.cap = Math.min(400, decalCap);
    for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 1), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); this.tracers.push({ m, t: 0 }); }
    const sg = new THREE.CylinderGeometry(0.0055, 0.0055, 0.036, 6); sg.rotateX(Math.PI / 2); const sm = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1, roughness: 0.3 });
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(sg, sm); m.visible = false; scene.add(m); this.shells.push({ m, v: new THREE.Vector3(), t: 99, w: new THREE.Vector3(), rest: false }); }
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffaa55, 0, 12, 2); scene.add(l); this.lights.push({ l, t: 0, max: 0.1 }); }
  }
  setScale(s: number, decals: number) { this.particleScale = s; this.blood.cap = Math.min(700, decals); this.holes.cap = Math.min(400, decals); }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, size1: number, r: number, g: number, b: number, grav: number, drag: number, flags: number) {
    if (this.alive >= MAXP) return;
    const i = this.alive++;
    this.px[i * 3] = x; this.px[i * 3 + 1] = y; this.px[i * 3 + 2] = z; this.pv[i * 3] = vx; this.pv[i * 3 + 1] = vy; this.pv[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.size1[i] = size1; this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b; this.grav[i] = grav; this.drag[i] = drag; this.flags[i] = flags;
  }
  private kill(i: number) {
    const l = --this.alive; if (i === l) return;
    for (let k = 0; k < 3; k++) { this.px[i * 3 + k] = this.px[l * 3 + k]; this.pv[i * 3 + k] = this.pv[l * 3 + k]; this.col[i * 3 + k] = this.col[l * 3 + k]; }
    this.life[i] = this.life[l]; this.maxLife[i] = this.maxLife[l]; this.size[i] = this.size[l]; this.size1[i] = this.size1[l]; this.grav[i] = this.grav[l]; this.drag[i] = this.drag[l]; this.flags[i] = this.flags[l];
  }

  /** Sangue: névoa na entrada, jato direcional na saída, decalques instantâneos na superfície atrás do alvo. */
  bloodHit(pos: THREE.Vector3, dir: THREE.Vector3, group: string, power: number, killed: boolean) {
    const k = this.particleScale; const d = dir.clone().normalize();
    const n = Math.round((group === "head" ? 30 : 18) * (0.6 + power * 0.7) * (killed ? 1.5 : 1) * k);
    for (let i = 0; i < n; i++) { // jato frontal (saída)
      const sp = rnd(2.5, 9 + power * 7);
      const jx = d.x + rnd(-0.28, 0.28), jy = d.y + rnd(-0.2, 0.32), jz = d.z + rnd(-0.28, 0.28);
      this.spawn(pos.x, pos.y, pos.z, jx * sp, jy * sp + 0.8, jz * sp, rnd(0.7, 1.7), rnd(0.035, 0.085), 0.02, rnd(0.45, 0.7), 0.0, 0.02, 9.8, 0.4, 3);
    }
    for (let i = 0; i < Math.round(8 * k); i++) { // névoa de entrada
      const sp = rnd(0.6, 2.4);
      this.spawn(pos.x, pos.y, pos.z, -d.x * sp + rnd(-0.8, 0.8), rnd(-0.3, 1.1), -d.z * sp + rnd(-0.8, 0.8), rnd(0.25, 0.5), rnd(0.12, 0.26), 0.35, 0.55, 0.02, 0.03, 0.8, 2, 0);
    }
    for (let i = 0; i < Math.round(6 * k); i++) { const sp = rnd(1, 3); this.spawn(pos.x, pos.y, pos.z, d.x * sp + rnd(-0.5, 0.5), rnd(0.5, 2), d.z * sp + rnd(-0.5, 0.5), rnd(0.35, 0.7), rnd(0.18, 0.34), 0.45, 0.5, 0.01, 0.02, 1.5, 1.8, 0); }
    // decalque direcional imediato na superfície atrás do alvo (parede/chão)
    const o: V3 = [pos.x, pos.y, pos.z], dd: V3 = [d.x, d.y, d.z];
    const segs = raySegments(this.map, o, dd, 7.5);
    let floorT = 99; if (d.y < -0.02) floorT = -pos.y / d.y;
    const reps = group === "head" || killed ? 3 : 1;
    for (let r = 0; r < reps; r++) {
      const jit = new THREE.Vector3(rnd(-0.12, 0.12), rnd(-0.1, 0.12), rnd(-0.12, 0.12) * (r + 1));
      const dj = d.clone().add(jit).normalize();
      const ss = raySegments(this.map, [pos.x, pos.y, pos.z], [dj.x, dj.y, dj.z], 7.5);
      if (ss.length && (ss[0].t0 < floorT || r > 0)) {
        const s = ss[0]; const dist = s.t0; const p = pos.clone().addScaledVector(dj, s.t0);
        const nrm = new THREE.Vector3(...s.normal);
        const sz = Math.max(0.25, (1.5 - dist * 0.16) * (0.6 + power * 0.4)) * (group === "head" ? 1.25 : 1) * (r === 0 ? 1 : 0.55);
        this.blood.add(p, nrm, sz * 1.5, sz * 0.9, dj, this.bloodColor());
      } else if (floorT < 7) {
        const p = pos.clone().addScaledVector(d, floorT); p.y = 0;
        this.blood.add(p, new THREE.Vector3(0, 1, 0), 0.9 * (r === 0 ? 1 : 0.5), 0.5, d, this.bloodColor());
      }
    }
    void segs;
  }
  bloodColor() { return this.c.setRGB(0.28 + Math.random() * 0.22, 0.0, 0.01).clone(); }
  bloodPool(pos: THREE.Vector3, size = 1.2) { this.blood.add(new THREE.Vector3(pos.x, 0, pos.z), new THREE.Vector3(0, 1, 0), size * 1.2, size, null, this.c.setRGB(0.22, 0, 0.005).clone()); }

  impact(pos: THREE.Vector3, normal: THREE.Vector3, kind: string) {
    const k = this.particleScale; const wood = kind === "wood";
    this.holes.add(pos, normal, 0.11, 0.11, null, this.c.setRGB(1, 1, 1).clone());
    const n = Math.round(7 * k);
    for (let i = 0; i < n; i++) { const s = rnd(1, 4); this.spawn(pos.x, pos.y, pos.z, normal.x * s + rnd(-1.3, 1.3), normal.y * s + rnd(0, 2), normal.z * s + rnd(-1.3, 1.3), rnd(0.25, 0.6), rnd(0.04, 0.09), 0.01, wood ? 0.45 : 0.62, wood ? 0.32 : 0.58, wood ? 0.2 : 0.5, 5, 1.5, 1); }
    for (let i = 0; i < Math.round(3 * k); i++) this.spawn(pos.x, pos.y, pos.z, normal.x * 0.8 + rnd(-0.4, 0.4), normal.y * 0.8 + rnd(0, 0.5), normal.z * 0.8 + rnd(-0.4, 0.4), rnd(0.5, 0.9), rnd(0.12, 0.2), 0.4, 0.65, 0.6, 0.5, -0.3, 2.5, 0);
    for (let i = 0; i < Math.round(3 * k); i++) { const s = rnd(4, 9); this.spawn(pos.x, pos.y, pos.z, normal.x * s + rnd(-2, 2), normal.y * s + rnd(-1, 2), normal.z * s + rnd(-2, 2), 0.18, 0.025, 0.01, 1, 0.8, 0.35, 6, 0.5, 0); }
  }
  tracer(a: THREE.Vector3, b: THREE.Vector3) {
    const t = this.tracers.find((x) => x.t <= 0) ?? this.tracers[0];
    const d = b.clone().sub(a); const l = d.length(); if (l < 1) return;
    t.m.position.copy(a).addScaledVector(d, 0.5); t.m.lookAt(b); t.m.scale.set(1, 1, l); t.m.visible = true; t.t = 0.07;
  }
  flash(pos: THREE.Vector3, color = 0xffb060, intensity = 4, dur = 0.06, dist = 10) {
    const L = this.lights.find((x) => x.t <= 0) ?? this.lights[0];
    L.l.position.copy(pos); L.l.color.set(color); L.l.intensity = intensity; L.l.distance = dist; L.t = dur; L.max = dur;
  }
  shell(pos: THREE.Vector3, vel: THREE.Vector3) {
    const s = this.shells.find((x) => x.t > 6) ?? this.shells[0];
    s.m.position.copy(pos); s.v.copy(vel); s.t = 0; s.m.visible = true; s.w.set(rnd(-20, 20), rnd(-20, 20), rnd(-20, 20)); s.rest = false;
  }
  explosion(pos: THREE.Vector3, big = 1) {
    const k = this.particleScale;
    for (let i = 0; i < 40 * k; i++) { const a = Math.random() * 6.28, up = Math.random() * 3 * big, s = rnd(2, 9) * big; this.spawn(pos.x, pos.y + 0.4, pos.z, Math.cos(a) * s, up + 1, Math.sin(a) * s, rnd(0.4, 1.0), rnd(0.8, 1.8) * big, 3 * big, 1, rnd(0.35, 0.65), 0.1, -0.5, 2.2, 0); }
    for (let i = 0; i < 40 * k; i++) { const a = Math.random() * 6.28, s = rnd(1, 7) * big; this.spawn(pos.x, pos.y + 0.4, pos.z, Math.cos(a) * s, rnd(0, 4) * big, Math.sin(a) * s, rnd(1.4, 3.2), rnd(1.0, 2.0) * big, 4 * big, 0.2, 0.2, 0.2, -0.3, 1.5, 0); }
    for (let i = 0; i < 26 * k; i++) { const a = Math.random() * 6.28, s = rnd(6, 16) * big; this.spawn(pos.x, pos.y + 0.3, pos.z, Math.cos(a) * s, rnd(2, 10), Math.sin(a) * s, rnd(0.5, 1.2), 0.06, 0.01, 1, 0.7, 0.2, 9.8, 0.3, 1); }
    this.flash(new THREE.Vector3(pos.x, pos.y + 1, pos.z), 0xffa040, 30, 0.35, 30);
    this.scorch.add(new THREE.Vector3(pos.x, 0, pos.z), new THREE.Vector3(0, 1, 0), 5 * big, 5 * big, null, this.c.setRGB(1, 1, 1).clone());
  }
  smoke(pos: THREE.Vector3) { this.smokes.push({ x: pos.x, y: pos.y + 1.2, z: pos.z, r: 0.5, t: 0, dur: 19 }); }
  fire(pos: THREE.Vector3, dur = 7) {
    const l = new THREE.PointLight(0xff6a1a, 6, 9, 2); l.position.set(pos.x, 0.8, pos.z); this.scene.add(l);
    this.fires.push({ x: pos.x, z: pos.z, t: 0, dur, light: l });
  }
  muzzleSmoke(pos: THREE.Vector3, dir: THREE.Vector3, sil = false) {
    if (Math.random() < 0.6 * this.particleScale) this.spawn(pos.x, pos.y, pos.z, dir.x * 1.2 + rnd(-0.2, 0.2), dir.y * 1.2 + rnd(0, 0.4), dir.z * 1.2 + rnd(-0.2, 0.2), sil ? 0.5 : rnd(0.7, 1.2), rnd(0.06, 0.1), 0.45, 0.7, 0.7, 0.72, -0.2, 2.2, 0);
  }
  get smokeSpheres() { return this.smokes.filter((s) => s.t < s.dur - 1).map((s) => ({ x: s.x, y: s.y, z: s.z, r: Math.min(3.4, s.r) })); }
  /** Retorna true se a posição está dentro de fumaça (para o HUD/IA). */
  clear() { this.alive = 0; this.blood.clear(); this.holes.clear(); this.scorch.clear(); this.smokes = []; this.fires.forEach((f) => this.scene.remove(f.light)); this.fires = []; }

  private wallNormal(px: number, py: number, pz: number, nx: number, ny: number, nz: number): THREE.Vector3 {
    // Normal da face pela qual a partícula entrou na célula sólida
    const ocx = worldToCell(px), ocz = worldToCell(pz), ncx = worldToCell(nx), ncz = worldToCell(nz);
    if (ncx !== ocx && (ncz === ocz || Math.abs(nx - px) > Math.abs(nz - pz))) return new THREE.Vector3(ncx > ocx ? -1 : 1, 0, 0);
    if (ncz !== ocz) return new THREE.Vector3(0, 0, ncz > ocz ? -1 : 1);
    void py; void ny; return new THREE.Vector3(0, 1, 0);
  }

  update(dt: number, cam: THREE.Camera) {
    this.cam = cam;
    // partículas
    for (let i = this.alive - 1; i >= 0; i--) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); continue; }
      const fl = this.flags[i], i3 = i * 3; const dr = Math.exp(-this.drag[i] * dt * (fl & 2 ? 0.15 : 1));
      this.pv[i3] *= dr; this.pv[i3 + 2] *= dr; this.pv[i3 + 1] = (this.pv[i3 + 1] - this.grav[i] * dt) * (fl & 2 ? 1 : dr);
      const ox = this.px[i3], oy = this.px[i3 + 1], oz = this.px[i3 + 2];
      const nx = ox + this.pv[i3] * dt, ny = oy + this.pv[i3 + 1] * dt, nz = oz + this.pv[i3 + 2] * dt;
      if (fl & 1) {
        const cx = worldToCell(nx), cz = worldToCell(nz);
        const H = inMap(cx, cz) ? cellHeight(this.map, cx, cz) : 5;
        if (ny < 0.01 && this.pv[i3 + 1] < 0) {
          if (fl & 2) { if (Math.random() < 0.55) { const s = this.size[i] * rnd(3.5, 7); this.blood.add(new THREE.Vector3(nx, 0, nz), new THREE.Vector3(0, 1, 0), s * 1.4, s, new THREE.Vector3(this.pv[i3], 0, this.pv[i3 + 2]), this.bloodColor()); } this.kill(i); continue; }
          this.pv[i3 + 1] *= -0.35; this.pv[i3] *= 0.6; this.pv[i3 + 2] *= 0.6; this.px[i3 + 1] = 0.01; this.px[i3] = nx; this.px[i3 + 2] = nz; continue;
        }
        if (H > ny) {
          if (fl & 2) { const nrm = this.wallNormal(ox, oy, oz, nx, ny, nz); if (Math.random() < 0.7) { const s = this.size[i] * rnd(4, 8); this.blood.add(new THREE.Vector3(ox, Math.max(0.05, oy), oz), nrm, s * 1.2, s * (1 + Math.random()), new THREE.Vector3(this.pv[i3], this.pv[i3 + 1], this.pv[i3 + 2]), this.bloodColor()); } this.kill(i); continue; }
          const nrm = this.wallNormal(ox, oy, oz, nx, ny, nz);
          const vn = this.pv[i3] * nrm.x + this.pv[i3 + 2] * nrm.z;
          this.pv[i3] -= 1.6 * vn * nrm.x; this.pv[i3 + 2] -= 1.6 * vn * nrm.z; continue;
        }
      }
      this.px[i3] = nx; this.px[i3 + 1] = ny; this.px[i3 + 2] = nz;
    }
    // fumaça: gera puffs
    for (const s of this.smokes) {
      s.t += dt;
      if (s.t < 2.2 && this.alive < MAXP - 60) for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, rr = Math.random() * 2.2; this.spawn(s.x + Math.cos(a) * rr * 0.3, s.y - 0.6 + Math.random() * 1.5, s.z + Math.sin(a) * rr * 0.3, Math.cos(a) * rr * 0.9, rnd(-0.3, 0.9), Math.sin(a) * rr * 0.9, rnd(14, 18), rnd(2, 3), 3.6, 0.62, 0.64, 0.66, 0, 1.4, 0); }
      if (s.t < 2.2) s.r = Math.min(3.4, 0.5 + s.t * 1.4);
      if (s.t > s.dur - 1) s.r = Math.max(0, s.r - dt * 3);
    }
    this.smokes = this.smokes.filter((s) => s.t < s.dur);
    // fogo
    for (const f of this.fires) {
      f.t += dt; f.light.intensity = 5 + Math.sin(f.t * 30) * 1.5 + Math.random();
      if (f.t < f.dur) for (let k = 0; k < 4 * this.particleScale; k++) { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * 2.8; this.spawn(f.x + Math.cos(a) * rr, 0.1, f.z + Math.sin(a) * rr, rnd(-0.3, 0.3), rnd(1.5, 3.4), rnd(-0.3, 0.3), rnd(0.4, 0.9), rnd(0.5, 0.9), 0.1, 1, rnd(0.3, 0.55), 0.05, -0.2, 0.5, 0); }
      if (Math.random() < 0.3 && f.t < f.dur) this.spawn(f.x + rnd(-2, 2), 1, f.z + rnd(-2, 2), 0, 1.2, 0, 1.6, 0.8, 1.8, 0.1, 0.1, 0.1, 0, 0.5, 0);
    }
    this.fires = this.fires.filter((f) => { if (f.t >= f.dur) { this.scene.remove(f.light); return false; } return true; });
    // render partículas
    let n = 0; const cq = cam.quaternion;
    for (let i = 0; i < this.alive; i++) {
      const f = 1 - this.life[i] / this.maxLife[i]; const s = this.size[i] + (this.size1[i] - this.size[i]) * ((this.flags[i] & 2) ? 0 : f);
      this.sc.set(s, s, s); this.mt.compose(new THREE.Vector3(this.px[i * 3], this.px[i * 3 + 1], this.px[i * 3 + 2]), cq, this.sc);
      this.partMesh.setMatrixAt(n, this.mt); this.partMesh.setColorAt(n, this.c.setRGB(this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]));
      const a = (this.flags[i] & 2) ? Math.min(1, this.life[i] * 3) : Math.min(1, (1 - f) * 2.2) * (this.size[i] > 0.6 ? 0.55 : 1);
      this.aAlpha.setX(n, a); n++;
    }
    this.partMesh.count = n; this.partMesh.instanceMatrix.needsUpdate = true; if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true; this.aAlpha.needsUpdate = true;
    // tracers
    for (const t of this.tracers) if (t.t > 0) { t.t -= dt; (t.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.t / 0.07) * 0.9; if (t.t <= 0) t.m.visible = false; }
    // luzes
    for (const L of this.lights) if (L.t > 0) { L.t -= dt; L.l.intensity *= Math.max(0, L.t / L.max); if (L.t <= 0) L.l.intensity = 0; }
    // cápsulas
    for (const s of this.shells) {
      if (s.t > 6 || !s.m.visible) continue; s.t += dt;
      if (!s.rest) {
        s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt;
        const cx = worldToCell(s.m.position.x), cz = worldToCell(s.m.position.z);
        if (inMap(cx, cz) && cellHeight(this.map, cx, cz) > s.m.position.y) { s.v.x *= -0.4; s.v.z *= -0.4; s.m.position.x += s.v.x * dt * 2; s.m.position.z += s.v.z * dt * 2; }
        if (s.m.position.y < 0.01) { s.m.position.y = 0.01; s.v.y *= -0.4; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.5); if (Math.abs(s.v.y) < 0.4) { s.rest = true; s.m.rotation.set(Math.PI / 2, s.m.rotation.y, 0); } }
      }
      if (s.t > 5.5) s.m.visible = false;
    }
  }
}
export { CELL };
