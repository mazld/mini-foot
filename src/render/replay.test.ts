import { describe, expect, it } from "vitest";
import { testMatch } from "../test/helpers";
import { step } from "../sim/match";
import {
  FPS,
  REPLAY_AFTER,
  REPLAY_SPEED,
  Recorder,
  advanceReplay,
  frameAt,
  replayLength,
  replayView,
  snapshot,
} from "./replay";

const DT = 1 / 60;

describe("ralentis des buts", () => {
  it("l’enregistrement ne garde que les dernières secondes de jeu", () => {
    const S = testMatch();
    const rec = new Recorder(30);
    for (let i = 0; i < 100; i++) {
      step(S, DT);
      rec.record(S);
    }
    expect(rec.size).toBe(30);
    expect(rec.last(0.25)).toHaveLength(Math.ceil(0.25 * FPS));
    rec.clear();
    expect(rec.size).toBe(0);
  });

  it("une image est une copie : le match qui continue ne la modifie pas", () => {
    const S = testMatch();
    const f = snapshot(S);
    const x = f.players[0]!.x;
    S.players[0]!.x += 100;
    expect(f.players[0]!.x).toBe(x);
  });

  it("entre deux images, joueurs et ballon sont à mi-chemin", () => {
    const S = testMatch();
    const a = snapshot(S);
    S.players[0]!.x += 10;
    S.ball.x += 20;
    const b = snapshot(S);
    const mid = frameAt([a, b], 0.5);
    expect(mid.players[0]!.x).toBeCloseTo(a.players[0]!.x + 5);
    expect(mid.ball.x).toBeCloseTo(a.ball.x + 10);
    expect(frameAt([a, b], 5)).toBe(b);
  });

  it("le ralenti dure le temps prévu, puis s’arrête", () => {
    const S = testMatch();
    const frames = Array.from({ length: 120 }, () => snapshot(S));
    const r = { frames, t: 0 };
    expect(replayLength(r)).toBe(119 + REPLAY_AFTER * FPS);
    const seconds = replayLength(r) / FPS / REPLAY_SPEED;
    expect(advanceReplay(r, seconds * 0.9)).toBe(true);
    expect(advanceReplay(r, seconds * 0.2)).toBe(false);
  });

  it("la vue du ralenti rend le porteur de l’image et masque les annonces", () => {
    const S = testMatch();
    S.banner = "BUT !";
    const f = snapshot(S);
    const v = replayView(S, f);
    expect(v.banner).toBeNull();
    expect(v.players).toBe(f.players);
    if (f.owner >= 0) expect(v.ball.owner).toBe(f.players[f.owner]);
  });
});
