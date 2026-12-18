import { NextRequest } from "next/server";
import { createRoom, joinRoom, leaveAll, lobbyInfo, publicRooms, removeFromRoom, rooms, setTeam, startRoom, syncRoom, tickRoom } from "@/server/rooms";
import type { Mode } from "@/game/shared/match";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return Response.json({ error: "bad json" }, { status: 400 }); }
  const a = b.a as string;
  const pid = String(b.pid ?? "").slice(0, 64);
  const name = String(b.name ?? "Jogador").slice(0, 20);
  const code = String(b.code ?? "").toUpperCase();
  if (a === "list") return Response.json({ rooms: publicRooms() });
  if (!pid) return Response.json({ error: "pid" }, { status: 400 });
  if (a === "create") {
    const r = createRoom(pid, name, String(b.map ?? "dust2"), (b.mode as Mode) ?? "competitive", String(b.roomName ?? "").slice(0, 24), !!b.priv);
    return Response.json({ ok: true, lobby: lobbyInfo(r) });
  }
  if (a === "join") {
    const r = joinRoom(pid, name, code);
    if (typeof r === "string") return Response.json({ ok: false, error: r });
    return Response.json({ ok: true, lobby: lobbyInfo(r) });
  }
  if (a === "leave") { leaveAll(pid); return Response.json({ ok: true }); }
  const r = rooms.get(code);
  if (!r) return Response.json({ ok: false, error: "Sala encerrada" }, { status: 404 });
  if (!r.players.has(pid)) return Response.json({ ok: false, error: "Você não está na sala" }, { status: 403 });
  if (a === "team") { setTeam(r, pid, b.team === "T" ? "T" : "CT"); return Response.json({ ok: true, lobby: lobbyInfo(r) }); }
  if (a === "start") return Response.json({ ok: startRoom(r, pid), lobby: lobbyInfo(r) });
  if (a === "kick") { const h = r.players.get(pid); if (h?.host) removeFromRoom(r, String(b.target)); return Response.json({ ok: true }); }
  if (a === "lobby") { r.players.get(pid)!.last = Date.now() / 1000; return Response.json({ ok: true, lobby: lobbyInfo(r) }); }
  if (a === "sync") {
    tickRoom(r);
    const out = syncRoom(r, pid, { st: b.st as never, shots: b.shots as never, acts: b.acts as never, since: Number(b.since) || 0, ping: Number(b.ping) || 0 });
    return Response.json({ ok: true, ...out });
  }
  return Response.json({ error: "unknown" }, { status: 400 });
}
