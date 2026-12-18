"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ACHIEVEMENTS, CASES, InvItem, KNIVES, ODDS, RARITY, SKINS, wearName, Profile } from "@/game/data";
import { WEAPONS } from "@/game/shared/weapons";
import { buyCase, equipItem, openCase, rollCase, syncRemote, unequipItem, update, uid, useProfile } from "@/game/store";
import { weaponIcon } from "@/game/weaponModels";
import { ItemViewer } from "./MenuScene";
import { audio } from "@/game/audio";

export const itemName = (it: InvItem) => it.k === "case" ? CASES.find((c) => c.id === it.ref)?.name ?? "Caixa" : `${it.st ? "StatTrak™ " : ""}${SKINS[it.ref]?.name ?? it.ref}`;
export const itemRarity = (it: InvItem) => (it.k === "case" ? 2 : SKINS[it.ref]?.rarity ?? 0);

export function ItemIcon({ it, className = "h-16" }: { it: { k: string; ref: string; wear: number }; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { if (it.k === "case") return; const s = SKINS[it.ref]; if (!s || s.kind === "glove") return; const t = setTimeout(() => setSrc(weaponIcon(s.kind === "knife" ? "knife_" + s.base : s.base, it.ref, it.wear)), 0); return () => clearTimeout(t); }, [it.k, it.ref, it.wear]);
  if (it.k === "case") { const c = CASES.find((x) => x.id === it.ref); return <div className={`flex items-center justify-center ${className}`}><div className="h-12 w-16 rounded-md border-2 border-black/50 shadow-lg" style={{ background: `linear-gradient(135deg, ${c?.color}, #111)` }} /></div>; }
  const s = SKINS[it.ref]; if (s?.kind === "glove") return <div className={`flex items-center justify-center text-4xl ${className}`} style={{ filter: `drop-shadow(0 0 6px ${s.theme.colors[1]})` }}>🧤</div>;
  return src ? <img src={src} alt="" className={`${className} mx-auto object-contain`} /> : <div className={className} />;
}

