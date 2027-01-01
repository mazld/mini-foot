import type { Rng } from "../core/random";

export type StatKey = "vit" | "passe" | "tir" | "def" | "gk";
/** Notes de 1 à 10. */
export type Stats = Record<StatKey, number>;

/** Motif du maillot. */
export type KitPattern =
  | "plain" // uni
  | "stripes" // rayures verticales
  | "hoops" // cerceaux horizontaux
  | "halves" // moitié / moitié
  | "diagonal" // coupé en diagonale (style Monaco)
  | "sash" // écharpe en diagonale
  | "band" // bande sur la poitrine
  | "hechter"; // bande centrale bordée de blanc (style PSG)

export const KIT_PATTERNS: readonly KitPattern[] = [
  "plain",
  "stripes",
  "hoops",
  "halves",
  "diagonal",
  "sash",
  "band",
  "hechter",
];

/** Maillot : couleur principale (p), secondaire (s), motif, couleur d'accent (t) et des manches (sl). */
export interface Kit {
  p: string;
  s: string;
  pattern?: KitPattern;
  t?: string;
  sl?: string;
}

/** Écusson de mon club : forme, symbole, ornements autour et au-dessus. Les couleurs sont celles du maillot domicile. */
export const CREST_SHAPES = [
  "shield",
  "pointed",
  "scallop",
  "round",
  "hexagon",
  "diamond",
] as const;
export const CREST_SYMBOLS = [
  "none",
  "ball",
  "star",
  "bolt",
  "flame",
  "mountain",
  "anchor",
  "tower",
  "heart",
  "penguin",
] as const;
export const CREST_SIDES = ["none", "laurels", "wings"] as const;
export const CREST_TOPS = [
  "none",
  "crown",
  "stars1",
  "stars2",
  "stars3",
] as const;
export const CREST_METALS = ["gold", "silver", "green"] as const;

export interface Crest {
  shape: (typeof CREST_SHAPES)[number];
  symbol: (typeof CREST_SYMBOLS)[number];
  side: (typeof CREST_SIDES)[number];
  top: (typeof CREST_TOPS)[number];
  /** Couleur des ornements. */
  metal: (typeof CREST_METALS)[number];
  /** Sigle affiché ; sans lui, le symbole prend toute la place. */
  text: boolean;
}

/** Style de jeu d'une équipe (valeurs de 0 à 1). */
export interface Tactic {
  /** Libellé affiché. */
  label: string;
  /** Hauteur du pressing : 1 = presse partout, 0 = attend dans son camp. */
  press: number;
  /** Hauteur de la ligne défensive. */
  line: number;
  /** Largeur du jeu en attaque. */
  width: number;
  /** Goût pour la passe (1 = jeu de possession). */
  passing: number;
  /** Jeu vers l'avant : 1 = cherche la profondeur tout de suite. */
  directness: number;
}

/** Championnat : Ligue 1, Premier League, Liga, Serie A, Bundesliga, Liga Portugal, Ekstraklasa, les sélections de la Coupe du Monde, ou « mon club » (MC). */
export type League =
  | "L1"
  | "L2"
  | "PL"
  | "LL"
  | "SA"
  | "BL"
  | "LP"
  | "EK"
  | "WC"
  | "MC";

export interface TeamDef {
  id: string;
  league: League;
  name: string;
  /** Sigle affiché dans le blason (ex. « PSG »). */
  short: string;
  /** Sélection nationale : code du drapeau, affiché à la place du blason. */
  flag?: string;
  /** Écusson : forme, symbole et ornements (mon club et les vrais clubs). */
  crest?: Crest;
  /** Couleurs de l'écusson quand elles diffèrent du maillot (t = bordure). */
  crestKit?: Kit;
  style: string;
  kit: Kit;
  alt: Kit;
  st: Stats;
  tactic: Tactic;
}

/**
 * Caractéristiques individuelles (notes de 1 à 10, sauf la taille en cm et le poids en kg).
 * Voir src/sim/attributes.ts pour leurs effets.
 */
export interface Attributes {
  height: number;
  weight: number;
  /** Accélération : démarrage, changements d'allure. */
  acc: number;
  /** Endurance : la fatigue monte moins vite. */
  endurance: number;
  /** Sang-froid : précision sous pression et dans les moments chauds. */
  composure: number;
  /** Agressivité : tacle plus tôt et plus fort, mais fait plus de fautes. */
  aggression: number;
  /** Discipline tactique : tient son poste, revient défendre, surveille le hors-jeu. */
  discipline: number;
  /** Prise de risque : passes qui cassent les lignes, dribbles, frappes de loin. */
  risk: number;
}

