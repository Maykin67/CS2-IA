// Dados estáticos: raridades, skins, facas, luvas, caixas, conquistas, configurações padrão.
import { WEAPONS } from "./shared/weapons";

export const RARITY = [
  { name: "Consumidor", color: "#b0c3d9" }, { name: "Industrial", color: "#5e98d9" }, { name: "Mil-Spec", color: "#4b69ff" },
  { name: "Restrita", color: "#8847ff" }, { name: "Classificada", color: "#d32ce6" }, { name: "Secreta", color: "#eb4b4b" }, { name: "Extraordinária", color: "#e4ae39" },
];
export const WEAR = [
  { name: "Nova de Fábrica", max: 0.07 }, { name: "Pouco Usada", max: 0.15 }, { name: "Testada em Campo", max: 0.38 }, { name: "Bem Desgastada", max: 0.45 }, { name: "Veterana de Guerra", max: 1 },
];
export const wearName = (w: number) => (WEAR.find((x) => w < x.max) ?? WEAR[4]).name;

export type Pattern = "solid" | "camo" | "stripes" | "carbon" | "hex" | "fade" | "slaughter" | "splatter" | "waves" | "dots" | "grad" | "steel" | "web" | "tiger" | "case";
export interface Theme { id: string; name: string; pattern: Pattern; colors: string[]; rarity: number; metal: number; rough: number }

export const THEMES: Theme[] = [
  { id: "sand", name: "Poeira do Deserto", pattern: "solid", colors: ["#a58c63", "#7a6745"], rarity: 0, metal: 0.4, rough: 0.7 },
  { id: "urban", name: "Cinza Urbano", pattern: "solid", colors: ["#6c7178", "#4a4e54"], rarity: 0, metal: 0.5, rough: 0.6 },
  { id: "olive", name: "Verde Oliva", pattern: "solid", colors: ["#5a6840", "#3a4528"], rarity: 0, metal: 0.4, rough: 0.7 },
  { id: "nightblue", name: "Azul Noturno", pattern: "grad", colors: ["#1b2a55", "#4e78d6"], rarity: 1, metal: 0.6, rough: 0.45 },
  { id: "forest", name: "Floresta DDPAT", pattern: "camo", colors: ["#3b4a2c", "#5d7a3e", "#26301c"], rarity: 1, metal: 0.3, rough: 0.7 },
  { id: "desertcamo", name: "Camuflagem Mirage", pattern: "camo", colors: ["#b59a68", "#8c7446", "#5e4d2e"], rarity: 1, metal: 0.3, rough: 0.7 },
  { id: "tactical", name: "Listras Táticas", pattern: "stripes", colors: ["#22262b", "#d8a02b"], rarity: 2, metal: 0.6, rough: 0.4 },
  { id: "hive", name: "Colmeia", pattern: "hex", colors: ["#1d2a3a", "#e7a32c"], rarity: 2, metal: 0.7, rough: 0.35 },
  { id: "carbon", name: "Fibra de Carbono", pattern: "carbon", colors: ["#15171a", "#2d3238"], rarity: 2, metal: 0.8, rough: 0.3 },
  { id: "mist", name: "Névoa Branca", pattern: "waves", colors: ["#e6ecf2", "#9fb2c6"], rarity: 2, metal: 0.5, rough: 0.4 },
  { id: "neonwave", name: "Onda Neon", pattern: "waves", colors: ["#13072b", "#25f4ee", "#fe2c55"], rarity: 3, metal: 0.8, rough: 0.25 },
  { id: "vulcan", name: "Vulcão", pattern: "splatter", colors: ["#2a0d08", "#ff5a1f", "#ffb347"], rarity: 3, metal: 0.7, rough: 0.35 },
  { id: "neural", name: "Rede Neural", pattern: "hex", colors: ["#0b1d2e", "#2ee6a6"], rarity: 3, metal: 0.8, rough: 0.3 },
  { id: "bubbles", name: "Bolhas Tóxicas", pattern: "dots", colors: ["#16231a", "#8cff3d"], rarity: 3, metal: 0.6, rough: 0.35 },
  { id: "prism", name: "Fade Prisma", pattern: "fade", colors: ["#ff7a18", "#e5239d", "#5b3df5"], rarity: 4, metal: 0.9, rough: 0.2 },
  { id: "cyberwhite", name: "Cyber Branco", pattern: "stripes", colors: ["#f2f4f7", "#ff6a00"], rarity: 4, metal: 0.7, rough: 0.3 },
  { id: "neonblood", name: "Sangue Neon", pattern: "splatter", colors: ["#0a0a12", "#ff1d58", "#f75990"], rarity: 4, metal: 0.8, rough: 0.28 },
  { id: "scarlet", name: "Chama Escarlate", pattern: "fade", colors: ["#3d0000", "#ff2a00", "#ffd000"], rarity: 5, metal: 0.9, rough: 0.2 },
  { id: "lotus", name: "Lótus Negro", pattern: "web", colors: ["#07070a", "#b13cff", "#ff4fd8"], rarity: 5, metal: 0.95, rough: 0.15 },
  { id: "ice", name: "Gelo Eterno", pattern: "web", colors: ["#d9f3ff", "#2fa4ff", "#ffffff"], rarity: 5, metal: 0.95, rough: 0.12 },
  { id: "crimson", name: "Fúria Carmesim", pattern: "slaughter", colors: ["#2a0000", "#d4141c", "#ff6b6b"], rarity: 5, metal: 0.9, rough: 0.18 },
];

