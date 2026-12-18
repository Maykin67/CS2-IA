"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { CharacterMesh, NP, poseSkeleton } from "@/game/character";
import { buildKnife, buildWeapon, getEnv } from "@/game/weaponModels";
import { WEAPONS } from "@/game/shared/weapons";
import { useProfile, skinFor, knifeFor } from "@/game/store";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------- Cena principal do menu: personagem entra caminhando, olha ao redor, respira e inspeciona a arma ----------------
export function MenuScene({ team, weapon, show }: { team: "CT" | "T"; weapon: string; show: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const prof = useProfile();
  const state = useRef({ team, weapon, restart: 0, ref: null as string | null, wear: 0.1, inspect: 0 });
  const sk = skinFor(prof, weapon);
  state.current.ref = sk?.ref ?? null; state.current.wear = sk?.wear ?? 0.1;
  useEffect(() => { state.current.team = team; state.current.weapon = weapon; state.current.restart++; }, [team, weapon, sk?.ref]);
  useEffect(() => {
    const cv = ref.current!; const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false }); r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(); sc.background = new THREE.Color("#101722"); sc.fog = new THREE.Fog("#141c2a", 8, 30); sc.environment = getEnv(r);
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    // cenário: pátio de pedra ao entardecer com arco, caixas e parede
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: "#6b5d48", roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
    const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(24, 6, 1), mat("#8b7552")); wall.position.set(2, 3, -5); wall.castShadow = wall.receiveShadow = true; sc.add(wall);
    const arch = new THREE.Group(); const pil = (x: number) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.2, 1.1), mat("#a58b62")); p.position.set(x, 2.1, -4.4); p.castShadow = true; arch.add(p); }; pil(-3.2); pil(0.4); const top = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 1.1), mat("#a58b62")); top.position.set(-1.4, 4.4, -4.4); arch.add(top); sc.add(arch);
    for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mat(i % 2 ? "#6b5030" : "#7a5a38")); c.position.set(-6 + i * 1.7, 0.55, -3.6 - (i % 2) * 0.5); c.rotation.y = i * 0.4; c.castShadow = true; sc.add(c); }
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), mat("#6b5030")); crate2.position.set(6.5, 0.9, -2.5); crate2.castShadow = true; sc.add(crate2);
    sc.add(new THREE.HemisphereLight(0x9ab8ff, 0x6a5a40, 0.9));
    const sun = new THREE.DirectionalLight(0xffc890, 3.4); sun.position.set(5, 6, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sh = sun.shadow.camera; sh.left = -8; sh.right = 8; sh.top = 8; sh.bottom = -8; sc.add(sun);
    const rim = new THREE.DirectionalLight(0x5aa0ff, 2.2); rim.position.set(-5, 3, -3); sc.add(rim);
    // partículas de poeira
    const N = 220, pa = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pa[i * 3] = (Math.random() - 0.5) * 14; pa[i * 3 + 1] = Math.random() * 5; pa[i * 3 + 2] = (Math.random() - 0.5) * 8; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pa, 3)); const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.03, transparent: true, opacity: 0.55 })); sc.add(pts);
    let ch: CharacterMesh | null = null; const pose = Array.from({ length: NP }, () => new THREE.Vector3());
    let t0 = performance.now(), lastRestart = -1, raf = 0, last = t0; let phase = 0; let inspectAt = 14; let inspectStart = -99;
    const build = () => {
      if (ch) sc.remove(ch.group);
      ch = new CharacterMesh(state.current.team, state.current.team === "CT" ? 0 : 0); ch.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
      sc.add(ch.group); const wid = state.current.weapon; ch.setWeapon(wid);
      if (ch.weapon) { ch.group.remove(ch.weapon); const m = buildWeapon(wid, state.current.ref, state.current.wear); ch.weapon = m.group; ch.weaponId = wid; ch.group.add(m.group); }
      t0 = performance.now(); inspectAt = 14; inspectStart = -99;
    };
    const resize = () => { const w = cv.clientWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    resize(); window.addEventListener("resize", resize);
    const ease = (x: number) => x * x * (3 - 2 * x); const ss = (a: number, b: number, t: number) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (lastRestart !== state.current.restart) { lastRestart = state.current.restart; build(); }
      if (!ch) return; const t = (now - t0) / 1000;
      // linha do tempo: 0–4.6s caminha, 4.6–5.6 para e vira, 5.6–8.5 olha para os lados, depois respira/muda postura
      const walkT = 4.6; const startX = -7.5, endX = 1.7;
      const wf = Math.min(1, t / walkT); const x = startX + (endX - startX) * (1 - Math.pow(1 - wf, 1.6));
      const speed = t < walkT ? 1.75 * (1 - Math.pow(wf, 3) * 0.7) * Math.min(1, t / 0.6) : 0; phase += speed * dt * 2.6;
      const turn = ss(walkT - 0.3, walkT + 1.1, t);
      const yaw = (-Math.PI / 2) * (1 - turn) + (Math.PI * 0.82) * turn - (turn > 0 ? 0 : 0);
      let headYaw = 0, lowReady = 0.75, insp = 0, roll = 0, shift = 0;
      if (t > 5.6) {
        const lt = t - 5.6; headYaw = lt < 3.4 ? Math.sin(lt * 1.5) * 0.7 * Math.min(1, lt / 0.6) * (1 - ss(2.6, 3.4, lt)) : Math.sin(t * 0.37) * 0.12;
        lowReady = 0.75 - 0.5 * ss(3.4, 4.4, lt) * 0.0; shift = Math.sin(t * 0.5) * 0.02;
      }
      if (t > inspectAt && inspectStart < 0) inspectStart = t;
      if (inspectStart > 0) { const it = (t - inspectStart) / 4.2; if (it >= 1) { inspectStart = -99; inspectAt = t + 13 + Math.random() * 6; } else { insp = Math.sin(it * Math.PI); lowReady = 0.75 * (1 - ss(0, 0.25, it) * (1 - ss(0.8, 1, it))); roll = Math.sin(ss(0.2, 0.8, it) * Math.PI) * 1.2 * (it < 0.5 ? 1 : -1); headYaw = -0.3 * insp; } }
      const wd = WEAPONS[state.current.weapon]; const wt = wd ? wd.type : "rifle";
      poseSkeleton({ x: x + shift, y: 0, z: 0, yaw, pitch: -0.1, crouch: 0, vx: speed, vz: 0, speed, phase, t, wtype: wt, headYaw, headPitch: 0, lowReady, inspect: insp }, pose);
      ch.roll = roll; ch.setPoints(pose);
      const camX = 0.9 + Math.sin(now / 4300) * 0.25, camY = 1.45 + Math.sin(now / 5200) * 0.06;
      cam.position.set(camX, camY, 6.2 - Math.min(1, Math.max(0, (t - 4.5) / 3)) * 0.8); cam.lookAt(x * 0.55 + 0.5, 1.15, 0);
      sun.position.set(5 + Math.sin(now / 9000) * 2, 6, 5); pts.rotation.y += dt * 0.01; pts.position.y = Math.sin(now / 3000) * 0.1;
      r.render(sc, cam);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); r.dispose(); };
  }, []);
  void knifeFor;
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" style={{ opacity: show ? 1 : 0, transition: "opacity .5s" }} />;
}

