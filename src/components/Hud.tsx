"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Game } from "@/game/engine";
import type { HudState } from "@/game/actor";
import { BUY_CATS, GEAR, WEAPONS, patternPoints } from "@/game/shared/weapons";
import { weaponIcon } from "@/game/weaponModels";
import { useProfile, skinFor } from "@/game/store";
import type { Settings } from "@/game/data";

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const TEAM_C = { CT: "#5aa0ff", T: "#e8a53a" };

export function Crosshair({ s, spread, scale = 1 }: { s: Settings["cross"]; spread: number; scale?: number }) {
  const gap = s.gap + (s.dynamic ? Math.min(40, spread * 3.2) : 0); const L = s.size, t = s.thick;
  const bar = (st: React.CSSProperties) => <div style={{ position: "absolute", background: s.color, opacity: s.alpha, boxShadow: s.outline ? "0 0 0 1px rgba(0,0,0,.85)" : undefined, ...st }} />;
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, transform: `scale(${scale})` }}>
      {s.style !== 0 && <>
        {bar({ left: -t / 2, top: -gap - L, width: t, height: L })}{bar({ left: -t / 2, top: gap, width: t, height: L })}
        {bar({ left: -gap - L, top: -t / 2, width: L, height: t })}{bar({ left: gap, top: -t / 2, width: L, height: t })}</>}
      {(s.dot || s.style === 0) && bar({ left: -t, top: -t, width: t * 2, height: t * 2 })}
    </div>
  );
}

function Stat({ label, v }: { label: string; v: number }) {
  return <div className="flex items-center gap-2 text-[10px] uppercase text-slate-400"><span className="w-16">{label}</span><div className="h-1.5 flex-1 rounded bg-slate-700"><div className="h-full rounded bg-orange-400" style={{ width: `${Math.min(100, v)}%` }} /></div></div>;
}

