/**
 * La tirelire commune : réviser la remplit, les jeux la dépensent.
 *
 * Ce fichier vient du dépôt la-recre (client/tirelire.ts). Il est copié tel quel
 * dans chaque app : on le modifie là-bas, puis `pnpm copier` le redistribue.
 */

/** Vide sur le site lui-même : il appelle sa propre adresse. */
export const ADRESSE_RECRE: string =
  import.meta.env.VITE_RECRE_URL ?? "https://la-recre.netlify.app";

export type Source = "bac-maths" | "bac-francais";
export type Offre = {
  titre: string;
  detail?: string;
  pieces: number;
  /** Appelée une fois les pièces débitées. */
  livrer: () => void;
};

type Reponse<T> = ({ ok: true } & T) | { ok: false; raison: Raison };
type Raison = "inconnu" | "insuffisant" | "reseau";

const CLE_CODE = "tirelire:code";
const CLE_APPAREIL = "tirelire:appareil";
const CLE_GAINS = "tirelire:gains";
const FORMAT = /^[a-z]{3,12}-\d{3}$/;

const lire = (cle: string): string | null => {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
};
const ecrire = (cle: string, valeur: string): void => {
  try {
    localStorage.setItem(cle, valeur);
  } catch {
    // Navigation privée : valable pour cette visite seulement.
  }
};

let codeCourant = lire(CLE_CODE);
const abonnes = new Set<() => void>();

export const code = (): string | null => codeCourant;

/** « Tigre 482 » et « tigre-482 » désignent la même tirelire. */
export const normaliser = (saisie: string): string | null => {
  const propre = saisie
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
  return FORMAT.test(propre) ? propre : null;
};

export const surChangement = (abonne: () => void): (() => void) => {
  abonnes.add(abonne);
  return () => void abonnes.delete(abonne);
};

export const choisirCode = (nouveau: string): void => {
  if (nouveau === codeCourant) return;
  codeCourant = nouveau;
  ecrire(CLE_CODE, nouveau);
  for (const abonne of abonnes) abonne();
};

/** Le site vitrine ouvre les apps avec `#tirelire=tigre-482` : on retient le code. */
export const accueillirCode = (): void => {
  const recu = /^#tirelire=([a-z]+-\d+)$/.exec(location.hash)?.[1];
  if (!recu) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  const propre = normaliser(recu);
  if (propre) choisirCode(propre);
};

const identifiant = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, "0")
  ).join("");

const appareil = (): string => {
  const connu = lire(CLE_APPAREIL);
  if (connu) return connu;
  const nouveau = identifiant();
  ecrire(CLE_APPAREIL, nouveau);
  return nouveau;
};

