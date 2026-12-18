"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Game } from "@/game/engine";
import type { EndResult, GameOpts, HudState } from "@/game/actor";
import { NetSession } from "@/game/net";
import { audio } from "@/game/audio";
import { MAP_LIST } from "@/game/shared/maps";
import type { Mode } from "@/game/shared/match";
import { checkAch, syncRemote, uid, update, useProfile } from "@/game/store";
import { MenuScene } from "./MenuScene";
import { Hud } from "./Hud";
import { Friends, Inventory, Loadout, ProfileScreen, Shop } from "./Screens";
import { SettingsScreen } from "./Settings";

interface Cfg { mode: Mode; mapId: string; team: "CT" | "T"; difficulty: number; short?: boolean; net?: NetSession }
interface Lobby { code: string; name: string; mapId: string; mode: string; status: string; max: number; players: { id: string; name: string; team: "CT" | "T"; host: boolean }[] }
const MODES: { id: string; mode: Mode; short?: boolean; name: string; desc: string; icon: string }[] = [
  { id: "comp", mode: "competitive", name: "Competitivo", desc: "5v5 · MR12 · economia completa · troca de lados", icon: "🏆" },
  { id: "casual", mode: "casual", name: "Casual", desc: "5v5 · sem fogo amigo · partida mais curta", icon: "☀️" },
  { id: "bots", mode: "competitive", short: true, name: "Contra Bots", desc: "Partida rápida de 8 rodadas contra bots", icon: "🤖" },
  { id: "dm", mode: "deathmatch", name: "Mata-mata", desc: "Todos contra todos · renasça e compre a qualquer momento", icon: "💥" },
  { id: "train", mode: "training", name: "Treinamento", desc: "Alvos, spray patterns, penetração e sangue", icon: "🎯" },
];
const TABS = [["play", "JOGAR"], ["inventory", "INVENTÁRIO"], ["loadout", "EQUIPAMENTO"], ["shop", "LOJA"], ["profile", "PERFIL"], ["friends", "AMIGOS"], ["settings", "CONFIGURAÇÕES"]] as const;

