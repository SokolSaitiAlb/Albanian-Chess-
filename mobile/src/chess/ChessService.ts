import { Chess, type Move, type Square } from "chess.js";

export type ChessSnapshot = {
  fen: string;
  san: string;
};

export function createInitialGame(): Chess {
  return new Chess();
}

export function getLegalMoves(fen: string, square?: Square): Move[] {
  const game = new Chess(fen);
  return game.moves({
    verbose: true,
    ...(square ? { square } : {}),
  });
}

export function applyLegalMove(
  fen: string,
  from: Square,
  to: Square,
  promotion: "q" | "r" | "b" | "n" = "q",
): ChessSnapshot {
  const game = new Chess(fen);
  const move = game.move({ from, to, promotion });
  return { fen: game.fen(), san: move.san };
}

export function getPositionStatus(fen: string): string {
  const game = new Chess(fen);

  if (game.isCheckmate()) {
    return `Checkmate — ${game.turn() === "w" ? "Black" : "White"} wins.`;
  }
  if (game.isStalemate()) return "Draw — stalemate.";
  if (game.isThreefoldRepetition()) return "Draw — threefold repetition.";
  if (game.isInsufficientMaterial()) return "Draw — insufficient material.";
  if (game.isDraw()) return "Draw.";
  if (game.isCheck()) {
    return `${game.turn() === "w" ? "White" : "Black"} to move — check.`;
  }
  return `${game.turn() === "w" ? "White" : "Black"} to move.`;
}

export function isPromotionMove(move: Move): boolean {
  return move.flags.includes("p");
}
