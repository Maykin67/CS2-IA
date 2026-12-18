// Mapas em grade 64x64 (células de 1.5m). Compartilhado entre cliente e servidor.
export const CELL = 1.5;
export const N = 64;
export const FLOOR = 0, WALL = 1, CRATE = 2, LOW = 3;
export const Z_NONE = 0, Z_A = 1, Z_B = 2, Z_T = 3, Z_CT = 4;
export const H_WALL = 5, H_CRATE = 2.4, H_LOW = 0.9;

export interface Callout { name: string; x0: number; z0: number; x1: number; z1: number }
export interface Route { name: string; site: "A" | "B"; via: [number, number][] }
export interface GameMap {
  id: string; name: string; w: number; h: number;
  type: Uint8Array; zone: Uint8Array;
  spawns: { T: [number, number][]; CT: [number, number][] };
  sites: { A: { x: number; z: number }; B: { x: number; z: number } };
  callouts: Callout[]; routes: Route[];
  theme: { wall: string; wall2: string; floor: string; siteA: string; siteB: string; sky: string; fog: string; crate: string; accent: string; sun: string };
}

export const idx = (cx: number, cz: number) => cz * N + cx;
export const inMap = (cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < N && cz < N;
export function cellHeight(m: GameMap, cx: number, cz: number): number {
  if (!inMap(cx, cz)) return H_WALL;
  const t = m.type[idx(cx, cz)];
  return t === WALL ? H_WALL : t === CRATE ? H_CRATE : t === LOW ? H_LOW : 0;
}
export const worldToCell = (v: number) => Math.floor(v / CELL);
export const cellCenter = (c: number) => (c + 0.5) * CELL;
export function zoneAt(m: GameMap, x: number, z: number) {
  const cx = worldToCell(x), cz = worldToCell(z);
  return inMap(cx, cz) ? m.zone[idx(cx, cz)] : 0;
}
export function calloutAt(m: GameMap, x: number, z: number): string {
  const cx = worldToCell(x), cz = worldToCell(z);
  for (const c of m.callouts) if (cx >= c.x0 && cx < c.x1 && cz >= c.z0 && cz < c.z1) return c.name;
  return "";
}

class Carver {
  type = new Uint8Array(N * N).fill(WALL);
  zone = new Uint8Array(N * N);
  carve(x0: number, z0: number, x1: number, z1: number, zone = 0) {
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { this.type[idx(x, z)] = FLOOR; if (zone) this.zone[idx(x, z)] = zone; }
  }
  zoneOnly(x0: number, z0: number, x1: number, z1: number, zone: number) {
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.zone[idx(x, z)] = zone;
  }
  put(x0: number, z0: number, x1: number, z1: number, t: number) {
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.type[idx(x, z)] = t;
  }
}

function spawnsIn(c: Carver, x0: number, z0: number, x1: number, z1: number): [number, number][] {
  const out: [number, number][] = [];
  for (let z = z0; z < z1; z += 2) for (let x = x0; x < x1; x += 2) if (c.type[idx(x, z)] === FLOOR) out.push([x, z]);
  return out;
}

function dust2(): GameMap {
  const c = new Carver();
  c.carve(24, 54, 40, 62, Z_T); // T spawn
  c.carve(29, 26, 35, 54); // mid
  c.carve(30, 20, 34, 26); // mid doors
  c.carve(28, 12, 37, 20); // CT mid
  c.carve(26, 2, 40, 12, Z_CT); // CT spawn
  c.carve(40, 54, 46, 59); // long doors
  c.carve(46, 44, 60, 60); // outside long
  c.carve(52, 24, 60, 44); // long A
  c.carve(60, 26, 62, 34); // pit
  c.carve(42, 6, 62, 24); // A site
  c.zoneOnly(48, 8, 58, 18, Z_A);
  c.carve(35, 29, 45, 33); // short / catwalk
  c.carve(41, 24, 45, 29);
  c.carve(40, 7, 42, 11); // CT -> A
  c.carve(4, 6, 22, 26); // B site
  c.zoneOnly(6, 9, 16, 19, Z_B);
  c.carve(20, 6, 26, 10); // B doors
  c.carve(22, 24, 30, 27); // B window / suicide
  c.carve(10, 56, 24, 61); // lower tunnels
  c.carve(8, 34, 14, 58); // upper tunnels
  c.carve(8, 26, 14, 34); // B tunnels exit
  // cobertura
  c.put(52, 10, 54, 12, CRATE); c.put(46, 14, 48, 16, CRATE); c.put(56, 16, 58, 18, CRATE); c.put(50, 19, 53, 20, LOW); c.put(44, 9, 45, 11, LOW);
  c.put(56, 36, 58, 38, CRATE); c.put(53, 30, 55, 31, LOW); c.put(58, 46, 60, 48, CRATE); c.put(48, 50, 50, 52, LOW);
  c.put(8, 10, 10, 12, CRATE); c.put(12, 14, 14, 16, CRATE); c.put(16, 8, 18, 10, CRATE); c.put(6, 19, 8, 21, CRATE); c.put(17, 18, 19, 19, LOW);
  c.put(31, 40, 33, 42, CRATE); c.put(30, 33, 31, 34, LOW); c.put(9, 44, 11, 46, CRATE); c.put(12, 38, 14, 39, LOW);
  c.put(26, 57, 28, 59, CRATE); c.put(31, 14, 33, 16, LOW);
  return {
    id: "dust2", name: "Dust II", w: N, h: N, type: c.type, zone: c.zone,
    spawns: { T: spawnsIn(c, 25, 55, 39, 61), CT: spawnsIn(c, 27, 3, 39, 11) },
    sites: { A: { x: 53, z: 13 }, B: { x: 11, z: 14 } },
    callouts: [
      { name: "Spawn TR", x0: 24, z0: 54, x1: 40, z1: 62 }, { name: "Spawn CT", x0: 26, z0: 2, x1: 40, z1: 12 },
      { name: "Bombsite A", x0: 42, z0: 6, x1: 62, z1: 24 }, { name: "Bombsite B", x0: 4, z0: 6, x1: 22, z1: 26 },
      { name: "Long A", x0: 52, z0: 24, x1: 62, z1: 44 }, { name: "Fora do Long", x0: 46, z0: 44, x1: 60, z1: 60 },
      { name: "Long Doors", x0: 40, z0: 54, x1: 46, z1: 59 }, { name: "Short A", x0: 35, z0: 24, x1: 46, z1: 34 },
      { name: "Mid Doors", x0: 29, z0: 20, x1: 35, z1: 26 }, { name: "Mid", x0: 29, z0: 26, x1: 35, z1: 54 },
      { name: "CT Mid", x0: 28, z0: 12, x1: 37, z1: 20 }, { name: "Janela B", x0: 22, z0: 24, x1: 30, z1: 27 },
      { name: "Túneis Superiores", x0: 8, z0: 34, x1: 14, z1: 58 }, { name: "Túneis B", x0: 8, z0: 26, x1: 14, z1: 34 },
      { name: "Túneis Inferiores", x0: 10, z0: 56, x1: 24, z1: 61 }, { name: "Portas B", x0: 20, z0: 6, x1: 26, z1: 10 },
      { name: "Rampa CT→A", x0: 40, z0: 7, x1: 42, z1: 11 },
    ],
    routes: [
      { name: "Long A", site: "A", via: [[55, 50], [56, 34]] },
      { name: "Short A", site: "A", via: [[32, 45], [38, 31]] },
      { name: "Túneis B", site: "B", via: [[16, 58], [11, 46], [11, 30]] },
      { name: "Mid/Janela B", site: "B", via: [[32, 36], [25, 25]] },
    ],
    theme: { wall: "#c4a368", wall2: "#a98650", floor: "#b99a62", siteA: "#d2b27a", siteB: "#cfae78", sky: "#8fc0e6", fog: "#d9c8a0", crate: "#8a6a3a", accent: "#6aa4d8", sun: "#fff1d0" },
  };
}

function mirage(): GameMap {
  const c = new Carver();
  c.carve(24, 54, 40, 62, Z_T); // T spawn
  c.carve(26, 2, 42, 12, Z_CT); // CT spawn
  c.carve(42, 10, 62, 26); // A site
  c.zoneOnly(46, 12, 58, 22, Z_A);
  c.carve(4, 10, 20, 26); // B site
  c.zoneOnly(6, 12, 16, 22, Z_B);
  c.carve(30, 34, 36, 54); // top mid
  c.carve(28, 26, 38, 34); // mid plaza
  c.carve(30, 12, 36, 26); // connector
  c.carve(36, 16, 42, 21); // jungle
  c.carve(38, 26, 45, 31); // window room
  c.carve(40, 53, 61, 58); // T exit
  c.carve(47, 26, 53, 53); // A ramp
  c.carve(55, 26, 61, 56); // palace
  c.carve(42, 8, 46, 12); // ticket booth
  c.carve(20, 8, 26, 12); // market
  c.carve(18, 22, 28, 31); // B short / catwalk
  c.carve(10, 54, 24, 59); // apartments entry
  c.carve(6, 40, 14, 58); // apartments
  c.carve(6, 26, 12, 40);
  // janela de mid: sills baixos
  c.put(38, 26, 39, 28, LOW); c.put(38, 29, 39, 31, LOW);
  c.put(38, 28, 39, 29, FLOOR);
  c.put(37, 28, 38, 29, FLOOR);
  // cobertura
  c.put(46, 14, 48, 16, CRATE); c.put(52, 16, 54, 18, CRATE); c.put(50, 12, 52, 13, LOW); c.put(58, 20, 60, 22, CRATE); c.put(44, 21, 45, 23, LOW);
  c.put(8, 14, 10, 16, CRATE); c.put(12, 12, 15, 14, CRATE); c.put(6, 22, 10, 23, LOW); c.put(15, 19, 17, 21, CRATE);
  c.put(32, 38, 34, 40, CRATE); c.put(30, 30, 32, 31, LOW); c.put(34, 28, 36, 29, LOW);
  c.put(48, 40, 50, 42, CRATE); c.put(57, 44, 59, 46, CRATE); c.put(8, 46, 10, 48, CRATE); c.put(11, 36, 12, 38, LOW);
  c.put(32, 18, 33, 19, LOW);
  return {
    id: "mirage", name: "Mirage", w: N, h: N, type: c.type, zone: c.zone,
    spawns: { T: spawnsIn(c, 25, 55, 39, 61), CT: spawnsIn(c, 28, 3, 41, 11) },
    sites: { A: { x: 51, z: 20 }, B: { x: 11, z: 17 } },
    callouts: [
      { name: "Spawn TR", x0: 24, z0: 54, x1: 40, z1: 62 }, { name: "Spawn CT", x0: 26, z0: 2, x1: 42, z1: 12 },
      { name: "Bombsite A", x0: 42, z0: 10, x1: 62, z1: 26 }, { name: "Bombsite B", x0: 4, z0: 10, x1: 20, z1: 26 },
      { name: "Palace", x0: 55, z0: 26, x1: 61, z1: 56 }, { name: "Rampa A", x0: 47, z0: 26, x1: 53, z1: 53 },
      { name: "Top Mid", x0: 30, z0: 34, x1: 36, z1: 54 }, { name: "Mid", x0: 28, z0: 26, x1: 38, z1: 34 },
      { name: "Janela", x0: 38, z0: 26, x1: 45, z1: 31 }, { name: "Conector", x0: 30, z0: 12, x1: 36, z1: 26 },
      { name: "Selva", x0: 36, z0: 16, x1: 42, z1: 21 }, { name: "Bilheteria", x0: 42, z0: 8, x1: 46, z1: 12 },
      { name: "Apartamentos", x0: 6, z0: 26, x1: 14, z1: 58 }, { name: "B Curto", x0: 18, z0: 22, x1: 28, z1: 31 },
      { name: "Mercado", x0: 20, z0: 8, x1: 26, z1: 12 }, { name: "Saída TR", x0: 40, z0: 53, x1: 61, z1: 58 },
    ],
    routes: [
      { name: "Palace", site: "A", via: [[58, 50], [58, 32]] },
      { name: "Rampa A", site: "A", via: [[50, 47], [50, 30]] },
      { name: "Mid/Selva", site: "A", via: [[33, 44], [33, 22], [39, 18]] },
      { name: "Apartamentos", site: "B", via: [[14, 56], [12, 46], [9, 30]] },
      { name: "B Curto", site: "B", via: [[33, 36], [33, 30], [23, 27]] },
    ],
    theme: { wall: "#d8b890", wall2: "#b8704a", floor: "#c9b18c", siteA: "#d6bf94", siteB: "#d1b890", sky: "#7fb8e8", fog: "#dccdb4", crate: "#7a5a3a", accent: "#e08a50", sun: "#fff4dc" },
  };
}

const cache: Record<string, GameMap> = {};
export function getMap(id: string): GameMap {
  if (!cache[id]) cache[id] = id === "mirage" ? mirage() : dust2();
  return cache[id];
}
export const MAP_LIST = [
  { id: "dust2", name: "Dust II" },
  { id: "mirage", name: "Mirage" },
];

export function asciiMap(m: GameMap): string {
  let s = "";
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const t = m.type[idx(x, z)], zn = m.zone[idx(x, z)];
      s += t === WALL ? "#" : t === CRATE ? "X" : t === LOW ? "c" : zn === Z_A ? "A" : zn === Z_B ? "B" : zn === Z_T ? "T" : zn === Z_CT ? "C" : ".";
    }
    s += "\n";
  }
  return s;
}
