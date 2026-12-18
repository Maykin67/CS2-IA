// Definições de armas, itens e spray patterns — compartilhado entre cliente e servidor (sem dependências de DOM/Three).

export type WType = "rifle" | "sniper" | "smg" | "pistol" | "shotgun" | "lmg" | "knife" | "grenade" | "equip";
export type Team = "CT" | "T";

export interface WDef {
  id: string; name: string; type: WType;
  slot: 0 | 1 | 2 | 3 | 4; // 0 primária, 1 secundária, 2 faca, 3 granada, 4 C4
  team: Team | "both"; price: number; reward: number;
  dmg: number; armor: number; range: number; // armor = ratio de penetração de colete (0..1); range = modificador por 12.7m
  rpm: number; mag: number; reserve: number; reload: number; draw: number;
  speed: number; // m/s com a arma sacada
  pen: number; // poder de penetração (corpos/paredes)
  spread: number; move: number; air: number; crouch: number; // graus
  pellets: number; auto: boolean; zoom: number[]; rs: number; force: number;
  pat: string; sil?: boolean; desc: string; cat: string;
}

const base: Omit<WDef, "id" | "name" | "type" | "slot" | "team" | "price" | "desc" | "cat"> = {
  reward: 300, dmg: 30, armor: 0.7, range: 0.97, rpm: 600, mag: 30, reserve: 90, reload: 2.4, draw: 0.9, speed: 5.5, pen: 1,
  spread: 0.2, move: 3, air: 5, crouch: 0.75, pellets: 1, auto: true, zoom: [], rs: 1, force: 5, pat: "gen",
};

function W(o: Partial<WDef> & Pick<WDef, "id" | "name" | "type" | "slot" | "team" | "price" | "desc" | "cat">): WDef {
  return { ...base, ...o } as WDef;
}

export const WEAPONS: Record<string, WDef> = {};
const add = (...l: WDef[]) => l.forEach((w) => (WEAPONS[w.id] = w));

