import { NextRequest } from "next/server";
import { db } from "@/db";
import { matches, profiles } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const mkCode = () => String(Math.floor(100000 + Math.random() * 900000));

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return Response.json({ error: "id" }, { status: 400 });
  const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
  if (!rows.length) return Response.json({ profile: null });
  const ms = await db.select().from(matches).where(eq(matches.profileId, id)).orderBy(desc(matches.createdAt)).limit(30);
  return Response.json({ profile: rows[0], matches: ms });
}

export async function PUT(req: NextRequest) {
  const b = await req.json();
  const id = String(b.id ?? "").slice(0, 64);
  if (!id) return Response.json({ error: "id" }, { status: 400 });
  const name = String(b.name ?? "Jogador").slice(0, 20);
  const existing = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
  if (existing.length) {
    await db.update(profiles).set({ name, data: b.data ?? {}, lastSeen: new Date() }).where(eq(profiles.id, id));
    return Response.json({ ok: true, code: existing[0].code });
  }
  for (let i = 0; i < 5; i++) {
    try {
      const code = mkCode();
      await db.insert(profiles).values({ id, code, name, data: b.data ?? {} });
      return Response.json({ ok: true, code });
    } catch { /* colisão de código: tenta de novo */ }
  }
  return Response.json({ error: "fail" }, { status: 500 });
}

export async function POST(req: NextRequest) {
  const b = await req.json();
  const id = String(b.id ?? "");
  const m = b.match;
  if (!id || !m) return Response.json({ error: "bad" }, { status: 400 });
  await db.insert(matches).values({
    profileId: id, mapId: String(m.mapId), mode: String(m.mode), result: String(m.result),
    scoreCt: Number(m.scoreCt) || 0, scoreT: Number(m.scoreT) || 0, kills: Number(m.kills) || 0, deaths: Number(m.deaths) || 0,
    assists: Number(m.assists) || 0, headshots: Number(m.headshots) || 0,
  });
  return Response.json({ ok: true });
}
