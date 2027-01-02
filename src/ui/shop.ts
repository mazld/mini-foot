/**
 * Onglet « Boutique » : des packs de cartes payés avec les pièces du club, un par rareté.
 * Les cartes rejoignent la collection, comme celles du booster du jour.
 */
import { mulberry32, randomSeed } from "../core/random";
import { RARITIES, RARITY_LABEL } from "../sim/cards";
import { PACKS, type Pack, drawPack, packAvailable } from "../sim/packs";
import type { ClubApi } from "./club";
import type { CollectionApi } from "./collection";
import type { Cue } from "./cues";
import { byId } from "./dom";
import { openPack } from "./effects";
import { revealCards } from "./reveal";
import { ouvrirTirelire } from "../tirelire";

/** Ce que vaut au club une pièce de la tirelire commune, gagnée en révisant. */
const COINS_PER_PIECE = 5;
const TIRELIRE_PACKS = [20, 60, 180, 600];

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

const button = (
  cls: string,
  text: string,
  onClick: () => void
): HTMLButtonElement => {
  const b = el("button", cls, text);
  b.type = "button";
  b.onclick = onClick;
  return b;
};

const number = (n: number): string => n.toLocaleString("fr-FR");
const percent = (x: number): string =>
  `${(x * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

function packElement(p: Pack): HTMLElement {
  const pack = el("div", `pack p-${p.id}`);
  const foil = el("span", "pack-foil");
  foil.append(
    el("span", "pack-logo", "⚽"),
    el("b", undefined, p.name),
    el("small", undefined, `${p.size} cartes`)
  );
  pack.append(foil, el("span", "pack-tear"));
  return pack;
}

export function initShop(
  play: (cue: Cue) => void,
  club: ClubApi,
  collection: CollectionApi,
  goTab: (tab: "club" | "cards") => void
): void {
  const section = byId("shop");
  const root = byId("shopRoot");
  /** Ouverture en cours : on ne redessine pas la boutique par-dessus. */
  let opening = false;

  /** Pourquoi ce pack ne peut pas être acheté (vide s'il peut l'être). */
  function refusal(p: Pack): string {
    if (!packAvailable(p, collection.owned()))
      return `Plus assez de cartes ${RARITY_LABEL[p.id]} à découvrir`;
    if (!club.exists()) return "Il faut un club";
    const missing = p.price - club.coins();
    return missing > 0 ? `Il te manque ${number(missing)} 🪙` : "";
  }

  function item(p: Pack): HTMLElement {
    const box = el("article", "shop-item");
    box.setAttribute("aria-label", p.name);
    const odds = el("ul", "shop-odds");
    odds.append(el("li", undefined, `1 carte ${RARITY_LABEL[p.id]} garantie`));
    for (const r of RARITIES)
      if (p.odds[r] > 0)
        odds.append(
          el("li", undefined, `${RARITY_LABEL[r]} : ${percent(p.odds[r])}`)
        );
    const why = refusal(p);
    const buy = button("primary", `${number(p.price)} 🪙`, () => void open(p));
    buy.setAttribute(
      "aria-label",
      `Acheter le ${p.name} pour ${number(p.price)} pièces`
    );
    buy.disabled = why !== "";
    box.append(packElement(p), odds, buy, el("small", "shop-why", why));
    return box;
  }

  function render(): void {
    if (opening) return;
    const head = el("div", "shop-head");
    head.append(
      el("h2", undefined, "Boutique"),
      el(
        "p",
        undefined,
        "Uniquement des cartes que tu n’as pas encore. Les pourcentages sont les chances par carte, hors carte garantie."
      )
    );
    const grid = el("div", "shop-grid");
    grid.append(...PACKS.map(item));
    root.replaceChildren(head);
    if (!club.exists()) {
      const found = el("div", "shop-found");
      found.append(
        el(
          "span",
          undefined,
          "Fonde ton club pour gagner des pièces : 200 offertes au départ."
        ),
        button("primary", "Fonder mon club", () => goTab("club"))
      );
      root.append(found);
    } else root.append(tirelire());
    root.append(grid);
  }

  /** Les révisions du bac paient aussi les packs. */
  function tirelire(): HTMLElement {
    const box = el("div", "shop-found");
    box.append(
      el(
        "span",
        undefined,
        "Tes révisions du bac valent des pièces pour ton club."
      ),
      button("primary", "Ouvrir ma tirelire", () =>
        ouvrirTirelire(
          "Échange les pièces gagnées en révisant contre des pièces pour ton club.",
          () =>
            TIRELIRE_PACKS.map((pieces) => ({
              titre: `${number(pieces * COINS_PER_PIECE)} 🪙 pour ton club`,
              pieces,
              livrer: () => {
                club.earn(pieces * COINS_PER_PIECE);
                render();
              },
            }))
        )
      )
    );
    return box;
  }

  async function open(p: Pack): Promise<void> {
    if (opening || refusal(p)) return;
    opening = true;
    // Payé et enregistré tout de suite : recharger la page ne rembourse pas et ne retire pas d'autres cartes
    const drawn = drawPack(mulberry32(randomSeed()), p, collection.owned());
    if (!club.spend(p.price)) {
      opening = false;
      return render();
    }
    const saved = collection.addCards(drawn);

    const stage = el("div", "pack-stage");
    const pack = packElement(p);
    stage.append(pack);
    root.replaceChildren(stage);
    window.scrollTo(0, 0);
    await openPack(pack, root, p.id, play);

    revealCards(root, drawn, play, saved, (actions, msg) => {
      opening = false;
      actions.append(
        button("primary", "Retour à la boutique", render),
        button("ghost", "Voir dans l’album", () => {
          collection.showLatest();
          goTab("cards");
        })
      );
      if (saved)
        msg.textContent =
          "Les cartes rejoignent ta collection. Recrute-les dans ton club avec tes pièces.";
    });
  }

  // Les pièces ou la collection ont pu changer depuis la dernière visite
  section.addEventListener("shop:show", render);
  render();
}
