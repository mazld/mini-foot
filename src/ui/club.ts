/**
 * Écran « Club » : fonder son club, défier les équipes de sa division, choisir sa composition
 * et ses maillots, voir son effectif.
 * Les pièces du club sont affichées dans l'en-tête ; la collection s'en sert pour recruter.
 */
import { mulberry32, randomSeed } from "../core/random";
import { colorDist } from "../core/math";
import type { Lineup } from "../data/squads";
import { boosterDay } from "../sim/booster";
import { type PlayerCard, cardById } from "../sim/cards";
import {
  CLUB_KITS,
  CLUB_PLAYERS,
  MATCHES_PER_DAY,
  type ClubSave,
  DIVISIONS,
  DIVISION_NAMES,
  type MatchResult,
  PROMOTION_WINS,
  clubEleven,
  clubKit,
  clubLineup,
  clubTeam,
  newClub,
  paidLeft,
  placePlayer,
  recordResult,
  recruit as recruitCard,
  reward,
  setFormation,
  spend as spendCoins,
  squadCards,
  teamLevel,
} from "../sim/club";
import { FORMATIONS, type Slot, formationSlots } from "../sim/formation";
import { createMatch, runToEnd, winner } from "../sim/match";
import {
  CREST_METALS,
  CREST_SHAPES,
  CREST_SIDES,
  CREST_SYMBOLS,
  CREST_TOPS,
  type Crest,
  KIT_PATTERNS,
  type Kit,
  type KitPattern,
  type Role,
  type Side,
  type TeamDef,
} from "../sim/types";
import { byId } from "./dom";
import { type DuelMatch, initDuel } from "./duel";
import { matchReport } from "./report";
import { loadClub, saveClub } from "./storage";
import { subnav } from "./subnav";
import { badgeElement, crestImg, kitElement, placeOnPitch } from "./visuals";

/** De quoi jouer un match du club, puis le revoir à l'écran : même graine, donc exactement le même match. */
export interface ClubChoice {
  teamA: TeamDef;
  teamB: TeamDef;
  playersPerTeam: number;
  home: Side;
  allowDraw: true;
  lineupA: Lineup;
  formA: Slot[];
  kitA: Kit;
  seed: number;
}

export interface ClubApi {
  exists(): boolean;
  has(cardId: string): boolean;
  coins(): number;
  /** Recrute la carte ; faux si refusé (pas de club, pièces, déjà au club). */
  recruit(c: PlayerCard): boolean;
  /** Dépense des pièces (packs) ; faux si refusé (pas de club ou pas assez). */
  spend(price: number): boolean;
  /** Ajoute des pièces venues de la tirelire commune ; sans effet sans club. */
  earn(amount: number): void;
  /** Prévient quand le club change (pièces, effectif), pour redessiner l'album. */
  onChange(fn: () => void): void;
  /** Ami, défi ou match entre amis reçu par un lien. */
  receiveDuel(text: string): void;
}

type Section = "matches" | "team" | "crest" | "kits" | "friends";

