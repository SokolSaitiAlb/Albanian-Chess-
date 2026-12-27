import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  applyLegalMove,
  createInitialGame,
  getLegalMoves,
  getPositionStatus,
  isPromotionMove,
} from "./ChessService";

describe("ChessService", () => {
  it("creates a standard initial chess position", () => {
    const game = createInitialGame();
    expect(game.fen()).toBe(new Chess().fen());
    expect(getLegalMoves(game.fen())).toHaveLength(20);
  });

  it("returns legal moves for a selected square", () => {
    const game = createInitialGame();
    expect(getLegalMoves(game.fen(), "e2")).toHaveLength(2);
  });

  it("applies a legal move and returns FEN plus SAN", () => {
    const result = applyLegalMove(new Chess().fen(), "e2", "e4");
    expect(result.san).toBe("e4");
    expect(new Chess(result.fen).get("e4")).toEqual({
      color: "w",
      type: "p",
    });
  });

  it("rejects an illegal move", () => {
    expect(() => applyLegalMove(new Chess().fen(), "e2", "e5")).toThrow();
  });

  it("recognizes all four legal promotion choices", () => {
    const fen = "7k/P7/8/8/8/8/8/7K w - - 0 1";
    const promotions = getLegalMoves(fen, "a7").filter(isPromotionMove);
    expect(promotions.map((move) => move.promotion).sort()).toEqual([
      "b",
      "n",
      "q",
      "r",
    ]);
  });

  it("reports checkmate status", () => {
    const foolMate =
      "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
    expect(getPositionStatus(foolMate)).toContain("Checkmate");
  });
});
