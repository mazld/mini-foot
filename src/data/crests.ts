import type { Crest, Kit } from "../sim/types";

/**
 * Écussons des clubs, inspirés des vrais avec les seuls éléments du jeu (forme, symbole,
 * lauriers ou ailes, couronne ou étoiles). Ce ne sont pas les logos officiels : un animal ou
 * un personnage absent du jeu est omis, un aigle devient une paire d'ailes.
 */
export interface ClubCrest {
  crest: Crest;
  /** Couleurs de l'écusson, souvent différentes du maillot : p = haut, s = pointe, t = bordure. */
  crestKit: Kit;
}

type Extra = Partial<Omit<Crest, "shape">>;

const club = (
  shape: Crest["shape"],
  p: string,
  s: string,
  t: string,
  pattern: NonNullable<Kit["pattern"]> = "plain",
  extra: Extra = {}
): ClubCrest => ({
  crest: {
    shape,
    symbol: "none",
    side: "none",
    top: "none",
    metal: "gold",
    text: true,
    ...extra,
  },
  crestKit: { p, s, t, pattern },
});

const W = "#ffffff";
const K = "#111111";
const GOLD = "#c9a14a";
const CROWN: Extra = { top: "crown" };
const WINGS: Extra = { side: "wings" };
const LAURELS: Extra = { side: "laurels" };
const BALL: Extra = { symbol: "ball" };
const TOWER: Extra = { symbol: "tower" };
const STAR: Extra = { symbol: "star" };

