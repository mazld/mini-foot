/**
 * Le style d'un but : d'où il a été frappé, comment l'action a été construite.
 * Le moteur n'en garde rien ; on regarde le match pas à pas (sans le modifier) pour le relever.
 */
import { hyp } from "../core/math";
import { F, goalX } from "./field";
import type { MatchState, Player, Side } from "./types";

/** Mètres par unité de terrain (le terrain fait 105 m de long). */
export const PX_PER_M = F.w / 105;

export interface GoalStyle {
  /** Distance du tir au but, en mètres. */
  dist: number;
  /** Passes de l'équipe dans l'action, avant le tir. */
  passes: number;
  /** Distance parcourue ballon au pied par le buteur juste avant de tirer, en mètres. */
  carry: number;
  /** Tir de la tête (ou de volée) : le ballon était en l'air. */
  header: boolean;
  /** Lob par-dessus le gardien. */
  lob: boolean;
  /** Coup franc direct. */
  freeKick: boolean;
  /** L'action vient d'un corner. */
  corner: boolean;
  /** Durée de l'action, du gain du ballon au but, en secondes de jeu. */
  move: number;
}

/** Ballon assez haut pour être joué de la tête. */
const HEAD_Z = 8;
/** Vitesse verticale d'un lob (les tirs ordinaires décollent beaucoup moins). */
const LOB_VZ = 120;
const KICK_MIN_SPEED = 150;
const KICK_MIN_CHANGE = 100;

interface Shot {
  by: Player;
  x: number;
  y: number;
  header: boolean;
  lob: boolean;
  carry: number;
  passes: number;
  freeKick: boolean;
}

/** Suit le match pas à pas et décrit chaque but marqué. */
export class GoalWatcher {
  /** Un style par but de `S.goals`, dans le même ordre. */
  readonly styles: GoalStyle[] = [];
  private team: Side | null = null;
  private passes = 0;
  private start = 0;
  private corner = false;
  private freeKickBy: Player | null = null;
  private carrier: Player | null = null;
  private carry = 0;
  private carrierAt = { x: 0, y: 0 };
  private shot: Shot | null = null;
  private before = {
    vx: 0,
    vy: 0,
    z: 0,
    goals: 0,
    restart: null as MatchState["restart"],
    owner: null as Player | null,
    last: null as Player | null,
  };
  /** Passes relevées (pour vérifier la détection contre le compteur du moteur). */
  passCount: [number, number] = [0, 0];

  /** À appeler avant chaque pas de simulation. */
  watch(S: MatchState): void {
    const b = S.ball;
    this.before = {
      vx: b.vx,
      vy: b.vy,
      z: b.z,
      goals: S.goals.length,
      restart: S.restart,
      owner: b.owner,
      last: b.last,
    };
  }

  /** À appeler après chaque pas de simulation. */
  seen(S: MatchState): void {
    const b = S.ball;
    const was = this.before;
    // Remise en jeu : une nouvelle action commence, pour l'équipe qui a le ballon
    if (S.restart && S.restart !== was.restart) {
      this.newMove(S, S.restart.team);
      this.corner = S.restart.kind === "corner";
      this.freeKickBy =
        S.restart.kind === "freekick" && !S.restart.indirect
          ? S.restart.taker
          : null;
    }
    // Course ballon au pied
    if (b.owner) {
      if (b.owner !== this.carrier) {
        this.carrier = b.owner;
        this.carry = 0;
      } else
        this.carry += hyp(
          b.owner.x - this.carrierAt.x,
          b.owner.y - this.carrierAt.y
        );
      this.carrierAt = { x: b.owner.x, y: b.owner.y };
      if (b.owner.team !== this.team) this.newMove(S, b.owner.team);
    }
    // Frappe : passe ou tir
    // (le ballon quitte le pied du porteur, change de dernier joueur, ou repart d'un coup après une déviation)
    const kicked =
      !b.owner &&
      !!b.last &&
      (was.owner !== null ||
        b.last !== was.last ||
        (hyp(b.vx, b.vy) >= KICK_MIN_SPEED &&
          hyp(b.vx - was.vx, b.vy - was.vy) >= KICK_MIN_CHANGE));
    if (kicked && b.last) {
      const p = b.last;
      if (p.team !== this.team) this.newMove(S, p.team);
      if (b.kind === "shot") {
        this.shot = {
          by: p,
          x: b.x,
          y: b.y,
          header: was.z > HEAD_Z,
          lob: b.vz > LOB_VZ,
          carry: this.carrier === p ? this.carry : 0,
          passes: this.passes,
          freeKick: this.freeKickBy === p && this.passes === 0,
        };
      } else if (b.kind === "pass") {
        this.passes++;
        this.passCount[p.team]++;
      }
      this.freeKickBy = null;
      this.carrier = null;
    }
    if (S.goals.length > was.goals) {
      const s = this.shot;
      const g = S.goals[S.goals.length - 1]!;
      const scorer = s && s.by.team === g.team ? s : null;
      this.styles.push({
        dist: scorer
          ? Math.round(
              (hyp(goalX(g.team) - scorer.x, F.cy - scorer.y) / PX_PER_M) * 10
            ) / 10
          : 0,
        passes: scorer ? scorer.passes : 0,
        carry: scorer ? Math.round((scorer.carry / PX_PER_M) * 10) / 10 : 0,
        header: !!scorer?.header,
        lob: !!scorer?.lob,
        freeKick: !!scorer?.freeKick,
        corner: this.corner && this.team === g.team,
        move: Math.round((S.time - this.start) * 10) / 10,
      });
      this.shot = null;
      this.team = null;
    }
  }

  private newMove(S: MatchState, team: Side): void {
    this.team = team;
    this.passes = 0;
    this.start = S.time;
    this.corner = false;
    this.freeKickBy = null;
    this.shot = null;
  }
}