/** Profil de joueur : change sa façon de jouer. */
export type Trait =
  | "gardien"
  | "buteur"
  | "dribbleur"
  | "meneur"
  | "ailier"
  | "recuperateur"
  | "defenseur"
  | "polyvalent";

/** Équipe engagée dans un match, avec le maillot effectivement porté. */
export interface TeamState extends TeamDef {
  k: Kit;
}

/** 0 = équipe de gauche (attaque vers la droite), 1 = équipe de droite. */
export type Side = 0 | 1;
export type Role = "GK" | "D" | "M" | "A";
export type Pair = [number, number];

export interface Player {
  team: Side;
  role: Role;
  /** Poste de base : fraction depuis son propre but (x) et de la largeur (y). */
  base: [number, number];
  num: number;
  name: string;
  st: Stats;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Cible de déplacement. */
  tx: number;
  ty: number;
  /** Facteur de vitesse demandé par l'IA (1 = sprint). */
  spd: number;
  /** Temps avant de pouvoir toucher le ballon à nouveau. */
  cool: number;
  /** Temps avant de pouvoir retenter un tacle. */
  tcd: number;
  /** Temps avant la prochaine décision du porteur. */
  decide: number;
  /** Temps passé ballon en main (gardien) ; pour un joueur de champ, 1 s’il est déjà sous pression. */
  hold: number;
  phase: number;
  goals: number;
  /** Direction du regard (radians) : sert à dessiner les bras. */
  face: number;
  /** Ce que le joueur sait du ballon (dernière position vue, extrapolée). */
  mem: BallMemory;
  /** Cycle de course : fait balancer les bras. */
  stride: number;
  /** Couleur de peau (mains). */
  skin: string;
  trait: Trait;
  /** Caractéristiques physiques et mentales, propres au joueur. */
  attr: Attributes;
  /** Fatigue du moment, de 0 (frais) à 1 (épuisé). */
  fatigue: number;
  /** Moral du moment, de -1 (abattu) à 1 (en pleine confiance). */
  morale: number;
  /** Nationalité (code ISO du drapeau), si on la connaît. */
  nat?: string;
  /** Cartons jaunes reçus (un deuxième = rouge). */
  yellow: number;
  /** Expulsé : n'est plus sur le terrain. */
  red: boolean;
}

export type BallKind = "pass" | "shot" | null;
/** Issue décidée à l'avance pour un penalty (pour l'animation). */
export type PenaltyOutcome = "goal" | "save" | "miss";

/** Souvenir du ballon : où le joueur l'a vu pour la dernière fois, et depuis combien de temps. */
export interface BallMemory {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  /** Secondes écoulées depuis que le joueur a vu le ballon (0 = il le voit). */
  unseen: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Hauteur au-dessus du sol (0 = au sol) et vitesse verticale. */
  z: number;
  vz: number;
  owner: Player | null;
  /** Dernier joueur à avoir frappé ou contrôlé le ballon. */
  last: Player | null;
  kind: BallKind;
  /** Destinataire d'une passe en cours. */
  target: Player | null;
  /** Penalty en cours : issue imposée, et où plonge le gardien. */
  forced: PenaltyOutcome | null;
  diveY: number | null;
  /** Joueurs en position de hors-jeu au moment de la dernière frappe (et où ils étaient). */
  offside: OffsideMark | null;
}

export interface OffsideMark {
  team: Side;
  players: Map<Player, { x: number; y: number }>;
}

/** Remises en jeu. */
export type RestartKind =
  | "throw"
  | "corner"
  | "goalkick"
  | "freekick"
  | "penalty";

export interface Restart {
  kind: RestartKind;
  /** Équipe qui remet le ballon en jeu. */
  team: Side;
  x: number;
  y: number;
  taker: Player;
  /** Temps écoulé depuis le début de la remise en jeu. */
  t: number;
  /** Places imposées (penalty, corner) ; les autres joueurs gardent leur placement habituel. */
  slots: Map<Player, { x: number; y: number }>;
  /** Coup franc indirect (hors-jeu) : pas de tir direct. */
  indirect?: boolean;
}

export interface Shootout {
  /** Résultat de chaque tir, par équipe. */
  kicks: [boolean[], boolean[]];
  /** Équipe qui tire (ou va tirer). */
  current: Side;
  /** Ordre des tireurs de chaque équipe. */
  order: [Player[], Player[]];
  inFlight: boolean;
  winner: Side | null;
  /** Tireur en cours. */
  taker: Player | null;
}