export function BuyMenu({ h, game, onClose }: { h: HudState; game: Game; onClose: () => void }) {
  const prof = useProfile(); const [cat, setCat] = useState<string>("Rifles"); const [msg, setMsg] = useState("");
  const team = h.team; const me = game.me;
  const items = useMemo(() => {
    const out: { id: string; name: string; price: number; desc: string; kind: "w" | "g"; cat: string }[] = [];
    for (const w of Object.values(WEAPONS)) if (w.price > 0 && w.team !== (team === "CT" ? "T" : "CT") && w.cat === cat) out.push({ id: w.id, name: w.name, price: w.price, desc: w.desc, kind: "w", cat: w.cat });
    if (cat === "Equipamento") for (const g of GEAR) if (g.team === "both" || g.team === team) out.push({ id: g.id, name: g.name, price: g.price, desc: g.desc, kind: "g", cat: "Equipamento" });
    return out.sort((a, b) => a.price - b.price);
  }, [cat, team]);
  const buy = (id: string) => { const r = game.buy(id); setMsg(r.ok ? "" : r.reason); };
  const p = me.p;
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px]" onMouseDown={(e) => e.stopPropagation()}>
      <div className="flex h-[78vh] w-[min(1180px,95vw)] flex-col rounded-lg border border-white/10 bg-[#0e131c]/95 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="text-xl font-bold tracking-wider text-white">MENU DE COMPRA <span className="ml-3 text-sm font-normal text-slate-400">{h.phase === "freeze" ? "Tempo de congelamento" : `Tempo restante: ${Math.ceil(h.buyLeft)}s`}</span></div>
          <div className="flex items-center gap-4"><div className="text-2xl font-bold text-green-400">$ {h.money}</div><button className="rounded bg-white/10 px-3 py-1 text-sm hover:bg-white/20" onClick={onClose}>Fechar (B)</button></div>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="w-44 shrink-0 border-r border-white/10 p-2">
            {BUY_CATS.map((c, i) => <button key={c} onClick={() => setCat(c)} className={`mb-1 flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm font-semibold uppercase tracking-wide ${cat === c ? "bg-orange-500/90 text-black" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}><span>{c}</span><span className="text-xs opacity-60">{i + 1}</span></button>)}
            <button onClick={() => game.quickBuy()} className="mt-3 w-full rounded border border-green-500/60 bg-green-500/10 px-3 py-2 text-sm font-semibold uppercase text-green-300 hover:bg-green-500/20">Comprar Loadout</button>
            <div className="mt-4 text-[11px] uppercase text-slate-500">Compras desta rodada (reembolsáveis)</div>
            <div className="mt-1 space-y-1">{p.bought.map((b, i) => <button key={i} onClick={() => game.refund(b.item)} className="flex w-full justify-between rounded bg-white/5 px-2 py-1 text-xs text-slate-300 hover:bg-red-500/20"><span>{WEAPONS[b.item]?.name ?? GEAR.find((g) => g.id === b.item)?.name}</span><span>+${b.price}</span></button>)}{p.bought.length === 0 && <div className="text-xs text-slate-600">Nenhuma</div>}</div>
          </div>
          <div className="min-w-0 flex-1 overflow-y-auto p-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {items.map((it) => {
                const w = WEAPONS[it.id]; const can = h.money >= it.price; const sk = it.kind === "w" && w ? skinFor(prof, it.id) : null;
                const owned = (w && (p.primary === it.id || p.secondary === it.id)) || (it.id === "defuse" && p.kit) || (it.id === "kevlar" && p.armor >= 100) || (it.id === "kevlar_helmet" && p.armor >= 100 && p.helmet);
                return (
                  <button key={it.id} onClick={() => buy(it.id)} disabled={!can || !!owned} className={`group relative rounded-lg border p-3 text-left transition ${owned ? "border-green-500/50 bg-green-500/10" : can ? "border-white/10 bg-white/5 hover:border-orange-400 hover:bg-orange-400/10" : "border-white/5 bg-white/[.02] opacity-50"}`}>
                    <div className="flex items-center justify-between"><div className="font-bold uppercase text-white">{it.name}</div><div className={`font-bold ${can ? "text-green-400" : "text-red-400"}`}>${it.price}</div></div>
                    {w ? <img src={weaponIcon(it.id, sk?.ref, sk?.wear)} alt={it.name} className="mx-auto my-1 h-20 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,.7)]" /> : <div className="my-3 flex h-20 items-center justify-center text-5xl">{it.id === "defuse" ? "🔧" : "🛡️"}</div>}
                    <div className="mb-1 text-[11px] leading-tight text-slate-400">{it.desc}</div>
                    {w && w.slot <= 1 && w.type !== "knife" && <div className="space-y-0.5"><Stat label="Dano" v={w.dmg * w.pellets / 1.6} /><Stat label="Cadência" v={w.rpm / 9} /><Stat label="Penetração" v={w.pen * 40} /></div>}
                    {owned && <div className="absolute right-2 top-8 rounded bg-green-500 px-1.5 text-[10px] font-bold text-black">EQUIPADO</div>}
                  </button>
                );
              })}
            </div>
            {msg && <div className="mt-3 rounded bg-red-500/20 px-3 py-2 text-sm text-red-300">{msg}</div>}
          </div>
          <div className="w-60 shrink-0 border-l border-white/10 p-3">
            <div className="text-xs uppercase text-slate-500">Seu equipamento</div>
            <div className="mt-2 space-y-1 text-sm text-slate-200">
              <div>Primária: <b>{p.primary ? WEAPONS[p.primary].name : "—"}</b></div><div>Secundária: <b>{WEAPONS[p.secondary].name}</b></div>
              <div>Colete: <b>{p.armor}</b> {p.helmet ? "+ capacete" : ""}</div><div>Granadas: <b>{p.grenades.map((g) => WEAPONS[g].name.split(" ").pop()).join(", ") || "—"}</b></div>{team === "CT" && <div>Kit de desarme: <b>{p.kit ? "sim" : "não"}</b></div>}
            </div>
            <div className="mt-4 text-xs uppercase text-slate-500">Equipe — compras</div>
            <div className="mt-1 space-y-1.5">{h.mates.map((m, i) => <div key={i} className={`rounded bg-white/5 px-2 py-1 text-xs ${m.alive ? "text-slate-200" : "text-slate-500"}`}><div className="flex justify-between"><b>{m.name}</b><span className="text-green-400">${m.money}</span></div><div className="text-slate-400">{m.primary ? WEAPONS[m.primary].name : "—"} · {WEAPONS[m.secondary].name}</div></div>)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Scoreboard({ h }: { h: HudState }) {
  const rows = (t: "CT" | "T") => h.scoreboard.filter((p) => p.team === t).sort((a, b) => b.score - a.score);
  const table = (t: "CT" | "T") => (
    <div className="mb-3">
      <div className="flex items-center justify-between px-3 py-1 text-sm font-bold uppercase" style={{ background: t === "CT" ? "#1d3a66" : "#6b4a14" }}><span>{t === "CT" ? "Contra-Terroristas" : "Terroristas"}</span><span>{h.score[t]}</span></div>
      <table className="w-full text-sm"><thead className="text-[11px] uppercase text-slate-400"><tr><th className="px-2 py-1 text-left">Jogador</th><th>$</th><th>K</th><th>A</th><th>D</th><th>HS</th><th>★</th><th>Pts</th><th>Ping</th></tr></thead>
        <tbody>{rows(t).map((p) => <tr key={p.id} className={`${p.alive ? "" : "opacity-50"} ${p.me ? "bg-white/10" : "odd:bg-white/[.03]"}`}><td className="px-2 py-1">{p.name}{p.bot && <span className="ml-1 text-[10px] text-slate-500">BOT</span>}</td><td className="text-center text-green-400">{p.money}</td><td className="text-center">{p.kills}</td><td className="text-center">{p.assists}</td><td className="text-center">{p.deaths}</td><td className="text-center">{p.kills ? Math.round((p.hs / p.kills) * 100) : 0}%</td><td className="text-center">{p.mvp}</td><td className="text-center font-bold">{p.score}</td><td className="text-center text-slate-400">{p.ping}</td></tr>)}</tbody></table>
    </div>
  );
  if (h.mode === "deathmatch") return <div className="absolute left-1/2 top-16 z-30 w-[min(760px,92vw)] -translate-x-1/2 rounded bg-black/80 p-3 text-white"><div className="mb-2 text-center text-lg font-bold">Mata-mata — {h.map}</div><table className="w-full text-sm"><tbody>{[...h.scoreboard].sort((a, b) => b.kills - a.kills).map((p) => <tr key={p.id} className={p.me ? "bg-white/10" : ""}><td className="px-2 py-1">{p.name}</td><td className="text-center">{p.kills}</td><td className="text-center">{p.deaths}</td></tr>)}</tbody></table></div>;
  return <div className="absolute left-1/2 top-12 z-30 w-[min(820px,94vw)] -translate-x-1/2 rounded bg-black/80 p-3 text-white backdrop-blur"><div className="mb-2 text-center text-xs uppercase tracking-widest text-slate-400">{h.map} · Rodada {h.round}/{h.maxRounds || "∞"}</div>{table("CT")}{table("T")}</div>;
}

function PatternGraph({ h }: { h: HudState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c || !h.weapon) return; const x = c.getContext("2d")!; x.clearRect(0, 0, 180, 200); x.fillStyle = "rgba(255,255,255,.05)"; x.fillRect(0, 0, 180, 200);
    const w = WEAPONS[h.weapon.id]; if (!w || w.slot > 1) return; const pts = patternPoints(w); const ymax = Math.max(8, ...pts.map((p) => p[1])) * 1.1; const xm = Math.max(4, ...pts.map((p) => Math.abs(p[0]))) * 1.2;
    const X = (v: number) => 90 + (v / xm) * 80, Y = (v: number) => 190 - (v / ymax) * 180;
    x.strokeStyle = "rgba(255,160,60,.6)"; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(X(p[0]), Y(p[1])) : x.moveTo(X(p[0]), Y(p[1])))); x.stroke();
    pts.forEach((p, i) => { x.fillStyle = i < h.recoilIdx ? "#ffd23a" : "rgba(255,255,255,.5)"; x.beginPath(); x.arc(X(p[0]), Y(p[1]), 2.4, 0, 7); x.fill(); });
  }, [h.weapon?.id, Math.floor(h.recoilIdx)]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={180} height={200} className="rounded" />;
}

export function Hud({ h, game, radarRef, trainingOpen, onResume, onLeave }: { h: HudState; game: Game; radarRef: React.RefObject<HTMLCanvasElement | null>; trainingOpen: boolean; onResume: () => void; onLeave: () => void }) {
  const prof = useProfile(); const s = prof.settings; const [tab, setTab] = useState(false);
  useEffect(() => { const d = (e: KeyboardEvent) => { if (e.code === "Tab") { setTab(true); e.preventDefault(); } }; const u = (e: KeyboardEvent) => { if (e.code === "Tab") setTab(false); }; window.addEventListener("keydown", d); window.addEventListener("keyup", u); return () => { window.removeEventListener("keydown", d); window.removeEventListener("keyup", u); }; }, []);
  const scale = s.hud.scale * (s.access.bigText ? 1.2 : 1); const rounds = h.mode === "competitive" || h.mode === "casual";
  const hpColor = h.hp > 50 ? "#fff" : h.hp > 25 ? "#ffb02e" : "#ff4040";
  const dead = !h.alive;
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white" style={{ fontFamily: "Bahnschrift, 'Segoe UI', Arial, sans-serif" }}>
      {h.hurt > 0 && <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at center, rgba(160,0,0,0) 40%, rgba(180,0,0,${h.hurt * 0.65}) 100%)` }} />}
      {h.flash > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: Math.min(1, h.flash) }} />}
      {h.scoped && <div className="absolute inset-0"><div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0, transparent 30vh, #000 30.4vh)" }} /><div className="absolute left-0 right-0 top-1/2 h-px bg-black" /><div className="absolute bottom-0 top-0 left-1/2 w-px bg-black" /></div>}
      {!dead && !h.scoped && <Crosshair s={s.cross} spread={h.spread} />}
      {h.hit && <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-3xl font-black" style={{ color: h.hit.kill ? "#ff3030" : h.hit.head ? "#ff7a3a" : "#fff", textShadow: "0 0 6px #000" }}>✕</div>}
      {s.hud.damageDir && h.dmg.map((d, i) => <div key={i} className="absolute left-1/2 top-1/2 h-0 w-0" style={{ transform: `rotate(${d.ang}rad)` }}><div className="absolute -left-14 -top-44 h-3 w-28 rounded-full bg-red-600" style={{ opacity: d.a, filter: "blur(2px)" }} /></div>)}
      {/* radar */}
      <div className="absolute left-3 top-3" style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}><canvas ref={radarRef} width={190} height={190} className="rounded-full shadow-lg" />{h.loc && <div className="mt-1 text-center text-xs font-semibold uppercase tracking-wider text-slate-200 drop-shadow">{h.loc}</div>}</div>
      {/* timer */}
      {s.hud.showTimer && <div className="absolute left-1/2 top-2 -translate-x-1/2 text-center" style={{ transform: `translateX(-50%) scale(${scale})`, transformOrigin: "top center" }}>
        {rounds ? <div className="flex items-stretch overflow-hidden rounded bg-black/55 backdrop-blur">
          <div className="flex items-center gap-2 px-4 py-1" style={{ background: "#1b3a6acc" }}><span className="text-xl font-bold">{h.score.CT}</span><span className="text-xs text-blue-200">{h.aliveCT} vivos</span></div>
          <div className="px-4 py-1"><div className={`text-2xl font-bold tabular-nums ${h.bomb.state === "planted" ? "text-red-500" : h.timer < 10 && h.phase === "live" ? "text-red-400" : ""}`}>{h.bomb.state === "planted" ? `💣 ${Math.ceil(h.bomb.timer)}` : fmt(h.timer)}</div><div className="text-[10px] uppercase tracking-widest text-slate-300">{h.phase === "freeze" ? "Preparação" : h.phase === "roundEnd" ? "Fim da rodada" : `Rodada ${h.round}`}</div></div>
          <div className="flex items-center gap-2 px-4 py-1" style={{ background: "#6b4a14cc" }}><span className="text-xs text-amber-200">{h.aliveT} vivos</span><span className="text-xl font-bold">{h.score.T}</span></div>
        </div> : <div className="rounded bg-black/55 px-4 py-1 text-2xl font-bold tabular-nums">{h.mode === "deathmatch" ? fmt(h.timer) : "TREINAMENTO"}</div>}
      </div>}
      <div className="absolute left-1/2 top-20 -translate-x-1/2 space-y-1 text-center">{h.msgs.map((m, i) => <div key={i} className="rounded bg-black/50 px-3 py-1 text-sm">{m}</div>)}</div>
      {h.roundResult && <div className="absolute left-1/2 top-[30%] -translate-x-1/2 text-center"><div className="text-4xl font-black uppercase tracking-widest" style={{ color: TEAM_C[h.roundResult.winner as "CT" | "T"], textShadow: "0 0 18px #000" }}>{h.roundResult.winner === h.team ? "Rodada vencida" : "Rodada perdida"}</div></div>}
      {/* killfeed */}
      {s.hud.killfeed && <div className="absolute right-3 top-3 space-y-1 text-right text-sm" style={{ transform: `scale(${scale})`, transformOrigin: "top right" }}>{h.killfeed.map((k, i) => <div key={i} className={`inline-block rounded px-2 py-0.5 ${k.me ? "border border-red-500 bg-red-900/60" : k.mine ? "border border-orange-400 bg-black/70" : "bg-black/55"}`}><b>{k.killer || "Mundo"}</b> <span className="mx-1 text-slate-300">[{WEAPONS[k.w]?.name ?? k.w}]</span>{k.wb && <span title="Penetração">🧱 </span>}{k.hs && <span className="text-red-400">◎ </span>}<b>{k.victim}</b></div>)}</div>}
      {/* HP */}
      <div className="absolute bottom-3 left-4 flex items-end gap-6" style={{ transform: `scale(${scale})`, transformOrigin: "bottom left" }}>
        <div className="flex items-end gap-1"><span className="text-xs text-slate-300">❤</span><span className="text-5xl font-bold leading-none" style={{ color: hpColor, textShadow: "0 0 8px #000" }}>{h.hp}</span></div>
        <div className="flex items-end gap-1"><span className="text-xs text-slate-300">{h.helmet ? "⛑" : "🛡"}</span><span className="text-4xl font-bold leading-none" style={{ textShadow: "0 0 8px #000" }}>{h.armor}</span></div>
        <div className="text-xl font-bold text-green-400" style={{ textShadow: "0 0 6px #000" }}>${h.money}</div>
        {h.kit && <span className="text-lg">🔧</span>}{h.hasBomb && <span className="rounded bg-red-600 px-1 text-xs font-bold">C4</span>}
      </div>
      {/* arma */}
      {!dead && h.weapon && <div className="absolute bottom-3 right-4 text-right" style={{ transform: `scale(${scale})`, transformOrigin: "bottom right" }}>
        <div className="mb-1 space-y-0.5">{h.slots.map((sl, i) => <div key={i} className={`ml-auto w-44 rounded px-2 py-0.5 text-sm ${sl.cur ? "bg-orange-500/80 font-bold text-black" : "bg-black/45 text-slate-300"}`}>{sl.slot + 1} · {sl.name}{sl.count > 1 ? ` ×${sl.count}` : ""}</div>)}</div>
        {h.weapon.type !== "knife" && h.weapon.type !== "grenade" && h.weapon.id !== "c4" && <div className="flex items-end justify-end gap-2"><span className={`text-5xl font-bold leading-none ${h.weapon.ammo <= h.weapon.mag * 0.25 ? "text-red-400" : ""}`} style={{ textShadow: "0 0 8px #000" }}>{h.weapon.ammo}</span><span className="pb-1 text-xl text-slate-300">/ {h.weapon.reserve}</span></div>}
        {h.weapon.reloading && <div className="ml-auto mt-1 h-1.5 w-44 rounded bg-white/20"><div className="h-full rounded bg-white" style={{ width: `${h.weapon.reloadProg * 100}%` }} /></div>}
      </div>}
      {h.canUse && h.alive && <div className="absolute left-1/2 top-[58%] -translate-x-1/2 rounded bg-black/60 px-4 py-1 text-sm">Segure <b>E</b> para {h.canUse === "plant" ? "plantar a bomba" : "desarmar a bomba"}</div>}
      {h.useProg > 0 && <div className="absolute left-1/2 top-[62%] h-3 w-64 -translate-x-1/2 rounded bg-black/70 p-0.5"><div className="h-full rounded bg-orange-400" style={{ width: `${h.useProg * 100}%` }} /></div>}
      {dead && <div className="absolute bottom-24 left-1/2 -translate-x-1/2 rounded bg-black/70 px-5 py-2 text-center"><div className="text-sm uppercase tracking-widest text-red-400">Você morreu</div>{h.spectating && <div className="text-sm">Observando: <b>{h.spectating}</b></div>}</div>}
      {s.video.fpsCounter && <div className="absolute right-3 top-1/2 text-xs text-slate-300">{h.fps} FPS</div>}
      {h.online && s.net.showPing && <div className="absolute right-3 top-[52%] text-xs text-slate-300">Ping {h.ping} ms</div>}
      {(tab || (rounds && h.phase === "matchEnd")) && <Scoreboard h={h} />}
      {h.buyOpen && h.canBuy && <div className="pointer-events-auto"><BuyMenu h={h} game={game} onClose={() => game.toggleBuy(false)} /></div>}
      {trainingOpen && h.mode === "training" && <div className="pointer-events-auto absolute right-3 top-1/2 z-30 w-56 -translate-y-[45%] space-y-1.5 rounded-lg border border-white/10 bg-black/75 p-3 text-xs" onMouseDown={(e) => e.stopPropagation()}>
        <div className="text-sm font-bold uppercase text-orange-300">Painel de treino</div>
        {[["wall", "Bot na parede (sangue)"], ["row", "Fileira de bots (penetração)"], ["moving", "Alvos em movimento"], ["static", "Alvos parados"], ["heal", "Curar"], ["ammo", "Munição"], ["money", "Dinheiro $16000"], ["decals", "Limpar marcas"], ["clear", "Remover alvos"]].map(([c, l]) => <button key={c} onClick={() => game.command(c)} className="block w-full rounded bg-white/10 px-2 py-1.5 text-left hover:bg-orange-500/70 hover:text-black">{l}</button>)}
        <div className="pt-1 text-[10px] uppercase text-slate-400">Spray pattern — {h.weapon?.name}</div><PatternGraph h={h} />
        <div className="text-[10px] text-slate-500">Pontos amarelos = balas já disparadas. Puxe o mouse para baixo para compensar.</div>
      </div>}
      {!h.locked && !h.buyOpen && !h.matchEnd && <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onMouseDown={(e) => e.stopPropagation()}>
        <div className="w-96 rounded-lg border border-white/10 bg-[#0e131c] p-6 text-center"><div className="text-2xl font-bold tracking-wider">{h.online ? "MENU DA PARTIDA" : "PAUSADO"}</div><div className="mt-1 text-sm text-slate-400">Pointer lock liberado. Clique para voltar ao jogo.</div>
          <button onClick={onResume} className="mt-5 w-full rounded bg-orange-500 py-2 font-bold uppercase text-black hover:bg-orange-400">Continuar</button><button onClick={onLeave} className="mt-2 w-full rounded bg-white/10 py-2 font-semibold uppercase hover:bg-red-600/70">Abandonar partida</button>
          <div className="mt-4 text-[11px] leading-snug text-slate-500">Dica: no navegador, Ctrl+W/T/N são reservados pelo browser. Para bloqueio total use tela cheia (F11) ou o app desktop (pasta /desktop).</div></div></div>}
    </div>
  );
}
