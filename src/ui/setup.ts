import { STADIUMS } from "../data/squads/nationalities";
import { LEAGUE_LABEL, STAT_LABELS, TEAMS } from "../data/teams";
import { mulberry32, randomSeed } from "../core/random";
import type { Lineup } from "../data/squads";
import { makeAttributes } from "../sim/attributes";
import { makeFormation } from "../sim/formation";
import { pickLineups } from "../sim/match";
import type { Role, Side, TeamDef } from "../sim/types";
import { byId } from "./dom";
import { flagElement } from "./flags";
import { showPlayerCard } from "./playercard";
import {
  PLAYER_CHOICES,
  type Saved,
  loadSettings,
  saveSettings,
} from "./storage";
import { createTeamPicker } from "./teampicker";
import { badgeElement, kitElement } from "./visuals";

export interface SetupChoice {
  teamA: TeamDef;
  teamB: TeamDef;
  playersPerTeam: number;
  /** Équipe qui reçoit dans son stade. */
  home: Side;
  /** Graine des compositions : ce sont les titulaires montrés dans l'aperçu qui jouent. */
  lineupSeed: number;
}

const ROLE_ORDER: Record<Role, number> = { GK: 0, D: 1, M: 2, A: 3 };
const ROLE_SHORT: Record<Role, string> = { GK: "G", D: "D", M: "M", A: "A" };
const ROLE_NAME: Record<Role, string> = {
  GK: "Gardien",
  D: "Défenseur",
  M: "Milieu",
  A: "Attaquant",
};

/** Aperçu des titulaires : poste, numéro, drapeau et nom, du gardien aux attaquants ; un clic ouvre la fiche du joueur. */
function renderLineup(
  host: HTMLElement,
  roles: readonly Role[],
  lineup: Lineup,
  team: TeamDef
): void {
  const title = document.createElement("div");
  title.className = "lp-title";
  title.textContent = "Titulaires";
  const list = document.createElement("div");
  list.className = `lp-list${roles.length > 7 ? " two" : ""}`;
  // Sur deux colonnes, on lit de haut en bas : du gardien aux attaquants
  if (roles.length > 7)
    list.style.gridTemplateRows = `repeat(${Math.ceil(roles.length / 2)}, auto)`;
  const order = roles
    .map((r, i) => [r, i] as const)
    .sort((a, b) => ROLE_ORDER[a[0]] - ROLE_ORDER[b[0]] || a[1] - b[1]);
  for (const [role, i] of order) {
    const p = lineup.starters[i]!;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "lp-row";
    row.title = `Fiche de ${p.name}`;
    row.onclick = () =>
      showPlayerCard(row, {
        ...p,
        role,
        team: team.name,
        attr: makeAttributes(p.name, role, team.st),
      });
    const r = document.createElement("span");
    r.className = "lp-role";
    r.dataset.role = role;
    r.textContent = ROLE_SHORT[role];
    r.title = ROLE_NAME[role];
    const num = document.createElement("b");
    num.className = "lp-num";
    num.textContent = String(p.num);
    const name = document.createElement("span");
    name.className = "lp-name";
    name.textContent = p.name;
    row.append(r, num, flagElement(p.nat, 11), name);
    list.append(row);
  }
  host.replaceChildren(title, list);
}

const findTeam = (id: string): TeamDef | undefined =>
  TEAMS.find((t) => t.id === id);

/** Stade d'un club, ex. « Parc des Princes · Paris ». */
export function stadiumLabel(team: TeamDef): string {
  const s = STADIUMS[team.id];
  return s ? `${s.name} · ${s.city}` : `Stade de ${team.name}`;
}

