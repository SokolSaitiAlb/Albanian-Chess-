import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import {
  applyLegalMove,
  createInitialGame,
  getLegalMoves,
  getPositionStatus,
  isPromotionMove,
} from "./ChessService.ts";

test("creates a standard initial chess position with 20 legal moves", () => {
  const game = createInitialGame();
  assert.equal(game.fen(), new Chess().fen());
  assert.equal(getLegalMoves(game.fen()).length, 20);
});

test("returns legal moves for a selected square", () => {
  const game = createInitialGame();
  assert.equal(getLegalMoves(game.fen(), "e2").length, 2);
});

test("applies a legal move and returns FEN plus SAN", () => {
  const result = applyLegalMove(new Chess().fen(), "e2", "e4");
  assert.equal(result.san, "e4");
  assert.deepEqual(new Chess(result.fen).get("e4"), {
    color: "w",
    type: "p",
  });
});

test("rejects an illegal move", () => {
  assert.throws(() => applyLegalMove(new Chess().fen(), "e2", "e5"));
});

test("recognizes all four legal promotion choices", () => {
  const fen = "7k/P7/8/8/8/8/8/7K w - - 0 1";
  const promotions = getLegalMoves(fen, "a7").filter(isPromotionMove);
  assert.deepEqual(
    promotions.map((move) => move.promotion).sort(),
    ["b", "n", "q", "r"],
  );
});

test("reports checkmate status", () => {
  const foolMate =
    "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3";
  assert.match(getPositionStatus(foolMate), /Checkmate/);
});
