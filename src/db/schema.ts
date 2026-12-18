import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

// Perfil persistente (inventário, configurações, estatísticas) — identificado por id anônimo gerado no cliente.
export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  data: jsonb("data").notNull().default({}),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  room: text("room"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  profileId: text("profile_id").notNull(),
  mapId: text("map_id").notNull(),
  mode: text("mode").notNull(),
  result: text("result").notNull(),
  scoreCt: integer("score_ct").notNull().default(0),
  scoreT: integer("score_t").notNull().default(0),
  kills: integer("kills").notNull().default(0),
  deaths: integer("deaths").notNull().default(0),
  assists: integer("assists").notNull().default(0),
  headshots: integer("headshots").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const friendships = pgTable("friendships", {
  id: serial("id").primaryKey(),
  fromId: text("from_id").notNull(),
  toId: text("to_id").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
