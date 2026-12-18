import { NextRequest } from "next/server";
import { db } from "@/db";
import { friendships, profiles } from "@/db/schema";
import { and, eq, inArray, or } from "drizzle-orm";
import { invites, pidRoom } from "@/server/rooms";

export const dynamic = "force-dynamic";

async function overview(pid: string) {
  await db.update(profiles).set({ lastSeen: new Date() }).where(eq(profiles.id, pid));
  const rows = await db.select().from(friendships).where(or(eq(friendships.fromId, pid), eq(friendships.toId, pid)));
  const ids = [...new Set(rows.flatMap((r) => [r.fromId, r.toId]).filter((x) => x !== pid))];
  const profs = ids.length ? await db.select().from(profiles).where(inArray(profiles.id, ids)) : [];
  const byId = new Map(profs.map((p) => [p.id, p]));
  const info = (id: string) => {
    const p = byId.get(id);
    const online = !!p && Date.now() - new Date(p.lastSeen).getTime() < 25000;
    return { id, name: p?.name ?? "?", code: p?.code ?? "", online, room: pidRoom.get(id) ?? "" };
  };
  const friends = rows.filter((r) => r.status === "accepted").map((r) => info(r.fromId === pid ? r.toId : r.fromId));
  const incoming = rows.filter((r) => r.status === "pending" && r.toId === pid).map((r) => info(r.fromId));
  const outgoing = rows.filter((r) => r.status === "pending" && r.fromId === pid).map((r) => info(r.toId));
  const inv = (invites.get(pid) ?? []).filter((i) => Date.now() - i.ts < 120000);
  invites.set(pid, inv);
  return { friends, incoming, outgoing, invites: inv };
}

export async function GET(req: NextRequest) {
  const pid = req.nextUrl.searchParams.get("pid");
  if (!pid) return Response.json({ error: "pid" }, { status: 400 });
  return Response.json(await overview(pid));
}

export async function POST(req: NextRequest) {
  const b = await req.json();
  const pid = String(b.pid ?? "");
  const a = String(b.a ?? "");
  if (!pid) return Response.json({ error: "pid" }, { status: 400 });
  if (a === "add") {
    const code = String(b.code ?? "").trim();
    const t = await db.select().from(profiles).where(eq(profiles.code, code)).limit(1);
    if (!t.length) return Response.json({ ok: false, error: "Código de amigo não encontrado" });
    const o = t[0];
    if (o.id === pid) return Response.json({ ok: false, error: "Esse é o seu código" });
    const ex = await db.select().from(friendships).where(or(and(eq(friendships.fromId, pid), eq(friendships.toId, o.id)), and(eq(friendships.fromId, o.id), eq(friendships.toId, pid))));
    if (ex.length) {
      if (ex[0].status === "pending" && ex[0].toId === pid) { await db.update(friendships).set({ status: "accepted" }).where(eq(friendships.id, ex[0].id)); return Response.json({ ok: true, msg: "Amizade aceita" }); }
      return Response.json({ ok: false, error: "Já existe uma solicitação ou amizade" });
    }
    await db.insert(friendships).values({ fromId: pid, toId: o.id, status: "pending" });
    return Response.json({ ok: true, msg: `Solicitação enviada para ${o.name}` });
  }
  if (a === "accept") {
    await db.update(friendships).set({ status: "accepted" }).where(and(eq(friendships.fromId, String(b.other)), eq(friendships.toId, pid)));
    return Response.json({ ok: true });
  }
  if (a === "remove") {
    const o = String(b.other);
    await db.delete(friendships).where(or(and(eq(friendships.fromId, pid), eq(friendships.toId, o)), and(eq(friendships.fromId, o), eq(friendships.toId, pid))));
    return Response.json({ ok: true });
  }
  if (a === "invite") {
    const to = String(b.to), code = String(b.room);
    const list = invites.get(to) ?? [];
    list.push({ from: pid, fromName: String(b.name ?? "Amigo"), code, ts: Date.now() });
    invites.set(to, list);
    return Response.json({ ok: true });
  }
  if (a === "dismiss") {
    invites.set(pid, (invites.get(pid) ?? []).filter((i) => i.code !== String(b.room)));
    return Response.json({ ok: true });
  }
  return Response.json({ error: "unknown" }, { status: 400 });
}