const RESULT_LABEL: Record<MatchResult, string> = {
  win: "Victoire",
  draw: "Match nul",
  loss: "Défaite",
};
const KIT_NAMES = ["Bleu", "Rouge", "Vert", "Jaune", "Noir", "Blanc"];
const PATTERN_LABEL: Record<KitPattern, string> = {
  plain: "Uni",
  stripes: "Rayures",
  hoops: "Cerceaux",
  halves: "Moitiés",
  diagonal: "Diagonale",
  sash: "Écharpe",
  band: "Bande",
  hechter: "Bande centrale",
};
const SHAPE_LABEL: Record<Crest["shape"], string> = {
  shield: "Classique",
  pointed: "Pointu",
  scallop: "Ancien",
  round: "Rond",
  hexagon: "Hexagone",
  diamond: "Losange",
};
const SYMBOL_LABEL: Record<Crest["symbol"], string> = {
  none: "Aucun",
  ball: "Ballon",
  star: "Étoile",
  bolt: "Éclair",
  flame: "Flamme",
  mountain: "Montagne",
  anchor: "Ancre",
  tower: "Tour",
  heart: "Cœur",
  penguin: "Pingouin",
};
const SIDE_LABEL: Record<Crest["side"], string> = {
  none: "Rien",
  laurels: "Lauriers",
  wings: "Ailes",
};
const TOP_LABEL: Record<Crest["top"], string> = {
  none: "Rien",
  crown: "Couronne",
  stars1: "1 étoile",
  stars2: "2 étoiles",
  stars3: "3 étoiles",
};
const METAL_LABEL: Record<Crest["metal"], string> = {
  gold: "Or",
  silver: "Argent",
  green: "Vert",
};
const POS_OF_ROLE = { GK: "GK", D: "DF", M: "MF", A: "FW" } as const;
const SLOT_NAME: Record<Role, string> = {
  GK: "Gardien",
  D: "Défenseur",
  M: "Milieu",
  A: "Attaquant",
};
const SHORT_POS = { GK: "GB", DF: "DEF", MF: "MIL", FW: "ATT" } as const;
/** En dessous, le numéro et les motifs se lisent mal sur le maillot. */
const MIN_KIT_CONTRAST = 90;
const POS_GROUP = {
  GK: "Gardiens",
  DF: "Défenseurs",
  MF: "Milieux",
  FW: "Attaquants",
} as const;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const coinsText = (n: number): string => `${n.toLocaleString("fr-FR")} 🪙`;

/** Dernier mot du nom : ce qui tient sous un joueur. */
const lastName = (name: string): string => name.split(" ").at(-1)!;

/** Choix exclusif, en boutons côte à côte. */
function choices<T extends string>(
  label: string,
  options: readonly (readonly [T, string])[],
  current: T,
  onPick: (v: T) => void
): HTMLElement {
  const host = el("div", "segs club-segs");
  host.setAttribute("role", "radiogroup");
  host.setAttribute("aria-label", label);
  for (const [v, text] of options) {
    const b = el("button", "seg", text);
    b.type = "button";
    b.dataset.focus = `${label}:${v}`;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(v === current));
    b.onclick = () => onPick(v);
    host.append(b);
  }
  return host;
}