export const CLUB_CRESTS: Readonly<Record<string, ClubCrest>> = {
  // ---------- Ligue 1 ----------
  psg: club("round", "#004170", "#da291c", W, "band"),
  om: club("round", W, "#2c6eb5", "#2c6eb5", "band"),
  asm: club("pointed", "#e2001a", W, GOLD, "stripes", CROWN),
  losc: club("hexagon", W, "#e01e37", "#20234f"),
  ol: club("shield", "#da1a32", "#1a2a9c", GOLD),
  rcl: club("shield", "#c8102e", "#fdd20e", K, "plain", TOWER),
  srfc: club("scallop", K, "#e13327", "#f0b323", "halves"),
  ogcn: club("shield", K, "#d71920", GOLD, "stripes", WINGS),
  rcsa: club("round", "#009fe3", W, W, "diagonal"),
  sb29: club("pointed", "#e30613", "#c00511", W),
  tfc: club("round", "#3b2a5c", "#d9333f", W, "plain", TOWER),
  pfc: club("shield", "#0b1f45", "#1d6fc4", "#5ab4e5"),
  fcl: club("pointed", K, "#f47b20", W),
  hac: club("pointed", "#0f1f3d", "#7cc0ea", "#7cc0ea", "halves"),
  aja: club("shield", W, "#1f4e9c", "#1f4e9c", "plain", STAR),
  sco: club("pointed", W, K, K, "stripes"),
  estac: club("pointed", "#0d5fb3", "#0a4a8f", "#d9b95b"),
  mfc: club("pointed", K, "#d8232a", "#f6c900"),
  // ---------- Ligue 2 ----------
  asse: club("pointed", "#2e9e5b", "#1f7a44", W, "plain", {
    top: "stars1",
    metal: "silver",
  }),
  fcn: club("shield", "#fcd405", "#2e9e4f", "#2e9e4f", "stripes"),
  fcm: club("shield", W, "#7a1f2b", "#7a1f2b", "band"),
  sdr: club("shield", W, "#e2001a", "#e2001a", "band", CROWN),
  mhsc: club("round", W, "#1d3f8f", "#f58220", "diagonal"),
  cf63: club("pointed", "#1b2a5c", "#b5173a", W),
  eag: club("shield", "#e30613", K, W),
  pau: club("round", "#14204a", W, "#f6c400"),
  fca74: club("hexagon", "#e30613", "#c00511", W),
  gf38: club("pointed", "#1c62b5", W, W, "halves"),
  rsfc: club("round", W, "#b3262e", "#1b4a30", "plain", {
    ...STAR,
    text: false,
  }),
  usld: club("shield", "#1b2a3f", "#c9a06a", "#c9a06a", "hoops"),
  sl53: club("shield", "#f07d26", K, K),
  raf: club("pointed", "#b01c26", "#e0a526", "#e0a526", "plain", TOWER),
  asnl: club("scallop", W, "#e2231a", "#e2231a"),
  usbco: club("pointed", K, "#d71920", W, "halves"),
  dfco: club("pointed", "#c8202a", "#a51720", W),
  fcsm: club("pointed", "#1d3f8f", "#ffd200", "#ffd200"),
  // ---------- Premier League ----------
  ars: club("pointed", "#db0007", "#b80006", "#1d2f5f"),
  avl: club("shield", "#95bfe5", "#670e36", "#670e36", "plain", STAR),
  bou: club("pointed", "#da291c", K, K, "plain", BALL),
  bre: club("round", "#e30613", W, K),
  bha: club("round", "#0057b8", W, W),
  che: club("round", "#034694", W, "#d4a437"),
  cov: club("shield", "#59b4e8", W, K, "plain", {
    ...BALL,
    ...WINGS,
    metal: "silver",
  }),
  cry: club("shield", "#1b458f", "#c4122e", W, "plain", {
    ...BALL,
    ...WINGS,
    metal: "silver",
  }),
  eve: club("scallop", "#003399", "#002a80", W, "plain", TOWER),
  ful: club("shield", W, K, K, "stripes"),
  hul: club("pointed", K, "#f5a12d", "#f5a12d"),
  ips: club("shield", "#0044a9", W, "#e2231a", "hoops"),
  lee: club("pointed", "#ffcd00", "#1d428a", "#1d428a", "stripes"),
  liv: club("shield", "#c8102e", W, W, "plain", { symbol: "flame" }),
  mci: club("round", "#6cabdd", W, "#1c2c5b"),
  mun: club("shield", "#da291c", "#fbe122", "#fbe122", "plain", BALL),
  new: club("shield", K, W, "#41b6e6", "stripes", {
    ...WINGS,
    metal: "silver",
  }),
  nfo: club("shield", "#dd0000", W, W, "hoops", { top: "stars2" }),
  sun: club("shield", "#eb172b", W, K, "stripes"),
  tot: club("shield", W, "#132257", "#132257", "plain", BALL),
  // ---------- Liga ----------
  ala: club("round", "#1436a0", W, W, "sash"),
  ath: club("pointed", W, "#ee2523", K, "stripes"),
  atm: club("shield", "#262f61", "#cb3524", W, "stripes"),
  bar: club("scallop", "#004d98", "#a50044", "#edbb00", "stripes"),
  cel: club("shield", "#8ac3ee", W, "#c8102e", "band", CROWN),
  dep: club("round", W, "#5b1f7a", GOLD, "sash", CROWN),
  elc: club("shield", W, "#05642c", "#d0b066", "plain", TOWER),
  esp: club("round", "#e30613", "#007fc8", W, "diagonal", CROWN),
  get: club("round", "#0f5cab", W, "#8fa6bd", "plain", BALL),
  lev: club("pointed", "#b4053f", "#0b4a92", "#e0b030", "plain", BALL),
  mal: club("pointed", "#0d6cb3", W, "#c2a14d", "stripes"),
  osa: club("pointed", "#d91a21", "#0a346f", W, "halves", CROWN),
  rac: club("round", W, "#0a7a3d", GOLD, "plain", { ...BALL, ...CROWN }),
  ray: club("scallop", W, "#e30613", "#b9ae3c", "plain", { symbol: "bolt" }),
  bet: club("pointed", "#00954c", W, "#c98c2e", "stripes", CROWN),
  rma: club("round", W, "#00529f", "#febe10", "sash", CROWN),
  rso: club("round", "#0067b1", W, "#c98c2e", "plain", { ...BALL, ...CROWN }),
  sev: club("pointed", W, "#d71921", "#d71921", "stripes"),
  val: club("pointed", "#5aa7d8", "#f6b221", K, "plain", BALL),
  vil: club("round", "#0a2a4a", "#ffe667", "#ffe667", "stripes", CROWN),
  // ---------- Bundesliga ----------
  fca: club("shield", W, "#ba3733", "#ba3733", "halves"),
  fcu: club("shield", "#d4011d", "#fde100", "#fde100", "plain", BALL),
  svw: club("diamond", "#1d9053", "#167a44", W),
  bvb: club("round", "#fde100", "#f5d800", K),
  sve: club("round", W, "#eeeeee", K),
  sge: club("round", W, "#e1000f", "#e1000f"),
  scf: club("round", K, W, W, "halves"),
  hsv: club("diamond", W, K, "#0a3f86"),
  tsg: club("scallop", "#1961b5", W, "#1961b5", "diagonal"),
  koe: club("round", "#ed1c24", W, K, "plain", TOWER),
  rbl: club("shield", W, "#dd0741", "#0c2043", "plain", BALL),
  b04: club("round", W, "#e32221", K),
  m05: club("round", "#c3141e", "#a81019", W),
  bmg: club("diamond", K, "#2a2a2a", W),
  fcb: club("round", "#dc052d", "#0066b2", W),
  scp: club("round", W, "#1c5fb0", K),
  s04: club("round", "#004d9d", W, W),
  vfb: club("pointed", W, "#fcd20e", "#e32219"),
  // ---------- Liga Portugal ----------
  acv: club("pointed", K, "#2a2a2a", W),
  alv: club("round", "#ffd900", "#1d4fa0", K, "sash", CROWN),
  aro: club("round", "#ffe14a", "#1d4fa8", "#1d4fa8", "hoops", {
    ...CROWN,
    metal: "silver",
  }),
  slb: club("shield", "#e2001a", W, GOLD, "halves", WINGS),
  scb: club("shield", "#d6141b", W, K, "plain", { ...TOWER, ...CROWN }),
  cpi: club("shield", K, "#d6141b", W, "band"),
  est: club("pointed", "#ffd400", "#0b4ea2", "#0b4ea2"),
  ead: club("pointed", "#d71920", "#0a7a3d", "#e9b96a", "plain", STAR),
  fam: club("shield", "#14264d", W, "#e0b030", "halves", LAURELS),
  gil: club("pointed", "#1d5fb5", "#d71920", W, "sash"),
  mar: club("round", "#0f8a3c", "#d71920", GOLD, "plain", { symbol: "anchor" }),
  mor: club("shield", "#0f8a3c", W, "#c9b070", "sash", WINGS),
  nac: club("round", "#e3bf35", K, "#7a3fa0", "stripes"),
  fcp: club("round", "#1f5fae", W, W, "plain", CROWN),
  rio: club("shield", K, "#0a7a3d", "#f07d26", "hoops", {
    ...CROWN,
    metal: "silver",
  }),
  scl: club("shield", "#e03a35", "#c22d29", W),
  spo: club("shield", "#008057", "#006b49", W),
  vsc: club("shield", W, K, K, "diagonal"),
  // ---------- Ekstraklasa ----------
  cra: club("shield", W, "#d71920", "#d71920", "hoops"),
  gks: club("pointed", "#0f7a3c", "#ffd400", W),
  gor: club("pointed", W, "#1d4ea3", "#d71920", "halves"),
  jag: club("hexagon", "#ffd400", "#d71920", K, "diagonal", {
    top: "stars1",
    metal: "silver",
  }),
  kor: club("scallop", "#ffd400", "#d71920", "#b01018", "stripes", {
    ...LAURELS,
    metal: "green",
  }),
  lpo: club("shield", "#0b4ea2", W, W, "plain", { ...WINGS, metal: "silver" }),
  leg: club("scallop", W, "#0a7a3d", K, "diagonal"),
  mot: club("pointed", "#d71920", "#1d3f8f", "#ffd400"),
  pia: club("pointed", "#1d4fa0", "#d71920", "#c9a45a", "plain", TOWER),
  pog: club("pointed", "#13235b", "#8a1538", "#e0b030", "halves"),
  rad: club("round", "#0f8a3c", W, "#d71920", "hoops"),
  rak: club("pointed", "#1d4ea3", "#d71920", "#1d4ea3"),
  sla: club("pointed", "#1f5a3a", W, "#d71920", "plain", LAURELS),
  wid: club("shield", "#d71920", W, "#a8935a", "diagonal", LAURELS),
  wie: club("shield", "#fff04a", K, K, "sash"),
  wkr: club("scallop", "#d71920", "#b5131a", "#c9a45a", "plain", {
    ...STAR,
    top: "stars1",
  }),
  wpl: club("shield", "#3f6fbe", W, "#3f6fbe", "band"),
  zag: club("round", W, "#0f8a3c", "#f37021", "stripes"),
  // ---------- Serie A ----------
  acm: club("round", K, "#c8102e", "#c8102e", "stripes"),
  ata: club("round", "#1e4c9a", W, K),
  bol: club("round", "#1a2f56", "#a21c26", W, "stripes"),
  cag: club("pointed", "#a6192e", "#0c2340", W, "halves"),
  com: club("shield", "#1d3f66", W, W, "hoops"),
  fio: club("diamond", W, "#5b2d8c", "#5b2d8c"),
  fro: club("pointed", "#004b93", "#ffd400", "#ffd400", "sash"),
  gen: club("shield", "#a8142a", "#0b1f41", "#f2c62f", "halves"),
  int: club("round", "#0a28a0", "#081f80", K),
  juv: club("shield", W, K, K, "stripes"),
  laz: club("shield", W, "#87ceeb", "#1d4f8f", "stripes", WINGS),
  lec: club("pointed", "#1c2f5c", "#ffd100", "#c8102e"),
  mza: club("pointed", "#d5001c", "#b20017", W, "plain", CROWN),
  nap: club("round", "#12a0d7", "#0f8fc2", W),
  par: club("shield", "#ffd200", "#1d3c8f", "#1d3c8f", "stripes"),
  rom: club("pointed", "#f0bc42", "#8e1f2f", "#8e1f2f"),
  sas: club("scallop", "#00a752", K, K, "plain", BALL),
  tor: club("pointed", W, "#8a1e03", "#d98a1f"),
  udi: club("round", W, K, "#8a8f98", "halves", LAURELS),
  vnz: club("pointed", K, "#f47b20", "#0b6b3a", "halves"),
};