export const KNIVES = [
  { id: "bayonet", name: "Baioneta" }, { id: "m9", name: "Baioneta M9" }, { id: "karambit", name: "Karambit" }, { id: "butterfly", name: "Faca Borboleta" },
  { id: "flip", name: "Faca Flip" }, { id: "gut", name: "Faca Gut" }, { id: "huntsman", name: "Faca Huntsman" }, { id: "falchion", name: "Falchion" },
  { id: "bowie", name: "Faca Bowie" }, { id: "shadow", name: "Adagas Sombrias" },
];
export const KNIFE_FINISHES: Theme[] = [
  { id: "vanilla", name: "", pattern: "steel", colors: ["#c9ced4", "#8b9199"], rarity: 6, metal: 1, rough: 0.22 },
  { id: "fade", name: "Fade", pattern: "fade", colors: ["#ffb300", "#ff2d6f", "#7b2dff"], rarity: 6, metal: 1, rough: 0.2 },
  { id: "slaughter", name: "Slaughter", pattern: "slaughter", colors: ["#6a1b1b", "#d9a066", "#ff7b5a"], rarity: 6, metal: 1, rough: 0.2 },
  { id: "case", name: "Case Hardened", pattern: "case", colors: ["#2b5ec8", "#e8b84a", "#3a2a1a"], rarity: 6, metal: 1, rough: 0.25 },
  { id: "crimsonweb", name: "Crimson Web", pattern: "web", colors: ["#7a0f0f", "#2a2a2a", "#c92a2a"], rarity: 6, metal: 1, rough: 0.28 },
  { id: "tiger", name: "Tiger Tooth", pattern: "tiger", colors: ["#f2c230", "#e8731a", "#c94c14"], rarity: 6, metal: 1, rough: 0.22 },
  { id: "blued", name: "Blue Steel", pattern: "solid", colors: ["#2a4a78", "#1b3358"], rarity: 6, metal: 1, rough: 0.3 },
  { id: "night", name: "Night", pattern: "solid", colors: ["#1a1b1e", "#0c0c0e"], rarity: 6, metal: 1, rough: 0.3 },
];
export const GLOVE_TYPES = [{ id: "sport", name: "Luvas Esportivas" }, { id: "driver", name: "Luvas de Piloto" }, { id: "wraps", name: "Faixas de Mão" }, { id: "moto", name: "Luvas de Moto" }, { id: "specialist", name: "Luvas de Especialista" }];
export const GLOVE_FINISHES: Theme[] = [
  { id: "arid", name: "Árido", pattern: "camo", colors: ["#a58c63", "#7a6745", "#4a3f29"], rarity: 5, metal: 0.1, rough: 0.9 },
  { id: "crimson", name: "Carmesim", pattern: "stripes", colors: ["#2a0e0e", "#c8202a"], rarity: 5, metal: 0.1, rough: 0.8 },
  { id: "arctic", name: "Ártico", pattern: "waves", colors: ["#e8eef4", "#7fa3c2"], rarity: 6, metal: 0.1, rough: 0.8 },
  { id: "emerald", name: "Esmeralda", pattern: "hex", colors: ["#0c2a1c", "#2ee68a"], rarity: 6, metal: 0.1, rough: 0.7 },
];

