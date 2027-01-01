import type { Fixture } from "../sim/competition";
import type { PlayJob, WorkerReply } from "../sim/competition.worker";

/** Nombre de workers : tous les cœurs sauf un, pour que la page reste fluide. */
export const poolSize = (): number =>
  Math.max(1, Math.min(12, (navigator.hardwareConcurrency || 4) - 1));

/**
 * Groupe de Web Workers qui jouent les matchs en parallèle.
 * `next()` fournit le prochain match à jouer (ou null s'il n'y en a pas pour l'instant).
 */
export class MatchPool {
  private workers: Worker[] = [];
  private busy = new Set<Worker>();
  private stopped = false;

  constructor(
    private readonly config: PlayJob["config"],
    private readonly next: () => Fixture | null,
    private readonly onReply: (r: WorkerReply) => void,
    size = poolSize()
  ) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(
        new URL("../sim/competition.worker.ts", import.meta.url),
        { type: "module" }
      );
      w.onmessage = (e: MessageEvent<WorkerReply>) => {
        if (this.stopped) return;
        if (e.data.type === "done") this.busy.delete(w);
        this.onReply(e.data);
        this.fill();
      };
      this.workers.push(w);
    }
  }

  get size(): number {
    return this.workers.length;
  }

  /** Donne un match à chaque worker libre. */
  fill(): void {
    for (const w of this.workers) {
      if (this.stopped || this.busy.has(w)) continue;
      const f = this.next();
      if (!f) return;
      this.busy.add(w);
      w.postMessage({ fixture: f, config: this.config } satisfies PlayJob);
    }
  }

  get idle(): boolean {
    return this.busy.size === 0;
  }

  /** Arrête tout (les matchs en cours sont abandonnés). */
  stop(): void {
    this.stopped = true;
    for (const w of this.workers) w.terminate();
    this.busy.clear();
  }
}
