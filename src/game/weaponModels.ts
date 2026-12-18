"use client";
// Modelos 3D procedurais detalhados de armas, facas, mãos e texturas de skins (canvas).
import * as THREE from "three";
import { SKINS, Theme, THEMES } from "./data";
import { mulberry32, WEAPONS } from "./shared/weapons";

type A3 = [number, number, number];
export interface WModel {
  id: string; group: THREE.Group; body: THREE.Group; muzzle: THREE.Object3D; eject: THREE.Object3D;
  mag?: THREE.Object3D; slide?: THREE.Object3D; bolt?: THREE.Object3D; pump?: THREE.Object3D; handleA?: THREE.Object3D; handleB?: THREE.Object3D;
  grip: THREE.Vector3; fore: THREE.Vector3; magGrip: THREE.Vector3; magHome: THREE.Vector3; slideHome: THREE.Vector3; boltHome: THREE.Vector3; pumpHome: THREE.Vector3;
  skinMeshes: THREE.Mesh[]; kind: string; length: number; scope: boolean; knife: boolean; dual?: THREE.Group;
}

// ---------------- Texturas de skins ----------------
const texCache = new Map<string, THREE.CanvasTexture>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mk(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")!]; }

export function skinTexture(t: Theme, wear: number): THREE.CanvasTexture {
  const key = t.id + t.pattern + (wear * 10 | 0);
  const hit = texCache.get(key); if (hit) return hit;
  const S = 512; const [c, x] = mk(S, S); const r = mulberry32(t.id.length * 977 + t.colors[0].length * 31 + t.id.charCodeAt(0));
  const [c0, c1, c2] = [t.colors[0], t.colors[1] ?? t.colors[0], t.colors[2] ?? t.colors[1] ?? t.colors[0]];
  x.fillStyle = c0; x.fillRect(0, 0, S, S);
  const blobs = (col: string, n: number, mn: number, mxs: number) => { x.fillStyle = col; for (let i = 0; i < n; i++) { x.beginPath(); const cx = r() * S, cy = r() * S, rr = mn + r() * mxs; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, rd = rr * (0.6 + r() * 0.8); x.lineTo(cx + Math.cos(a) * rd * 1.6, cy + Math.sin(a) * rd); } x.closePath(); x.fill(); } };
  switch (t.pattern) {
    case "solid": blobs(c1, 160, 1, 3); break;
    case "camo": blobs(c1, 38, 14, 40); blobs(c2, 30, 10, 30); break;
    case "stripes": x.fillStyle = c1; for (let i = -S; i < S * 2; i += 70) { x.save(); x.translate(i, 0); x.rotate(0.5); x.fillRect(0, -S, 26, S * 3); x.restore(); } x.fillStyle = "rgba(255,255,255,0.08)"; for (let i = 0; i < S; i += 4) x.fillRect(0, i, S, 1); break;
    case "carbon": for (let yy = 0; yy < S; yy += 16) for (let xx = 0; xx < S; xx += 16) { x.fillStyle = ((xx + yy) / 16) % 2 ? c1 : c0; x.fillRect(xx, yy, 16, 8); x.fillStyle = ((xx + yy) / 16) % 2 ? c0 : c1; x.fillRect(xx, yy + 8, 16, 8); } break;
    case "hex": x.strokeStyle = c1; x.lineWidth = 3; for (let yy = 0; yy < S + 40; yy += 34) for (let xx = 0; xx < S + 40; xx += 40) { const ox = (yy / 34) % 2 ? 20 : 0; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.lineTo(xx + ox + Math.cos(a) * 18, yy + Math.sin(a) * 18); } x.closePath(); x.stroke(); if (r() < 0.25) { x.globalAlpha = 0.45; x.fillStyle = c1; x.fill(); x.globalAlpha = 1; } } break;
    case "fade": { const g = x.createLinearGradient(0, 0, S, S * 0.6); t.colors.forEach((cc, i) => g.addColorStop(i / Math.max(1, t.colors.length - 1), cc)); x.fillStyle = g; x.fillRect(0, 0, S, S); x.globalAlpha = 0.12; for (let i = 0; i < 40; i++) { x.fillStyle = r() < 0.5 ? "#fff" : "#000"; x.fillRect(0, r() * S, S, 2); } x.globalAlpha = 1; break; }
    case "slaughter": blobs(c1, 90, 4, 18); blobs(c2, 70, 2, 9); x.globalAlpha = 0.25; blobs("#000", 40, 6, 22); x.globalAlpha = 1; break;
    case "splatter": for (let i = 0; i < 18; i++) { const cx = r() * S, cy = r() * S, rr = 20 + r() * 60; x.fillStyle = r() < 0.5 ? c1 : c2; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); for (let k = 0; k < 14; k++) { const a = r() * 7, d = rr * (1 + r() * 1.6); x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + r() * 7, 0, 7); x.fill(); } } break;
    case "waves": for (let k = 0; k < 9; k++) { x.strokeStyle = k % 2 ? c1 : c2; x.lineWidth = 10 + r() * 10; x.beginPath(); for (let xx = 0; xx <= S; xx += 8) x.lineTo(xx, k * 60 + Math.sin(xx / 40 + k) * 28); x.stroke(); } break;
    case "dots": x.fillStyle = c1; for (let i = 0; i < 70; i++) { x.beginPath(); x.arc(r() * S, r() * S, 4 + r() * 18, 0, 7); x.globalAlpha = 0.4 + r() * 0.6; x.fill(); } x.globalAlpha = 1; break;
    case "grad": { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, c0); g.addColorStop(1, c1); x.fillStyle = g; x.fillRect(0, 0, S, S); x.fillStyle = "rgba(255,255,255,.18)"; for (let i = 0; i < S; i += 32) x.fillRect(0, i, S, 3); break; }
    case "steel": { const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c0); x.fillStyle = g; x.fillRect(0, 0, S, S); x.globalAlpha = 0.14; for (let i = 0; i < 260; i++) { x.fillStyle = r() < 0.5 ? "#fff" : "#000"; x.fillRect(0, r() * S, S, 1); } x.globalAlpha = 1; break; }
    case "web": x.strokeStyle = c1; for (let i = 0; i < 26; i++) { x.lineWidth = 1 + r() * 3; x.beginPath(); let px = r() * S, py = r() * S; x.moveTo(px, py); for (let k = 0; k < 9; k++) { px += (r() - 0.5) * 120; py += (r() - 0.5) * 120; x.lineTo(px, py); } x.stroke(); } x.strokeStyle = c2; x.lineWidth = 1; for (let i = 0; i < 20; i++) { x.beginPath(); x.moveTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.stroke(); } break;
    case "tiger": x.fillStyle = c1; for (let i = 0; i < 12; i++) { x.beginPath(); const yy = i * 44 + r() * 8; x.moveTo(0, yy); for (let xx = 0; xx <= S; xx += 34) x.lineTo(xx, yy + ((xx / 34) % 2 ? 26 : 0)); x.lineTo(S, yy + 18); for (let xx = S; xx >= 0; xx -= 34) x.lineTo(xx, yy + 18 + ((xx / 34) % 2 ? 0 : 18)); x.fill(); } break;
    case "case": blobs(c1, 55, 12, 45); blobs(c2, 60, 4, 16); x.globalAlpha = 0.35; blobs("#fff", 20, 3, 10); x.globalAlpha = 1; break;
  }
  // vinheta / desgaste
  if (wear > 0.02) {
    x.globalAlpha = Math.min(0.85, wear * 1.3); x.fillStyle = "#3a3330";
    for (let i = 0; i < wear * 260; i++) { x.beginPath(); x.arc(r() * S, r() * S, 1 + r() * 5 * wear * 2, 0, 7); x.fill(); }
    x.strokeStyle = "#cfd4d8"; x.lineWidth = 1; x.globalAlpha = Math.min(0.7, wear * 1.1);
    for (let i = 0; i < wear * 220; i++) { x.beginPath(); const px = r() * S, py = r() * S; x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 70, py + (r() - 0.5) * 30); x.stroke(); }
    x.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  texCache.set(key, tex); return tex;
}
export function skinMaterial(ref: string | null | undefined, wear = 0.1): THREE.MeshStandardMaterial {
  const s = ref ? SKINS[ref] : null;
  const t = s ? s.theme : THEMES[1];
  const key = (s ? s.id : "factory") + (wear * 10 | 0);
  const h = matCache.get(key); if (h) return h;
  const m = new THREE.MeshStandardMaterial({ map: skinTexture(t, s ? wear : 0.3), metalness: s ? t.metal : 0.7, roughness: Math.min(1, t.rough + wear * 0.35), envMapIntensity: 1.3 });
  matCache.set(key, m); return m;
}

