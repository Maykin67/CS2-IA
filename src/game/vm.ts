"use client";
// Viewmodel em primeira pessoa: arma + mãos + braços e todas as animações (saque, disparo, recarga, inspeção, ataque).
import * as THREE from "three";
import { WModel, HandRig, buildWeapon, buildKnife, makeHand, getEnv } from "./weaponModels";
import { WEAPONS } from "./shared/weapons";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ss = (a: number, b: number, t: number) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const hashId = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return h; };

export interface VmCtx { speed: number; phase: number; air: boolean; crouch: number; lookDx: number; lookDy: number; bob: number; scoped: boolean; vmX: number; vmY: number; vmZ: number; landT: number }
type AnimName = "draw" | "idle" | "reload" | "inspect" | "attack1" | "attack2" | "bolt" | "pump" | "throw" | "plant";

export class ViewModel {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(68, 16 / 9, 0.01, 10);
  root = new THREE.Group(); model: WModel | null = null; wid = "";
  rh!: HandRig; lh!: HandRig; armR: THREE.Mesh; armL: THREE.Mesh; cuffR: THREE.Mesh; cuffL: THREE.Mesh;
  anim: { name: AnimName; t: number; dur: number } = { name: "idle", t: 0, dur: 1 };
  kick = 0; sway = V(); swayV = V(); flash: THREE.Sprite; flashLight: THREE.PointLight; flashT = 0;
  hidden = false; sleeve = "#2c3a52"; tone = "#c99a76"; glove: { ref: string; wear: number } | null = null; magShown = true; shellsLoaded = 0;
  bobx = 0; boby = 0;
  constructor() {
    this.cam.position.set(0, 0, 0); this.scene.add(this.cam, this.root);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(-1, 2, 1); this.scene.add(d);
    const d2 = new THREE.DirectionalLight(0x9ec3ff, 0.8); d2.position.set(2, 0, 1); this.scene.add(d2);
    const cyl = () => { const g = new THREE.CylinderGeometry(0.036, 0.046, 1, 12); g.rotateX(Math.PI / 2); return g; };
    const am = new THREE.MeshStandardMaterial({ color: this.sleeve, roughness: 0.85 }); this.armR = new THREE.Mesh(cyl(), am); this.armL = new THREE.Mesh(cyl(), am);
    const cm = new THREE.MeshStandardMaterial({ color: "#14171d", roughness: 0.9 }); const cg = () => { const g = new THREE.CylinderGeometry(0.043, 0.043, 0.035, 12); g.rotateX(Math.PI / 2); return g; };
    this.cuffR = new THREE.Mesh(cg(), cm); this.cuffL = new THREE.Mesh(cg(), cm);
    this.scene.add(this.armR, this.armL, this.cuffR, this.cuffL);
    const ft = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,230,1)"); g.addColorStop(0.25, "rgba(255,210,120,.9)"); g.addColorStop(0.6, "rgba(255,120,30,.35)"); g.addColorStop(1, "rgba(255,80,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.fillStyle = "rgba(255,240,200,.9)"; for (let i = 0; i < 6; i++) { x.save(); x.translate(64, 64); x.rotate(i * 1.05 + Math.random()); x.beginPath(); x.moveTo(0, -4); x.lineTo(60 - Math.random() * 14, 0); x.lineTo(0, 4); x.fill(); x.restore(); } return new THREE.CanvasTexture(c); })();
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.flash.visible = false; this.flash.scale.set(0.25, 0.25, 1);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 3); this.scene.add(this.flashLight);
    this.rh = makeHand(); this.lh = makeHand();
  }
  init(renderer: THREE.WebGLRenderer) { this.scene.environment = getEnv(renderer); }
  resize(aspect: number, fov: number) { this.cam.aspect = aspect; this.cam.fov = fov; this.cam.updateProjectionMatrix(); }

  setWeapon(id: string, skinRef: string | null, wear: number, glove: { ref: string; wear: number } | null, team: "CT" | "T") {
    if (this.model) { this.root.remove(this.model.group); }
    this.wid = id; this.glove = glove; this.sleeve = team === "CT" ? "#2d3e5e" : "#6d5b3a"; this.tone = team === "CT" ? "#c99a76" : "#b98a64";
    (this.armR.material as THREE.MeshStandardMaterial).color.set(this.sleeve);
    const m = id.startsWith("knife_") ? buildKnife(id.slice(6), skinRef, wear) : buildWeapon(id, skinRef, wear);
    this.model = m; this.root.add(m.group); m.group.add(this.flash);
    this.flash.position.copy(m.muzzle.position);
    const old = [this.rh, this.lh]; old.forEach((h) => h.group.parent?.remove(h.group));
    this.rh = makeHand(this.tone, glove); this.lh = makeHand(this.tone, glove);
    m.group.add(this.rh.group, this.lh.group);
    const R = new THREE.Matrix4(); const type = WEAPONS[id.startsWith("knife_") ? "knife" : id]?.type ?? "rifle";
    if (m.knife) {
      R.makeBasis(V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)); this.rh.group.quaternion.setFromRotationMatrix(R); this.rh.group.position.set(m.grip.x + 0.035, m.grip.y + 0.01, m.grip.z - 0.0); this.rh.curl(0.95); this.lh.group.visible = false;
      if (id.includes("karambit")) { this.rh.group.position.set(0.03, 0.0, 0.01); }
    } else if (type === "grenade" || id === "c4") {
      R.makeBasis(V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)); this.rh.group.quaternion.setFromRotationMatrix(R); this.rh.group.position.set(0.05, 0.0, 0.0); this.rh.curl(0.9);
      this.lh.group.visible = id === "c4"; this.lh.group.position.set(-0.07, -0.03, 0); this.lh.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)));
    } else {
      R.makeBasis(V(0, -1, 0), V(0, 0, -1), V(1, 0, 0)); this.rh.group.quaternion.setFromRotationMatrix(R);
      this.rh.group.position.set(m.grip.x + 0.054, m.grip.y + 0.0, m.grip.z + 0.016); this.rh.curl(0.95);
      this.lh.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
      this.lh.group.position.set(m.fore.x - 0.043, m.fore.y - 0.045, m.fore.z); this.lh.curl(0.85);
      if (type === "pistol") { this.lh.group.position.set(-0.052, m.grip.y - 0.035, m.grip.z - 0.005); this.lh.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0))); this.lh.curl(0.9); }
    }
    this.play("draw", WEAPONS[id.startsWith("knife_") ? "knife" : id]?.draw ?? 0.8);
  }
  play(name: AnimName, dur: number) { this.anim = { name, t: 0, dur }; }
  get busy() { return this.anim.name !== "idle" && this.anim.t < this.anim.dur; }
  muzzleWorld(out = V()) { if (!this.model) return out; this.model.group.updateMatrixWorld(true); return this.model.muzzle.getWorldPosition(out); }
  ejectWorld(out = V()) { if (!this.model) return out; return this.model.eject.getWorldPosition(out); }
  fire(sil = false) { this.kick = Math.min(1.4, this.kick + 1); if (!sil) { this.flashT = 0.045; } }

  update(dt: number, c: VmCtx) {
    const m = this.model; if (!m) return;
    this.root.visible = !this.hidden;
    const a = this.anim; a.t += dt; const u = Math.min(1, a.t / a.dur);
    const done = a.t >= a.dur;
    const w = WEAPONS[this.wid.startsWith("knife_") ? "knife" : this.wid]; const type = w?.type ?? "rifle";
    const g = m.group, bodyG = m.body;
    // base
    const base = type === "pistol" ? V(0.13, -0.135, -0.27) : m.knife ? V(0.15, -0.18, -0.32) : type === "grenade" ? V(0.13, -0.2, -0.32) : this.wid === "c4" ? V(0.05, -0.22, -0.38) : type === "sniper" ? V(0.16, -0.18, -0.3) : V(0.165, -0.185, -0.29);
    const pos = base.clone().add(V(c.vmX * 0.1, c.vmY * 0.1, c.vmZ * 0.1)); const rot = V(); const lhOff = V(); let lhMode = 0; // 0 fore 1 mag
    let magOff = V(), magVis = true, slideZ = 0, boltZ = 0, pumpZ = 0, rhCurl = 0.95, lhCurl = 0.85, bodyRot = V(), handleA = 0;
    const ease = (t: number) => t * t * (3 - 2 * t);
    const s = c.scoped ? 0 : 1;
    // balanço ao andar
    const mv = Math.min(1, c.speed / 5.5) * (c.air ? 0 : 1);
    const bobAmt = 0.006 * c.bob * mv;
    pos.x += Math.cos(c.phase) * bobAmt * 1.2; pos.y += Math.abs(Math.sin(c.phase)) * bobAmt * -1.4;
    rot.z += Math.cos(c.phase) * 0.012 * mv * c.bob;
    if (c.air) { pos.y += 0.012; rot.x += 0.03; }
    pos.y -= c.landT * 0.04; pos.y += c.crouch * 0.01;
    // inércia do mouse
    this.swayV.x += (-c.lookDx * 0.00045 - this.sway.x) * 40 * dt; this.swayV.y += (c.lookDy * 0.00045 - this.sway.y) * 40 * dt;
    this.swayV.multiplyScalar(Math.exp(-dt * 12)); this.sway.x += this.swayV.x * dt * 10; this.sway.y += this.swayV.y * dt * 10; this.sway.multiplyScalar(Math.exp(-dt * 6));
    pos.x += Math.max(-0.03, Math.min(0.03, this.sway.x)); pos.y += Math.max(-0.03, Math.min(0.03, this.sway.y)); rot.y += this.sway.x * 1.5; rot.x += this.sway.y * 1.5;
    // recuo
    this.kick = Math.max(0, this.kick - dt * (type === "pistol" ? 7 : 9));
    const k = Math.min(1.2, this.kick);
    pos.z += k * (m.knife ? 0 : 0.035); pos.y += k * 0.006; rot.x += k * (type === "sniper" ? 0.09 : 0.045); rot.z += k * 0.01 * (hashId(this.wid) % 2 ? 1 : -1);
    if (type === "pistol" || this.wid.includes("deagle")) slideZ = Math.max(0, k * 0.045); else if (m.bolt) boltZ = Math.max(0, k * 0.03);
    const hh = hashId(this.wid);

    switch (a.name) {
      case "draw": { const e = ease(u); pos.y -= (1 - e) * 0.32; pos.z += (1 - e) * 0.05; rot.x += (1 - e) * 0.9; rot.z -= (1 - e) * 0.35; break; }
      case "reload": {
        if (type === "pistol") {
          const t = u; lhMode = 1;
          rot.z += 0.35 * ss(0, 0.15, t) * (1 - ss(0.85, 1, t)); rot.x += 0.12 * ss(0, 0.15, t) * (1 - ss(0.85, 1, t));
          const out = ss(0.2, 0.34, t), inn = ss(0.58, 0.74, t);
          magOff = V(0, -0.2 * out * (1 - inn) - 0.2 * (1 - inn) * (t > 0.4 ? 1 : 0), 0); magVis = !(t > 0.34 && t < 0.45);
          const hand = ss(0.1, 0.2, t) * (1 - ss(0.74, 0.85, t));
          lhOff.set(0.0, -0.02 - 0.12 * ss(0.3, 0.42, t) * (1 - ss(0.45, 0.55, t)) + 0.1 * (1 - inn) * (t > 0.4 ? 1 : 0), 0).multiplyScalar(1);
          lhMode = hand; if (t > 0.76 && t < 0.92) slideZ = 0.045 * Math.sin(ss(0.76, 0.84, t) * Math.PI) * (t < 0.84 ? 1 : (1 - ss(0.84, 0.92, t)));
        } else if (type === "shotgun") {
          const shells = 4; const tt = u * (shells + 1.2); lhMode = ss(0, 0.12, u) * (1 - ss(0.9, 1, u));
          pos.y -= 0.02 * lhMode; rot.z += 0.5 * lhMode; rot.x += 0.25 * lhMode; pos.x -= 0.03 * lhMode;
          const ph = (tt % 1); lhOff.set(0.02, -0.05 - 0.06 * Math.sin(ph * Math.PI), 0.1 - 0.12 * ph);
          if (u > 0.9 && m.pump) pumpZ = 0.07 * Math.sin(ss(0.9, 1, u) * Math.PI);
        } else {
          const t = u; const tilt = ss(0, 0.12, t) * (1 - ss(0.88, 1, t));
          rot.z += 0.28 * tilt; rot.x += 0.13 * tilt; pos.x -= 0.025 * tilt; pos.y += 0.01 * tilt;
          const outT = ss(0.14, 0.3, t), inT = ss(0.55, 0.7, t);
          lhMode = ss(0.03, 0.14, t) * (1 - ss(0.72, 0.8, t)); // vai à mag
          const down = 0.28 * (outT * (1 - ss(0.3, 0.42, t)));
          magOff = V(0.0, -0.3 * (1 - inT) * (t > 0.3 ? 1 : outT), 0.02 * (1 - inT) * (t > 0.3 ? 1 : 0)); magVis = t < 0.36 || t > 0.5;
          lhOff.set(0, -down - (t > 0.42 && t < 0.6 ? 0.2 * Math.sin(ss(0.42, 0.6, t) * Math.PI) : 0) + 0.02 * ss(0.66, 0.72, t) * (1 - ss(0.72, 0.78, t)), 0);
          // alavanca de armar
          const ch = ss(0.8, 0.88, t) * (1 - ss(0.88, 0.95, t)); boltZ = 0.045 * ch;
          if (t > 0.76) { lhMode = 0; lhOff.set(0.0, 0.025, 0.07 * ss(0.76, 0.82, t) * (1 - ss(0.95, 1, t))); }
          lhOff.z += 0;
        }
        break;
      }
      case "inspect": {
        const t = u; const variant = hh % 3;
        if (m.knife) {
          const kt = ss(0.05, 0.9, t);
          if (this.wid.includes("karambit")) { bodyRot.x = -Math.PI * 4 * ease(ss(0.2, 0.62, t)) + Math.sin(t * 9) * 0.08 * ss(0.62, 0.85, t); bodyRot.z = Math.sin(ss(0.1, 0.9, t) * Math.PI) * 0.5; pos.z += 0.05 * Math.sin(ss(0, 0.9, t) * Math.PI); rot.y -= Math.sin(kt * Math.PI) * 0.5; }
          else if (this.wid.includes("butterfly")) { handleA = Math.sin(ss(0.1, 0.35, t) * Math.PI) * 2.3 + ss(0.35, 0.55, t) * Math.PI * 0.8 * (1 - ss(0.75, 0.9, t)); bodyRot.x = Math.PI * 2 * ease(ss(0.35, 0.7, t)); rot.y -= 0.4 * Math.sin(kt * Math.PI); }
          else { bodyRot.x = Math.PI * 2 * ease(ss(0.15, 0.55, t)); rot.y -= 0.7 * Math.sin(ss(0.5, 1, t) * Math.PI) + 0.3 * Math.sin(ss(0, 0.4, t) * Math.PI); rot.z += 0.6 * Math.sin(ss(0.5, 0.95, t) * Math.PI); pos.z += 0.04 * Math.sin(kt * Math.PI); }
          rot.x += 0.25 * Math.sin(kt * Math.PI); pos.y += 0.03 * Math.sin(kt * Math.PI);
        } else if (type === "pistol") {
          const p1 = ss(0.05, 0.3, t), p2 = ss(0.3, 0.6, t), p3 = ss(0.6, 0.85, t);
          pos.x -= 0.07 * p1 * (1 - p3); pos.z += 0.06 * p1 * (1 - p3); rot.y -= 0.9 * p1 * (1 - p2) + 0.6 * p2 * (1 - p3); rot.z += 0.5 * p2 * (1 - p3) + (variant === 0 ? Math.PI * 2 * ss(0.4, 0.65, t) * 0 : 0); rot.x += 0.4 * p2 * (1 - p3);
          if (variant === 1) rot.x += Math.PI * 2 * ease(ss(0.45, 0.7, t)) * 0.0;
          slideZ += 0.04 * Math.sin(ss(0.62, 0.78, t) * Math.PI); lhOff.set(0.0, 0, 0); lhMode = 0;
          this.lh.group.visible = !(t > 0.1 && t < 0.9);
        } else {
          const p1 = ss(0.05, 0.28, t), p2 = ss(0.28, 0.55, t), p3 = ss(0.55, 0.8, t), p4 = ss(0.8, 1, t);
          if (variant === 0) { rot.y += -1.15 * p1 * (1 - p3) ; rot.z += 0.35 * p2 * (1 - p3); pos.x -= 0.1 * p1 * (1 - p4); pos.z += 0.09 * p1 * (1 - p4); rot.x += 0.35 * p3 * (1 - p4); }
          else if (variant === 1) { rot.z += (-Math.PI * 0.9) * ease(p2) * (1 - p3) ; rot.y -= 0.6 * p1 * (1 - p4); pos.x -= 0.06 * p1 * (1 - p4); pos.y += 0.04 * p2 * (1 - p4); pos.z += 0.08 * p1 * (1 - p4); }
          else { rot.x += 0.9 * ease(p1) * (1 - p3); rot.y += 0.7 * p2 * (1 - p4); pos.y += 0.05 * p1 * (1 - p3); pos.z += 0.1 * p1 * (1 - p4); rot.z -= 0.5 * p3 * (1 - p4); }
          // mão esquerda solta e puxa o ferrolho
          lhOff.set(0.02 * p2, 0.0, 0); const bt = ss(0.62, 0.7, t) * (1 - ss(0.78, 0.86, t));
          if (bt > 0) { lhMode = 0; lhOff.set(0, 0.05, 0.12 * bt - 0.0); boltZ = 0.04 * bt; }
          if (type === "sniper") boltZ = 0.05 * ss(0.62, 0.7, t) * (1 - ss(0.78, 0.86, t));
        }
        if (t > 0.97) rhCurl = 0.95;
        break;
      }
      case "attack1": { const t = u; const sw = Math.sin(ss(0, 1, t) * Math.PI); rot.z += (ss(0, 0.45, t) * -1.1 + ss(0.45, 1, t) * 1.1) * 1; rot.y -= sw * 0.5; rot.x += sw * 0.4; pos.x -= sw * 0.12 * (t < 0.5 ? 1 : -0.4); pos.z -= sw * 0.1; break; }
      case "attack2": { const t = u; const sw = Math.sin(t * Math.PI); pos.z -= sw * 0.28; rot.x += 0.5 * sw; pos.y += 0.03 * sw; rot.z += 0.3 * sw; break; }
      case "bolt": { const t = u; const b = Math.sin(ss(0.15, 0.85, t) * Math.PI); boltZ = 0.06 * b; rot.z += 0.1 * b; if (m.bolt) m.bolt.rotation.z = -0.9 * (ss(0.1, 0.3, t) * (1 - ss(0.7, 0.9, t))); lhMode = 0; break; }
      case "pump": { const t = u; pumpZ = 0.075 * Math.sin(t * Math.PI); break; }
      case "throw": { const t = u; pos.y += 0.06 * ss(0, 0.35, t) * (1 - ss(0.5, 0.6, t)); pos.z += 0.15 * ss(0, 0.35, t) * (1 - ss(0.5, 0.65, t)); rot.x += -0.9 * ss(0.4, 0.6, t) * (1 - ss(0.65, 1, t)); pos.z -= 0.2 * ss(0.45, 0.6, t) * (1 - ss(0.7, 1, t)); break; }
      case "plant": { pos.y -= 0.05; rot.x += 0.5; break; }
      default: break;
    }
    if (done && a.name !== "idle") { if (a.name === "draw" || a.name === "reload" || a.name === "inspect" || a.name.startsWith("attack") || a.name === "bolt" || a.name === "pump" || a.name === "throw") { this.anim = { name: "idle", t: 0, dur: 1 }; } }
    if (c.scoped) { pos.x = 0; pos.y = -0.15; }
    // aplica
    this.bobx = pos.x; this.boby = pos.y;
    g.position.copy(pos); g.rotation.set(rot.x, rot.y, rot.z);
    bodyG.rotation.set(bodyRot.x, bodyRot.y, bodyRot.z);
    this.root.visible = !this.hidden && !c.scoped;
    if (m.mag) { m.mag.position.copy(m.magHome).add(magOff); m.mag.visible = magVis; }
    if (m.slide) m.slide.position.z = m.slideHome.z + slideZ;
    if (m.bolt) m.bolt.position.z = m.boltHome.z + boltZ;
    if (m.pump) m.pump.position.z = m.pumpHome.z + pumpZ;
    if (m.handleA && m.handleB) { m.handleA.rotation.y = -handleA; m.handleB.rotation.y = handleA * 0.8; m.handleA.position.set(0, 0, 0); }
    this.rh.curl(rhCurl * (this.anim.name === "inspect" && m.knife ? 0.8 : 1));
    this.lh.curl(lhCurl - 0.3 * lhMode);
    // posição da mão esquerda: fore -> mag
    if (!m.knife && type !== "grenade" && this.wid !== "c4") {
      const fore = V(m.fore.x, m.fore.y, m.fore.z);
      const target = type === "pistol" ? V(-0.052, m.grip.y - 0.035, m.grip.z - 0.005) : V(m.fore.x - 0.043, m.fore.y - 0.045, m.fore.z);
      const magT = type === "pistol" ? V(-0.04, m.magGrip.y + 0.04, m.magGrip.z) : V(m.magGrip.x - 0.045, m.magGrip.y + 0.03 + (magOff.y), m.magGrip.z + magOff.z);
      this.lh.group.position.copy(target).lerp(magT, Math.min(1, lhMode)).add(lhOff);
      void fore;
    }
    // ejeção
    this.flashT = Math.max(0, this.flashT - dt); this.flash.visible = this.flashT > 0 && !c.scoped;
    if (this.flash.visible) { const sc = 0.2 + Math.random() * 0.14; this.flash.scale.set(sc, sc, 1); (this.flash.material as THREE.SpriteMaterial).rotation = Math.random() * 6; }
    this.flashLight.intensity = this.flashT > 0 ? 3 : 0; this.flashLight.position.copy(this.muzzleWorld(V()));
    // braços
    this.root.updateMatrixWorld(true);
    const place = (arm: THREE.Mesh, cuff: THREE.Mesh, hand: HandRig, side: number) => {
      if (!hand.group.visible) { arm.visible = false; cuff.visible = false; return; }
      arm.visible = cuff.visible = !this.hidden && !c.scoped;
      const wrist = hand.group.localToWorld(V(0, 0, 0.05)); const elbow = wrist.clone().add(V(0.1 * side + 0.05, -0.42, 0.52));
      const d = elbow.clone().sub(wrist); const len = d.length();
      arm.position.copy(wrist).addScaledVector(d, 0.5); arm.scale.set(1, 1, len * 1.0); arm.lookAt(elbow);
      cuff.position.copy(wrist).addScaledVector(d, 0.04); cuff.lookAt(elbow);
    };
    place(this.armR, this.cuffR, this.rh, 1); place(this.armL, this.cuffL, this.lh, -1);
  }
}