/** `watch` montre à l'écran un match déjà joué. */
export function initClub(
  watch: (choice: ClubChoice) => void,
  playDuel: (m: DuelMatch) => void,
  onFounded: (cards: PlayerCard[]) => void,
  showCard: (c: PlayerCard) => void
): ClubApi {
  const storage =
    typeof localStorage === "undefined" ? undefined : localStorage;
  const known = (id: string): boolean => !!cardById(id);
  let save: ClubSave | null = loadClub(storage, known);
  const listeners: (() => void)[] = [];
  const root = byId("clubRoot");
  const coins = byId("coins");
  /** Message affiché une fois, juste après la création du club. */
  let welcome = false;
  /** Poste touché sur le terrain : la liste des joueurs à y mettre est ouverte. */
  let openSlot: number | null = null;
  /** Section ouverte ; gardée tant que le jeu reste ouvert, on la retrouve après un match. */
  let section: Section = "matches";
  /** Compte rendu du dernier match, jusqu'à ce qu'on le ferme. */
  let report: HTMLElement | null = null;
  /** Un match se calcule : les autres attendent. */
  let playing = false;
  const duel = initDuel(playDuel, () => render());

  /**
   * Joue le match d'un coup et enregistre son résultat ; on peut ensuite le regarder.
   * Tout est enregistré avant d'afficher : quitter le jeu ne change pas le résultat.
   */
  function playMatch(choice: ClubChoice, division: number): void {
    const S = runToEnd(createMatch(choice));
    if (!save) return;
    const w = winner(S);
    const r: MatchResult = w === null ? "draw" : w === 0 ? "win" : "loss";
    const {
      save: next,
      gain,
      promoted,
      paid,
    } = recordResult(save, r, boosterDay(new Date()), division);
    const text = `${RESULT_LABEL[r]} · ${paid ? `+${gain} 🪙` : "amical, sans pièces"}${promoted ? ` · Montée en ${DIVISION_NAMES[next.division]} !` : ""}`;
    report = matchReport(
      S,
      text,
      () => watch(choice),
      () => {
        report = null;
        render();
      }
    );
    commit(next);
    window.scrollTo(0, 0);
    report.focus({ preventScroll: true });
  }

  function commit(next: ClubSave): void {
    save = next;
    saveClub(storage, next);
    render();
    for (const fn of listeners) fn();
  }

  function renderCoins(): void {
    coins.hidden = !save;
    if (save)
      coins.querySelector("b")!.textContent =
        save.coins.toLocaleString("fr-FR");
  }

  function render(): void {
    renderCoins();
    if (!save) return renderFounding();
    // L'écran est redessiné en entier : on garde la place dans la liste et le bouton actif
    const scroll = root.querySelector(".club-list")?.scrollTop ?? 0;
    const active = document.activeElement;
    const focus =
      active instanceof HTMLElement && root.contains(active)
        ? active.dataset.focus
        : undefined;
    renderClub(save);
    const list = root.querySelector(".club-list");
    if (list) list.scrollTop = scroll;
    if (focus)
      [...root.querySelectorAll<HTMLElement>("[data-focus]")]
        .find((x) => x.dataset.focus === focus)
        ?.focus({ preventScroll: true });
  }

  // ---------- Création ----------

  function renderFounding(): void {
    const box = el("div", "box club-found");
    box.append(
      el("h3", undefined, "Fonde ton club"),
      el(
        "p",
        "club-intro",
        "Tu reçois 13 joueurs modestes et 200 pièces. Gagne des matchs à 11 pour remporter des pièces, recrute les joueurs de ta collection et grimpe les divisions jusqu’à l’Élite."
      )
    );
    const name = el("input", "club-name-input");
    Object.assign(name, {
      type: "text",
      maxLength: 24,
      placeholder: "Nom du club",
      value: "Mon club",
    });
    name.setAttribute("aria-label", "Nom du club");
    let kit = 0;
    const kits = el("div", "club-kits");
    kits.setAttribute("role", "radiogroup");
    kits.setAttribute("aria-label", "Maillot");
    const kitButtons = CLUB_KITS.map((k, i) => {
      const b = el("button", "club-kit");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.title = KIT_NAMES[i]!;
      b.append(kitElement(k, 30, "1"));
      b.onclick = () => {
        kit = i;
        kitButtons.forEach((x, j) =>
          x.setAttribute("aria-checked", String(j === i))
        );
      };
      b.setAttribute("aria-checked", String(i === 0));
      return b;
    });
    kits.append(...kitButtons);
    const go = el("button", "primary", "Fonder le club");
    go.type = "button";
    go.onclick = () => {
      const { save: fresh, starters } = newClub(
        name.value,
        kit,
        mulberry32(randomSeed())
      );
      onFounded(starters);
      welcome = true;
      commit(fresh);
    };
    const form = el("div", "club-form");
    form.append(
      el("label", "opt-label", "Nom"),
      name,
      el("span", "opt-label", "Maillot"),
      kits,
      el("small", "club-hint", "Tu pourras changer motif et couleurs ensuite."),
      go
    );
    box.append(form);
    const invite = duel.element(null);
    root.replaceChildren(...(invite ? [invite] : []), box);
  }

  // ---------- Composition ----------

  function lineupBox(
    s: ClubSave,
    cards: PlayerCard[],
    eleven: (PlayerCard | null)[]
  ): HTMLElement {
    const slots = formationSlots(s.formation);
    const box = el("div", "box club-lineup");
    box.append(
      el("h3", undefined, `Composition · ${s.formation}`),
      choices(
        "Formation",
        FORMATIONS.map((f) => [f, f] as const),
        s.formation,
        (f) => {
          openSlot = null;
          commit(setFormation(s, f));
        }
      )
    );
    const pitch = el("div", "club-pitch");
    slots.forEach((slot, i) => {
      const c = eleven[i];
      const role = slot.post ?? slot.role;
      const b = el("button", "club-spot");
      b.type = "button";
      b.dataset.focus = `spot:${i}`;
      b.classList.toggle("off-role", !!c && c.pos !== POS_OF_ROLE[role]);
      b.setAttribute("aria-expanded", String(openSlot === i));
      b.setAttribute(
        "aria-label",
        `${SLOT_NAME[role]} : ${c ? `${c.name}, note ${c.rating}` : "personne"}. Changer`
      );
      placeOnPitch(b, slot);
      b.append(
        kitElement(s.kit, 32, String(i + 1)),
        el("b", undefined, c ? lastName(c.name) : "—"),
        el("small", undefined, c ? String(c.rating) : "")
      );
      b.onclick = () => {
        openSlot = openSlot === i ? null : i;
        render();
      };
      pitch.append(b);
    });
    box.append(pitch);

    if (openSlot !== null) {
      const slot = slots[openSlot]!;
      const at = openSlot;
      const role = slot.post ?? slot.role;
      const list = el("div", "club-picker");
      list.append(
        el("span", "opt-label", `${SLOT_NAME[role]} n° ${at + 1} : qui joue ?`)
      );
      const fits = (c: PlayerCard): number =>
        Number(c.pos === POS_OF_ROLE[role]);
      // D'abord les joueurs du poste, remplaçants avant les titulaires
      for (const c of cards
        .filter((x) => x !== eleven[at])
        .sort(
          (a, b) =>
            fits(b) - fits(a) ||
            Number(eleven.includes(a)) - Number(eleven.includes(b)) ||
            b.rating - a.rating
        )) {
        const from = eleven.indexOf(c);
        const b = el("button", "club-choice");
        b.type = "button";
        b.append(
          el("b", undefined, String(c.rating)),
          el("span", "club-choice-name", c.name),
          el(
            "small",
            undefined,
            `${SHORT_POS[c.pos]}${from >= 0 ? ` · échange avec le n° ${from + 1}` : ""}`
          )
        );
        b.onclick = () => {
          openSlot = null;
          commit(placePlayer(s, at, c.id));
        };
        list.append(b);
      }
      box.append(list);
    }
    const manual = s.xi.some((x) => x !== null);
    const foot = el("div", "club-lineup-foot");
    foot.append(
      el(
        "p",
        "club-hint",
        manual
          ? "Composition faite à la main : les recrues n’y entrent pas toutes seules."
          : "Les mieux notés à chaque poste jouent. Touche un joueur pour le remplacer."
      )
    );
    if (manual) {
      const auto = el("button", undefined, "Remettre les meilleurs");
      auto.type = "button";
      auto.onclick = () => {
        openSlot = null;
        commit({ ...s, xi: [] });
      };
      foot.append(auto);
    }
    box.append(foot);
    return box;
  }

  // ---------- Écusson ----------

  function crestBox(s: ClubSave, team: TeamDef): HTMLElement {
    const c = s.crest;
    const box = el("div", "box club-crest");
    const change = (part: Partial<Crest>): void =>
      commit({ ...s, crest: { ...c, ...part } });
    /** Une ligne de choix : chaque bouton montre l'écusson tel qu'il serait. */
    const row = <K extends "shape" | "symbol" | "side" | "top" | "metal">(
      key: K,
      title: string,
      options: readonly Crest[K][],
      labels: Record<Crest[K], string>
    ): HTMLElement => {
      const wrap = el("div", "crest-row");
      const list = el("div", "crest-options");
      list.setAttribute("role", "radiogroup");
      list.setAttribute("aria-label", title);
      for (const v of options) {
        const part = { [key]: v } as Partial<Crest>;
        const b = el("button", "crest-option");
        b.type = "button";
        b.dataset.focus = `crest:${key}:${v}`;
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(c[key] === v));
        b.append(
          badgeElement({ ...team, crest: { ...c, ...part } }, 44),
          el("small", undefined, labels[v])
        );
        b.onclick = () => change(part);
        list.append(b);
      }
      wrap.append(el("span", "opt-label", title), list);
      return wrap;
    };
    const preview = el("div", "crest-preview");
    preview.append(badgeElement(team, 132));
    const rows = el("div", "crest-rows");
    rows.append(
      row("shape", "Forme", CREST_SHAPES, SHAPE_LABEL),
      row("symbol", "Symbole", CREST_SYMBOLS, SYMBOL_LABEL)
    );
    if (c.symbol !== "none")
      rows.append(
        choices(
          "Sigle",
          [
            ["yes", `Avec « ${team.short} »`],
            ["no", "Symbole seul"],
          ] as const,
          c.text ? "yes" : "no",
          (v) => change({ text: v === "yes" })
        )
      );
    rows.append(
      row("side", "Autour", CREST_SIDES, SIDE_LABEL),
      row("top", "Au-dessus", CREST_TOPS, TOP_LABEL)
    );
    if (c.side !== "none" || c.top !== "none")
      rows.append(
        row("metal", "Couleur des ornements", CREST_METALS, METAL_LABEL)
      );
    box.append(
      el("h3", undefined, "Écusson"),
      preview,
      rows,
      el(
        "p",
        "club-hint",
        "L’écusson reprend les couleurs de ton maillot domicile. Tes amis le voient quand tu leur envoies ton club."
      )
    );
    return box;
  }

  // ---------- Maillots ----------

  function kitEditor(
    s: ClubSave,
    which: "kit" | "alt",
    title: string
  ): HTMLElement {
    const kit = s[which];
    const wrap = el("div", "club-kit-edit");
    const preview = el("div", "club-kit-preview");
    const warn = el(
      "small",
      "club-kit-warn",
      "Couleurs trop proches : le numéro se lira mal."
    );
    const patterns = el("div", "club-kits");
    patterns.setAttribute("role", "radiogroup");
    patterns.setAttribute("aria-label", `Motif, ${title}`);
    const draw = (k: Kit): void => {
      preview.replaceChildren(kitElement(k, 72, "10"));
      warn.hidden = colorDist(k.p, k.s) >= MIN_KIT_CONTRAST;
      patterns.replaceChildren(
        ...KIT_PATTERNS.map((pattern) => {
          const b = el("button", "club-kit");
          b.type = "button";
          b.title = PATTERN_LABEL[pattern];
          b.dataset.focus = `${which}:${pattern}`;
          b.setAttribute("role", "radio");
          b.setAttribute("aria-label", PATTERN_LABEL[pattern]);
          b.setAttribute(
            "aria-checked",
            String((k.pattern ?? "plain") === pattern)
          );
          b.append(kitElement({ ...k, pattern }, 30, ""));
          b.onclick = () => commit({ ...s, [which]: { ...k, pattern } });
          return b;
        })
      );
    };
    const color = (key: "p" | "s", label: string): HTMLElement => {
      const l = el("label", "club-color");
      const input = el("input");
      input.type = "color";
      input.value = kit[key];
      input.dataset.focus = `${which}:${key}`;
      // Aperçu pendant le choix ; on n'enregistre qu'à la fin, sinon la palette se fermerait
      input.oninput = () => draw({ ...kit, [key]: input.value });
      input.onchange = () =>
        commit({ ...s, [which]: { ...kit, [key]: input.value } });
      l.append(input, el("span", undefined, label));
      return l;
    };
    draw(kit);
    const colors = el("div", "club-colors");
    colors.append(color("p", "Principale"), color("s", "Secondaire"));
    const side = el("div", "club-kit-side");
    side.append(el("span", "opt-label", title), patterns, colors, warn);
    wrap.append(preview, side);
    return wrap;
  }

  // ---------- Effectif ----------

  /** Une ligne par joueur, par poste, titulaires d'abord ; toucher un joueur ouvre sa carte. */
  function squadBox(
    cards: PlayerCard[],
    starters: ReadonlySet<PlayerCard | null>
  ): HTMLElement {
    const box = el("div", "box club-squad");
    box.append(
      el("h3", undefined, `Effectif · ${cards.length} joueurs`),
      el(
        "p",
        "club-hint",
        "Touche un joueur pour voir sa carte. Recrute dans l’album de ta collection."
      )
    );
    for (const pos of ["GK", "DF", "MF", "FW"] as const) {
      const group = cards
        .filter((c) => c.pos === pos)
        .sort(
          (a, b) =>
            Number(starters.has(b)) - Number(starters.has(a)) ||
            b.rating - a.rating
        );
      if (group.length === 0) continue;
      const list = el("div", "club-roster");
      for (const c of group) {
        const row = el("button", "club-choice");
        row.type = "button";
        row.append(
          el("b", undefined, String(c.rating)),
          el("span", "club-choice-name", c.name)
        );
        if (starters.has(c))
          row.append(el("small", "club-starter", "Titulaire"));
        row.onclick = () => showCard(c);
        list.append(row);
      }
      box.append(el("span", "opt-label", POS_GROUP[pos]), list);
    }
    return box;
  }

  // ---------- Club ----------

  function renderClub(s: ClubSave): void {
    const team = clubTeam(s);
    const cards = squadCards(s);
    const lineup = clubLineup(cards, s.formation, s.xi);
    const eleven = clubEleven(cards, s.formation, s.xi);
    const starters = new Set(eleven);

    // En-tête : écusson, nom, division et progression
    const head = el("div", "box club-head");
    const nameBtn = el("button", "club-name", s.name);
    nameBtn.type = "button";
    nameBtn.title = "Renommer le club";
    nameBtn.onclick = () => {
      const next = window.prompt("Nom du club", s.name)?.trim().slice(0, 24);
      if (next) commit({ ...s, name: next });
    };
    const top = s.division >= DIVISION_NAMES.length - 1;
    const progress = el("div", "club-progress");
    const bar = el("div", "club-bar");
    const fill = el("i");
    fill.style.width = `${top ? 100 : (s.wins / PROMOTION_WINS) * 100}%`;
    bar.append(fill);
    progress.append(
      bar,
      el(
        "small",
        undefined,
        top
          ? "Tu joues dans l’élite"
          : `${s.wins} / ${PROMOTION_WINS} victoires vers la montée`
      )
    );
    const info = el("div", "club-info");
    info.append(
      nameBtn,
      el("span", "club-div", DIVISION_NAMES[s.division]!),
      progress
    );
    head.append(
      badgeElement(team, 46),
      info,
      el("b", "club-coins", coinsText(s.coins))
    );

    const parts: HTMLElement[] = [head];
    if (welcome) {
      welcome = false;
      parts.push(
        el(
          "p",
          "club-welcome",
          "Ton club est fondé ! Voici ton effectif de départ ; ces joueurs rejoignent aussi ta collection."
        )
      );
    }

    parts.push(
      subnav(
        "Sections du club",
        [
          { id: "matches", label: "Matchs" },
          { id: "team", label: "Équipe" },
          { id: "crest", label: "Écusson" },
          { id: "kits", label: "Maillots" },
          { id: "friends", label: "Amis", badge: duel.waiting() },
        ],
        section,
        (id) => {
          section = id;
          openSlot = null;
          render();
        }
      )
    );

    // Adversaires de la division
    const opp = el("div", "box club-opponents");
    const [w, d, l] = (["win", "draw", "loss"] as const).map((r) =>
      reward(s.division, r)
    );
    const left = paidLeft(s, boosterDay(new Date()));
    opp.append(
      el("h3", undefined, `Adversaires · ${DIVISION_NAMES[s.division]}`),
      el("p", "club-gains", `Victoire +${w} · nul +${d} · défaite +${l} 🪙`),
      el(
        "p",
        `club-left${left === 0 ? " none" : ""}`,
        left > 0
          ? `Matchs payés restants : ${left} sur ${MATCHES_PER_DAY}`
          : `Tes ${MATCHES_PER_DAY} matchs payés sont joués : les prochains arrivent à midi. D’ici là, tes matchs sont amicaux, sans pièces ni victoire vers la montée.`
      )
    );
    opp.append(
      choices(
        "Lieu",
        [
          ["home", "🏠 Domicile"],
          ["away", "✈️ Extérieur"],
        ] as const,
        s.away ? "away" : "home",
        (v) => commit({ ...s, away: v === "away" })
      )
    );
    const list = el("div", "club-list");
    for (const t of [...DIVISIONS[s.division]!].sort(
      (a, b) =>
        teamLevel(a) - teamLevel(b) || a.name.localeCompare(b.name, "fr")
    )) {
      const row = el("div", "club-opp");
      const go = el("button", "club-play", "Jouer");
      go.type = "button";
      go.title = `Jouer contre ${t.name}`;
      go.onclick = () => {
        if (playing) return;
        playing = true;
        go.textContent = "En cours…";
        const choice: ClubChoice = {
          teamA: team,
          teamB: t,
          playersPerTeam: CLUB_PLAYERS,
          home: s.away ? 1 : 0,
          allowDraw: true,
          lineupA: lineup,
          formA: formationSlots(s.formation),
          kitA: clubKit(s, t, s.away),
          seed: randomSeed(),
        };
        // Un court instant pour que « En cours… » s'affiche avant le calcul
        setTimeout(() => {
          playing = false;
          playMatch(choice, s.division);
        }, 50);
      };
      row.append(
        crestImg(t, 22),
        el("span", "club-opp-name", t.name),
        el("small", "club-opp-level", `niv. ${teamLevel(t).toFixed(1)}`),
        go
      );
      list.append(row);
    }
    opp.append(list);

    const matches = el("div", "club-matches");
    if (report) matches.append(report);
    matches.append(opp);

    const kits = el("div", "box club-kit-box");
    kits.append(
      el("h3", undefined, "Maillots"),
      kitEditor(s, "kit", "Domicile"),
      kitEditor(s, "alt", "Extérieur"),
      el(
        "p",
        "club-hint",
        "À l’extérieur, si ton maillot ressemble trop à celui de l’équipe qui reçoit, tu joues dans l’autre."
      )
    );

    const team11 = el("div", "club-team");
    if (section === "team")
      team11.append(lineupBox(s, cards, eleven), squadBox(cards, starters));
    const content: Record<Section, () => HTMLElement> = {
      matches: () => matches,
      team: () => team11,
      crest: () => crestBox(s, team),
      kits: () => kits,
      friends: () => duel.element(s)!,
    };
    parts.push(content[section]());

    root.replaceChildren(...parts);
  }

  // Une autre fenêtre a modifié le club : on relit la sauvegarde
  window.addEventListener("storage", (e) => {
    if (e.key !== null && !e.key.includes("club") && !e.key.includes("friends"))
      return;
    save = loadClub(storage, known);
    render();
    for (const fn of listeners) fn();
  });

  // Les matchs payés reviennent à midi : l'écran resté ouvert se met à jour
  let shownDay = boosterDay(new Date());
  setInterval(() => {
    const day = boosterDay(new Date());
    if (day === shownDay) return;
    shownDay = day;
    render();
  }, 30_000);

  render();

  return {
    exists: () => save !== null,
    has: (id) => !!save?.squad.includes(id),
    coins: () => save?.coins ?? 0,
    recruit(c) {
      const next = save && recruitCard(save, c);
      if (!next) return false;
      commit(next);
      return true;
    },
    spend(price) {
      const next = save && spendCoins(save, price);
      if (!next) return false;
      commit(next);
      return true;
    },
    earn(amount) {
      if (save) commit({ ...save, coins: save.coins + amount });
    },
    onChange: (fn) => void listeners.push(fn),
    receiveDuel(text) {
      section = "friends";
      duel.receive(text);
    },
  };
}
