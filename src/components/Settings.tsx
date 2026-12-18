"use client";
import { useEffect, useState } from "react";
import { DEFAULT_KEYS, KEY_LABELS, Settings as S, defaultSettings } from "@/game/data";
import { update, useProfile } from "@/game/store";
import { audio } from "@/game/audio";
import { Crosshair } from "./Hud";

const keyName = (c: string) => c.replace("Key", "").replace("Digit", "").replace("Mouse0", "Mouse 1").replace("Mouse1", "Mouse 3").replace("Mouse2", "Mouse 2").replace("Left", " Esq.").replace("Right", " Dir.").replace("Control", "Ctrl");

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <div className="flex items-center justify-between gap-4 border-b border-white/5 py-2.5"><div><div className="text-sm font-semibold text-slate-200">{label}</div>{hint && <div className="text-xs text-slate-500">{hint}</div>}</div><div className="flex items-center gap-3">{children}</div></div>;
}
function Slider({ v, min, max, step = 0.01, on, fmt }: { v: number; min: number; max: number; step?: number; on: (v: number) => void; fmt?: (v: number) => string }) {
  return <><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} className="w-52 accent-orange-500" /><span className="w-12 text-right text-sm tabular-nums text-slate-300">{fmt ? fmt(v) : v}</span></>;
}
function Toggle({ v, on }: { v: boolean; on: (v: boolean) => void }) {
  return <button onClick={() => on(!v)} className={`h-6 w-12 rounded-full p-0.5 transition ${v ? "bg-orange-500" : "bg-slate-600"}`}><div className={`h-5 w-5 rounded-full bg-white transition ${v ? "translate-x-6" : ""}`} /></button>;
}
function Sel<T extends string | number>({ v, opts, on }: { v: T; opts: [T, string][]; on: (v: T) => void }) {
  return <select value={v} onChange={(e) => on((typeof v === "number" ? +e.target.value : e.target.value) as T)} className="rounded bg-[#1a2230] px-3 py-1.5 text-sm">{opts.map(([k, l]) => <option key={String(k)} value={k}>{l}</option>)}</select>;
}