export function CaseOpening({ invUid, onClose }: { invUid: string; onClose: () => void }) {
  const prof = useProfile(); const inv = prof.inventory.find((i) => i.uid === invUid)!; const c = CASES.find((x) => x.id === inv.ref)!;
  const [phase, setPhase] = useState<"spin" | "reveal">("spin"); const result = useRef<InvItem | null>(null);
  const strip = useMemo(() => {
    const got = rollCase(c.id)!; result.current = got;
    const pickRand = () => { let r = Math.random() * 100, tier = 2, a = 0; for (const o of ODDS) { a += o.p; if (r < a) { tier = o.r; break; } } const p = c.pool[tier]; return p[Math.floor(Math.random() * p.length)]; };
    const arr = Array.from({ length: 48 }, () => pickRand()); arr[40] = got.ref; return arr;
  }, [c]);
  const [x, setX] = useState(0); const W = 176;
  useEffect(() => {
    audio.resume(); audio.ui("open");
    openCase(invUid, result.current!);
    const jitter = (Math.random() - 0.5) * (W * 0.7);
    const t0 = setTimeout(() => setX(-(40 * W + W / 2 - 0) - jitter), 60);
    let tick = 0; const total = 7000; const start = performance.now();
    const iv = setInterval(() => { const p = (performance.now() - start) / total; const pos = 1 - Math.pow(1 - Math.min(1, p), 4); const idx = Math.floor((pos * (40 * W)) / W); if (idx !== tick) { tick = idx; audio.ui("tick"); } }, 30);
    const t1 = setTimeout(() => { clearInterval(iv); audio.ui("reveal"); setPhase("reveal"); }, total + 300);
    return () => { clearTimeout(t0); clearTimeout(t1); clearInterval(iv); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = result.current!; const s = SKINS[r.ref]; const col = RARITY[s.rarity].color;
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/90">
      <div className="mb-4 text-xl font-bold uppercase tracking-widest text-slate-300">{c.name}</div>
      {phase === "spin" ? <div className="relative w-[min(1000px,94vw)] overflow-hidden rounded border border-white/10 bg-[#0b0f16] py-4">
        <div className="absolute bottom-0 left-1/2 top-0 z-10 w-0.5 -translate-x-1/2 bg-orange-400 shadow-[0_0_12px_#fb923c]" />
        <div className="flex" style={{ transform: `translateX(calc(50% + ${x}px - ${W / 2}px))`, transition: "transform 7s cubic-bezier(.08,.6,.1,1)", paddingLeft: 0 }}>
          {strip.map((ref, i) => { const sk = SKINS[ref]; return <div key={i} className="shrink-0 px-1" style={{ width: W }}><div className="rounded border-b-4 bg-white/5 p-2 text-center" style={{ borderColor: RARITY[sk.rarity].color }}><ItemIcon it={{ k: sk.kind, ref, wear: 0.1 }} className="h-20 w-full" /><div className="mt-1 truncate text-[11px] text-slate-300">{sk.name}</div></div></div>; })}
        </div></div>
        : <div className="relative flex w-[min(640px,94vw)] flex-col items-center rounded-xl border p-6" style={{ borderColor: col, boxShadow: `0 0 60px ${col}66`, background: `radial-gradient(circle at 50% 30%, ${col}33, #0b0f16 70%)` }}>
          <div className="text-sm uppercase tracking-[0.3em]" style={{ color: col }}>{RARITY[s.rarity].name}</div>
          <ItemViewer base={s.base} kind={s.kind === "skin" ? "skin" : s.kind} skinRef={r.ref} wear={r.wear} className="mt-2 h-64 w-full" />
          <div className="text-2xl font-bold text-white">{itemName(r)}</div><div className="text-sm text-slate-400">{wearName(r.wear)} · float {r.wear.toFixed(4)}</div>
          <button onClick={onClose} className="mt-5 rounded bg-orange-500 px-8 py-2 font-bold uppercase text-black hover:bg-orange-400">Adicionar ao inventário</button></div>}
      {phase === "spin" && <button onClick={onClose} className="mt-6 text-xs text-slate-500 hover:text-white">Pular</button>}
    </div>
  );
}

// ---------------- Inventário ----------------
export function Inventory() {
  const p = useProfile(); const [filter, setFilter] = useState("all"); const [sel, setSel] = useState<string | null>(null); const [opening, setOpening] = useState<string | null>(null); const [team, setTeam] = useState<"CT" | "T">("CT");
  const list = p.inventory.filter((i) => filter === "all" || (filter === "weapons" && i.k === "skin") || (filter === "knives" && i.k === "knife") || (filter === "gloves" && i.k === "glove") || (filter === "cases" && i.k === "case")).sort((a, b) => itemRarity(b) - itemRarity(a));
  const it = p.inventory.find((i) => i.uid === sel); const s = it && it.k !== "case" ? SKINS[it.ref] : null;
  const equipped = it ? Object.values(p.equip).includes(it.uid) : false;
  return (
    <div className="flex h-full gap-4">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-3 flex gap-2">{[["all", "Todos"], ["weapons", "Armas"], ["knives", "Facas"], ["gloves", "Luvas"], ["cases", "Caixas"]].map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={`rounded px-4 py-1.5 text-sm font-semibold uppercase ${filter === k ? "bg-orange-500 text-black" : "bg-white/10 text-slate-300 hover:bg-white/20"}`}>{l}</button>)}<div className="ml-auto text-sm text-slate-400">{list.length} itens</div></div>
        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto pr-1 md:grid-cols-3 xl:grid-cols-4">
          {list.map((i) => <button key={i.uid} onClick={() => { setSel(i.uid); audio.ui("click"); }} className={`rounded border-b-4 bg-white/5 p-2 text-center transition hover:bg-white/10 ${sel === i.uid ? "ring-2 ring-orange-400" : ""}`} style={{ borderBottomColor: RARITY[itemRarity(i)].color }}>
            <ItemIcon it={i} className="h-20 w-full" /><div className="mt-1 truncate text-xs text-slate-200">{itemName(i)}</div>{Object.values(p.equip).includes(i.uid) && <div className="text-[10px] font-bold text-green-400">EQUIPADO</div>}</button>)}
          {list.length === 0 && <div className="col-span-full py-10 text-center text-slate-500">Nada por aqui. Jogue partidas para ganhar caixas e créditos!</div>}
        </div>
      </div>
      <div className="w-80 shrink-0 rounded-lg border border-white/10 bg-black/40 p-4">
        {!it && <div className="mt-20 text-center text-slate-500">Selecione um item para inspecionar em 3D</div>}
        {it && <>
          <div className="text-xs font-bold uppercase tracking-widest" style={{ color: RARITY[itemRarity(it)].color }}>{RARITY[itemRarity(it)].name}</div>
          <div className="text-lg font-bold leading-tight">{itemName(it)}</div>
          {s ? <ItemViewer base={s.base} kind={s.kind === "skin" ? "skin" : s.kind} skinRef={it.ref} wear={it.wear} className="my-2 h-52 w-full rounded bg-black/30" /> : <ItemViewer base="" kind="case" skinRef={CASES.find((c) => c.id === it.ref)?.color} className="my-2 h-52 w-full rounded bg-black/30" />}
          {it.k !== "case" && <div className="text-xs text-slate-400">{wearName(it.wear)} · float {it.wear.toFixed(4)}</div>}
          <div className="mt-3 space-y-2">
            {it.k === "case" && <button onClick={() => setOpening(it.uid)} className="w-full rounded bg-orange-500 py-2 font-bold uppercase text-black hover:bg-orange-400">Abrir caixa</button>}
            {(it.k === "knife" || it.k === "glove") && <div className="flex gap-1">{(["CT", "T"] as const).map((t) => <button key={t} onClick={() => setTeam(t)} className={`flex-1 rounded py-1 text-xs font-bold ${team === t ? "bg-blue-500/70" : "bg-white/10"}`}>{t === "CT" ? "CT" : "TR"}</button>)}</div>}
            {it.k !== "case" && !equipped && <button onClick={() => equipItem(it, it.k === "skin" ? undefined : team)} className="w-full rounded bg-green-500 py-2 font-bold uppercase text-black hover:bg-green-400">Equipar{it.k === "skin" ? "" : ` (${team === "CT" ? "CT" : "TR"})`}</button>}
            {it.k !== "case" && equipped && <button onClick={() => unequipItem(it)} className="w-full rounded bg-white/15 py-2 font-bold uppercase hover:bg-white/25">Desequipar</button>}
            <button onClick={() => { update((q) => { q.inventory = q.inventory.filter((i) => i.uid !== it.uid); Object.keys(q.equip).forEach((k) => { if (q.equip[k] === it.uid) delete q.equip[k]; }); q.credits += it.k === "case" ? 60 : 40 + itemRarity(it) * 90; }); setSel(null); }} className="w-full rounded border border-red-500/40 py-1.5 text-xs uppercase text-red-300 hover:bg-red-500/20">Vender (+{it.k === "case" ? 60 : 40 + itemRarity(it) * 90} créditos)</button>
          </div></>}
      </div>
      {opening && <CaseOpening invUid={opening} onClose={() => { setOpening(null); setSel(null); }} />}
    </div>
  );
}

// ---------------- Equipamento (drag & drop) ----------------
export function Loadout() {
  const p = useProfile(); const [team, setTeam] = useState<"CT" | "T">("CT"); const [drag, setDrag] = useState<string | null>(null);
  const lo = p.loadout[team];
  const SLOTS: { key: "pistol" | "smg" | "rifle"; label: string; filter: (id: string) => boolean }[] = [
    { key: "pistol", label: "Pistola inicial", filter: (id) => WEAPONS[id].type === "pistol" },
    { key: "smg", label: "Intermediária", filter: (id) => WEAPONS[id].type === "smg" || WEAPONS[id].type === "shotgun" },
    { key: "rifle", label: "Rifle", filter: (id) => WEAPONS[id].type === "rifle" || WEAPONS[id].type === "sniper" || WEAPONS[id].type === "lmg" },
  ];
  const avail = Object.values(WEAPONS).filter((w) => w.price > 0 && w.slot <= 1 && (w.team === "both" || w.team === team));
  const set = (k: string, v: string) => update((q) => { (q.loadout[team] as unknown as Record<string, string>)[k] = v; });
  const knives = p.inventory.filter((i) => i.k === "knife"), gloves = p.inventory.filter((i) => i.k === "glove");
  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex gap-2">{(["CT", "T"] as const).map((t) => <button key={t} onClick={() => setTeam(t)} className={`rounded px-6 py-2 font-bold uppercase ${team === t ? (t === "CT" ? "bg-blue-500 text-white" : "bg-amber-500 text-black") : "bg-white/10 text-slate-300"}`}>{t === "CT" ? "Contra-Terroristas" : "Terroristas"}</button>)}<div className="ml-auto self-center text-sm text-slate-400">Arraste armas para os espaços do loadout — será usado na compra rápida e como pistola inicial.</div></div>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.2fr] gap-4">
        <div className="space-y-3">
          {SLOTS.map((s) => <div key={s.key} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag && s.filter(drag)) { set(s.key, drag); audio.ui("buy"); } setDrag(null); }} className={`rounded-lg border-2 border-dashed p-3 transition ${drag && s.filter(drag) ? "border-orange-400 bg-orange-400/10" : "border-white/15 bg-black/30"}`}>
            <div className="text-xs uppercase tracking-widest text-slate-400">{s.label}</div>
            <div className="flex items-center gap-3"><img src={weaponIcon(lo[s.key], p.equip[lo[s.key]] ? p.inventory.find((i) => i.uid === p.equip[lo[s.key]])?.ref : null, 0.1)} alt="" className="h-16 w-40 object-contain" /><div className="text-lg font-bold">{WEAPONS[lo[s.key]].name}</div></div></div>)}
          <div className="rounded-lg border border-white/10 bg-black/30 p-3"><div className="text-xs uppercase tracking-widest text-slate-400">Faca</div><select value={p.equip["knife:" + team] ?? ""} onChange={(e) => update((q) => { if (e.target.value) q.equip["knife:" + team] = e.target.value; else delete q.equip["knife:" + team]; })} className="mt-1 w-full rounded bg-[#1a2230] p-2"><option value="">Faca padrão</option>{knives.map((k) => <option key={k.uid} value={k.uid}>{itemName(k)}</option>)}</select></div>
          <div className="rounded-lg border border-white/10 bg-black/30 p-3"><div className="text-xs uppercase tracking-widest text-slate-400">Luvas</div><select value={p.equip["gloves:" + team] ?? ""} onChange={(e) => update((q) => { if (e.target.value) q.equip["gloves:" + team] = e.target.value; else delete q.equip["gloves:" + team]; })} className="mt-1 w-full rounded bg-[#1a2230] p-2"><option value="">Sem luvas</option>{gloves.map((k) => <option key={k.uid} value={k.uid}>{itemName(k)}</option>)}</select></div>
        </div>
        <div className="overflow-y-auto rounded-lg border border-white/10 bg-black/30 p-3"><div className="grid grid-cols-3 gap-2 xl:grid-cols-4">{avail.map((w) => <div key={w.id} draggable onDragStart={() => setDrag(w.id)} onDragEnd={() => setDrag(null)} className="cursor-grab rounded bg-white/5 p-2 text-center hover:bg-white/10 active:cursor-grabbing"><img src={weaponIcon(w.id)} alt="" className="mx-auto h-12 object-contain" draggable={false} /><div className="text-xs font-semibold">{w.name}</div><div className="text-[10px] text-slate-500">${w.price}</div></div>)}</div></div>
      </div>
    </div>
  );
}