// ---------------- Visualizador 3D de itens (inspeção arrastando) ----------------
export function ItemViewer({ base, kind, skinRef, wear = 0.1, className = "" }: { base: string; kind: "skin" | "knife" | "glove" | "case" | "weapon"; skinRef?: string | null; wear?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); r.setPixelRatio(Math.min(window.devicePixelRatio, 2)); r.toneMapping = THREE.ACESFilmicToneMapping;
    const sc = new THREE.Scene(); sc.environment = getEnv(r); const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    sc.add(new THREE.AmbientLight(0xffffff, 0.5)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(2, 3, 2); sc.add(d); const d2 = new THREE.DirectionalLight(0x7ab0ff, 1.2); d2.position.set(-2, 1, -2); sc.add(d2);
    const holder = new THREE.Group(); sc.add(holder); let radius = 1;
    if (kind === "glove") {
      const hm = buildKnife("knife", null, 0); hm.group.visible = false; void hm;
      import("@/game/weaponModels").then(({ makeHand }) => { const h = makeHand("#c99a76", skinRef ? { ref: skinRef, wear } : null); h.curl(0.5, 0.6); h.group.rotation.set(-0.5, 0.6, 0); holder.add(h.group); radius = 0.28; });
    } else if (kind === "case") {
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.34), new THREE.MeshStandardMaterial({ color: skinRef || "#888", metalness: 0.7, roughness: 0.3 })); holder.add(g); const band = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.36), new THREE.MeshStandardMaterial({ color: "#222", metalness: 0.9, roughness: 0.3 })); holder.add(band); radius = 0.5;
    } else {
      const m = kind === "knife" ? buildKnife(base, skinRef, wear) : buildWeapon(base, skinRef, wear); holder.add(m.group); const box = new THREE.Box3().setFromObject(m.group); const c = box.getCenter(new THREE.Vector3()); m.group.position.sub(c); radius = Math.max(box.getSize(new THREE.Vector3()).length() * 0.62, 0.3);
    }
    let rotY = 0.9, rotX = 0.15, drag = false, lx = 0, ly = 0, raf = 0, auto = true;
    const down = (e: PointerEvent) => { drag = true; auto = false; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); }; const up = () => { drag = false; setTimeout(() => (auto = true), 2500); };
    const move = (e: PointerEvent) => { if (!drag) return; rotY += (e.clientX - lx) * 0.01; rotX = Math.max(-1.2, Math.min(1.2, rotX + (e.clientY - ly) * 0.01)); lx = e.clientX; ly = e.clientY; };
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointerup", up); cv.addEventListener("pointermove", move);
    const resize = () => { const w = cv.clientWidth, h = cv.clientHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(cv);
    const loop = () => { raf = requestAnimationFrame(loop); if (auto) rotY += 0.006; holder.rotation.set(rotX, rotY, 0); cam.position.set(0, 0, radius / Math.tan((cam.fov * Math.PI) / 360) * 0.95); cam.lookAt(0, 0, 0); r.render(sc, cam); };
    loop();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointermove", move); r.dispose(); };
  }, [base, kind, skinRef, wear]);
  return <canvas ref={ref} className={`cursor-grab active:cursor-grabbing ${className}`} />;
}