export function SettingsScreen() {
  const p = useProfile(); const s = p.settings; const [tab, setTab] = useState("video"); const [bind, setBind] = useState<string | null>(null);
  const set = (fn: (s: S) => void) => update((q) => { fn(q.settings); });
  useEffect(() => {
    if (!bind) return;
    const k = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code !== "Escape") set((x) => { x.keys[bind] = e.code; }); setBind(null); };
    const m = (e: MouseEvent) => { e.preventDefault(); set((x) => { x.keys[bind] = "Mouse" + e.button; }); setBind(null); };
    window.addEventListener("keydown", k, true); window.addEventListener("mousedown", m, true);
    return () => { window.removeEventListener("keydown", k, true); window.removeEventListener("mousedown", m, true); };
  }, [bind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { audio.setVol(s.audio); }, [s.audio]);
  const tabs = [["video", "Vídeo"], ["perf", "Desempenho"], ["audio", "Áudio"], ["keys", "Teclado e Mouse"], ["cross", "Mira"], ["hud", "Interface"], ["game", "Jogabilidade"], ["access", "Acessibilidade"], ["net", "Rede"]];
  const quality = (q: S["video"]["quality"]) => set((x) => { x.video.quality = q; const m = { low: [0, 0.6, 0.75, false, 4, 60], medium: [1, 0.8, 1, true, 8, 200], high: [2, 1, 1, true, 12, 400], ultra: [3, 1, 1, true, 24, 700] }[q] as [number, number, number, boolean, number, number]; x.video.shadows = m[0]; x.video.particles = m[1]; x.video.scale = m[2]; x.video.msaa = m[3]; x.video.ragdolls = m[4]; x.video.decals = m[5]; });
  return (
    <div className="flex h-full gap-4">
      <div className="w-48 shrink-0 space-y-1">{tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`w-full rounded px-3 py-2 text-left text-sm font-semibold uppercase tracking-wide ${tab === k ? "bg-orange-500 text-black" : "bg-white/5 text-slate-300 hover:bg-white/10"}`}>{l}</button>)}<button onClick={() => update((q) => { q.settings = defaultSettings(); })} className="mt-4 w-full rounded border border-red-500/40 px-3 py-2 text-xs uppercase text-red-300 hover:bg-red-500/20">Restaurar padrões</button><div className="pt-3 text-[11px] text-slate-500">Todas as alterações são salvas automaticamente (local + servidor).</div></div>
      <div className="min-w-0 flex-1 overflow-y-auto rounded-lg border border-white/10 bg-black/30 px-5 py-3">
        {tab === "video" && <>
          <Row label="Predefinição de qualidade"><Sel v={s.video.quality} opts={[["low", "Baixa (PC fraco)"], ["medium", "Média"], ["high", "Alta"], ["ultra", "Ultra"]]} on={quality} /></Row>
          <Row label="Campo de visão (FOV)" hint="FOV horizontal"><Slider v={s.fov} min={70} max={110} step={1} on={(v) => set((x) => { x.fov = v; })} /></Row>
          <Row label="FOV da arma"><Slider v={s.vmFov} min={50} max={90} step={1} on={(v) => set((x) => { x.vmFov = v; })} /></Row>
          <Row label="Escala de resolução" hint="Menor = mais FPS"><Slider v={s.video.scale} min={0.5} max={1.25} on={(v) => set((x) => { x.video.scale = v; })} fmt={(v) => Math.round(v * 100) + "%"} /></Row>
          <Row label="Qualidade das sombras"><Sel v={s.video.shadows} opts={[[0, "Desligada"], [1, "Baixa"], [2, "Média"], [3, "Alta"]]} on={(v) => set((x) => { x.video.shadows = v; })} /></Row>
          <Row label="Anti-aliasing (MSAA)" hint="Reinicie a partida para aplicar"><Toggle v={s.video.msaa} on={(v) => set((x) => { x.video.msaa = v; })} /></Row>
          <Row label="Limite de FPS"><Sel v={s.video.fpsCap} opts={[[0, "Ilimitado"], [60, "60"], [120, "120"], [144, "144"], [240, "240"]]} on={(v) => set((x) => { x.video.fpsCap = v; })} /></Row>
          <Row label="Contador de FPS"><Toggle v={s.video.fpsCounter} on={(v) => set((x) => { x.video.fpsCounter = v; })} /></Row>
        </>}
        {tab === "perf" && <>
          <Row label="Densidade de partículas e efeitos"><Slider v={s.video.particles} min={0.2} max={1.5} on={(v) => set((x) => { x.video.particles = v; })} fmt={(v) => Math.round(v * 100) + "%"} /></Row>
          <Row label="Ragdolls simultâneos" hint="Corpos físicos ativos na cena"><Slider v={s.video.ragdolls} min={2} max={30} step={1} on={(v) => set((x) => { x.video.ragdolls = v; })} /></Row>
          <Row label="Marcas de sangue/tiro persistentes"><Slider v={s.video.decals} min={50} max={700} step={10} on={(v) => set((x) => { x.video.decals = v; })} /></Row>
          <div className="mt-3 text-xs text-slate-500">Para PCs fracos: Qualidade Baixa, escala 75%, sombras desligadas e menos ragdolls.</div>
        </>}
        {tab === "audio" && <>
          {(["master", "weapons", "steps", "voices", "ui", "music"] as const).map((k) => <Row key={k} label={{ master: "Volume geral", weapons: "Armas e explosões", steps: "Passos", voices: "Vozes / dano", ui: "Interface", music: "Música do menu" }[k]}><Slider v={s.audio[k]} min={0} max={1} on={(v) => set((x) => { x.audio[k] = v; })} fmt={(v) => Math.round(v * 100) + "%"} /></Row>)}
          <button onClick={() => { audio.resume(); audio.shot("ak47"); setTimeout(() => audio.shot("awp"), 500); setTimeout(() => audio.shot("deagle"), 1400); }} className="mt-3 rounded bg-white/10 px-4 py-2 text-sm hover:bg-white/20">Testar sons (AK-47 / AWP / Deagle)</button>
        </>}
        {tab === "keys" && <>
          <Row label="Sensibilidade do mouse" hint="Estilo CS: graus = 0.022 × sens"><Slider v={s.sens} min={0.2} max={6} on={(v) => set((x) => { x.sens = v; })} fmt={(v) => v.toFixed(2)} /></Row>
          <Row label="Sensibilidade com mira (zoom)"><Slider v={s.zoomSens} min={0.3} max={1.5} on={(v) => set((x) => { x.zoomSens = v; })} fmt={(v) => v.toFixed(2)} /></Row>
          <Row label="Entrada bruta (raw input)"><Toggle v={s.rawInput} on={(v) => set((x) => { x.rawInput = v; })} /></Row>
          <Row label="Inverter eixo Y"><Toggle v={s.invert} on={(v) => set((x) => { x.invert = v; })} /></Row>
          <div className="mb-1 mt-4 text-sm font-bold uppercase tracking-widest text-slate-400">Teclas</div>
          {Object.keys(KEY_LABELS).map((a) => <Row key={a} label={KEY_LABELS[a]}><button onClick={() => setBind(a)} className={`min-w-28 rounded px-3 py-1.5 text-sm font-mono ${bind === a ? "animate-pulse bg-orange-500 text-black" : "bg-[#1a2230] hover:bg-[#243049]"}`}>{bind === a ? "Pressione…" : keyName(s.keys[a] ?? DEFAULT_KEYS[a])}</button></Row>)}
        </>}
        {tab === "cross" && <div className="grid gap-6 md:grid-cols-[1fr_260px]"><div>
          <Row label="Estilo"><Sel v={s.cross.style} opts={[[0, "Somente ponto"], [4, "Cruz clássica"]]} on={(v) => set((x) => { x.cross.style = v; })} /></Row>
          <Row label="Tamanho"><Slider v={s.cross.size} min={1} max={20} step={0.5} on={(v) => set((x) => { x.cross.size = v; })} /></Row>
          <Row label="Espessura"><Slider v={s.cross.thick} min={0.5} max={6} step={0.5} on={(v) => set((x) => { x.cross.thick = v; })} /></Row>
          <Row label="Espaço central"><Slider v={s.cross.gap} min={0} max={20} step={0.5} on={(v) => set((x) => { x.cross.gap = v; })} /></Row>
          <Row label="Ponto central"><Toggle v={s.cross.dot} on={(v) => set((x) => { x.cross.dot = v; })} /></Row>
          <Row label="Contorno"><Toggle v={s.cross.outline} on={(v) => set((x) => { x.cross.outline = v; })} /></Row>
          <Row label="Dinâmica (expande ao mover/atirar)"><Toggle v={s.cross.dynamic} on={(v) => set((x) => { x.cross.dynamic = v; })} /></Row>
          <Row label="Opacidade"><Slider v={s.cross.alpha} min={0.2} max={1} on={(v) => set((x) => { x.cross.alpha = v; })} /></Row>
          <Row label="Cor"><input type="color" value={s.cross.color} onChange={(e) => set((x) => { x.cross.color = e.target.value; })} className="h-8 w-16 bg-transparent" />{["#39ff6a", "#ffffff", "#ffe600", "#00e5ff", "#ff3b3b"].map((c) => <button key={c} onClick={() => set((x) => { x.cross.color = c; })} className="h-6 w-6 rounded-full border border-white/30" style={{ background: c }} />)}</Row>
        </div><div className="relative h-56 rounded-lg bg-gradient-to-b from-sky-700 to-amber-800"><Crosshair s={s.cross} spread={0} scale={1.6} /><div className="absolute bottom-1 left-2 text-[10px] text-white/70">Pré-visualização</div></div></div>}
        {tab === "hud" && <>
          <Row label="Escala do HUD"><Slider v={s.hud.scale} min={0.7} max={1.5} on={(v) => set((x) => { x.hud.scale = v; })} fmt={(v) => Math.round(v * 100) + "%"} /></Row>
          <Row label="Tamanho do radar"><Slider v={s.hud.radar} min={0.6} max={1.6} on={(v) => set((x) => { x.hud.radar = v; })} fmt={(v) => Math.round(v * 100) + "%"} /></Row>
          <Row label="Radar rotaciona com o jogador"><Toggle v={s.hud.rotate} on={(v) => set((x) => { x.hud.rotate = v; })} /></Row>
          <Row label="Mostrar feed de mortes"><Toggle v={s.hud.killfeed} on={(v) => set((x) => { x.hud.killfeed = v; })} /></Row>
          <Row label="Mostrar cronômetro"><Toggle v={s.hud.showTimer} on={(v) => set((x) => { x.hud.showTimer = v; })} /></Row>
          <Row label="Indicadores de direção de dano"><Toggle v={s.hud.damageDir} on={(v) => set((x) => { x.hud.damageDir = v; })} /></Row>
        </>}
        {tab === "game" && <>
          <Row label="Recarregar automaticamente ao esvaziar"><Toggle v={s.autoReload} on={(v) => set((x) => { x.autoReload = v; })} /></Row>
          <Row label="Balanço da arma ao andar"><Slider v={s.bobbing} min={0} max={2} on={(v) => set((x) => { x.bobbing = v; })} /></Row>
          <Row label="Posição da arma — X"><Slider v={s.vmX} min={-1} max={1} on={(v) => set((x) => { x.vmX = v; })} /></Row>
          <Row label="Posição da arma — Y"><Slider v={s.vmY} min={-1} max={1} on={(v) => set((x) => { x.vmY = v; })} /></Row>
          <Row label="Posição da arma — Z"><Slider v={s.vmZ} min={-1} max={1} on={(v) => set((x) => { x.vmZ = v; })} /></Row>
        </>}
        {tab === "access" && <>
          <Row label="Reduzir intensidade de flashbang"><Toggle v={s.access.reduceFlash} on={(v) => set((x) => { x.access.reduceFlash = v; })} /></Row>
          <Row label="Reduzir tremor de câmera"><Toggle v={s.access.reduceShake} on={(v) => set((x) => { x.access.reduceShake = v; })} /></Row>
          <Row label="Texto maior no HUD"><Toggle v={s.access.bigText} on={(v) => set((x) => { x.access.bigText = v; })} /></Row>
          <Row label="Som de acerto (hit sound)"><Toggle v={s.access.hitSound} on={(v) => set((x) => { x.access.hitSound = v; })} /></Row>
          <Row label="Modo daltonismo (mira de alto contraste)"><Toggle v={s.access.colorblind} on={(v) => set((x) => { x.access.colorblind = v; if (v) { x.cross.color = "#00e5ff"; } })} /></Row>
        </>}
        {tab === "net" && <>
          <Row label="Atraso de interpolação" hint="Maior = movimento mais suave, menor = mais responsivo"><Slider v={s.net.interp} min={50} max={250} step={10} on={(v) => set((x) => { x.net.interp = v; })} fmt={(v) => v + " ms"} /></Row>
          <Row label="Mostrar ping"><Toggle v={s.net.showPing} on={(v) => set((x) => { x.net.showPing = v; })} /></Row>
          <Row label="Compensação de lag (servidor)"><Toggle v={s.net.lagComp} on={(v) => set((x) => { x.net.lagComp = v; })} /></Row>
        </>}
      </div>
    </div>
  );
}