// ---------------- Loja ----------------
export function Shop() {
  const p = useProfile(); const [msg, setMsg] = useState(""); const [info, setInfo] = useState<string | null>(null);
  const featured = useMemo(() => {
    const d = new Date(); let seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); const r = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const all = Object.values(SKINS); const out: string[] = [];
    while (out.length < 8) { const s = all[Math.floor(r() * all.length)]; if (s.rarity >= 2 && !out.includes(s.id)) out.push(s.id); }
    return out;
  }, []);
  const price = (r: number) => [100, 150, 300, 700, 1800, 4500, 12000][r];
  const buySkin = (ref: string) => { const s = SKINS[ref]; const pr = price(s.rarity); if (p.credits < pr) { setMsg("Créditos insuficientes"); audio.ui("error"); return; } update((q) => { q.credits -= pr; q.inventory.push({ uid: uid(), k: s.kind, ref, wear: +(Math.random() * 0.6).toFixed(4), st: false, at: Date.now() }); }); audio.ui("buy"); setMsg(`${s.name} adicionado ao inventário`); };
  return (
    <div className="h-full overflow-y-auto pr-2">
      <div className="mb-4 flex items-center justify-between"><div className="text-2xl font-bold uppercase tracking-wider">Loja</div><div className="rounded bg-black/50 px-4 py-2 text-lg font-bold text-yellow-300">◎ {p.credits} créditos</div></div>
      <div className="mb-2 text-sm uppercase tracking-widest text-slate-400">Caixas — todas as probabilidades são públicas, itens são apenas cosméticos</div>
      <div className="grid gap-3 md:grid-cols-3">{CASES.map((c) => <div key={c.id} className="rounded-lg border border-white/10 bg-black/40 p-4">
        <div className="mx-auto mb-3 h-20 w-28 rounded-md border-2 border-black/60 shadow-xl" style={{ background: `linear-gradient(135deg, ${c.color}, #0a0a0a)` }} />
        <div className="text-center text-lg font-bold">{c.name}</div><div className="mb-2 text-center text-xs text-slate-400">{Object.values(c.pool).reduce((a, l) => a + l.length, 0)} itens possíveis</div>
        <div className="flex gap-2"><button onClick={() => { if (buyCase(c.id)) { audio.ui("buy"); setMsg(`${c.name} comprada`); } else { audio.ui("error"); setMsg("Créditos insuficientes"); } }} className="flex-1 rounded bg-orange-500 py-2 font-bold text-black hover:bg-orange-400">◎ {c.price}</button><button onClick={() => setInfo(info === c.id ? null : c.id)} className="rounded bg-white/10 px-3 text-sm hover:bg-white/20">Chances</button></div>
        {info === c.id && <div className="mt-3 space-y-1 text-xs">{ODDS.map((o) => <div key={o.r} className="flex justify-between"><span style={{ color: RARITY[o.r].color }}>{RARITY[o.r].name}{o.r === 6 ? " (faca/luva)" : ""}</span><span>{o.p}%</span></div>)}<div className="mt-2 max-h-28 overflow-y-auto text-[10px] text-slate-500">{[5, 4, 3].flatMap((r) => c.pool[r]).slice(0, 14).map((id) => SKINS[id].name).join(" · ")}</div></div>}
      </div>)}</div>
      <div className="mb-2 mt-6 text-sm uppercase tracking-widest text-slate-400">Em destaque hoje</div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{featured.map((id) => { const s = SKINS[id]; return <div key={id} className="rounded border-b-4 bg-black/40 p-3 text-center" style={{ borderBottomColor: RARITY[s.rarity].color }}><ItemIcon it={{ k: s.kind, ref: id, wear: 0.1 }} className="h-20 w-full" /><div className="truncate text-sm">{s.name}</div><button onClick={() => buySkin(id)} className="mt-2 w-full rounded bg-white/10 py-1.5 text-sm font-semibold hover:bg-orange-500 hover:text-black">◎ {price(s.rarity)}</button></div>; })}</div>
      {msg && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded bg-black/80 px-5 py-2 text-sm">{msg}</div>}
    </div>
  );
}