const appeler = async <T>(
  chemin: string,
  method: "GET" | "POST",
  corps?: unknown
): Promise<Reponse<T>> => {
  try {
    const reponse = await fetch(`${ADRESSE_RECRE}/api/tirelires${chemin}`, {
      method,
      ...(corps === undefined ? {} : { body: JSON.stringify(corps) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (reponse.status === 404) return { ok: false, raison: "inconnu" };
    if (reponse.status === 409) return { ok: false, raison: "insuffisant" };
    if (!reponse.ok) return { ok: false, raison: "reseau" };
    return { ok: true, ...((await reponse.json()) as T) };
  } catch {
    return { ok: false, raison: "reseau" };
  }
};

export const creer = () => appeler<{ code: string; solde: number }>("", "POST");

export const consulter = (c: string) =>
  appeler<{ solde: number }>(`/${c}`, "GET");

/**
 * Déclare tout ce que l’app a rapporté depuis le début, sans compter les achats.
 * C’est un total : l’envoyer deux fois ne paie pas deux fois. Hors ligne, il
 * repart à la prochaine ouverture.
 */
export const declarerGains = async (
  source: Source,
  total: number
): Promise<void> => {
  const c = codeCourant;
  if (!c || total <= 0) return;
  const envoi = `${c} ${source} ${total}`;
  if (lire(CLE_GAINS) === envoi) return;
  const { ok } = await appeler(`/${c}/gains`, "POST", {
    source,
    appareil: appareil(),
    total,
  });
  if (ok) ecrire(CLE_GAINS, envoi);
};

/** Le même identifiant à chaque essai : une réponse perdue ne débite pas deux fois. */
const depenser = async (
  pieces: number
): Promise<Reponse<{ solde: number }>> => {
  const c = codeCourant;
  if (!c) return { ok: false, raison: "inconnu" };
  const id = identifiant();
  let reponse: Reponse<{ solde: number }> = { ok: false, raison: "reseau" };
  for (let essai = 0; essai < 3; essai++) {
    reponse = await appeler(`/${c}/depenses`, "POST", { id, pieces });
    if (reponse.ok || reponse.raison !== "reseau") break;
  }
  return reponse;
};

const STYLE = `
.tirelire{margin:auto;border:0;border-radius:20px;padding:0;width:min(26rem,calc(100vw - 2rem));max-height:85dvh;background:#fffaf0;color:#2b2118;font:16px/1.45 system-ui,sans-serif;box-shadow:0 24px 60px #0006}
.tirelire::backdrop{background:#0009}
.tirelire *{box-sizing:border-box}
.tirelire-corps{padding:1.25rem;display:grid;gap:.85rem}
.tirelire h2{margin:0;font:700 1.35rem/1.2 system-ui,sans-serif;color:inherit}
.tirelire p{margin:0;color:inherit}
.tirelire-solde{font-size:2rem;font-weight:800;font-variant-numeric:tabular-nums}
.tirelire ul{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}
.tirelire button,.tirelire a,.tirelire input{min-height:48px;border-radius:12px;font:600 1rem system-ui,sans-serif}
.tirelire button{border:0;padding:.6rem .9rem;background:#7a3e12;color:#fff;cursor:pointer}
.tirelire button:disabled{background:#e6dccb;color:#6b5d4d;opacity:1;cursor:default}
.tirelire button.offre{display:flex;justify-content:space-between;align-items:center;gap:1rem;width:100%;text-align:left}
.tirelire button.offre small{display:block;font-weight:400}
.tirelire button.offre b{white-space:nowrap}
.tirelire button.fermer{background:none;color:#7a3e12;box-shadow:inset 0 0 0 2px #d9c7ad}
.tirelire form{display:grid;grid-template-columns:1fr auto;gap:.5rem}
.tirelire input{border:2px solid #b89b78;background:#fff;color:#2b2118;padding:0 .8rem;min-width:0}
.tirelire a{display:inline-flex;align-items:center;color:#7a3e12}
.tirelire :focus-visible{outline:3px solid #2468c8;outline-offset:2px}
`;

const el = <K extends keyof HTMLElementTagNameMap>(
  nom: K,
  texte = "",
  classe = ""
): HTMLElementTagNameMap[K] => {
  const noeud = document.createElement(nom);
  noeud.textContent = texte;
  if (classe) noeud.className = classe;
  return noeud;
};

const pluriel = (n: number): string =>
  `${n.toLocaleString("fr-FR")} pièce${n > 1 ? "s" : ""}`;

const MESSAGES: Record<Raison, string> = {
  inconnu: "Ce code n’existe pas. Vérifie-le sur La Récré.",
  insuffisant: "Il te manque des pièces. Une petite révision ?",
  reseau: "La tirelire ne répond pas. Vérifie ta connexion et réessaie.",
};

/**
 * Ouvre la tirelire par-dessus l’app. Sans offre (apps de révision), elle
 * montre seulement le solde. `offres` est relue après chaque achat.
 */
export const ouvrirTirelire = (
  intro: string,
  offres: () => Offre[] = () => []
): void => {
  const boite = el("dialog", "", "tirelire");
  const style = el("style", STYLE);
  const corps = el("div", "", "tirelire-corps");
  const titre = el("h2", "Ta tirelire");
  titre.id = "tirelire-titre";
  boite.setAttribute("aria-labelledby", titre.id);
  const message = el("p");
  message.setAttribute("role", "status");
  const fermer = el("button", "Fermer", "fermer");
  fermer.type = "button";
  fermer.onclick = () => boite.close();
  // Les jeux écoutent le clavier : les touches d’ici ne les regardent pas.
  for (const type of ["keydown", "keyup"] as const)
    boite.addEventListener(type, (e) => e.stopPropagation());
  boite.onclick = (e) => {
    if (e.target === boite) boite.close();
  };
  boite.onclose = () => boite.remove();

  const demanderCode = () => {
    const formulaire = el("form");
    const champ = el("input");
    champ.placeholder = "tigre-482";
    champ.setAttribute("aria-label", "Ton code");
    champ.autocapitalize = "none";
    champ.autocomplete = "off";
    formulaire.append(champ, el("button", "Valider"));
    formulaire.onsubmit = async (e) => {
      e.preventDefault();
      const saisi = normaliser(champ.value);
      if (!saisi) {
        message.textContent = "Un code ressemble à « tigre-482 ».";
        return;
      }
      message.textContent = "Un instant…";
      const reponse = await consulter(saisi);
      if (!reponse.ok) {
        message.textContent = MESSAGES[reponse.raison];
        return;
      }
      message.textContent = "";
      choisirCode(saisi);
      montrerSolde(reponse.solde);
    };
    const lien = el("a", "Créer ma tirelire sur La Récré");
    lien.href = ADRESSE_RECRE;
    lien.target = "_blank";
    lien.rel = "noopener";
    corps.replaceChildren(
      titre,
      el("p", intro),
      el("p", "Entre ton code pour la retrouver ici."),
      formulaire,
      message,
      lien,
      fermer
    );
  };

  const montrerSolde = (solde: number) => {
    const liste = el("ul");
    const boutons: HTMLButtonElement[] = [];
    for (const offre of offres()) {
      const bouton = el("button", "", "offre");
      bouton.type = "button";
      const texte = el("span", offre.titre);
      if (offre.detail) texte.append(el("small", offre.detail));
      bouton.append(texte, el("b", pluriel(offre.pieces)));
      bouton.disabled = offre.pieces > solde;
      bouton.onclick = async () => {
        for (const b of boutons) b.disabled = true;
        message.textContent = "Un instant…";
        const reponse = await depenser(offre.pieces);
        if (reponse.ok) offre.livrer();
        message.textContent = reponse.ok
          ? `C’est fait : ${offre.titre}.`
          : MESSAGES[reponse.raison];
        montrerSolde(reponse.ok ? reponse.solde : solde);
      };
      boutons.push(bouton);
      const ligne = el("li");
      ligne.append(bouton);
      liste.append(ligne);
    }
    const changer = el("button", `Changer de code (${codeCourant})`, "fermer");
    changer.type = "button";
    changer.onclick = () => {
      message.textContent = "";
      demanderCode();
    };
    corps.replaceChildren(
      titre,
      el("p", pluriel(solde), "tirelire-solde"),
      el("p", intro),
      ...(boutons.length > 0 ? [liste] : []),
      message,
      changer,
      fermer
    );
  };

  boite.append(style, corps);
  document.body.append(boite);
  demanderCode();
  boite.showModal();
  if (codeCourant) {
    corps.replaceChildren(titre, message, fermer);
    message.textContent = "On compte les pièces…";
    void consulter(codeCourant).then((reponse) => {
      if (reponse.ok) {
        message.textContent = "";
        montrerSolde(reponse.solde);
      } else {
        message.textContent = MESSAGES[reponse.raison];
        if (reponse.raison === "inconnu") demanderCode();
      }
    });
  }
};
