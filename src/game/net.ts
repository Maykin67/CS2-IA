"use client";
// Cliente de rede: sincronização a ~15Hz com o servidor autoritativo (POST /api/mp).
export interface NetSnap {
  ok: boolean; ts: number; lobby: { code: string; name: string; mapId: string; mode: string; status: string; players: { id: string; name: string; team: "CT" | "T"; host: boolean }[] };
  match: null | { cfg: { mode: string; mapId: string; maxRounds: number; friendlyFire: boolean; freeze: number; roundTime: number; startMoney: number; bombTime: number; dmTime: number }; phase: string; timer: number; elapsed: number; round: number; score: { CT: number; T: number }; bomb: { state: string; x: number; y: number; z: number; site: string; timer: number; carrier: string; planter: string }; lastWinner: string; lastReason: string; winner: string; players: import("./shared/match").MPlayer[]; seq: number; started: boolean };
  events: { seq: number; t: string; [k: string]: unknown }[];
  players: { id: string; p: [number, number, number]; y: number; pt: number; c: number; w: string; f: boolean; sc: boolean; sp: number; a: boolean }[];
}
export interface NetState { pos: [number, number, number]; yaw: number; pitch: number; cr: number; wid: string; air: boolean; sc: boolean; fire: boolean; sp: number }

export class NetSession {
  since = 0; ping = 0; shots: unknown[] = []; acts: unknown[] = []; running = false; busy = false; fails = 0;
  getState: (() => NetState | null) | null = null;
  onSnap: ((s: NetSnap) => void) | null = null; onLost: (() => void) | null = null;
  constructor(public code: string, public pid: string, public name: string) {}
  queueShot(s: unknown) { this.shots.push(s); }
  queueAct(a: unknown) { this.acts.push(a); }
  async call(body: Record<string, unknown>) {
    const r = await fetch("/api/mp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: this.pid, name: this.name, code: this.code, ...body }), keepalive: true });
    return r.json();
  }
  start() {
    this.running = true;
    const loop = async () => {
      if (!this.running) return;
      const t0 = performance.now();
      if (!this.busy) {
        this.busy = true;
        const shots = this.shots.splice(0, 6), acts = this.acts.splice(0, 12);
        try {
          const j = (await this.call({ a: "sync", st: this.getState?.() ?? undefined, shots, acts, since: this.since, ping: Math.round(this.ping) })) as NetSnap & { error?: string };
          if (j.ok) {
            this.ping = this.ping * 0.7 + (performance.now() - t0) * 0.3; this.fails = 0;
            for (const e of j.events) this.since = Math.max(this.since, e.seq);
            this.onSnap?.(j);
          } else { this.fails++; this.shots.unshift(...shots); this.acts.unshift(...acts); if (this.fails > 8) { this.running = false; this.onLost?.(); } }
        } catch { this.fails++; this.shots.unshift(...shots); this.acts.unshift(...acts); if (this.fails > 20) { this.running = false; this.onLost?.(); } }
        this.busy = false;
      }
      if (this.running) setTimeout(loop, Math.max(5, 62 - (performance.now() - t0)));
    };
    loop();
  }
  stop() { this.running = false; }
}