function renderCard(el: HTMLElement, t: TeamDef): void {
  el.replaceChildren();
  const row = document.createElement("div");
  row.className = "kitrow";
  const info = document.createElement("div");
  info.className = "style";
  const tactic = document.createElement("b");
  tactic.className = "tactic";
  tactic.textContent = t.tactic.label;
  const league = document.createElement("span");
  league.className = "league-tag";
  league.textContent = LEAGUE_LABEL[t.league];
  info.append(tactic, league, document.createElement("br"), t.style);
  row.append(kitElement(t.kit, 44), kitElement(t.alt, 30), info);
  el.append(row);

  for (const [key, label] of STAT_LABELS) {
    const stat = document.createElement("div");
    stat.className = "stat";
    const name = document.createElement("span");
    name.textContent = label;
    const bar = document.createElement("div");
    bar.className = "bar";
    const fill = document.createElement("i");
    fill.style.width = `${t.st[key] * 10}%`;
    bar.append(fill);
    const val = document.createElement("b");
    val.textContent = String(t.st[key]);
    stat.append(name, bar, val);
    el.append(stat);
  }
}

/** Boutons à choix unique (nombre de joueurs, durée, stade). */
function segmented<T>(
  host: HTMLElement,
  options: readonly (readonly [T, string | HTMLElement[]])[],
  current: T,
  onPick: (v: T) => void
): void {
  host.replaceChildren();
  host.setAttribute("role", "radiogroup");
  for (const [v, label] of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seg";
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(v === current));
    if (typeof label === "string") b.textContent = label;
    else b.append(...label);
    b.onclick = () => {
      for (const x of host.children) x.setAttribute("aria-checked", "false");
      b.setAttribute("aria-checked", "true");
      onPick(v);
    };
    host.append(b);
  }
}

/** Branche l'écran de sélection ; onStart est appelé au clic sur « Coup d'envoi ». */
export function initSetup(onStart: (choice: SetupChoice) => void): void {
  const storage =
    typeof localStorage === "undefined" ? undefined : localStorage;
  const s: Saved = loadSettings(storage, (id) => findTeam(id) !== undefined);
  const save = () => saveSettings(storage, s);
  let lineupSeed = randomSeed();
  const showLineups = (): void => {
    const roles = makeFormation(s.players).map((x) => x.role);
    const [a, b] = pickLineups(
      pickA.value,
      pickB.value,
      s.players,
      mulberry32(lineupSeed)
    );
    renderLineup(byId("lineupA"), roles, a, pickA.value);
    renderLineup(byId("lineupB"), roles, b, pickB.value);
  };

  const venueButtons = (): void => {
    const option = (t: TeamDef): HTMLElement[] => {
      const name = document.createElement("b");
      name.textContent = t.name;
      const where = document.createElement("small");
      where.textContent = `🏟️ ${stadiumLabel(t)}`;
      const text = document.createElement("span");
      text.className = "venue-text";
      text.append(name, where);
      return [badgeElement(t, 22), text];
    };
    segmented(
      byId("venue"),
      [
        [0 as Side, option(pickA.value)],
        [1 as Side, option(pickB.value)],
      ],
      s.home,
      (v) => {
        s.home = v;
        save();
      }
    );
  };

  const pickA = createTeamPicker(
    byId("pickA"),
    TEAMS,
    findTeam(s.teamA)!,
    (t) => {
      s.teamA = t.id;
      save();
      renderCard(byId("cardA"), t);
      venueButtons();
      showLineups();
    }
  );
  const pickB = createTeamPicker(
    byId("pickB"),
    TEAMS,
    findTeam(s.teamB)!,
    (t) => {
      s.teamB = t.id;
      save();
      renderCard(byId("cardB"), t);
      venueButtons();
      showLineups();
    }
  );
  renderCard(byId("cardA"), pickA.value);
  renderCard(byId("cardB"), pickB.value);
  venueButtons();
  showLineups();

  segmented(
    byId("nbp"),
    PLAYER_CHOICES.map((n) => [n, String(n)] as const),
    s.players,
    (n) => {
      s.players = n;
      save();
      showLineups();
    }
  );

  byId("shuffleBtn").onclick = () => {
    lineupSeed = randomSeed();
    showLineups();
  };

  byId("startBtn").onclick = () => {
    save();
    onStart({
      teamA: pickA.value,
      teamB: pickB.value,
      playersPerTeam: s.players,
      home: s.home,
      lineupSeed,
    });
  };
}