// ---------------- Perfil ----------------
export function ProfileScreen() {
  const p = useProfile(); const [db, setDb] = useState<{ id: number; mapId: string; mode: string; result: string; scoreCt: number; scoreT: number; kills: number; deaths: number; assists: number; headshots: number; createdAt: string }[]>([]);
  useEffect(() => { syncRemote().then((m) => m && setDb(m)); }, []);
  const st = p.stats; const level = Math.floor(p.xp / 1000) + 1; const kd = st.deaths ? (st.kills / st.deaths).toFixed(2) : (st.kills ?? 0).toFixed(2);
  return (
    <div className="h-full overflow-y-auto pr-2">
      <div className="mb-4 flex items-center gap-5 rounded-lg border border-white/10 bg-black/40 p-5">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-red-700 text-3xl font-black">{level}</div>
        <div className="flex-1"><input value={p.name} maxLength={20} onChange={(e) => update((q) => { q.name = e.target.value || "Jogador"; })} className="bg-transparent text-3xl font-bold outline-none focus:border-b focus:border-orange-400" /><div className="mt-1 text-sm text-slate-400">Nível {level} · {p.xp % 1000}/1000 XP · Código de amigo: <b className="text-orange-300">{p.code || "gerando…"}</b></div><div className="mt-2 h-2 rounded bg-white/10"><div className="h-full rounded bg-orange-500" style={{ width: `${(p.xp % 1000) / 10}%` }} /></div></div>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-6">{[["Partidas", st.matches ?? 0], ["Vitórias", st.wins ?? 0], ["Abates", st.kills ?? 0], ["Mortes", st.deaths ?? 0], ["K/D", kd], ["HS %", st.kills ? Math.round(((st.headshots ?? 0) / st.kills) * 100) + "%" : "0%"]].map(([l, v]) => <div key={l as string} className="rounded bg-black/40 p-3 text-center"><div className="text-2xl font-bold">{v}</div><div className="text-[11px] uppercase text-slate-400">{l}</div></div>)}</div>
      <div className="grid gap-4 md:grid-cols-2">
        <div><div className="mb-2 text-sm font-bold uppercase tracking-widest text-slate-400">Conquistas</div><div className="space-y-1.5">{ACHIEVEMENTS.map((a) => { const v = Math.min(a.goal, st[a.stat] ?? 0); const done = p.achievements[a.id]; return <div key={a.id} className={`rounded px-3 py-2 ${done ? "bg-green-500/15 ring-1 ring-green-500/40" : "bg-black/40"}`}><div className="flex justify-between text-sm"><b>{done ? "🏆 " : ""}{a.name}</b><span className="text-slate-400">{v}/{a.goal}</span></div><div className="text-xs text-slate-400">{a.desc}</div><div className="mt-1 h-1 rounded bg-white/10"><div className="h-full rounded bg-orange-400" style={{ width: `${(v / a.goal) * 100}%` }} /></div></div>; })}</div></div>
        <div><div className="mb-2 text-sm font-bold uppercase tracking-widest text-slate-400">Histórico de partidas</div><div className="space-y-1.5">{(db.length ? db.map((m) => ({ k: m.id, mapId: m.mapId, mode: m.mode, result: m.result, a: m.scoreCt, b: m.scoreT, kills: m.kills, deaths: m.deaths, assists: m.assists, at: new Date(m.createdAt).getTime() })) : p.history.map((m, i) => ({ k: i, mapId: m.mapId, mode: m.mode, result: m.result, a: m.scoreCt, b: m.scoreT, kills: m.kills, deaths: m.deaths, assists: m.assists, at: m.at }))).map((m) => <div key={m.k} className="flex items-center justify-between rounded bg-black/40 px-3 py-2 text-sm"><div><b className={m.result === "win" ? "text-green-400" : m.result === "loss" ? "text-red-400" : "text-slate-300"}>{m.result === "win" ? "VITÓRIA" : m.result === "loss" ? "DERROTA" : "EMPATE"}</b> <span className="text-slate-400">{m.mapId === "mirage" ? "Mirage" : "Dust II"} · {m.mode}</span></div><div>{m.a}:{m.b} · {m.kills}/{m.assists}/{m.deaths}</div></div>)}{!db.length && !p.history.length && <div className="text-sm text-slate-500">Nenhuma partida ainda.</div>}</div></div>
      </div>
    </div>
  );
}