add(
  // ---------- Rifles ----------
  W({ id: "ak47", name: "AK-47", type: "rifle", slot: 0, team: "T", price: 2700, dmg: 36, armor: 0.775, range: 0.98, rpm: 600, mag: 30, reserve: 90, reload: 2.4, speed: 5.46, pen: 2.0, spread: 0.12, move: 3.4, air: 5.5, pat: "ak47", force: 7.5, cat: "Rifles", desc: "Rifle de assalto potente e letal. Recuo forte, padrão característico." }),
  W({ id: "m4a4", name: "M4A4", type: "rifle", slot: 0, team: "CT", price: 3100, dmg: 33, armor: 0.7, range: 0.97, rpm: 666, mag: 30, reserve: 90, reload: 3.1, speed: 5.7, pen: 1.6, spread: 0.1, move: 3.0, air: 5, pat: "m4a4", force: 6.5, cat: "Rifles", desc: "Rifle de assalto CT com maior cadência e pente de 30 balas." }),
  W({ id: "m4a1s", name: "M4A1-S", type: "rifle", slot: 0, team: "CT", price: 2900, dmg: 33, armor: 0.7, range: 0.99, rpm: 600, mag: 25, reserve: 75, reload: 3.1, speed: 5.7, pen: 1.6, spread: 0.08, move: 2.6, air: 4.5, pat: "m4a1s", sil: true, force: 6, cat: "Rifles", desc: "Versão silenciada: recuo suave, som abafado, pente de 25." }),
  W({ id: "galil", name: "Galil AR", type: "rifle", slot: 0, team: "T", price: 1800, dmg: 30, armor: 0.775, range: 0.98, rpm: 666, mag: 35, reserve: 90, reload: 2.9, speed: 5.4, pen: 1.5, spread: 0.16, move: 3.4, air: 5, pat: "galil", force: 6, cat: "Rifles", desc: "Rifle econômico dos terroristas, 35 balas e boa cadência." }),
  W({ id: "famas", name: "FAMAS", type: "rifle", slot: 0, team: "CT", price: 2050, dmg: 30, armor: 0.7, range: 0.96, rpm: 666, mag: 25, reserve: 90, reload: 3.3, speed: 5.55, pen: 1.4, spread: 0.12, move: 3.0, air: 5, pat: "famas", force: 6, cat: "Rifles", desc: "Bullpup econômico dos CTs com spray estável." }),
  W({ id: "sg553", name: "SG 553", type: "rifle", slot: 0, team: "T", price: 2750, dmg: 30, armor: 1.0, range: 0.98, rpm: 545, mag: 30, reserve: 90, reload: 2.8, speed: 5.3, pen: 2.0, spread: 0.1, move: 3.2, air: 5, zoom: [2.2], pat: "sg553", force: 6.5, cat: "Rifles", desc: "Rifle com mira telescópica (botão direito)." }),
  W({ id: "aug", name: "AUG", type: "rifle", slot: 0, team: "CT", price: 3300, dmg: 28, armor: 0.9, range: 0.99, rpm: 600, mag: 30, reserve: 90, reload: 3.8, speed: 5.4, pen: 1.7, spread: 0.1, move: 3.0, air: 5, zoom: [2.2], pat: "aug", force: 6, cat: "Rifles", desc: "Bullpup com mira telescópica (botão direito)." }),
  W({ id: "awp", name: "AWP", type: "sniper", slot: 0, team: "both", price: 4750, reward: 100, dmg: 115, armor: 0.95, range: 0.99, rpm: 41, mag: 5, reserve: 30, reload: 3.7, draw: 1.45, speed: 5.1, pen: 2.5, spread: 0.02, move: 12, air: 14, crouch: 0.9, zoom: [4, 10], auto: false, rs: 1, pat: "awp", force: 16, cat: "Rifles", desc: "Sniper de precisão: um tiro mata no peito. Muito impreciso sem mira." }),
  W({ id: "ssg08", name: "SSG 08", type: "sniper", slot: 0, team: "both", price: 1700, reward: 300, dmg: 88, armor: 0.85, range: 0.99, rpm: 48, mag: 10, reserve: 90, reload: 3.7, speed: 5.9, pen: 1.8, spread: 0.02, move: 7, air: 8, zoom: [4], auto: false, pat: "awp", force: 12, cat: "Rifles", desc: "Sniper leve e barata, ótima mobilidade." }),
  W({ id: "scar20", name: "SCAR-20", type: "sniper", slot: 0, team: "CT", price: 5000, reward: 300, dmg: 80, armor: 0.825, range: 0.99, rpm: 240, mag: 20, reserve: 90, reload: 3.1, speed: 4.6, pen: 2.0, spread: 0.04, move: 9, air: 10, zoom: [4, 10], auto: false, pat: "scar", force: 11, cat: "Rifles", desc: "Sniper automática semiautomática dos CTs." }),
  W({ id: "g3sg1", name: "G3SG1", type: "sniper", slot: 0, team: "T", price: 5000, reward: 300, dmg: 80, armor: 0.825, range: 0.99, rpm: 240, mag: 20, reserve: 90, reload: 4.7, speed: 4.6, pen: 2.0, spread: 0.04, move: 9, air: 10, zoom: [4, 10], auto: false, pat: "scar", force: 11, cat: "Rifles", desc: "Sniper semiautomática dos terroristas." }),
  // ---------- SMGs ----------
  W({ id: "mp9", name: "MP9", type: "smg", slot: 0, team: "CT", price: 1250, reward: 600, dmg: 26, armor: 0.6, range: 0.87, rpm: 857, mag: 30, reserve: 120, reload: 2.1, speed: 6.1, pen: 0.8, spread: 0.2, move: 1.6, air: 3.5, pat: "mp9", force: 3.5, cat: "SMGs", desc: "SMG rápida e precisa em movimento." }),
  W({ id: "mac10", name: "MAC-10", type: "smg", slot: 0, team: "T", price: 1050, reward: 600, dmg: 29, armor: 0.575, range: 0.82, rpm: 800, mag: 30, reserve: 100, reload: 2.6, speed: 6.1, pen: 0.8, spread: 0.24, move: 1.8, air: 3.8, pat: "mac10", force: 3.5, cat: "SMGs", desc: "SMG agressiva, barata e muito rápida." }),
  W({ id: "ump45", name: "UMP-45", type: "smg", slot: 0, team: "both", price: 1200, reward: 600, dmg: 35, armor: 0.65, range: 0.86, rpm: 666, mag: 25, reserve: 100, reload: 3.5, speed: 5.9, pen: 1.0, spread: 0.2, move: 2, air: 4, pat: "ump", force: 4.5, cat: "SMGs", desc: "SMG calibre .45 com bom dano." }),
  W({ id: "p90", name: "P90", type: "smg", slot: 0, team: "both", price: 2350, reward: 300, dmg: 26, armor: 0.69, range: 0.86, rpm: 857, mag: 50, reserve: 100, reload: 3.3, speed: 5.8, pen: 1.3, spread: 0.22, move: 1.5, air: 3.5, pat: "p90", force: 3.5, cat: "SMGs", desc: "Pente de 50 balas, excelente em movimento." }),
  W({ id: "mp7", name: "MP7", type: "smg", slot: 0, team: "both", price: 1500, reward: 600, dmg: 29, armor: 0.625, range: 0.86, rpm: 750, mag: 30, reserve: 120, reload: 3.1, speed: 5.9, pen: 1.0, spread: 0.2, move: 1.8, air: 4, pat: "mp7", force: 3.8, cat: "SMGs", desc: "SMG versátil." }),
  W({ id: "bizon", name: "PP-Bizon", type: "smg", slot: 0, team: "both", price: 1400, reward: 600, dmg: 27, armor: 0.575, range: 0.85, rpm: 750, mag: 64, reserve: 120, reload: 2.4, speed: 5.9, pen: 0.8, spread: 0.24, move: 1.8, air: 4, pat: "bizon", force: 3.3, cat: "SMGs", desc: "Pente helicoidal de 64 balas." }),
  W({ id: "mp5", name: "MP5-SD", type: "smg", slot: 0, team: "both", price: 1500, reward: 600, dmg: 27, armor: 0.625, range: 0.86, rpm: 750, mag: 30, reserve: 120, reload: 2.9, speed: 5.9, pen: 0.9, spread: 0.18, move: 1.7, air: 4, pat: "mp5", sil: true, force: 3.6, cat: "SMGs", desc: "SMG silenciada." }),
  // ---------- Shotguns ----------
  W({ id: "nova", name: "Nova", type: "shotgun", slot: 0, team: "both", price: 1050, reward: 900, dmg: 26, armor: 0.5, range: 0.7, rpm: 68, mag: 8, reserve: 32, reload: 0.55, speed: 5.9, pen: 0.5, spread: 1.7, move: 1.5, air: 2.5, pellets: 9, auto: false, pat: "shotgun", force: 3.2, cat: "Shotguns", desc: "Escopeta de ferrolho, recarga cartucho a cartucho." }),
  W({ id: "xm1014", name: "XM1014", type: "shotgun", slot: 0, team: "both", price: 2000, reward: 900, dmg: 20, armor: 0.8, range: 0.7, rpm: 171, mag: 7, reserve: 32, reload: 0.5, speed: 5.5, pen: 0.5, spread: 1.7, move: 1.5, air: 2.5, pellets: 6, auto: true, pat: "shotgun", force: 3.2, cat: "Shotguns", desc: "Escopeta automática." }),
  W({ id: "sawedoff", name: "Sawed-Off", type: "shotgun", slot: 0, team: "T", price: 1100, reward: 900, dmg: 32, armor: 0.75, range: 0.45, rpm: 71, mag: 7, reserve: 32, reload: 0.6, speed: 5.9, pen: 0.4, spread: 2.6, move: 1.5, air: 2.5, pellets: 8, auto: false, pat: "shotgun", force: 3.6, cat: "Shotguns", desc: "Cano serrado: devastadora à queima-roupa." }),
  W({ id: "mag7", name: "MAG-7", type: "shotgun", slot: 0, team: "CT", price: 1300, reward: 900, dmg: 30, armor: 0.75, range: 0.45, rpm: 71, mag: 5, reserve: 32, reload: 2.4, speed: 5.5, pen: 0.4, spread: 1.9, move: 1.5, air: 2.5, pellets: 4, auto: false, pat: "shotgun", force: 3.6, cat: "Shotguns", desc: "Escopeta de pente dos CTs." }),
  // ---------- LMGs ----------
  W({ id: "m249", name: "M249", type: "lmg", slot: 0, team: "both", price: 5200, reward: 300, dmg: 32, armor: 0.8, range: 0.97, rpm: 750, mag: 100, reserve: 200, reload: 5.7, speed: 4.9, pen: 1.6, spread: 0.18, move: 4, air: 6, pat: "m249", force: 6, cat: "Pesadas", desc: "Metralhadora com 100 balas." }),
  W({ id: "negev", name: "Negev", type: "lmg", slot: 0, team: "both", price: 1700, reward: 300, dmg: 35, armor: 0.75, range: 0.97, rpm: 800, mag: 150, reserve: 200, reload: 5.7, speed: 4.8, pen: 1.4, spread: 0.2, move: 4, air: 6, pat: "negev", force: 6, cat: "Pesadas", desc: "Metralhadora de 150 balas, extremamente imprecisa no início." }),
  // ---------- Pistols ----------
  W({ id: "glock", name: "Glock-18", type: "pistol", slot: 1, team: "T", price: 200, dmg: 30, armor: 0.47, range: 0.85, rpm: 400, mag: 20, reserve: 120, reload: 2.3, draw: 0.7, speed: 6.2, pen: 0.5, spread: 0.3, move: 2.2, air: 3.5, crouch: 0.72, auto: false, pat: "glock", force: 3.5, cat: "Pistolas", desc: "Pistola inicial dos terroristas, 20 balas." }),
  W({ id: "usp", name: "USP-S", type: "pistol", slot: 1, team: "CT", price: 200, dmg: 35, armor: 0.5, range: 0.91, rpm: 352, mag: 12, reserve: 24, reload: 2.2, draw: 0.7, speed: 6.2, pen: 0.6, spread: 0.22, move: 2.2, air: 3.5, crouch: 0.7, auto: false, pat: "usp", sil: true, force: 3.8, cat: "Pistolas", desc: "Pistola silenciada inicial dos CTs, precisa." }),
  W({ id: "p250", name: "P250", type: "pistol", slot: 1, team: "both", price: 300, dmg: 38, armor: 0.64, range: 0.9, rpm: 400, mag: 13, reserve: 26, reload: 2.2, draw: 0.7, speed: 6.2, pen: 0.8, spread: 0.26, move: 2.2, air: 3.5, auto: false, pat: "p250", force: 4, cat: "Pistolas", desc: "Pistola potente e barata." }),
  W({ id: "fiveseven", name: "Five-SeveN", type: "pistol", slot: 1, team: "CT", price: 500, dmg: 32, armor: 0.91, range: 0.81, rpm: 400, mag: 20, reserve: 100, reload: 2.2, draw: 0.7, speed: 6.2, pen: 1.0, spread: 0.26, move: 2.2, air: 3.5, auto: false, pat: "five", force: 3.8, cat: "Pistolas", desc: "Alta penetração de colete." }),
  W({ id: "tec9", name: "Tec-9", type: "pistol", slot: 1, team: "T", price: 500, dmg: 33, armor: 0.9, range: 0.79, rpm: 500, mag: 24, reserve: 120, reload: 2.4, draw: 0.7, speed: 6.1, pen: 1.0, spread: 0.3, move: 2.2, air: 3.5, auto: false, pat: "tec9", force: 3.8, cat: "Pistolas", desc: "Pistola de rápida cadência dos TRs." }),
  W({ id: "cz75", name: "CZ75-Auto", type: "pistol", slot: 1, team: "both", price: 500, dmg: 31, armor: 0.78, range: 0.85, rpm: 600, mag: 12, reserve: 12, reload: 2.9, draw: 0.7, speed: 6.1, pen: 0.8, spread: 0.3, move: 2.4, air: 3.8, auto: true, pat: "cz", force: 3.6, cat: "Pistolas", desc: "Pistola totalmente automática." }),
  W({ id: "deagle", name: "Desert Eagle", type: "pistol", slot: 1, team: "both", price: 700, dmg: 63, armor: 0.93, range: 0.95, rpm: 267, mag: 7, reserve: 35, reload: 2.2, draw: 0.8, speed: 5.9, pen: 1.5, spread: 0.1, move: 6, air: 8, crouch: 0.65, auto: false, rs: 1, pat: "deagle", force: 9, cat: "Pistolas", desc: "Recuo forte: espere recuperar a mira entre os tiros. Um tiro na cabeça mata." }),
  W({ id: "dualies", name: "Dual Berettas", type: "pistol", slot: 1, team: "both", price: 300, dmg: 38, armor: 0.575, range: 0.85, rpm: 500, mag: 30, reserve: 120, reload: 3.8, draw: 0.8, speed: 6.1, pen: 0.7, spread: 0.3, move: 2.4, air: 3.8, auto: false, pat: "dual", force: 3.8, cat: "Pistolas", desc: "Duas pistolas, 30 balas." }),
  // ---------- Facas / equipamentos ----------
  W({ id: "knife", name: "Faca", type: "knife", slot: 2, team: "both", price: 0, reward: 1500, dmg: 40, armor: 0.85, rpm: 100, mag: 0, reserve: 0, reload: 0, draw: 0.9, speed: 6.35, pen: 0, spread: 0, move: 0, air: 0, auto: false, pat: "none", force: 5, cat: "Facas", desc: "Ataque primário: golpe rápido. Secundário: golpe pesado (65 dmg, 100 pelas costas)." }),
  W({ id: "c4", name: "C4", type: "equip", slot: 4, team: "T", price: 0, dmg: 0, mag: 0, reserve: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Equip", desc: "Plante em um bombsite (segure E)." }),
  W({ id: "he", name: "Granada HE", type: "grenade", slot: 3, team: "both", price: 300, dmg: 98, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Explosão de fragmentação, até 98 de dano." }),
  W({ id: "flash", name: "Flashbang", type: "grenade", slot: 3, team: "both", price: 200, dmg: 0, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Cega inimigos que olham para a explosão." }),
  W({ id: "smoke", name: "Granada de Fumaça", type: "grenade", slot: 3, team: "both", price: 300, dmg: 0, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Bloqueia a visão por ~18s." }),
  W({ id: "molotov", name: "Molotov", type: "grenade", slot: 3, team: "T", price: 400, dmg: 40, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Cria uma área em chamas." }),
  W({ id: "incendiary", name: "Incendiária", type: "grenade", slot: 3, team: "CT", price: 500, dmg: 40, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Cria uma área em chamas." }),
  W({ id: "decoy", name: "Decoy", type: "grenade", slot: 3, team: "both", price: 50, dmg: 0, mag: 1, reserve: 0, reload: 0, speed: 6.1, draw: 0.9, pat: "none", cat: "Granadas", desc: "Emite sons falsos de tiros." }),
);

export interface ItemDef { id: string; name: string; price: number; team: Team | "both"; desc: string; cat: string }
export const GEAR: ItemDef[] = [
  { id: "kevlar", name: "Colete Kevlar", price: 650, team: "both", desc: "Reduz o dano ao corpo.", cat: "Equipamento" },
  { id: "kevlar_helmet", name: "Kevlar + Capacete", price: 1000, team: "both", desc: "Protege também a cabeça.", cat: "Equipamento" },
  { id: "defuse", name: "Kit de Desarme", price: 400, team: "CT", desc: "Desarma a bomba em 5s.", cat: "Equipamento" },
];

export const BUY_CATS = ["Pistolas", "SMGs", "Rifles", "Shotguns", "Pesadas", "Granadas", "Equipamento"] as const;

export const cycle = (w: WDef) => 60 / w.rpm;
export const isGun = (w: WDef) => w.slot <= 1 && w.type !== "knife";

// ---------------- Spray patterns ----------------
// Deslocamento ACUMULADO da bala i (graus): x positivo = direita, y positivo = cima.
type KF = [number, number][];
const kf = (pts: KF): KF => [[0, 0], ...pts];

const PAT: Record<string, KF> = {
  ak47: kf([[0, .3], [.02, 1.1], [.05, 2.3], [0, 3.9], [-.1, 5.6], [-.2, 7.3], [-.2, 8.9], [.1, 10.2], [.4, 11.2], [.4, 11.9], [.2, 12.5], [-.4, 13], [-1.3, 13.3], [-2.2, 13.4], [-2.9, 13.6], [-3.3, 13.8], [-2.8, 14], [-1.6, 14.1], [-.2, 14.3], [1.3, 14.4], [2.8, 14.6], [3.4, 14.7], [2.4, 14.8], [1.5, 14.9], [.6, 15], [-1.2, 15], [-3.3, 15.1], [-4.2, 15.2], [-3.5, 15.3]]),
  m4a4: kf([[0, .25], [0, .8], [.05, 1.6], [.1, 2.6], [.1, 3.7], [0, 4.7], [-.2, 5.6], [-.5, 6.3], [-.8, 6.9], [-1, 7.3], [-.8, 7.7], [-.3, 8], [.4, 8.2], [1.1, 8.4], [1.5, 8.6], [1.4, 8.8], [.8, 9], [0, 9.1], [-.9, 9.2], [-1.6, 9.3], [-1.9, 9.4], [-1.4, 9.5], [-.5, 9.55], [.6, 9.6], [1.4, 9.65], [1.8, 9.7], [1.5, 9.75], [.8, 9.8], [-.1, 9.85]]),
  m4a1s: kf([[0, .2], [0, .7], [.1, 1.4], [.15, 2.2], [.1, 3.1], [0, 3.9], [-.2, 4.6], [-.5, 5.2], [-.7, 5.7], [-.7, 6.1], [-.4, 6.4], [0, 6.65], [.5, 6.85], [.9, 7], [1, 7.15], [.8, 7.3], [.4, 7.4], [-.1, 7.5], [-.6, 7.6], [-.9, 7.7], [-.9, 7.8], [-.6, 7.85], [-.2, 7.9]]),
  galil: kf([[0, .3], [.1, 1], [.2, 2], [.1, 3.2], [-.1, 4.5], [-.4, 5.6], [-.9, 6.5], [-1.5, 7.2], [-1.9, 7.8], [-1.7, 8.3], [-1.0, 8.7], [-.1, 9], [.9, 9.2], [1.9, 9.4], [2.5, 9.6], [2.4, 9.8], [1.6, 10], [.6, 10.1], [-.5, 10.2], [-1.5, 10.3], [-2.2, 10.4], [-2.3, 10.5], [-1.6, 10.6], [-.6, 10.7], [.5, 10.8], [1.5, 10.9], [2, 11], [1.8, 11.1], [1, 11.15], [0, 11.2], [-1, 11.25], [-1.6, 11.3], [-1.5, 11.35]]),
  famas: kf([[0, .25], [0, .9], [.1, 1.8], [.2, 2.8], [.2, 3.8], [.1, 4.7], [-.1, 5.4], [-.4, 6], [-.6, 6.4], [-.6, 6.8], [-.3, 7.1], [.2, 7.3], [.7, 7.5], [1, 7.65], [.9, 7.8], [.4, 7.9], [-.2, 8], [-.8, 8.1], [-1.1, 8.2], [-1, 8.25], [-.5, 8.3], [.1, 8.35], [.6, 8.4], [.8, 8.45]]),
  deagle: kf([[.05, 4.6], [-.1, 5.4], [.05, 6.2], [-.05, 7], [.05, 7.8], [0, 8.4], [0, 9]]),
  awp: kf([[0, 5], [0, 6]]),
  glock: kf([[0, .7], [.05, 1.5], [-.1, 2.4], [.05, 3.2], [-.1, 4], [.15, 4.6], [-.1, 5.2], [.1, 5.7], [-.1, 6.1], [.1, 6.4], [-.1, 6.7], [.1, 6.9], [0, 7.1], [-.1, 7.3], [.1, 7.4], [0, 7.5], [0, 7.6], [0, 7.7], [0, 7.8], [0, 7.8]]),
  usp: kf([[0, 1.5], [.1, 3.1], [-.1, 4.6], [.1, 5.8], [-.1, 6.8], [.1, 7.6], [0, 8.2], [0, 8.6], [0, 8.9], [0, 9.1], [0, 9.2], [0, 9.3]]),
};

// Gera padrão determinístico (sem aleatoriedade) para armas sem keyframes manuais.
function gen(n: number, rise: number, cap: number, sway: number, period: number, phase: number, drift: number): KF {
  const out: KF = [[0, 0]];
  for (let i = 1; i <= n; i++) {
    const y = cap * (1 - Math.exp((-i * rise) / cap));
    const env = Math.min(1, i / 7);
    const x = sway * Math.sin((2 * Math.PI * i) / period + phase) * env + drift * i * env;
    out.push([+x.toFixed(3), +y.toFixed(3)]);
  }
  return out;
}
const GEN: Record<string, KF> = {
  sg553: gen(30, .62, 10.5, 1.5, 19, .6, -.02), aug: gen(30, .55, 9, 1.1, 17, 2.2, .02), scar: gen(20, 3.2, 12, .3, 9, 1, 0),
  mp9: gen(30, .5, 6.5, 1.3, 13, 0, .03), mac10: gen(30, .58, 7.8, 1.7, 11, 1.5, -.05), ump: gen(25, .6, 8.4, 1.4, 15, 3, .03),
  p90: gen(50, .42, 7, 1.7, 21, 1, -.01), mp7: gen(30, .55, 7.2, 1.2, 14, 2, 0), bizon: gen(64, .4, 7.5, 1.5, 23, .4, .015),
  mp5: gen(30, .5, 6.8, 1.2, 14, 1, 0), shotgun: [[0, 0], [0, 6], [0, 6]], m249: gen(100, .45, 13, 2.6, 31, 0, -.02),
  negev: gen(150, .5, 14, 3.4, 27, 1, .01), p250: gen(13, 1.3, 7, .3, 5, 0, 0), five: gen(20, 1.0, 6.5, .35, 6, 1, 0),
  tec9: gen(24, 1, 7.2, .4, 7, 2, 0), cz: gen(12, 1.0, 7, .6, 6, 0, 0), dual: gen(30, 1, 7.5, .6, 8, 0, 0),
  gen: gen(30, .5, 8, 1, 15, 0, 0), none: [[0, 0]],
};

export function patternAt(w: WDef, idx: number): [number, number] {
  const p = PAT[w.pat] ?? GEN[w.pat] ?? GEN.gen;
  const n = p.length - 1;
  const i = Math.max(0, idx);
  if (i >= n) {
    // depois do fim: oscilação lateral pequena e determinística no topo do padrão
    const e = i - n;
    return [(p[n][0] + Math.sin(e * 1.7) * 0.9) * w.rs, p[n][1] * w.rs];
  }
  const a = Math.floor(i), f = i - a;
  return [(p[a][0] + (p[a + 1][0] - p[a][0]) * f) * w.rs, (p[a][1] + (p[a + 1][1] - p[a][1]) * f) * w.rs];
}
/** Pontos (acumulados) do padrão — para HUD de treino. */
export function patternPoints(w: WDef): [number, number][] {
  const p = PAT[w.pat] ?? GEN[w.pat] ?? GEN.gen;
  return p.map((q) => [q[0] * w.rs, q[1] * w.rs]);
}

export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cone de imprecisão (graus) conforme movimento, ar e agachamento. */
export function calcSpread(w: WDef, speed: number, air: boolean, crouch: boolean, scoped: boolean, sinceShot: number): number {
  const f = Math.max(0, Math.min(1, (speed / w.speed - 0.34) / 0.66));
  let s = w.spread * (crouch ? w.crouch : 1) + f * w.move;
  if (air) s += w.air;
  if (w.type === "sniper" && scoped) s = w.spread + (f > 0.05 ? w.move * 0.4 : 0) + (air ? w.air : 0);
  else if (w.type === "sniper") s += 2.5;
  // pequeno aumento ao disparar rápido (tap-firing penalizado)
  if (w.type !== "shotgun" && sinceShot < cycle(w) * 1.5 && w.type !== "knife") s += w.spread * 0.8;
  return s;
}

export function rangeDamage(w: WDef, dist: number) {
  return Math.pow(w.range, dist / 12.7);
}

export const HIT_MULT: Record<string, number> = { head: 4, chest: 1, stomach: 1.25, arm: 1, leg: 0.75 };

/** Aplica armadura (modelo do CS): retorna [danoVida, danoColete] */
export function armorDamage(dmg: number, armorPen: number, armor: number, group: string, helmet: boolean): [number, number] {
  if (armor <= 0) return [dmg, 0];
  if (group === "head" && !helmet) return [dmg, 0];
  if (group === "leg") return [dmg, 0];
  const hp = dmg * armorPen;
  let ad = (dmg - hp) * 0.5;
  let h = hp;
  if (ad > armor) { h = dmg - armor * 2; ad = armor; }
  return [h, ad];
}

/** Custos de penetração (por corpo atravessado) e redução de dano. */
export const BODY_PEN_COST = 0.8;
export const BODY_DMG_KEEP = 0.82;
export const WOOD_PEN_COST_PER_M = 0.35;
export const WOOD_DMG_KEEP = 0.8;