let _m: Record<string, THREE.MeshStandardMaterial> | null = null;
function woodTex() { const [c, x] = mk(256, 256); const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, "#6d3d1c"); g.addColorStop(0.5, "#8a5228"); g.addColorStop(1, "#5e3217"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const r = mulberry32(5); for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${r() < 0.5 ? "30,15,5" : "190,120,60"},${0.1 + r() * 0.25})`; x.lineWidth = 1 + r() * 2; x.beginPath(); const y = r() * 256; x.moveTo(0, y); x.bezierCurveTo(80, y + r() * 14 - 7, 170, y + r() * 14 - 7, 256, y + r() * 10 - 5); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function M() {
  return (_m ??= {
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.95, roughness: 0.26, envMapIntensity: 1.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.85, roughness: 0.38, envMapIntensity: 1.2 }),
    poly: new THREE.MeshStandardMaterial({ color: 0x232528, metalness: 0.1, roughness: 0.62, envMapIntensity: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x0e0e10, metalness: 0, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex(), metalness: 0.05, roughness: 0.5, envMapIntensity: 0.5 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1, roughness: 0.25, envMapIntensity: 1.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x3a6a9a, metalness: 0.6, roughness: 0.05, emissive: 0x0b2a4a, emissiveIntensity: 0.8, envMapIntensity: 2 }),
    red: new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff0000, emissiveIntensity: 1.2 }),
  });
}

// ---------------- Helpers de geometria ----------------
function bx(p: THREE.Object3D, s: A3, pos: A3, mat: THREE.Material, rot?: A3): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...s), mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); p.add(m); return m;
}
function cy(p: THREE.Object3D, r: number, len: number, pos: A3, mat: THREE.Material, axis: "x" | "y" | "z" = "z", r2 = r, seg = 14): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r2, r, len, seg);
  if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, mat); m.position.set(...pos); p.add(m); return m;
}
const grp = (p: THREE.Object3D, pos: A3 = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...pos); p.add(g); return g; };

function base(id: string, kind: string): WModel {
  const group = new THREE.Group(); const body = new THREE.Group(); group.add(body);
  const muzzle = new THREE.Object3D(), eject = new THREE.Object3D(); body.add(muzzle, eject);
  return { id, group, body, muzzle, eject, grip: new THREE.Vector3(0, -0.05, 0.03), fore: new THREE.Vector3(0, -0.04, -0.3), magGrip: new THREE.Vector3(0, -0.12, -0.07), magHome: new THREE.Vector3(), slideHome: new THREE.Vector3(), boltHome: new THREE.Vector3(), pumpHome: new THREE.Vector3(), skinMeshes: [], kind, length: 0.7, scope: false, knife: false };
}

interface GP {
  recv: number; hand: number; barrel: number; handStyle: "wood" | "poly" | "rail" | "tri" | "none"; stock: "ak" | "m4" | "wire" | "none" | "sniper" | "fold" | "lmg"; stockLen: number;
  mag: "ak" | "straight" | "box" | "drum" | "long"; magW: number; magH: number; sight: "ak" | "ar" | "iron" | "none"; scope?: number; muz: "ak" | "brake" | "supp" | "flash" | "none"; gas?: boolean; bolt?: boolean; carry?: boolean; bipod?: boolean; thick?: number;
}
function rifle(m: WModel, p: GP) {
  const k = M(); const b = m.body; const th = p.thick ?? 1;
  const z0 = 0.09, zf = z0 - p.recv;
  const sk = (s: A3, pos: A3, rot?: A3) => { const q = bx(b, s, pos, k.dark, rot); m.skinMeshes.push(q); return q; };
  // receiver
  sk([0.044 * th, 0.052, p.recv], [0, -0.004, (z0 + zf) / 2]);
  sk([0.046 * th, 0.034, p.recv * 0.82], [0, 0.036, (z0 + zf) / 2 + 0.02]);
  bx(b, [0.047 * th, 0.012, 0.05], [0, 0.03, -0.04], k.dark); // ejection port
  bx(b, [0.01, 0.02, 0.035], [0.0, 0.004, -0.06], k.steel); // dust cover edge detail
  bx(b, [0.05 * th, 0.006, p.recv * 0.6], [0, 0.06, (z0 + zf) / 2 + 0.03], k.steel); // top cover
  // pistol grip + trigger guard + trigger
  bx(b, [0.032, 0.095, 0.042], [0, -0.075, 0.035], k.poly, [0.32, 0, 0]);
  bx(b, [0.034, 0.012, 0.04], [0, -0.123, 0.052], k.rubber, [0.32, 0, 0]);
  bx(b, [0.008, 0.008, 0.09], [0, -0.046, -0.02], k.steel);
  bx(b, [0.008, 0.032, 0.008], [0, -0.03, -0.05], k.steel, [0.1, 0, 0]);
  bx(b, [0.004, 0.026, 0.01], [0, -0.034, -0.022], k.steel, [-0.3, 0, 0]);
  // handguard
  const hz = zf - p.hand / 2 + 0.01;
  if (p.handStyle === "wood") {
    bx(b, [0.05, 0.034, p.hand], [0, -0.002, hz], k.wood); bx(b, [0.046, 0.022, p.hand * 0.9], [0, 0.03, hz - 0.01], k.wood);
    bx(b, [0.052, 0.008, 0.012], [0, 0.012, hz - p.hand / 2], k.steel); bx(b, [0.05, 0.006, 0.01], [0, -0.02, zf - 0.01], k.steel);
    for (let i = 0; i < 4; i++) bx(b, [0.052, 0.003, 0.006], [0, 0.008, hz - p.hand / 2 + 0.04 + i * 0.012], k.dark);
  } else if (p.handStyle === "poly") { sk([0.05, 0.046, p.hand], [0, 0.002, hz]); bx(b, [0.052, 0.012, p.hand * 0.9], [0, 0.03, hz], k.poly); for (let i = 0; i < 6; i++) bx(b, [0.053, 0.004, 0.012], [0, -0.01, hz - p.hand / 2 + 0.03 + i * 0.025], k.dark); }
  else if (p.handStyle === "rail" || p.handStyle === "tri") {
    sk([0.048, 0.044, p.hand], [0, 0.002, hz]);
    bx(b, [0.022, 0.01, p.hand], [0, 0.03, hz], k.steel);
    for (let i = 0; i < p.hand / 0.02; i++) bx(b, [0.024, 0.005, 0.008], [0, 0.036, hz - p.hand / 2 + 0.01 + i * 0.02], k.dark);
    for (let i = 0; i < 5; i++) { bx(b, [0.01, 0.012, 0.018], [0.027, 0.0, hz - p.hand / 2 + 0.03 + i * 0.04], k.dark); bx(b, [0.01, 0.012, 0.018], [-0.027, 0.0, hz - p.hand / 2 + 0.03 + i * 0.04], k.dark); }
  }
  // cano
  const bz = zf - p.hand - p.barrel / 2 + 0.02;
  cy(b, 0.0085, p.barrel + p.hand * 0.5, [0, 0.012, bz + p.hand * 0.25], k.steel, "z", 0.0085);
  const tip = zf - p.hand - p.barrel + 0.02;
  if (p.gas) { cy(b, 0.009, p.hand + 0.05, [0, 0.036, zf - (p.hand + 0.05) / 2 + 0.02], k.steel); bx(b, [0.022, 0.03, 0.03], [0, 0.026, zf - p.hand + 0.01], k.dark); }
  // muzzle
  m.muzzle.position.set(0, 0.012, tip - 0.01);
  if (p.muz === "ak") { cy(b, 0.0125, 0.05, [0, 0.012, tip + 0.01], k.dark); bx(b, [0.022, 0.014, 0.01], [0, 0.012, tip - 0.014], k.dark, [0, 0, 0]); m.muzzle.position.z = tip - 0.02; }
  else if (p.muz === "brake") { cy(b, 0.013, 0.06, [0, 0.012, tip + 0.005], k.dark); for (let i = 0; i < 3; i++) bx(b, [0.032, 0.004, 0.006], [0, 0.012, tip - 0.01 + i * 0.016], k.steel); }
  else if (p.muz === "supp") { cy(b, 0.021, 0.22, [0, 0.012, tip - 0.09], k.dark); cy(b, 0.0225, 0.008, [0, 0.012, tip - 0.2], k.steel); cy(b, 0.0225, 0.008, [0, 0.012, tip + 0.02], k.steel); m.muzzle.position.z = tip - 0.2; }
  else if (p.muz === "flash") { cy(b, 0.0135, 0.07, [0, 0.012, tip - 0.005], k.dark); for (let i = 0; i < 4; i++) bx(b, [0.03, 0.004, 0.012], [0, 0.012, tip + 0.01 - i * 0.014], k.dark, [0, 0, i * 0.8]); m.muzzle.position.z = tip - 0.03; }
  // mira
  if (p.sight === "ak") { bx(b, [0.01, 0.028, 0.012], [0, 0.065, zf - p.hand + 0.02], k.dark); bx(b, [0.034, 0.008, 0.012], [0, 0.082, zf - p.hand + 0.02], k.steel); bx(b, [0.03, 0.016, 0.03], [0, 0.07, z0 - 0.15], k.steel); bx(b, [0.008, 0.012, 0.01], [0, 0.082, z0 - 0.15], k.dark); }
  if (p.sight === "ar") {
    bx(b, [0.014, 0.036, 0.016], [0, 0.07, zf - p.hand + 0.03], k.dark); bx(b, [0.032, 0.006, 0.01], [0, 0.09, zf - p.hand + 0.03], k.steel);
    if (p.carry) { bx(b, [0.022, 0.04, p.recv * 0.7], [0, 0.074, (z0 + zf) / 2 + 0.02], k.dark); cy(b, 0.014, p.recv * 0.7, [0, 0.098, (z0 + zf) / 2 + 0.02], k.dark, "z", 0.014); }
    else { bx(b, [0.02, 0.012, p.recv * 0.9 + p.hand * 0.4], [0, 0.063, (z0 + zf - p.hand * 0.4) / 2 + 0.02], k.steel); }
    bx(b, [0.02, 0.026, 0.018], [0, 0.076, z0 - 0.02], k.dark);
  }
  if (p.scope) {
    const sz = (z0 + zf) / 2;
    cy(b, 0.018, p.scope, [0, 0.092, sz], k.dark, "z", 0.018, 20); cy(b, 0.026, 0.045, [0, 0.092, sz - p.scope / 2 + 0.015], k.dark, "z", 0.026, 20); cy(b, 0.024, 0.04, [0, 0.092, sz + p.scope / 2 - 0.01], k.dark, "z", 0.021, 20);
    const lens = cy(b, 0.022, 0.003, [0, 0.092, sz - p.scope / 2 - 0.0], k.glass, "z", 0.022, 20); lens.position.z = sz - p.scope / 2 - 0.006;
    cy(b, 0.0125, 0.03, [0, 0.092, sz + 0.0], k.steel, "z", 0.016); bx(b, [0.01, 0.03, 0.018], [0, 0.062, sz - 0.04], k.dark); bx(b, [0.01, 0.03, 0.018], [0, 0.062, sz + 0.04], k.dark);
    cy(b, 0.007, 0.018, [0.026, 0.1, sz - 0.01], k.steel, "x"); cy(b, 0.007, 0.018, [0, 0.12, sz - 0.01], k.steel, "y");
    m.scope = true;
  }
  // coronha
  const sz0 = z0 + 0.005;
  if (p.stock === "ak") { bx(b, [0.04, 0.06, p.stockLen], [0, -0.01, sz0 + p.stockLen / 2], k.wood, [-0.08, 0, 0]); bx(b, [0.042, 0.075, 0.02], [0, -0.012, sz0 + p.stockLen], k.rubber, [-0.08, 0, 0]); }
  if (p.stock === "m4") { cy(b, 0.016, p.stockLen * 0.55, [0, 0.01, sz0 + 0.04 + p.stockLen * 0.28], k.dark, "z"); bx(b, [0.04, 0.075, p.stockLen * 0.5], [0, -0.004, sz0 + p.stockLen * 0.75], k.poly, [-0.04, 0, 0]); bx(b, [0.042, 0.082, 0.014], [0, -0.004, sz0 + p.stockLen + 0.005], k.rubber); }
  if (p.stock === "wire" || p.stock === "fold") { for (const sx of [-0.016, 0.016]) bx(b, [0.005, 0.005, p.stockLen], [sx, 0.012, sz0 + p.stockLen / 2], k.steel); bx(b, [0.038, 0.06, 0.008], [0, -0.01, sz0 + p.stockLen], k.steel); bx(b, [0.038, 0.005, 0.008], [0, -0.04, sz0 + p.stockLen - 0.01], k.steel); }
  if (p.stock === "sniper") { sk([0.046, 0.07, p.stockLen], [0, 0.0, sz0 + p.stockLen / 2 - 0.02]); bx(b, [0.05, 0.085, 0.02], [0, -0.008, sz0 + p.stockLen - 0.01], k.rubber); bx(b, [0.03, 0.03, 0.12], [0, 0.045, sz0 + p.stockLen * 0.35], k.poly); }
  if (p.stock === "lmg") { bx(b, [0.046, 0.08, p.stockLen], [0, -0.01, sz0 + p.stockLen / 2], k.poly, [-0.06, 0, 0]); bx(b, [0.048, 0.09, 0.016], [0, -0.012, sz0 + p.stockLen], k.rubber); }
  // carregador
  const mg = grp(b); m.mag = mg;
  const mz = -0.075;
  if (p.mag === "ak") { for (let i = 0; i < 5; i++) { const q = bx(mg, [p.magW, p.magH / 5 + 0.004, 0.06], [0, -0.04 - i * (p.magH / 5) * 0.97, mz - i * i * 0.0028 - i * 0.004], k.dark, [-0.065 * i, 0, 0]); if (i % 2 === 0) bx(mg, [p.magW + 0.002, 0.003, 0.055], [0, q.position.y + 0.012, q.position.z], k.steel, [-0.065 * i, 0, 0]); } }
  else if (p.mag === "drum") { cy(mg, 0.075, 0.07, [0, -0.1, mz], k.dark, "x", 0.075, 24); cy(mg, 0.05, 0.075, [0, -0.1, mz], k.steel, "x", 0.05, 20); bx(mg, [0.04, 0.05, 0.05], [0, -0.04, mz], k.dark); }
  else if (p.mag === "box") { bx(mg, [p.magW, p.magH, 0.14], [0, -0.04 - p.magH / 2, mz], k.dark); bx(mg, [p.magW + 0.004, 0.014, 0.145], [0, -0.04 - p.magH, mz], k.steel); for (let i = 0; i < 4; i++) bx(mg, [p.magW + 0.002, 0.004, 0.13], [0, -0.06 - i * p.magH / 5, mz], k.poly); }
  else { for (let i = 0; i < 3; i++) bx(mg, [p.magW, p.magH / 3, 0.048], [0, -0.04 - p.magH / 6 - i * p.magH / 3, mz - i * 0.007], k.dark, [-0.12 * (p.mag === "long" ? 0.5 : 1), 0, 0]); bx(mg, [p.magW + 0.002, 0.012, 0.052], [0, -0.04 - p.magH, mz - 0.02], k.steel); for (let i = 0; i < 4; i++) bx(mg, [p.magW + 0.002, 0.003, 0.04], [0, -0.06 - i * p.magH / 4.5, mz - i * 0.006 - 0.003], k.poly); }
  m.magHome.copy(mg.position);
  m.magGrip.set(0, -0.06 - p.magH * 0.5, mz - 0.01);
  // ferrolho / alavanca de armar
  const bl = grp(b, [0.026, 0.03, z0 - 0.1]); m.bolt = bl; cy(bl, 0.006, 0.025, [0.008, 0, 0], k.steel, "x"); bx(bl, [0.014, 0.014, 0.014], [0.022, 0, 0], k.dark); m.boltHome.copy(bl.position);
  if (p.bolt) { const bh = bx(bl, [0.02, 0.01, 0.01], [0.03, 0, 0.01], k.steel, [0, 0, 0]); bh.rotation.z = 0.4; }
  // seletor, liberação do carregador, parafusos
  bx(b, [0.004, 0.02, 0.008], [0.024, 0.01, 0.0], k.steel, [0, 0, 0.4]); cy(b, 0.005, 0.006, [0.024, -0.012, -0.06], k.steel, "x");
  for (let i = 0; i < 4; i++) cy(b, 0.0025, 0.004, [0.0235, 0.036, -0.1 - i * 0.05], k.steel, "x");
  if (p.bipod) { for (const sx of [-0.02, 0.02]) bx(b, [0.004, 0.004, 0.09], [sx, -0.04, tip + 0.15], k.steel, [0.7, 0, sx > 0 ? 0.3 : -0.3]); }
  m.eject.position.set(0.03, 0.035, -0.04);
  m.grip.set(0, -0.06, 0.04); m.fore.set(0, -0.032, zf - p.hand * 0.45);
  m.length = -tip; m.kind = p.scope ? "sniper" : "rifle";
  if (p.scope) m.kind = "sniper";
}

interface PP { len: number; h: number; slideH: number; mag: number; frame: "poly" | "steel"; supp?: boolean; comp?: boolean; wide?: number; hammer?: boolean; deagle?: boolean; dual?: boolean }
function pistol(m: WModel, p: PP) {
  const k = M(); const b = m.body; const w = p.wide ?? 0.026;
  const sl = grp(b); m.slide = sl;
  const s1 = bx(sl, [w, p.slideH, p.len], [0, 0.03, -p.len / 2 + 0.04], k.dark); m.skinMeshes.push(s1);
  bx(sl, [w + 0.002, 0.006, p.len * 0.92], [0, 0.058 + (p.slideH - 0.03), -p.len / 2 + 0.04], k.steel);
  for (let i = 0; i < 6; i++) bx(sl, [w + 0.003, p.slideH * 0.7, 0.003], [0, 0.03, 0.025 - i * 0.006 + 0.0], k.steel); // serrilhas traseiras
  for (let i = 0; i < 4; i++) bx(sl, [w + 0.003, p.slideH * 0.6, 0.003], [0, 0.03, -p.len + 0.1 - i * 0.006 + 0.025], k.steel);
  bx(sl, [0.006, 0.01, 0.01], [0, 0.03 + p.slideH / 2 + 0.006, -p.len + 0.065], k.dark); bx(sl, [0.014, 0.01, 0.01], [0, 0.03 + p.slideH / 2 + 0.006, 0.035], k.dark);
  bx(sl, [w + 0.004, 0.004, 0.012], [0, 0.04, -0.03], k.dark); // janela de ejeção
  m.slideHome.copy(sl.position);
  const f = bx(b, [w - 0.004, 0.026, p.len * 0.78], [0, 0.0, -p.len * 0.4 + 0.04], p.frame === "poly" ? k.poly : k.dark); void f;
  bx(b, [w - 0.002, 0.1, 0.044], [0, -0.05, 0.024], p.frame === "poly" ? k.poly : k.dark, [0.2, 0, 0]);
  bx(b, [w + 0.002, 0.09, 0.006], [0.0, -0.05, 0.047], k.rubber, [0.2, 0, 0]);
  for (const sx of [-1, 1]) bx(b, [0.003, 0.08, 0.035], [sx * (w / 2 + 0.0005), -0.05, 0.026], k.rubber, [0.2, 0, 0]);
  bx(b, [0.008, 0.008, 0.07], [0, -0.022, -0.035], k.steel); bx(b, [0.008, 0.03, 0.008], [0, -0.012, -0.065], k.steel); bx(b, [0.005, 0.02, 0.008], [0, -0.012, -0.015], k.steel, [-0.3, 0, 0]);
  if (p.hammer) bx(b, [0.008, 0.016, 0.012], [0, 0.058, 0.05], k.steel, [0.5, 0, 0]);
  bx(b, [w - 0.006, 0.012, 0.04], [0, -0.005, -p.len + 0.08], k.steel); // trilho
  const mg = grp(b); m.mag = mg; bx(mg, [w - 0.008, p.mag, 0.036], [0, -0.06 - p.mag / 2 + 0.03, 0.026], k.dark, [0.2, 0, 0]); bx(mg, [w, 0.012, 0.04], [0, -0.06 - p.mag + 0.03, 0.032 + 0.006], k.steel, [0.2, 0, 0]);
  m.magHome.copy(mg.position); m.magGrip.set(0, -0.14, 0.04);
  if (p.supp) { cy(b, 0.0165, 0.17, [0, 0.032, -p.len - 0.045], k.dark); cy(b, 0.018, 0.01, [0, 0.032, -p.len - 0.13], k.steel); m.muzzle.position.set(0, 0.032, -p.len - 0.14); }
  else m.muzzle.position.set(0, 0.032, -p.len + 0.035);
  if (p.comp) { bx(b, [w - 0.006, 0.012, 0.03], [0, 0.058, -p.len + 0.05], k.steel); }
  m.eject.position.set(0.016, 0.05, -0.03);
  m.grip.set(0.0, -0.06, 0.05); m.fore.set(-0.01, -0.07, 0.02);
  m.length = p.len + (p.supp ? 0.15 : 0); m.kind = "pistol";
}

interface SG { barrel: number; tube: number; stock: boolean; pump: boolean; double?: boolean; mag7?: boolean; semi?: boolean }
function shotgun(m: WModel, p: SG) {
  const k = M(); const b = m.body;
  const r = bx(b, [0.048, 0.062, 0.2], [0, 0.015, -0.03], k.dark); m.skinMeshes.push(r);
  bx(b, [0.05, 0.01, 0.17], [0, 0.05, -0.03], k.steel);
  bx(b, [0.032, 0.095, 0.042], [0, -0.075, 0.045], k.poly, [0.3, 0, 0]); bx(b, [0.008, 0.008, 0.08], [0, -0.04, -0.01], k.steel); bx(b, [0.005, 0.026, 0.008], [0, -0.03, -0.02], k.steel);
  const bz = -0.13 - p.barrel / 2;
  if (p.double) { for (const sx of [-0.011, 0.011]) cy(b, 0.011, p.barrel + 0.1, [sx, 0.022, bz + 0.02], k.steel); bx(b, [0.05, 0.006, p.barrel], [0, 0.036, bz], k.steel); for (const sx of [-0.016, 0.016]) bx(b, [0.01, 0.016, 0.014], [sx, 0.05, 0.03], k.steel, [0.5, 0, 0]); }
  else { cy(b, 0.012, p.barrel + 0.1, [0, 0.03, bz + 0.02], k.steel); cy(b, 0.0145, p.tube, [0, -0.002, -0.13 - p.tube / 2], k.dark); bx(b, [0.01, 0.014, 0.012], [0, 0.046, bz - p.barrel / 2 + 0.02], k.dark); cy(b, 0.008, 0.008, [0, 0.04, bz + 0.3 * 0], k.steel); bx(b, [0.006, 0.014, p.barrel * 0.9], [0, 0.044, bz], k.steel); }
  if (p.pump) { const pm = grp(b); m.pump = pm; bx(pm, [0.044, 0.04, 0.14], [0, -0.014, -0.28], k.wood); for (let i = 0; i < 7; i++) bx(pm, [0.046, 0.003, 0.006], [0, 0.007, -0.22 - i * 0.02], k.dark); m.pumpHome.copy(pm.position); }
  else if (!p.double) { bx(b, [0.046, 0.034, 0.18], [0, -0.012, -0.3], k.poly); }
  if (p.mag7) { bx(b, [0.045, 0.1, 0.07], [0, -0.07, -0.04], k.dark); }
  if (p.stock) { bx(b, [0.04, 0.07, 0.24], [0, -0.012, 0.19], k.poly, [-0.07, 0, 0]); bx(b, [0.042, 0.085, 0.016], [0, -0.016, 0.31], k.rubber); } else { bx(b, [0.034, 0.05, 0.05], [0, -0.04, 0.09], k.poly); }
  const mg = grp(b); m.mag = mg; m.magHome.copy(mg.position); m.magGrip.set(0, -0.08, -0.05);
  const bl = grp(b, [0.026, 0.02, 0]); m.bolt = bl; bx(bl, [0.014, 0.012, 0.03], [0, 0, 0], k.steel); m.boltHome.copy(bl.position);
  m.muzzle.position.set(0, 0.03, -0.13 - p.barrel - 0.03); m.eject.position.set(0.026, 0.03, -0.02);
  m.grip.set(0, -0.06, 0.05); m.fore.set(0, -0.03, p.double ? -0.2 : -0.28);
  m.length = 0.13 + p.barrel; m.kind = "shotgun";
}

function bullpup(m: WModel, o: { scope?: boolean; p90?: boolean; famas?: boolean; col: "poly" | "dark" }) {
  const k = M(); const b = m.body; const bodyMat = o.col === "poly" ? k.poly : k.dark;
  if (o.p90) {
    const bd = bx(b, [0.058, 0.09, 0.4], [0, 0.0, 0.02], k.dark); m.skinMeshes.push(bd); bx(b, [0.05, 0.03, 0.34], [0, 0.065, 0.0], k.poly); bx(b, [0.054, 0.012, 0.3], [0, 0.085, 0.0], k.steel);
    for (let i = 0; i < 8; i++) bx(b, [0.052, 0.004, 0.02], [0, 0.07, -0.14 + i * 0.04], k.rubber);
    const hole = bx(b, [0.062, 0.06, 0.08], [0, -0.02, -0.02], k.rubber); void hole; bx(b, [0.02, 0.1, 0.03], [0, -0.07, -0.04], k.poly, [0.1, 0, 0]);
    bx(b, [0.05, 0.085, 0.02], [0, -0.005, 0.235], k.rubber); bx(b, [0.01, 0.01, 0.1], [0, -0.052, 0.0], k.steel);
    cy(b, 0.011, 0.14, [0, 0.01, -0.28], k.steel); cy(b, 0.014, 0.03, [0, 0.01, -0.36], k.dark); m.muzzle.position.set(0, 0.01, -0.39);
    const mg = grp(b); m.mag = mg; bx(mg, [0.05, 0.026, 0.3], [0, 0.095, -0.0], k.glass); bx(mg, [0.054, 0.012, 0.31], [0, 0.11, 0], k.dark); m.magHome.copy(mg.position); m.magGrip.set(0, 0.06, 0);
    m.grip.set(0, -0.045, -0.06); m.fore.set(0, -0.03, -0.12); m.eject.position.set(0.0, -0.05, 0.12); m.length = 0.39; m.kind = "smg";
    const bl = grp(b, [0.03, 0.04, 0.08]); m.bolt = bl; bx(bl, [0.016, 0.012, 0.016], [0.0, 0, 0], k.steel); m.boltHome.copy(bl.position);
    return;
  }
  const bd = bx(b, [0.05, 0.075, 0.5], [0, 0.015, 0.1], bodyMat); m.skinMeshes.push(bd);
  bx(b, [0.054, 0.02, 0.3], [0, 0.056, 0.12], k.dark); bx(b, [0.052, 0.01, 0.34], [0, 0.07, 0.1], k.steel);
  bx(b, [0.032, 0.09, 0.042], [0, -0.07, -0.01], k.poly, [0.3, 0, 0]); bx(b, [0.008, 0.008, 0.09], [0, -0.04, -0.07], k.steel);
  bx(b, [0.05, 0.085, 0.02], [0, 0.0, 0.355], k.rubber);
  cy(b, 0.011, 0.26, [0, 0.025, -0.28], k.steel); cy(b, 0.016, 0.1, [0, 0.025, -0.2], k.dark);
  if (o.famas) { bx(b, [0.03, 0.05, 0.4], [0, 0.092, 0.04], k.dark); cy(b, 0.016, 0.02, [0, 0.12, 0.1], k.steel, "x"); bx(b, [0.01, 0.03, 0.015], [0, 0.06, -0.2], k.dark); cy(b, 0.018, 0.04, [0, 0.025, -0.4], k.dark); m.muzzle.position.set(0, 0.025, -0.43); }
  else { m.muzzle.position.set(0, 0.025, -0.4); cy(b, 0.014, 0.05, [0, 0.025, -0.38], k.dark); }
  if (o.scope) { cy(b, 0.021, 0.16, [0, 0.1, 0.06], k.dark, "z", 0.021, 20); cy(b, 0.026, 0.03, [0, 0.1, -0.03], k.dark, "z", 0.026, 20); const lens = cy(b, 0.022, 0.003, [0, 0.1, -0.046], k.glass, "z", 0.022, 20); void lens; bx(b, [0.02, 0.025, 0.03], [0, 0.075, 0.06], k.dark); m.scope = true; }
  const mg = grp(b); m.mag = mg;
  for (let i = 0; i < 3; i++) bx(mg, [0.032, 0.04, 0.05], [0, -0.04 - i * 0.04, 0.12 - i * 0.004], k.dark, [0.06 * i, 0, 0]);
  bx(mg, [0.034, 0.012, 0.054], [0, -0.17, 0.12], k.steel); m.magHome.copy(mg.position); m.magGrip.set(0, -0.12, 0.12);
  const bl = grp(b, [0.028, 0.045, 0.0]); m.bolt = bl; bx(bl, [0.014, 0.012, 0.03], [0, 0, 0], k.steel); m.boltHome.copy(bl.position);
  m.eject.position.set(0.028, 0.03, 0.06); m.grip.set(0, -0.06, 0.0); m.fore.set(0, -0.025, -0.22); m.length = 0.43; m.kind = o.scope ? "rifle" : "rifle";
}

// ---------------- Catálogo ----------------
const GUNS: Record<string, () => (m: WModel) => void> = {};
const R = (p: Partial<GP>): GP => ({ recv: 0.3, hand: 0.26, barrel: 0.1, handStyle: "poly", stock: "m4", stockLen: 0.24, mag: "straight", magW: 0.03, magH: 0.1, sight: "ar", muz: "flash", ...p });
const P = (p: Partial<PP>): PP => ({ len: 0.2, h: 0.1, slideH: 0.034, mag: 0.1, frame: "poly", ...p });
const rf = (p: GP) => () => (m: WModel) => rifle(m, p);
const pt = (p: PP) => () => (m: WModel) => pistol(m, p);
const sgn = (p: SG) => () => (m: WModel) => shotgun(m, p);
Object.assign(GUNS, {
  ak47: rf(R({ recv: 0.34, hand: 0.27, barrel: 0.12, handStyle: "wood", stock: "ak", stockLen: 0.25, mag: "ak", magW: 0.034, magH: 0.17, sight: "ak", muz: "ak", gas: true, thick: 1.05 })),
  m4a4: rf(R({ recv: 0.32, hand: 0.27, barrel: 0.12, handStyle: "rail", carry: false, mag: "straight", magH: 0.12, muz: "flash", stockLen: 0.24 })),
  m4a1s: rf(R({ recv: 0.32, hand: 0.27, barrel: 0.1, handStyle: "rail", mag: "straight", magH: 0.115, muz: "supp", carry: true, stockLen: 0.24 })),
  galil: rf(R({ recv: 0.32, hand: 0.25, barrel: 0.14, handStyle: "poly", stock: "fold", stockLen: 0.26, mag: "ak", magH: 0.14, magW: 0.03, sight: "ak", muz: "flash", gas: true })),
  sg553: rf(R({ recv: 0.32, hand: 0.24, barrel: 0.15, handStyle: "poly", stock: "fold", stockLen: 0.27, mag: "straight", magH: 0.12, scope: 0.1, sight: "none", muz: "brake" })),
  awp: rf(R({ recv: 0.38, hand: 0.14, barrel: 0.46, handStyle: "poly", stock: "sniper", stockLen: 0.32, mag: "straight", magH: 0.07, scope: 0.34, sight: "none", muz: "brake", bolt: true, bipod: false, thick: 1.15 })),
  ssg08: rf(R({ recv: 0.34, hand: 0.12, barrel: 0.4, handStyle: "poly", stock: "sniper", stockLen: 0.3, mag: "straight", magH: 0.06, scope: 0.28, sight: "none", muz: "none", bolt: true, thick: 0.95 })),
  scar20: rf(R({ recv: 0.34, hand: 0.2, barrel: 0.3, handStyle: "rail", stock: "sniper", stockLen: 0.28, mag: "straight", magH: 0.12, scope: 0.3, sight: "none", muz: "brake", thick: 1.1 })),
  g3sg1: rf(R({ recv: 0.34, hand: 0.2, barrel: 0.3, handStyle: "wood", stock: "sniper", stockLen: 0.28, mag: "straight", magH: 0.12, scope: 0.28, sight: "none", muz: "flash", thick: 1.1 })),
  mp9: rf(R({ recv: 0.22, hand: 0.1, barrel: 0.1, handStyle: "poly", stock: "wire", stockLen: 0.15, mag: "long", magW: 0.026, magH: 0.15, sight: "iron", muz: "supp" })),
  mac10: rf(R({ recv: 0.2, hand: 0.04, barrel: 0.08, handStyle: "none", stock: "wire", stockLen: 0.16, mag: "straight", magW: 0.026, magH: 0.15, sight: "iron", muz: "supp", thick: 1.15 })),
  ump45: rf(R({ recv: 0.28, hand: 0.14, barrel: 0.1, handStyle: "poly", stock: "wire", stockLen: 0.2, mag: "long", magW: 0.03, magH: 0.14, sight: "iron", muz: "none" })),
  mp7: rf(R({ recv: 0.24, hand: 0.1, barrel: 0.14, handStyle: "rail", stock: "wire", stockLen: 0.17, mag: "long", magW: 0.026, magH: 0.15, sight: "iron", muz: "supp" })),
  bizon: rf(R({ recv: 0.26, hand: 0.14, barrel: 0.08, handStyle: "poly", stock: "wire", stockLen: 0.15, mag: "box", magW: 0.034, magH: 0.04, sight: "iron", muz: "none" })),
  mp5: rf(R({ recv: 0.24, hand: 0.14, barrel: 0.08, handStyle: "poly", stock: "wire", stockLen: 0.2, mag: "long", magW: 0.026, magH: 0.15, sight: "iron", muz: "supp" })),
  m249: rf(R({ recv: 0.36, hand: 0.3, barrel: 0.22, handStyle: "poly", stock: "lmg", stockLen: 0.26, mag: "box", magW: 0.07, magH: 0.1, sight: "iron", muz: "flash", bipod: true, thick: 1.2 })),
  negev: rf(R({ recv: 0.36, hand: 0.28, barrel: 0.22, handStyle: "poly", stock: "lmg", stockLen: 0.24, mag: "box", magW: 0.07, magH: 0.1, sight: "iron", muz: "brake", bipod: true, thick: 1.2 })),
  glock: pt(P({ len: 0.19, slideH: 0.034, mag: 0.1, hammer: false })),
  usp: pt(P({ len: 0.2, slideH: 0.036, mag: 0.1, supp: true, hammer: true })),
  p250: pt(P({ len: 0.2, slideH: 0.034, mag: 0.1, frame: "steel", hammer: true })),
  fiveseven: pt(P({ len: 0.2, slideH: 0.036, mag: 0.12, hammer: true })),
  tec9: pt(P({ len: 0.24, slideH: 0.036, mag: 0.14, frame: "steel", wide: 0.03 })),
  cz75: pt(P({ len: 0.21, slideH: 0.034, mag: 0.11, frame: "steel", hammer: true })),
  deagle: pt(P({ len: 0.26, slideH: 0.044, mag: 0.1, frame: "steel", wide: 0.034, deagle: true })),
  dualies: pt(P({ len: 0.2, slideH: 0.034, mag: 0.1, frame: "steel", hammer: true, dual: true })),
  nova: sgn({ barrel: 0.5, tube: 0.4, stock: true, pump: true }),
  xm1014: sgn({ barrel: 0.46, tube: 0.4, stock: true, pump: false, semi: true }),
  sawedoff: sgn({ barrel: 0.3, tube: 0, stock: false, pump: false, double: true }),
  mag7: sgn({ barrel: 0.34, tube: 0.2, stock: true, pump: true, mag7: true }),
  famas: () => (m: WModel) => bullpup(m, { famas: true, col: "dark" }),
  aug: () => (m: WModel) => bullpup(m, { scope: true, col: "poly" }),
  p90: () => (m: WModel) => bullpup(m, { p90: true, col: "poly" }),
});

const modelCache = new Map<string, WModel>();
export function buildWeapon(id: string, skinRef?: string | null, wear = 0.1): WModel {
  const w = WEAPONS[id];
  if (id === "he" || id === "flash" || id === "smoke" || id === "molotov" || id === "incendiary" || id === "decoy") return buildGrenade(id);
  if (id === "c4") return buildC4();
  if (id === "knife" || w?.type === "knife") return buildKnife("knife", skinRef, wear);
  const fn = GUNS[id]; const m = base(id, w?.type ?? "rifle");
  (fn ?? GUNS.ak47)()(m);
  const mat = skinMaterial(skinRef, wear);
  m.skinMeshes.forEach((s) => (s.material = mat));
  if (id === "dualies") { const g2 = new THREE.Group(); m.body.children.forEach((c) => g2.add(c.clone())); g2.position.set(-0.11, 0, 0.02); m.group.add(g2); m.dual = g2; m.body.position.x = 0.0; }
  return m;
}
export function cachedWeapon(id: string): THREE.Group {
  let m = modelCache.get(id); if (!m) { m = buildWeapon(id); modelCache.set(id, m); }
  return m.group.clone();
}

// ---------------- Granadas e C4 ----------------
function buildGrenade(id: string): WModel {
  const m = base(id, "grenade"); const k = M(); const b = m.body;
  const col: Record<string, number> = { he: 0x3c4a2a, flash: 0xb9bdc2, smoke: 0x5d6a74, molotov: 0x8a5a2a, incendiary: 0xb33a1a, decoy: 0x2a2f2a };
  const mat = new THREE.MeshStandardMaterial({ color: col[id] ?? 0x555555, metalness: id === "flash" ? 0.8 : 0.35, roughness: 0.45 });
  if (id === "molotov") { cy(b, 0.045, 0.12, [0, 0, 0], new THREE.MeshStandardMaterial({ color: 0x6a8a4a, transparent: true, opacity: 0.7, roughness: 0.1 }), "y", 0.05, 16); cy(b, 0.012, 0.07, [0, 0.09, 0], k.glass, "y"); bx(b, [0.03, 0.04, 0.02], [0, 0.14, 0], new THREE.MeshStandardMaterial({ color: 0xcfc2a0 })); }
  else if (id === "he") { const s = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), mat); s.scale.y = 1.2; b.add(s); for (let i = 0; i < 6; i++) bx(b, [0.082, 0.003, 0.082], [0, -0.04 + i * 0.016, 0], k.dark); cy(b, 0.014, 0.03, [0, 0.055, 0], k.steel, "y"); }
  else { cy(b, 0.026, 0.11, [0, 0, 0], mat, "y", 0.026, 16); cy(b, 0.028, 0.012, [0, 0.062, 0], k.steel, "y"); cy(b, 0.028, 0.012, [0, -0.062, 0], k.steel, "y"); if (id === "smoke") cy(b, 0.0275, 0.03, [0, 0.0, 0], k.red, "y"); }
  bx(b, [0.008, 0.006, 0.05], [0.015, 0.075, 0], k.steel); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.002, 6, 12), k.steel); ring.position.set(0.03, 0.07, 0); b.add(ring);
  m.grip.set(0, -0.02, 0); m.fore.set(0, 0, 0); m.length = 0.1; m.muzzle.position.set(0, 0, -0.1);
  return m;
}
function buildC4(): WModel {
  const m = base("c4", "c4"); const k = M(); const b = m.body;
  bx(b, [0.2, 0.06, 0.12], [0, 0, 0], new THREE.MeshStandardMaterial({ color: 0x2a2d2a, roughness: 0.7 }));
  for (let i = 0; i < 3; i++) bx(b, [0.045, 0.05, 0.1], [-0.07 + i * 0.07, 0.04, 0], new THREE.MeshStandardMaterial({ color: 0x8a7a50, roughness: 0.8 }));
  bx(b, [0.08, 0.004, 0.05], [0.04, 0.032, 0.0], k.red); bx(b, [0.07, 0.03, 0.002], [0, 0.0, 0.061], k.glass);
  m.grip.set(0.05, -0.03, 0); m.fore.set(-0.05, -0.03, 0); m.length = 0.15; return m;
}

// ---------------- Facas ----------------
type Pts = [number, number][];
const BLADES: Record<string, Pts> = {
  knife: [[0, .012], [.12, .013], [.17, .0], [.13, -.017], [.01, -.018]],
  bayonet: [[0, .012], [.13, .014], [.185, .002], [.19, -.004], [.14, -.018], [.02, -.019]],
  m9: [[0, .014], [.1, .015], [.17, .012], [.2, 0], [.16, -.02], [.03, -.021]],
  butterfly: [[0, .012], [.1, .016], [.14, .004], [.145, -.004], [.12, -.018], [.01, -.02]],
  flip: [[0, .012], [.09, .016], [.125, .004], [.13, -.006], [.1, -.019], [.02, -.02]],
  gut: [[0, .01], [.06, .012], [.12, .004], [.14, -.008], [.09, -.026], [.02, -.024]],
  huntsman: [[0, .014], [.12, .016], [.17, .002], [.15, -.014], [.05, -.022], [0, -.02]],
  falchion: [[0, .012], [.15, .018], [.2, .002], [.19, -.012], [.04, -.024], [0, -.02]],
  bowie: [[0, .014], [.12, .02], [.18, .012], [.2, -.004], [.12, -.025], [0, -.025]],
  shadow: [[0, .01], [.08, .012], [.12, 0], [.08, -.014], [0, -.014]],
};
function bladeGeo(pts: Pts, depth: number) {
  const s = new THREE.Shape(); pts.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v))); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.45, bevelSize: 0.0015, bevelSegments: 2 });
  g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2); g.computeVertexNormals(); return g;
}
function karambitGeo() {
  const R = 0.095, n = 18, top: Pts = [], bot: Pts = [];
  for (let i = 0; i <= n; i++) { const f = i / n, a = f * 1.9; const wid = 0.016 * (1 - f * 0.92) + 0.002; const cu = R * Math.sin(a), cv = -R * (1 - Math.cos(a)); const nu = -Math.cos(a), nv = -Math.sin(a); top.push([cu - nu * wid * 0.2 + 0.0, cv - nv * wid * 0.2]); bot.push([cu + nu * wid, cv + nv * wid]); }
  // borda externa convexa (espinha) e lado côncavo (fio)
  const pts: Pts = [...top.map(([u, v], i) => [u + Math.cos(i / n * 1.9) * 0.012, v + Math.sin(i / n * 1.9) * 0.012] as [number, number]), ...bot.reverse().map(([u, v]) => [u - 0.0, v - 0.0] as [number, number])];
  return pts;
}
export function buildKnife(kind: string, skinRef?: string | null, wear = 0.05): WModel {
  const m = base("knife_" + kind, "knife"); m.knife = true; const k = M(); const b = m.body;
  const mat = skinMaterial(skinRef ?? "knife_bayonet:vanilla", wear);
  const hmat = kind === "karambit" || kind === "butterfly" || kind === "m9" || kind === "knife" ? k.poly : kind === "huntsman" || kind === "bowie" ? k.wood : k.rubber;
  if (kind === "karambit") {
    const g = bladeGeo(karambitGeo(), 0.0035); const bl = new THREE.Mesh(g, mat); bl.position.set(0, 0.0, -0.03); b.add(bl); m.skinMeshes.push(bl);
    bx(b, [0.024, 0.026, 0.1], [0, 0, 0.01], hmat); cy(b, 0.0125, 0.022, [0, 0, -0.045], k.steel, "z", 0.0125); bx(b, [0.025, 0.024, 0.006], [0, 0, 0.065], k.dark);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0045, 8, 20), k.steel); ring.rotation.y = Math.PI / 2; ring.position.set(0, -0.018, 0.075); b.add(ring);
    for (let i = 0; i < 4; i++) bx(b, [0.026, 0.004, 0.01], [0, 0.012, -0.02 + i * 0.02], k.dark);
    m.grip.set(0, 0, 0.01); m.length = 0.2;
  } else if (kind === "butterfly") {
    const a = grp(b, [0, 0, 0.0]); const c = grp(b, [0, 0, 0.0]); m.handleA = a; m.handleB = c;
    bx(a, [0.014, 0.022, 0.12], [0.013, 0, 0.06], k.steel); bx(a, [0.016, 0.018, 0.11], [0.015, 0, 0.06], hmat); bx(c, [0.014, 0.022, 0.12], [-0.013, 0, 0.06], k.steel); bx(c, [0.016, 0.018, 0.11], [-0.015, 0, 0.06], hmat);
    for (let i = 0; i < 3; i++) { cy(a, 0.004, 0.018, [0.015, 0, 0.03 + i * 0.03], k.dark, "x"); cy(c, 0.004, 0.018, [-0.015, 0, 0.03 + i * 0.03], k.dark, "x"); }
    const bl = new THREE.Mesh(bladeGeo(BLADES.butterfly, 0.0035), mat); bl.position.set(0, 0, -0.005); b.add(bl); m.skinMeshes.push(bl);
    cy(b, 0.006, 0.04, [0, 0, 0.0], k.steel, "x"); m.grip.set(0, 0, 0.06); m.length = 0.2;
  } else if (kind === "shadow") {
    const bl = new THREE.Mesh(bladeGeo(BLADES.shadow, 0.004), mat); bl.position.set(0, 0, -0.03); b.add(bl); m.skinMeshes.push(bl);
    bx(b, [0.024, 0.026, 0.09], [0, 0, 0.02], k.dark); bx(b, [0.032, 0.04, 0.008], [0, 0, -0.03], k.steel); cy(b, 0.014, 0.014, [0, 0, 0.075], k.steel, "z", 0.014);
    const g2 = new THREE.Group(); b.children.forEach((c) => g2.add(c.clone())); g2.position.set(-0.12, 0, 0.01); m.group.add(g2); m.dual = g2;
    m.grip.set(0, 0, 0.02); m.length = 0.17;
  } else {
    const bl = new THREE.Mesh(bladeGeo(BLADES[kind] ?? BLADES.knife, 0.004), mat); bl.position.set(0, 0, -0.04); b.add(bl); m.skinMeshes.push(bl);
    const hl = kind === "falchion" || kind === "bowie" || kind === "huntsman" ? 0.12 : 0.11;
    bx(b, [0.026, 0.03, hl], [0, 0, -0.04 + hl / 2], hmat); bx(b, [0.032, 0.042, 0.008], [0, -0.003, -0.042], k.steel); cy(b, 0.0145, 0.012, [0, 0, -0.04 + hl], k.steel, "z", 0.014);
    for (let i = 0; i < 5; i++) bx(b, [0.028, 0.032, 0.004], [0, 0, -0.025 + i * 0.02], k.dark);
    if (kind === "bayonet" || kind === "m9") { cy(b, 0.007, 0.03, [0, 0.026, -0.03], k.steel, "x"); bx(b, [0.004, 0.003, 0.12], [0.003, 0.004, -0.13], k.dark); }
    if (kind === "m9") for (let i = 0; i < 6; i++) bx(b, [0.003, 0.004, 0.008], [0, 0.017, -0.15 - i * 0.012], k.dark);
    if (kind === "gut") bx(b, [0.027, 0.02, 0.01], [0, 0.02, -0.035], k.steel);
    if (kind === "flip") bx(b, [0.027, 0.012, 0.11], [0, 0.021, -0.01], k.dark);
    m.grip.set(0, 0, 0.0); m.length = 0.2 + (BLADES[kind]?.[3]?.[0] ?? 0.15);
  }
  m.muzzle.position.set(0, 0, -0.2); m.fore.set(0, 0, 0);
  return m;
}

// ---------------- Mãos ----------------
export interface HandRig { group: THREE.Group; fingers: THREE.Group[][]; thumb: THREE.Group[]; curl: (c: number, spread?: number) => void; skin: THREE.MeshStandardMaterial }
export function makeHand(tone = "#c99a76", glove?: { ref: string; wear: number } | null, sleeve = "#2c3a52"): HandRig {
  const skin = glove ? skinMaterial(glove.ref, glove.wear) : new THREE.MeshStandardMaterial({ color: tone, roughness: 0.65, metalness: 0 });
  const root = new THREE.Group();
  bx(root, [0.088, 0.03, 0.09], [0, 0, 0], skin);
  bx(root, [0.09, 0.012, 0.03], [0, 0.003, 0.04], glove ? skin : new THREE.MeshStandardMaterial({ color: tone, roughness: 0.7 }));
  const cuff = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.85 });
  const fingers: THREE.Group[][] = [];
  const ws = [0.019, 0.02, 0.019, 0.016], ls = [0.04, 0.046, 0.042, 0.034], xs = [-0.027, -0.009, 0.009, 0.027];
  for (let f = 0; f < 4; f++) {
    const j1 = new THREE.Group(); j1.position.set(xs[f], 0.002, -0.045); root.add(j1);
    const j2 = new THREE.Group(); j2.position.set(0, 0, -ls[f]); j1.add(j2);
    const j3 = new THREE.Group(); j3.position.set(0, 0, -ls[f] * 0.65); j2.add(j3);
    bx(j1, [ws[f], 0.02, ls[f]], [0, 0, -ls[f] / 2], skin); bx(j2, [ws[f] * 0.95, 0.018, ls[f] * 0.65], [0, 0, -ls[f] * 0.325], skin); bx(j3, [ws[f] * 0.9, 0.016, ls[f] * 0.5], [0, 0, -ls[f] * 0.25], skin);
    fingers.push([j1, j2, j3]);
  }
  const t1 = new THREE.Group(); t1.position.set(-0.044, 0, -0.01); t1.rotation.y = 0.5; root.add(t1);
  const t2 = new THREE.Group(); t2.position.set(0, 0, -0.04); t1.add(t2);
  bx(t1, [0.022, 0.02, 0.045], [0, 0, -0.02], skin); bx(t2, [0.02, 0.018, 0.035], [0, 0, -0.017], skin);
  const curl = (c: number, spread = 0) => {
    fingers.forEach((f, i) => { f[0].rotation.x = c * 1.25 - i * 0.03; f[1].rotation.x = c * 1.5; f[2].rotation.x = c * 1.1; f[0].rotation.y = (i - 1.5) * spread * 0.2; });
    t1.rotation.x = c * 0.55; t2.rotation.x = c * 0.7;
  };
  curl(0.6);
  return { group: root, fingers, thumb: [t1, t2], curl, skin };
}

// ---------------- Ícones e ambiente ----------------
let iconRenderer: THREE.WebGLRenderer | null = null; const iconCache = new Map<string, string>();
export function getEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const g = globalThis as unknown as { __env?: THREE.Texture };
  if (!g.__env) {
    const pm = new THREE.PMREMGenerator(renderer);
    const room = new THREE.Scene(); room.background = new THREE.Color(0x888888);
    const geo = new THREE.BoxGeometry(10, 6, 10);
    const bm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x555a60, side: THREE.BackSide })); room.add(bm);
    const lights: [A3, number, number][] = [[[0, 2.9, 0], 0xffffff, 9], [[-4.5, 1, 0], 0xffe6c8, 6], [[4.5, 0, 2], 0xbcd8ff, 5], [[0, 0, -4.8], 0xffffff, 4]];
    for (const [p, c, s] of lights) { const l = new THREE.Mesh(new THREE.BoxGeometry(s * 0.3, 0.2, s * 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s * 0.5) })); l.position.set(...p); room.add(l); }
    g.__env = pm.fromScene(room, 0.03).texture; pm.dispose();
  }
  return g.__env;
}
export function weaponIcon(id: string, skinRef?: string | null, wear = 0.1): string {
  const key = id + "|" + (skinRef ?? "") + (wear * 10 | 0);
  const c = iconCache.get(key); if (c) return c;
  if (typeof document === "undefined") return "";
  if (!iconRenderer) { const cv = document.createElement("canvas"); cv.width = 320; cv.height = 160; iconRenderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); iconRenderer.setSize(320, 160, false); }
  const sc = new THREE.Scene(); sc.environment = getEnv(iconRenderer);
  const m = id.startsWith("knife_") ? buildKnife(id.slice(6), skinRef, wear) : buildWeapon(id, skinRef, wear);
  sc.add(m.group); sc.add(new THREE.DirectionalLight(0xffffff, 1.6)); sc.add(new THREE.AmbientLight(0xffffff, 0.5));
  const box = new THREE.Box3().setFromObject(m.group); const ctr = box.getCenter(new THREE.Vector3()); const size = box.getSize(new THREE.Vector3());
  m.group.position.sub(ctr);
  const cam = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.1, 10); const span = Math.max(size.z, size.x, size.y * 2) * 1.08;
  cam.left = -span / 2; cam.right = span / 2; cam.top = span / 4; cam.bottom = -span / 4; cam.position.set(2, 0.2, 0); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  iconRenderer.render(sc, cam);
  const url = iconRenderer.domElement.toDataURL("image/png"); iconCache.set(key, url); return url;
}