export interface SkinDef { id: string; kind: "skin" | "knife" | "glove"; base: string; theme: Theme; name: string; rarity: number }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const SKINS: Record<string, SkinDef> = {};
export const WEAPON_SKINS: Record<string, string[]> = {};

(function build() {
  const byR: Theme[][] = [[], [], [], [], [], []];
  THEMES.forEach((t) => byR[t.rarity].push(t));
  for (const w of Object.values(WEAPONS)) {
    if (w.slot > 1 || w.type === "knife") continue;
    const list: string[] = [];
    const pick = [0, 1, 2, 2, 3, 3, 4, 5];
    const used = new Set<string>();
    pick.forEach((r, i) => {
      const pool = byR[r];
      let k = (hash(w.id + i) % pool.length);
      for (let j = 0; j < pool.length && used.has(pool[k].id); j++) k = (k + 1) % pool.length;
      const th = pool[k];
      if (used.has(th.id)) return;
      used.add(th.id);
      const id = `${w.id}:${th.id}`;
      SKINS[id] = { id, kind: "skin", base: w.id, theme: th, name: `${w.name} | ${th.name}`, rarity: th.rarity };
      list.push(id);
    });
    WEAPON_SKINS[w.id] = list;
  }
  for (const k of KNIVES) {
    WEAPON_SKINS["knife_" + k.id] = [];
    for (const f of KNIFE_FINISHES) {
      const id = `knife_${k.id}:${f.id}`;
      SKINS[id] = { id, kind: "knife", base: k.id, theme: f, name: `★ ${k.name}${f.name ? " | " + f.name : ""}`, rarity: 6 };
      WEAPON_SKINS["knife_" + k.id].push(id);
    }
  }
  for (const g of GLOVE_TYPES) for (const f of GLOVE_FINISHES) {
    const id = `glove_${g.id}:${f.id}`;
    SKINS[id] = { id, kind: "glove", base: g.id, theme: f, name: `★ ${g.name} | ${f.name}`, rarity: f.rarity };
  }
})();

export interface CaseDef { id: string; name: string; price: number; color: string; pool: Record<number, string[]> }
export const ODDS = [{ r: 2, p: 79.92 }, { r: 3, p: 15.98 }, { r: 4, p: 3.2 }, { r: 5, p: 0.64 }, { r: 6, p: 0.26 }];

