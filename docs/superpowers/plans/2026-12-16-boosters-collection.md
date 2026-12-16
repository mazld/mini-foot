# Boosters et collection — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un onglet « Collection » avec un booster gratuit par jour (8 cartes uniques) et un album des cartes obtenues.

**Architecture:** logique pure et testée dans `src/sim/cards.ts` (catalogue, notes, raretés) et `src/sim/booster.ts` (tirage, jour) ; sauvegarde dans `src/ui/storage.ts` ; rendu des cartes dans `src/ui/card.ts` ; écran dans `src/ui/collection.ts`, branché par `src/main.ts`.

**Tech Stack:** TypeScript, Vite, Vitest, CSS 3D. Aucune dépendance nouvelle.

**Spec:** `docs/superpowers/specs/2026-12-16-boosters-collection-design.md`

## Global Constraints

- Une carte par joueur, identifiée par `normName(name)` ; jamais de doublon.
- Note de 40 à 99, déterministe.
- Raretés visées : Bronze ~45 %, Argent ~35 %, Or ~18 %, Légende ~2 %.
- Booster : 8 cartes, au moins une Argent ou mieux ; chances 60/28/10/2 %.
- Un booster par jour local, sans cumul ; disponible tout de suite au premier passage.
- Collection en `localStorage`, lecture tolérante.
- Textes de l'interface en français ; `prefers-reduced-motion` respecté ; mode muet respecté.

## Review Focus

- Collection complète ou rareté épuisée : le booster prend la rareté voisine, et rend moins de 8 cartes s'il n'en reste plus.
- Sauvegarde abîmée, ancienne ou désignant un joueur disparu : ignorée sans planter.
- Changement de jour pendant que l'onglet est ouvert : le compte à rebours débloque le booster.
- Rechargement pendant l'animation : les cartes tirées sont déjà enregistrées.
- Écran de téléphone : 8 cartes lisibles sans débordement horizontal.

---

### Task 1: Catalogue, notes et raretés

**Files:** Create `src/sim/cards.ts`, `src/sim/cards.test.ts`

**Interfaces — Produces:**
- `type Rarity = 'bronze' | 'silver' | 'gold' | 'legend'`, `RARITIES: readonly Rarity[]`, `RARITY_LABEL: Record<Rarity, string>`
- `interface PlayerCard { id: string; name: string; pos: Position; team: string; nation?: string; nat?: string; rating: number; rarity: Rarity; price: number; stats: [string, number][] }` (`team` = club, ou sélection s'il n'a pas de club ; `nation` = id de la sélection s'il en a une)
- `CATALOG: readonly PlayerCard[]`, `cardById(id): PlayerCard | undefined`
- `playerRating(name, pos, st: Stats): number`

- [ ] Tests : note déterministe et dans [40, 99] ; pas deux cartes de même `id` ; un joueur de club et de sélection n'a qu'une carte rattachée au club avec `nation` ; parts des raretés dans le catalogue à ±5 points des cibles, Légendes entre 1 et 3 % ; carte de meilleure note d'un club de top niveau > meilleure note d'un club de Ligue 2 ; prix croissant avec la note.
- [ ] Implémenter ; seuils de rareté par quantiles du catalogue réel (calculés une fois au chargement).
- [ ] `pnpm test` vert.

### Task 2: Tirage du booster et sauvegarde

**Files:** Create `src/sim/booster.ts`, `src/sim/booster.test.ts` ; Modify `src/ui/storage.ts`, `src/ui/storage.test.ts`

**Interfaces — Consumes:** Task 1. **Produces:**
- `BOOSTER_SIZE = 8`, `drawBooster(rng: Rng, owned: ReadonlySet<string>, catalog = CATALOG): PlayerCard[]`
- `dayKey(d: Date): string` (« AAAA-MM-JJ » local), `boosterReady(lastDay: string | null, now: Date): boolean`, `msUntilNextBooster(now: Date): number`
- `interface CollectionSave { owned: Record<string, number>; lastBooster: string | null }` (valeur = horodatage d'obtention), `loadCollection(storage)`, `saveCollection(storage, s)`

- [ ] Tests : 8 cartes distinctes, aucune déjà possédée, au moins une ≥ Argent ; sur 2 000 tirages, Légende < 5 % des cartes ; rareté épuisée → rareté voisine ; catalogue presque complet → moins de 8 cartes, catalogue complet → [] ; `boosterReady` faux le même jour, vrai le lendemain et si `null` ; `msUntilNextBooster` > 0 et ≤ 24 h ; sauvegarde relue à l'identique, JSON invalide / types faux / ids inconnus ignorés.
- [ ] Implémenter, `pnpm test` vert.

### Task 3: Cartes, ouverture et album

**Files:** Create `src/ui/card.ts`, `src/ui/collection.ts` ; Modify `index.html`, `src/main.ts`, `src/style.css`, `src/ui/cues.ts`/`sound.ts` (son de révélation `reveal`), `README.md`

**Interfaces — Consumes:** Tasks 1–2, `crestImg`, `flagElement`, `kitElement`, `initSound().play`. **Produces:** `cardElement(c: PlayerCard, opts?: { locked?: boolean; tilt?: boolean }): HTMLElement`, `initCollection(play: (cue: Cue) => void): void`.

- [ ] Bouton `#modeCards` « 🃏 Collection » et `<section id="cards">` ; vue `'cards'` dans `show()`.
- [ ] Carte : cadre par rareté, note + poste, maillot stylisé, écusson et drapeau, nom, six notes, prix ; verrouillée = niveaux de gris + cadenas ; inclinaison 3D à la souris, reflet sur Or et Légende.
- [ ] Ouverture : booster fermé, clic, cartes face cachée retournées une à une (rares en dernier), « Tout révéler », compte à rebours ensuite ; sauvegarde avant l'animation ; mouvement réduit = révélation directe.
- [ ] Album : compteurs global et par rareté, filtres championnat / équipe / nationalité / poste / rareté, tris note / nom / équipe / date ; carte agrandie au clic.
- [ ] Vérification navigateur (ordinateur et téléphone, thème clair et sombre, muet) ; `pnpm typecheck`, `pnpm test`, `pnpm build`.