function GameHost({ cfg, onExit }: { cfg: Cfg; onExit: () => void }) {
  const prof = useProfile(); const cv = useRef<HTMLCanvasElement>(null); const radar = useRef<HTMLCanvasElement>(null); const gameRef = useRef<Game | null>(null);
  const [h, setH] = useState<HudState | null>(null); const [end, setEnd] = useState<{ r: EndResult; xp: number; credits: number; drop: boolean } | null>(null); const [training, setTraining] = useState(true); const [err, setErr] = useState("");
  useEffect(() => {
    let dead = false; audio.resume(); audio.stopMusic();
    const profile = JSON.parse(JSON.stringify(prof)) as typeof prof;
    const opts: GameOpts = {
      canvas: cv.current!, radar, mode: cfg.mode, mapId: cfg.mapId, team: cfg.team, difficulty: cfg.difficulty, profile, net: cfg.net, short: cfg.short,
      onHud: (x) => !dead && setH(x), onLock: () => {}, onBuy: () => {},
      onStat: (k, v) => update((q) => { q.stats[k] = (q.stats[k] ?? 0) + v; checkAch(q); }),
      onTrainingToggle: () => setTraining((t) => !t),
      onEnd: (r) => {
        const win = r.result === "win"; const xp = 120 + r.kills * 8 + (win ? 200 : 0); const credits = (win ? 500 : r.result === "draw" ? 300 : 200) + r.kills * 15; const drop = Math.random() < (win ? 0.6 : 0.3) && cfg.mode !== "training";
        update((q) => { q.stats.matches = (q.stats.matches ?? 0) + 1; if (win) q.stats.wins = (q.stats.wins ?? 0) + 1; if (r.result === "loss") q.stats.losses = (q.stats.losses ?? 0) + 1; q.stats.deaths = (q.stats.deaths ?? 0) + r.deaths; q.stats.assists = (q.stats.assists ?? 0) + r.assists; q.xp += xp; q.credits += credits; if (drop) q.inventory.push({ uid: uid(), k: "case", ref: ["oasis", "fenix", "umbra"][Math.floor(Math.random() * 3)], wear: 0, st: false, at: Date.now() }); q.history.unshift({ at: Date.now(), mapId: r.mapId, mode: r.mode, result: r.result, scoreCt: r.scoreCT, scoreT: r.scoreT, kills: r.kills, deaths: r.deaths, assists: r.assists, hs: r.hs }); q.history = q.history.slice(0, 30); checkAch(q); });
        fetch("/api/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: prof.id, match: { mapId: r.mapId, mode: r.mode, result: r.result, scoreCt: r.scoreCT, scoreT: r.scoreT, kills: r.kills, deaths: r.deaths, assists: r.assists, headshots: r.hs } }) }).catch(() => {});
        if (!dead) setEnd({ r, xp, credits, drop });
      },
    };
    const g = new Game(opts); gameRef.current = g;
    g.init().then(() => { if (!dead) g.requestLock(); }).catch((e) => { console.error(e); setErr(String(e)); });
    return () => { dead = true; g.dispose(); if (cfg.net) { cfg.net.stop(); cfg.net.call({ a: "leave" }).catch(() => {}); } if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fixed inset-0 z-50 bg-black">
      <canvas ref={cv} className="absolute inset-0 h-full w-full" onMouseDown={() => { const g = gameRef.current; if (g && !g.locked && !g.buyOpen) g.requestLock(); }} />
      {h && gameRef.current && <Hud h={h} game={gameRef.current} radarRef={radar} trainingOpen={training} onResume={() => gameRef.current?.requestLock()} onLeave={onExit} />}
      {!h && <div className="absolute inset-0 flex items-center justify-center text-xl tracking-widest text-slate-300">CARREGANDO PARTIDA…<canvas ref={radar} width={190} height={190} className="hidden" /></div>}
      {err && <div className="absolute left-4 top-4 rounded bg-red-900 p-3 text-sm">Erro: {err}</div>}
      {end && <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/80"><div className="w-[min(760px,94vw)] rounded-xl border border-white/10 bg-[#0e131c] p-6">
        <div className={`text-center text-5xl font-black tracking-widest ${end.r.result === "win" ? "text-green-400" : end.r.result === "loss" ? "text-red-400" : "text-slate-300"}`}>{end.r.result === "win" ? "VITÓRIA" : end.r.result === "loss" ? "DERROTA" : "EMPATE"}</div>
        <div className="mt-1 text-center text-2xl font-bold"><span className="text-blue-400">{end.r.scoreCT}</span> : <span className="text-amber-400">{end.r.scoreT}</span></div>
        <table className="mt-4 w-full text-sm"><thead className="text-xs uppercase text-slate-400"><tr><th className="text-left">Jogador</th><th>Equipe</th><th>K</th><th>A</th><th>D</th><th>Pts</th></tr></thead><tbody>{end.r.score.map((p) => <tr key={p.id} className={p.me ? "bg-white/10" : "odd:bg-white/[.03]"}><td className="px-1 py-0.5">{p.name}</td><td className="text-center">{p.team}</td><td className="text-center">{p.kills}</td><td className="text-center">{p.assists}</td><td className="text-center">{p.deaths}</td><td className="text-center font-bold">{p.score}</td></tr>)}</tbody></table>
        <div className="mt-4 rounded bg-black/40 p-3 text-center text-sm">+{end.xp} XP · +{end.credits} créditos {end.drop && <span className="ml-2 font-bold text-orange-300">· 📦 Você ganhou uma caixa!</span>}</div>
        <button onClick={onExit} className="mt-4 w-full rounded bg-orange-500 py-3 font-bold uppercase text-black hover:bg-orange-400">Voltar ao menu</button></div></div>}
    </div>
  );
}

export default function GameApp() {
  const p = useProfile(); const [tab, setTab] = useState<(typeof TABS)[number][0]>("play"); const [cfg, setCfg] = useState<Cfg | null>(null);
  const [modeId, setModeId] = useState("comp"); const [mapId, setMapId] = useState("dust2"); const [side, setSide] = useState<"CT" | "T" | "R">("CT"); const [diff, setDiff] = useState(1); const [online, setOnline] = useState(false);
  const [rooms, setRooms] = useState<{ code: string; name: string; mapId: string; mode: string; players: number; max: number; status: string }[]>([]); const [lobby, setLobby] = useState<Lobby | null>(null); const [joinCode, setJoinCode] = useState(""); const [err, setErr] = useState(""); const [roomName, setRoomName] = useState(""); const [priv, setPriv] = useState(false);
  const started = useRef(false);
  const rifle = p.loadout[p.team].rifle;
  useEffect(() => { syncRemote(); }, []);
  const wake = useCallback(() => { audio.resume(); audio.startMusic(); }, []);
  const mp = useCallback(async (body: Record<string, unknown>) => { const r = await fetch("/api/mp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: p.id, name: p.name, ...body }) }); return r.json(); }, [p.id, p.name]);
  // lista de salas
  useEffect(() => { if (!online || lobby || tab !== "play") return; const f = async () => { try { const j = await mp({ a: "list" }); setRooms(j.rooms ?? []); } catch { /* */ } }; f(); const t = setInterval(f, 3000); return () => clearInterval(t); }, [online, lobby, tab, mp]);
  // lobby polling
  useEffect(() => {
    if (!lobby || cfg) return; started.current = false;
    const t = setInterval(async () => { try { const j = await mp({ a: "lobby", code: lobby.code }); if (!j.ok) { setLobby(null); setErr("A sala foi encerrada"); return; } setLobby(j.lobby); if (j.lobby.status === "playing" && !started.current) { started.current = true; startOnline(j.lobby); } } catch { /* */ } }, 1000);
    return () => clearInterval(t);
  }, [lobby?.code, cfg]); // eslint-disable-line react-hooks/exhaustive-deps
  const fs = () => { try { document.documentElement.requestFullscreen?.().then(() => (navigator as unknown as { keyboard?: { lock: () => void } }).keyboard?.lock()).catch(() => {}); } catch { /* */ } };
  const startOffline = () => { const m = MODES.find((x) => x.id === modeId)!; const team = side === "R" ? (Math.random() < 0.5 ? "CT" : "T") : side; update((q) => { q.team = team; }); fs(); setCfg({ mode: m.mode, short: m.short, mapId, team, difficulty: diff }); };
  const startOnline = (l: Lobby) => { const me = l.players.find((x) => x.id === p.id); const net = new NetSession(l.code, p.id, p.name); fs(); setCfg({ mode: l.mode as Mode, mapId: l.mapId, team: me?.team ?? "CT", difficulty: 1, net }); };
  const create = async () => { const m = MODES.find((x) => x.id === modeId)!; const j = await mp({ a: "create", map: mapId, mode: m.mode === "training" ? "competitive" : m.mode, roomName, priv }); if (j.ok) { setLobby(j.lobby); setErr(""); } };
  const join = async (code: string) => { const j = await mp({ a: "join", code }); if (j.ok) { setLobby(j.lobby); setTab("play"); setOnline(true); setErr(""); } else setErr(j.error); };
  const leaveLobby = async () => { if (lobby) await mp({ a: "leave", code: lobby.code }); setLobby(null); };
  const exit = () => { setCfg(null); setLobby(null); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); setTimeout(() => audio.startMusic(), 200); };
  if (cfg) return <GameHost cfg={cfg} onExit={exit} />;
  const me = lobby?.players.find((x) => x.id === p.id); const host = !!me?.host;
  const kl = p.stats.kills ?? 0;
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0b0f16] text-white" onMouseDown={wake} style={{ fontFamily: "Bahnschrift, 'Segoe UI', Arial, sans-serif" }}>
      <MenuScene team={p.team} weapon={rifle} show={tab === "play"} />
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/20 to-transparent" />
      {tab !== "play" && <div className="absolute inset-0 bg-[#080b11]/85 backdrop-blur-md" />}
      {/* barra superior */}
      <div className="absolute left-0 right-0 top-0 z-20 flex h-14 items-center gap-1 border-b border-white/10 bg-black/60 px-4 backdrop-blur">
        <div className="mr-6 text-xl font-black tracking-[0.25em]"><span className="text-orange-400">COUNTER</span>·STRIKE <span className="text-xs font-normal tracking-widest text-slate-400">WEB</span></div>
        {TABS.map(([k, l]) => <button key={k} onClick={() => { setTab(k); audio.ui("click"); }} onMouseEnter={() => audio.ui("hover")} className={`relative px-4 py-4 text-sm font-bold tracking-widest transition ${tab === k ? "text-white" : "text-slate-400 hover:text-white"}`}>{l}{tab === k && <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-orange-400" />}</button>)}
        <div className="ml-auto flex items-center gap-4 text-sm"><span className="text-yellow-300">◎ {p.credits}</span><span className="text-slate-300">{p.name}</span><div className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 font-bold text-black">{Math.floor(p.xp / 1000) + 1}</div></div>
      </div>
      <div key={tab} className="absolute inset-x-0 bottom-0 top-14 z-10 animate-[fadein_.35s_ease-out] p-5">
        {tab === "play" && <div className="flex h-full">
          <div className="flex w-[min(540px,100%)] flex-col rounded-xl border border-white/10 bg-black/55 p-4 backdrop-blur-md">
            <div className="mb-3 flex gap-2"><button onClick={() => setOnline(false)} className={`flex-1 rounded py-2 text-sm font-bold uppercase tracking-wider ${!online ? "bg-orange-500 text-black" : "bg-white/10"}`}>Offline · Bots</button><button onClick={() => setOnline(true)} className={`flex-1 rounded py-2 text-sm font-bold uppercase tracking-wider ${online ? "bg-orange-500 text-black" : "bg-white/10"}`}>Online · Multiplayer</button></div>
            {lobby ? <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-2 flex items-center justify-between"><div><div className="text-lg font-bold">{lobby.name}</div><div className="text-xs text-slate-400">{lobby.mapId === "mirage" ? "Mirage" : "Dust II"} · {lobby.mode} · {lobby.players.length}/{lobby.max}</div></div><div className="text-right"><div className="text-[10px] uppercase text-slate-500">Código da sala</div><div className="select-all text-3xl font-black tracking-[0.3em] text-orange-300">{lobby.code}</div></div></div>
              <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto">{(["CT", "T"] as const).map((t) => <div key={t} className="rounded border border-white/10 bg-black/30 p-2"><div className={`mb-1 text-xs font-bold uppercase ${t === "CT" ? "text-blue-400" : "text-amber-400"}`}>{t === "CT" ? "Contra-Terroristas" : "Terroristas"}</div>{lobby.players.filter((x) => x.team === t).map((x) => <div key={x.id} className="rounded bg-white/5 px-2 py-1 text-sm">{x.name} {x.host && <span className="text-[10px] text-orange-300">HOST</span>} {x.id === p.id && <span className="text-[10px] text-green-300">(você)</span>}</div>)}{me?.team !== t && <button onClick={async () => { const j = await mp({ a: "team", code: lobby.code, team: t }); if (j.ok) setLobby(j.lobby); }} className="mt-2 w-full rounded bg-white/10 py-1 text-xs hover:bg-white/20">Entrar</button>}</div>)}</div>
              <div className="mt-3 flex gap-2"><button onClick={leaveLobby} className="rounded bg-white/10 px-4 py-3 font-bold uppercase hover:bg-red-600/70">Sair</button>{host ? <button onClick={async () => { const j = await mp({ a: "start", code: lobby.code }); if (j.lobby) setLobby(j.lobby); }} className="flex-1 rounded bg-green-500 py-3 text-lg font-black uppercase tracking-widest text-black hover:bg-green-400">Iniciar partida</button> : <div className="flex-1 self-center text-center text-sm text-slate-400">Aguardando o host iniciar…</div>}</div>
              <div className="mt-2 text-center text-[11px] text-slate-500">Convide amigos na aba AMIGOS ou passe o código da sala. Funciona entre computadores diferentes que acessam este servidor.</div>
            </div> : <>
              <div className="mb-2 text-xs uppercase tracking-widest text-slate-400">Modo de jogo</div>
              <div className="grid grid-cols-1 gap-1.5">{MODES.filter((m) => !online || m.id === "comp" || m.id === "casual" || m.id === "dm").map((m) => <button key={m.id} onClick={() => { setModeId(m.id); audio.ui("click"); }} className={`flex items-center gap-3 rounded border px-3 py-2 text-left transition ${modeId === m.id ? "border-orange-400 bg-orange-400/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}><span className="text-2xl">{m.icon}</span><span><div className="font-bold uppercase tracking-wide">{m.name}</div><div className="text-xs text-slate-400">{m.desc}</div></span></button>)}</div>
              <div className="mb-1 mt-3 text-xs uppercase tracking-widest text-slate-400">Mapa</div>
              <div className="grid grid-cols-2 gap-2">{MAP_LIST.map((m) => <button key={m.id} onClick={() => setMapId(m.id)} className={`rounded border p-2 text-left ${mapId === m.id ? "border-orange-400 bg-orange-400/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}><div className="h-10 rounded" style={{ background: m.id === "dust2" ? "linear-gradient(135deg,#c4a368,#8a6a3a)" : "linear-gradient(135deg,#d8b890,#b8704a)" }} /><div className="mt-1 font-bold">{m.name}</div></button>)}</div>
              {!online && <><div className="mb-1 mt-3 text-xs uppercase tracking-widest text-slate-400">Seu lado</div><div className="flex gap-2">{([["CT", "Contra-Terrorista"], ["T", "Terrorista"], ["R", "Aleatório"]] as const).map(([k, l]) => <button key={k} onClick={() => { setSide(k); if (k !== "R") update((q) => { q.team = k; }); }} className={`flex-1 rounded py-1.5 text-xs font-bold uppercase ${side === k ? (k === "T" ? "bg-amber-500 text-black" : k === "CT" ? "bg-blue-500" : "bg-slate-500") : "bg-white/10"}`}>{l}</button>)}</div>
                {modeId !== "train" && <><div className="mb-1 mt-3 text-xs uppercase tracking-widest text-slate-400">Dificuldade dos bots</div><div className="flex gap-2">{["Fácil", "Normal", "Difícil", "Expert"].map((l, i) => <button key={l} onClick={() => setDiff(i)} className={`flex-1 rounded py-1.5 text-xs font-bold uppercase ${diff === i ? "bg-orange-500 text-black" : "bg-white/10"}`}>{l}</button>)}</div></>}
                <button onClick={startOffline} className="mt-4 rounded bg-green-500 py-3 text-lg font-black uppercase tracking-[0.25em] text-black shadow-lg transition hover:bg-green-400">Jogar</button></>}
              {online && <div className="mt-3 flex min-h-0 flex-1 flex-col"><div className="flex gap-2"><input value={roomName} onChange={(e) => setRoomName(e.target.value)} placeholder="Nome da sala" className="flex-1 rounded bg-[#1a2230] px-3 py-2 text-sm outline-none" /><label className="flex items-center gap-1 text-xs text-slate-300"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} />Privada</label><button onClick={create} className="rounded bg-green-500 px-4 py-2 text-sm font-black uppercase text-black hover:bg-green-400">Criar sala</button></div>
                <div className="mt-2 flex gap-2"><input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Código da sala" maxLength={5} className="flex-1 rounded bg-[#1a2230] px-3 py-2 text-sm uppercase outline-none" /><button onClick={() => join(joinCode)} className="rounded bg-orange-500 px-4 py-2 text-sm font-bold uppercase text-black">Entrar</button></div>
                <div className="mt-2 text-xs uppercase tracking-widest text-slate-400">Salas públicas</div><div className="mt-1 flex-1 space-y-1 overflow-y-auto">{rooms.map((r) => <div key={r.code} className="flex items-center justify-between rounded bg-white/5 px-3 py-1.5 text-sm"><div><b>{r.name}</b> <span className="text-xs text-slate-400">{r.mapId === "mirage" ? "Mirage" : "Dust II"} · {r.mode} · {r.status === "playing" ? "em jogo" : "lobby"}</span></div><button onClick={() => join(r.code)} className="rounded bg-white/10 px-3 py-1 text-xs font-bold hover:bg-orange-500 hover:text-black">{r.players}/{r.max} Entrar</button></div>)}{rooms.length === 0 && <div className="text-sm text-slate-500">Nenhuma sala pública. Crie a sua!</div>}</div></div>}
            </>}
            {err && <div className="mt-2 rounded bg-red-500/20 px-3 py-1 text-sm text-red-300">{err}</div>}
          </div>
          <div className="relative ml-auto hidden w-72 flex-col justify-end gap-2 self-end pb-2 text-right md:flex"><div className="text-xs uppercase tracking-widest text-slate-400">Personagem</div><div className="flex justify-end gap-2">{(["CT", "T"] as const).map((t) => <button key={t} onClick={() => update((q) => { q.team = t; })} className={`rounded px-4 py-1.5 text-xs font-bold uppercase ${p.team === t ? (t === "CT" ? "bg-blue-500" : "bg-amber-500 text-black") : "bg-black/50 hover:bg-white/10"}`}>{t === "CT" ? "CT" : "TR"}</button>)}</div><div className="text-[11px] text-slate-500">{kl} abates · mova o mouse em Configurações → Mira</div></div>
        </div>}
        {tab === "inventory" && <Inventory />}
        {tab === "loadout" && <Loadout />}
        {tab === "shop" && <Shop />}
        {tab === "profile" && <ProfileScreen />}
        {tab === "friends" && <Friends lobbyCode={lobby?.code ?? ""} onJoin={join} />}
        {tab === "settings" && <SettingsScreen />}
      </div>
    </div>
  );
}