/** Ce qui se passe à la fin d'une pause de jeu. */
export type Pending =
  | { type: "kickoff"; team: Side }
  | { type: "shootoutKick" }
  | { type: "end" }
  | null;

/** Type d'événement : sert à choisir l'icône du résumé. */
export type EventKind =
  | "goal"
  | "yellow"
  | "red"
  | "offside"
  | "corner"
  | "penalty"
  | "sub"
  | "whistle"
  | "shootout"
  | "info";

export interface MatchEvent {
  minute: number;
  /** Minutes de temps additionnel (« 45+2' »), 0 sinon. */
  extra: number;
  text: string;
  team: Side | null;
  kind: EventKind;
}

export interface GoalRecord {
  team: Side;
  /** Nom du buteur (celui qui a marqué contre son camp le cas échéant). */
  name: string;
  minute: number;
  extra: number;
  penalty: boolean;
  ownGoal: boolean;
}

/** Joueur sur le banc. */
export interface BenchPlayer {
  num: number;
  name: string;
  /** Nationalité (code ISO du drapeau). */
  nat?: string;
  /** Notes propres du joueur (joueurs de « mon club », tirées de leur carte) : sinon celles de l'équipe. */
  st?: Stats;
}

/** Phase du plan de jeu de l'équipe qui a le ballon. */
export type Phase = "conservation" | "progression" | "attaque" | "contre";

/** Plan de jeu collectif de l'équipe en possession (voir strategy.ts). */
export interface TeamPlan {
  /** Équipe en possession (null avant le premier contrôle). */
  team: Side | null;
  phase: Phase;
  /** Temps passé dans la phase. */
  t: number;
  /** Passes réussies depuis le début de la phase. */
  passes: number;
  /** Passes voulues avant d'avancer. */
  patience: number;
  /** Couloir visé (fraction de la largeur). */
  side: number;
  /** Dernier porteur. */
  owner: Player | null;
}

export interface MatchState {
  rng: Rng;
  /** Pas de simulation joués depuis le coup d'envoi : la position du match sur la frise. */
  tick: number;
  teams: [TeamState, TeamState];
  players: Player[];
  ball: Ball;
  /** Rayon des joueurs (dépend du nombre de joueurs). */
  pr: number;
  score: Pair;
  /** Temps écoulé en secondes réelles. */
  time: number;
  /** Durée du match en secondes réelles. */
  dur: number;
  half: 1 | 2;
  /** Arrêts de jeu cumulés dans la mi-temps (secondes de jeu) : servent au temps additionnel. */
  stoppage: number;
  /** Temps additionnel annoncé pour la mi-temps en cours (minutes), null tant qu'il n'est pas annoncé. */
  added: number | null;
  /** Temps réel déjà joué dans le temps additionnel. */
  extra: number;
  /** Joueurs par équipe au coup d'envoi. */
  perTeam: number;
  /** Équipe qui reçoit dans son stade. */
  home: Side;
  /** Pause de jeu en cours (but, mi-temps). */
  freeze: number;
  /** Action à la fin de la pause. */
  pending: Pending;
  /** Gros bandeau (but, mi-temps…). */
  banner: string | null;
  /** Petite annonce en haut du terrain (touche, corner…). */
  notice: string | null;
  /** Annonce brève (« Avantage ! », « +3 ») et son temps restant. */
  flash: string | null;
  flashT: number;
  restart: Restart | null;
  shootout: Shootout | null;
  /** Match de championnat : le nul est un résultat, pas de tirs au but. */
  allowDraw?: boolean;
  over: boolean;
  shots: Pair;
  onTarget: Pair;
  passes: Pair;
  saves: Pair;
  tackles: Pair;
  corners: Pair;
  fouls: Pair;
  yellows: Pair;
  reds: Pair;
  offsides: Pair;
  /** Joueurs expulsés. */
  sentOff: Player[];
  bench: [BenchPlayer[], BenchPlayer[]];
  /** Hors-jeu à siffler (détecté quand le joueur touche le ballon). */
  offsideCall: { p: Player; x: number; y: number } | null;
  /** Buts marqués, dans l'ordre. */
  goals: GoalRecord[];
  poss: Pair;
  chaser: [Player | null, Player | null];
  cover: [Player | null, Player | null];
  /** Marquage individuel de l'équipe qui défend. */
  markOf: Map<Player, Player>;
  /** Plan de jeu de l'équipe qui a le ballon. */
  plan: TeamPlan;
  events: MatchEvent[];
}
