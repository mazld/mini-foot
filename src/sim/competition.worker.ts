import {
  type CompetitionConfig,
  type Fixture,
  type MatchResult,
  playFixture,
} from "./competition";

/** Message envoyé au worker : un match à jouer. */
export interface PlayJob {
  fixture: Fixture;
  config: Pick<CompetitionConfig, "format" | "playersPerTeam" | "duration">;
}

/** Réponses du worker : nouvelles du match en cours, puis résultat. */
export type WorkerReply =
  | { type: "tick"; id: number; minute: number; score: [number, number] }
  | { type: "done"; id: number; result: MatchResult };

// Le worker joue les matchs un par un, sans affichage, et renvoie le résultat
const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<PlayJob>) => void) | null;
  postMessage(m: WorkerReply): void;
};
ctx.onmessage = (e) => {
  const { fixture, config } = e.data;
  const id = fixture.id;
  const result = playFixture(fixture, config, (minute, score) =>
    ctx.postMessage({ type: "tick", id, minute, score })
  );
  ctx.postMessage({ type: "done", id, result });
};
