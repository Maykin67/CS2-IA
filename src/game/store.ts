"use client";
// Store do perfil: persistência local + sincronização com o banco (Postgres).
import { useSyncExternalStore } from "react";
import { CASES, InvItem, Profile, SKINS, ACHIEVEMENTS, ODDS, defaultProfile, defaultSettings } from "./data";

let profile: Profile | null = null;
const subs = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let version = 0;

const emit = () => { version++; subs.forEach((f) => f()); };

export function getProfile(): Profile {
  if (!profile) profile = loadLocal();
  return profile;
}
function loadLocal(): Profile {
  if (typeof window === "undefined") return defaultProfile("server");
  let id = localStorage.getItem("cs_pid");
  if (!id) { id = crypto.randomUUID().replace(/-/g, "").slice(0, 20); localStorage.setItem("cs_pid", id); }
  const raw = localStorage.getItem("cs_profile_v1");
  const def = defaultProfile(id);
  if (raw) {
    try {
      const p = JSON.parse(raw);
      return { ...def, ...p, id, settings: { ...defaultSettings(), ...p.settings, keys: { ...def.settings.keys, ...(p.settings?.keys ?? {}) }, cross: { ...def.settings.cross, ...p.settings?.cross }, video: { ...def.settings.video, ...p.settings?.video }, audio: { ...def.settings.audio, ...p.settings?.audio }, hud: { ...def.settings.hud, ...p.settings?.hud }, access: { ...def.settings.access, ...p.settings?.access }, net: { ...def.settings.net, ...p.settings?.net } } };
    } catch { /* ignora */ }
  }
  return def;
}

export function update(fn: (p: Profile) => void) {
  const p = getProfile();
  fn(p);
  profile = { ...p };
  try { localStorage.setItem("cs_profile_v1", JSON.stringify(profile)); } catch { /* quota */ }
  emit();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(pushRemote, 1500);
}

export async function pushRemote() {
  const p = getProfile();
  try {
    const r = await fetch("/api/profile", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: p.id, name: p.name, data: p }) });
    const j = await r.json();
    if (j.code && j.code !== p.code) { profile = { ...getProfile(), code: j.code }; localStorage.setItem("cs_profile_v1", JSON.stringify(profile)); emit(); }
  } catch { /* offline */ }
}

export async function syncRemote() {
  const p = getProfile();
  try {
    const r = await fetch(`/api/profile?id=${p.id}`);
    const j = await r.json();
    if (j.profile?.data && j.profile.data.inventory && (j.profile.data.xp ?? 0) > (p.xp ?? 0)) {
      profile = { ...p, ...j.profile.data, id: p.id, code: j.profile.code };
      localStorage.setItem("cs_profile_v1", JSON.stringify(profile));
      emit();
    } else await pushRemote();
    return j.matches as { id: number; mapId: string; mode: string; result: string; scoreCt: number; scoreT: number; kills: number; deaths: number; assists: number; headshots: number; createdAt: string }[] | undefined;
  } catch { return undefined; }
}

export function useProfile(): Profile {
  useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => version,
    () => 0,
  );
  return getProfile();
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export function rollCase(caseId: string): InvItem | null {
  const c = CASES.find((x) => x.id === caseId); if (!c) return null;
  let r = Math.random() * 100, tier = 2, acc = 0;
  for (const o of ODDS) { acc += o.p; if (r < acc) { tier = o.r; break; } }
  r = 0;
  const pool = c.pool[tier];
  const ref = pool[Math.floor(Math.random() * pool.length)];
  const s = SKINS[ref];
  const wear = tier === 6 && s.theme.id === "vanilla" ? 0 : Math.random() * (s.kind === "glove" ? 0.9 : 1);
  return { uid: uid(), k: s.kind, ref, wear: +wear.toFixed(4), st: Math.random() < 0.1, at: Date.now() };
}

export function openCase(invUid: string, preRolled?: InvItem): InvItem | null {
  const p = getProfile();
  const it = p.inventory.find((i) => i.uid === invUid && i.k === "case");
  if (!it) return null;
  const got = preRolled ?? rollCase(it.ref);
  if (!got) return null;
  update((q) => { q.inventory = q.inventory.filter((i) => i.uid !== invUid); q.inventory.push(got); q.stats.casesOpened = (q.stats.casesOpened ?? 0) + 1; checkAch(q); });
  return got;
}

export function buyCase(caseId: string) {
  const c = CASES.find((x) => x.id === caseId); const p = getProfile();
  if (!c || p.credits < c.price) return false;
  update((q) => { q.credits -= c.price; q.inventory.push({ uid: uid(), k: "case", ref: caseId, wear: 0, st: false, at: Date.now() }); });
  return true;
}

export function checkAch(q: Profile) {
  for (const a of ACHIEVEMENTS) if (!q.achievements[a.id] && (q.stats[a.stat] ?? 0) >= a.goal) q.achievements[a.id] = true;
}

export function equipItem(it: InvItem, team?: "CT" | "T") {
  update((q) => {
    const s = SKINS[it.ref];
    if (it.k === "skin") q.equip[s.base] = it.uid;
    else if (it.k === "knife") { if (team) q.equip["knife:" + team] = it.uid; else { q.equip["knife:CT"] = it.uid; q.equip["knife:T"] = it.uid; } }
    else if (it.k === "glove") { if (team) q.equip["gloves:" + team] = it.uid; else { q.equip["gloves:CT"] = it.uid; q.equip["gloves:T"] = it.uid; } }
  });
}
export function unequipItem(it: InvItem) {
  update((q) => { for (const k of Object.keys(q.equip)) if (q.equip[k] === it.uid) delete q.equip[k]; });
}

export function skinFor(p: Profile, weaponId: string): { ref: string; wear: number } | null {
  const u = p.equip[weaponId]; if (!u) return null;
  const it = p.inventory.find((i) => i.uid === u); return it ? { ref: it.ref, wear: it.wear } : null;
}
export function knifeFor(p: Profile, team: "CT" | "T"): { kind: string; ref: string; wear: number } {
  const u = p.equip["knife:" + team]; const it = u ? p.inventory.find((i) => i.uid === u) : null;
  if (!it) return { kind: "knife", ref: "", wear: 0 };
  return { kind: SKINS[it.ref].base, ref: it.ref, wear: it.wear };
}
export function glovesFor(p: Profile, team: "CT" | "T"): { ref: string; wear: number } | null {
  const u = p.equip["gloves:" + team]; const it = u ? p.inventory.find((i) => i.uid === u) : null;
  return it ? { ref: it.ref, wear: it.wear } : null;
}