function mkCase(id: string, name: string, color: string, price: number, weapons: string[], knives: string[], gloves: string[]): CaseDef {
  const pool: Record<number, string[]> = { 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const w of weapons) for (const s of WEAPON_SKINS[w] ?? []) { const r = SKINS[s].rarity; if (r >= 2 && r <= 5) pool[r].push(s); }
  for (const k of knives) for (const s of WEAPON_SKINS["knife_" + k] ?? []) pool[6].push(s);
  for (const g of gloves) for (const f of GLOVE_FINISHES) pool[6].push(`glove_${g}:${f.id}`);
  return { id, name, price, color, pool };
}
export const CASES: CaseDef[] = [
  mkCase("oasis", "Caixa Oásis", "#d9a441", 250, ["ak47", "m4a4", "awp", "deagle", "p250", "mp9", "famas", "ump45", "nova", "tec9", "ssg08"], ["karambit", "bayonet", "gut", "falchion"], ["sport", "driver"]),
  mkCase("fenix", "Caixa Fênix", "#ff5a2a", 250, ["ak47", "m4a1s", "awp", "glock", "usp", "mac10", "galil", "p90", "xm1014", "mag7", "scar20", "g3sg1"], ["butterfly", "m9", "flip", "huntsman"], ["moto", "wraps"]),
  mkCase("umbra", "Caixa Umbra", "#8847ff", 300, ["m4a4", "aug", "sg553", "awp", "fiveseven", "cz75", "mp7", "bizon", "sawedoff", "negev", "m249", "dualies"], ["shadow", "bowie", "karambit", "butterfly"], ["specialist", "sport"]),
];

export const ACHIEVEMENTS = [
  { id: "first", name: "Primeiro Sangue", desc: "Elimine 1 inimigo", stat: "kills", goal: 1 },
  { id: "k100", name: "Soldado", desc: "Elimine 100 inimigos", stat: "kills", goal: 100 },
  { id: "hs50", name: "Caçador de Cabeças", desc: "50 headshots", stat: "headshots", goal: 50 },
  { id: "m10", name: "Veterano", desc: "Jogue 10 partidas", stat: "matches", goal: 10 },
  { id: "w5", name: "Vencedor", desc: "Vença 5 partidas", stat: "wins", goal: 5 },
  { id: "wb", name: "Atravessa Tudo", desc: "10 eliminações com penetração (wallbang/corpos)", stat: "wallbangs", goal: 10 },
  { id: "def", name: "Desarmador", desc: "Desarme 5 bombas", stat: "defuses", goal: 5 },
  { id: "plant", name: "Demolidor", desc: "Plante 5 bombas", stat: "plants", goal: 5 },
  { id: "knife", name: "Corte Silencioso", desc: "Elimine 3 inimigos com a faca", stat: "knifeKills", goal: 3 },
  { id: "ace", name: "Ace!", desc: "Elimine 5 inimigos em uma rodada", stat: "aces", goal: 1 },
  { id: "cases", name: "Colecionador", desc: "Abra 5 caixas", stat: "casesOpened", goal: 5 },
  { id: "awp", name: "Um Tiro, Uma Morte", desc: "25 eliminações com AWP", stat: "awpKills", goal: 25 },
];

export interface Settings {
  sens: number; fov: number; vmFov: number; invert: boolean; zoomSens: number; rawInput: boolean; autoReload: boolean; bobbing: number; vmX: number; vmY: number; vmZ: number; leftHand: boolean;
  keys: Record<string, string>;
  cross: { style: number; size: number; thick: number; gap: number; dot: boolean; outline: boolean; color: string; alpha: number; dynamic: boolean };
  video: { quality: "low" | "medium" | "high" | "ultra"; scale: number; shadows: number; particles: number; msaa: boolean; fpsCap: number; fpsCounter: boolean; ragdolls: number; decals: number };
  audio: { master: number; weapons: number; steps: number; ui: number; music: number; voices: number };
  hud: { scale: number; radar: number; rotate: boolean; killfeed: boolean; showTimer: boolean; damageDir: boolean };
  access: { colorblind: boolean; reduceFlash: boolean; reduceShake: boolean; bigText: boolean; hitSound: boolean };
  net: { interp: number; showPing: boolean; lagComp: boolean };
}
export const DEFAULT_KEYS: Record<string, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", walk: "ShiftLeft", crouch: "ControlLeft", jump: "Space", use: "KeyE", reload: "KeyR", inspect: "KeyF", buy: "KeyB",
  slot1: "Digit1", slot2: "Digit2", slot3: "Digit3", slot4: "Digit4", slot5: "Digit5", last: "KeyQ", score: "Tab", scope: "Mouse2", fire: "Mouse0", drop: "KeyG", map: "KeyM",
};
export const KEY_LABELS: Record<string, string> = { forward: "Andar para frente", back: "Andar para trás", left: "Esquerda", right: "Direita", walk: "Caminhar (segurar)", crouch: "Agachar", jump: "Pular", use: "Usar / Plantar / Desarmar", reload: "Recarregar", inspect: "Inspecionar", buy: "Menu de compra", slot1: "Arma primária", slot2: "Pistola", slot3: "Faca", slot4: "Granadas", slot5: "Bomba C4", last: "Última arma", score: "Placar", drop: "Soltar (reservado)", map: "Mapa (reservado)" };

