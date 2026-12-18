"use client";
import dynamic from "next/dynamic";

const GameApp = dynamic(() => import("./GameApp"), { ssr: false, loading: () => <div className="fixed inset-0 flex items-center justify-center bg-black text-slate-300 tracking-widest">CARREGANDO…</div> });

export default function GameClient() {
  return <GameApp />;
}