// ---------------- Amigos ----------------
interface FInfo { id: string; name: string; code: string; online: boolean; room: string }
export function Friends({ lobbyCode, onJoin }: { lobbyCode: string; onJoin: (code: string) => void }) {
  const p = useProfile(); const [d, setD] = useState<{ friends: FInfo[]; incoming: FInfo[]; outgoing: FInfo[]; invites: { from: string; fromName: string; code: string }[] }>({ friends: [], incoming: [], outgoing: [], invites: [] }); const [code, setCode] = useState(""); const [msg, setMsg] = useState("");
  const load = useCallback(async () => { try { const r = await fetch(`/api/friends?pid=${p.id}`); setD(await r.json()); } catch { /* */ } }, [p.id]);
  useEffect(() => { load(); const t = setInterval(load, 3500); return () => clearInterval(t); }, [load]);
  const post = async (body: object) => { const r = await fetch("/api/friends", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: p.id, name: p.name, ...body }) }); const j = await r.json(); await load(); return j; };
  return (
    <div className="grid h-full gap-4 md:grid-cols-[1fr_1fr]">
      <div className="space-y-4 overflow-y-auto pr-1">
        <div className="rounded-lg border border-white/10 bg-black/40 p-4"><div className="text-xs uppercase tracking-widest text-slate-400">Seu código de amigo</div><div className="select-all text-4xl font-black tracking-widest text-orange-300">{p.code || "…"}</div><div className="mt-3 flex gap-2"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código do amigo" className="flex-1 rounded bg-[#1a2230] px-3 py-2 outline-none" /><button onClick={async () => { const j = await post({ a: "add", code }); setMsg(j.ok ? j.msg : j.error); setCode(""); }} className="rounded bg-orange-500 px-4 font-bold text-black hover:bg-orange-400">Adicionar</button></div>{msg && <div className="mt-2 text-sm text-slate-300">{msg}</div>}</div>
        {d.invites.length > 0 && <div className="rounded-lg border border-orange-400/50 bg-orange-400/10 p-3"><div className="mb-2 text-sm font-bold uppercase text-orange-300">Convites para o lobby</div>{d.invites.map((i) => <div key={i.code} className="flex items-center justify-between py-1"><span><b>{i.fromName}</b> convidou você (sala {i.code})</span><span className="flex gap-1"><button onClick={() => { onJoin(i.code); post({ a: "dismiss", room: i.code }); }} className="rounded bg-green-500 px-3 py-1 text-sm font-bold text-black">Entrar</button><button onClick={() => post({ a: "dismiss", room: i.code })} className="rounded bg-white/10 px-3 py-1 text-sm">Recusar</button></span></div>)}</div>}
        {d.incoming.length > 0 && <div className="rounded-lg border border-white/10 bg-black/40 p-3"><div className="mb-2 text-sm font-bold uppercase text-slate-400">Solicitações recebidas</div>{d.incoming.map((f) => <div key={f.id} className="flex items-center justify-between py-1"><b>{f.name}</b><span className="flex gap-1"><button onClick={() => post({ a: "accept", other: f.id })} className="rounded bg-green-500 px-3 py-1 text-sm font-bold text-black">Aceitar</button><button onClick={() => post({ a: "remove", other: f.id })} className="rounded bg-white/10 px-3 py-1 text-sm">Recusar</button></span></div>)}</div>}
        {d.outgoing.length > 0 && <div className="rounded-lg border border-white/10 bg-black/40 p-3 text-sm text-slate-400">Pendentes: {d.outgoing.map((f) => f.name).join(", ")}</div>}
      </div>
      <div className="overflow-y-auto rounded-lg border border-white/10 bg-black/40 p-4"><div className="mb-3 text-sm font-bold uppercase tracking-widest text-slate-400">Amigos ({d.friends.length})</div>
        {d.friends.map((f) => <div key={f.id} className="flex items-center justify-between border-b border-white/5 py-2"><div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${f.online ? "bg-green-400" : "bg-slate-600"}`} /><div><div className="font-semibold">{f.name}</div><div className="text-xs text-slate-500">{f.room ? `Na sala ${f.room}` : f.online ? "Online" : "Offline"}</div></div></div><div className="flex gap-1">{f.room && <button onClick={() => onJoin(f.room)} className="rounded bg-green-500/80 px-2 py-1 text-xs font-bold text-black">Entrar</button>}<button disabled={!lobbyCode || !f.online} onClick={() => post({ a: "invite", to: f.id, room: lobbyCode })} title={lobbyCode ? "" : "Crie um lobby em Jogar → Online"} className="rounded bg-orange-500 px-2 py-1 text-xs font-bold text-black disabled:opacity-30">Convidar</button><button onClick={() => post({ a: "remove", other: f.id })} className="rounded bg-white/10 px-2 py-1 text-xs hover:bg-red-600">✕</button></div></div>)}
        {d.friends.length === 0 && <div className="text-sm text-slate-500">Sem amigos ainda. Compartilhe seu código! Para testar em dois computadores, abra o jogo nos dois e troque os códigos.</div>}
      </div>
    </div>
  );
}
export type { Profile };
export { KNIVES };