export const defaultSettings = (): Settings => ({
  sens: 1.6, fov: 90, vmFov: 68, invert: false, zoomSens: 1, rawInput: true, autoReload: true, bobbing: 1, vmX: 0, vmY: 0, vmZ: 0, leftHand: false,
  keys: { ...DEFAULT_KEYS },
  cross: { style: 4, size: 6, thick: 1.5, gap: 3, dot: false, outline: true, color: "#39ff6a", alpha: 1, dynamic: true },
  video: { quality: "high", scale: 1, shadows: 2, particles: 1, msaa: true, fpsCap: 0, fpsCounter: false, ragdolls: 12, decals: 400 },
  audio: { master: 0.7, weapons: 0.9, steps: 0.7, ui: 0.6, music: 0.4, voices: 0.8 },
  hud: { scale: 1, radar: 1, rotate: true, killfeed: true, showTimer: true, damageDir: true },
  access: { colorblind: false, reduceFlash: false, reduceShake: false, bigText: false, hitSound: true },
  net: { interp: 100, showPing: true, lagComp: true },
});

export interface InvItem { uid: string; k: "skin" | "knife" | "glove" | "case"; ref: string; wear: number; st: boolean; at: number }
export interface TeamLoadout { pistol: string; smg: string; rifle: string; knife: string; gloves: string }
export interface Profile {
  id: string; name: string; code: string; xp: number; credits: number;
  inventory: InvItem[]; equip: Record<string, string>; loadout: { CT: TeamLoadout; T: TeamLoadout };
  settings: Settings; stats: Record<string, number>; achievements: Record<string, boolean>;
  history: { at: number; mapId: string; mode: string; result: string; scoreCt: number; scoreT: number; kills: number; deaths: number; assists: number; hs: number }[];
  team: "CT" | "T";
}
export const defaultProfile = (id: string): Profile => ({
  id, name: "Jogador" + id.slice(0, 3).toUpperCase(), code: "", xp: 0, credits: 3000,
  inventory: [
    { uid: "s1", k: "case", ref: "oasis", wear: 0, st: false, at: 0 }, { uid: "s2", k: "case", ref: "fenix", wear: 0, st: false, at: 0 },
    { uid: "s3", k: "knife", ref: "knife_karambit:fade", wear: 0.02, st: false, at: 0 },
    { uid: "s4", k: "skin", ref: "ak47:neonwave", wear: 0.1, st: false, at: 0 }, { uid: "s5", k: "skin", ref: "awp:prism", wear: 0.05, st: false, at: 0 },
    { uid: "s6", k: "skin", ref: "m4a1s:hive", wear: 0.2, st: false, at: 0 },
  ],
  equip: { ak47: "s4", awp: "s5", m4a1s: "s6", "knife:CT": "s3", "knife:T": "s3" },
  loadout: { CT: { pistol: "usp", smg: "mp9", rifle: "m4a1s", knife: "knife", gloves: "" }, T: { pistol: "glock", smg: "mac10", rifle: "ak47", knife: "knife", gloves: "" } },
  settings: defaultSettings(), stats: {}, achievements: {}, history: [], team: "CT",
});
