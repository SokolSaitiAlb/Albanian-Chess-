import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Chess, type Square } from "chess.js";
import { ChessScene3D } from "./src/renderer/ChessScene3D";
import {
  applyLegalMove,
  createInitialGame,
  getLegalMoves,
  getPositionStatus,
  isPromotionMove,
} from "./src/chess/ChessService";

const FILES = "abcdefgh";
const PIECES: Record<string, string> = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟︎",
};
const PROMOTIONS = ["q", "r", "b", "n"] as const;
const PROMOTION_LABELS: Record<(typeof PROMOTIONS)[number], string> = {
  q: "Queen", r: "Rook", b: "Bishop", n: "Knight",
};

function squareAt(file: number, row: number): Square {
  return `${FILES[file]}${8 - row}` as Square;
}

export default function App() {
  const [fen, setFen] = useState(() => createInitialGame().fen());
  const [snapshots, setSnapshots] = useState<string[]>([]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const game = useMemo(() => new Chess(fen), [fen]);
  const legalMoves = useMemo(
    () => (selected ? getLegalMoves(fen, selected) : []),
    [fen, selected],
  );
  const legalTargets = new Set(legalMoves.map((move) => move.to));
  const status = getPositionStatus(fen);
  const finished = game.isGameOver();
  const history = game.history();

  function commitMove(from: Square, to: Square, promotion: "q" | "r" | "b" | "n" = "q") {
    try {
      const result = applyLegalMove(fen, from, to, promotion);
      setSnapshots((current) => [...current, fen]);
      setFen(result.fen);
      setSelected(null);
      setPendingPromotion(null);
    } catch {
      setSelected(null);
      setPendingPromotion(null);
    }
  }

  function onSquarePress(square: Square) {
    if (finished || pendingPromotion) return;

    if (selected && legalTargets.has(square)) {
      const candidate = legalMoves.find((move) => move.to === square);
      if (candidate && isPromotionMove(candidate)) {
        setPendingPromotion({ from: selected, to: square });
      } else {
        commitMove(selected, square);
      }
      return;
    }

    const piece = game.get(square);
    if (piece && piece.color === game.turn()) {
      setSelected(square);
    } else {
      setSelected(null);
    }
  }

  function restart() {
    setFen(createInitialGame().fen());
    setSnapshots([]);
    setSelected(null);
    setPendingPromotion(null);
  }

  function undo() {
    const previous = snapshots[snapshots.length - 1];
    if (!previous) return;
    setFen(previous);
    setSnapshots((current) => current.slice(0, -1));
    setSelected(null);
    setPendingPromotion(null);
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Text style={styles.brandMark}>♜</Text>
            <View>
              <Text style={styles.brand}>SHAH SHQIP</Text>
              <Text style={styles.tagline}>THE ART OF STRATEGY</Text>
            </View>
          </View>
          <Text style={styles.prototype}>MOBILE FOUNDATION</Text>
        </View>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>THE ROYAL CHAMBER</Text>
          <Text style={styles.title}>The First Board</Text>
          <Text style={styles.status}>{status}</Text>
        </View>

        <Text style={styles.eyebrow}>NATIVE 3D BOARD · TOUCH TO SELECT</Text>
        <ChessScene3D
          fen={fen}
          selectedSquare={selected}
          legalTargets={legalMoves.map((move) => move.to)}
          onSquarePress={onSquarePress}
          height={420}
        />
        <Text style={[styles.note, { marginTop: 8 }]}>Drag to orbit · Pinch to zoom · Two-finger drag to pan</Text>
        <Text style={[styles.eyebrow, { marginTop: 22 }]}>2D DIAGNOSTIC FALLBACK</Text>
        <View style={styles.board} accessibilityLabel="Interactive chessboard">
          {Array.from({ length: 8 }, (_, row) => (
            <View key={row} style={styles.rank}>
              {Array.from({ length: 8 }, (_, file) => {
                const square = squareAt(file, row);
                const piece = game.get(square);
                const isLight = (row + file) % 2 === 0;
                const isSelected = selected === square;
                const isTarget = legalTargets.has(square);
                return (
                  <Pressable
                    key={square}
                    accessibilityRole="button"
                    accessibilityLabel={`${square}, ${piece ? (piece.color === "w" ? "white" : "black") + " " + piece.type : "empty"}`}
                    onPress={() => onSquarePress(square)}
                    style={[
                      styles.square,
                      { backgroundColor: isLight ? "#c9b58f" : "#51402e" },
                      isSelected && styles.selectedSquare,
                    ]}
                  >
                    {piece ? (
                      <Text style={[styles.piece, { color: piece.color === "w" ? "#fffaf0" : "#171513" }]}>
                        {PIECES[piece.color === "w" ? piece.type.toUpperCase() : piece.type]}
                      </Text>
                    ) : null}
                    {isTarget ? <View style={styles.targetDot} /> : null}
                    {file === 0 ? <Text style={styles.rankLabel}>{8 - row}</Text> : null}
                    {row === 7 ? <Text style={styles.fileLabel}>{FILES[file]}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        {pendingPromotion ? (
          <View style={styles.promotionPanel}>
            <Text style={styles.promotionTitle}>Choose promotion</Text>
            <View style={styles.promotionOptions}>
              {PROMOTIONS.map((promotion) => (
                <Pressable
                  key={promotion}
                  style={styles.promotionButton}
                  onPress={() => commitMove(pendingPromotion.from, pendingPromotion.to, promotion)}
                >
                  <Text style={styles.promotionText}>{PROMOTION_LABELS[promotion]}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable onPress={undo} disabled={snapshots.length === 0} style={[styles.actionButton, snapshots.length === 0 && styles.disabled]}>
            <Text style={styles.actionText}>Undo</Text>
          </Pressable>
          <Pressable onPress={restart} style={styles.actionButton}>
            <Text style={styles.actionText}>Restart</Text>
          </Pressable>
        </View>

        <View style={styles.historyCard}>
          <Text style={styles.historyTitle}>MOVE HISTORY</Text>
          {history.length === 0 ? (
            <Text style={styles.muted}>No moves yet. Select a piece to begin.</Text>
          ) : (
            <Text style={styles.historyMoves}>
              {history.map((move, index) => `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ""}${move}`).join("  ")}
            </Text>
          )}
        </View>

        <Text style={styles.note}>Native chess foundation · 3D rendering migration is the next milestone.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#11100e" },
  content: { width: "100%", maxWidth: 760, alignSelf: "center", paddingHorizontal: 16, paddingBottom: 36 },
  header: { minHeight: 76, borderBottomWidth: 1, borderBottomColor: "rgba(184,154,96,0.22)", flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { color: "#b89a60", fontSize: 32 },
  brand: { color: "#e7d7b7", fontSize: 13, letterSpacing: 2, fontWeight: "600" },
  tagline: { color: "#a79b87", fontSize: 8, letterSpacing: 2 },
  prototype: { color: "#a79b87", fontSize: 9, letterSpacing: 1 },
  heading: { paddingTop: 24, paddingBottom: 16 },
  eyebrow: { color: "#b89a60", fontSize: 9, letterSpacing: 3, marginBottom: 6 },
  title: { color: "#e8d8b8", fontSize: 30, fontFamily: "Georgia" },
  status: { color: "#d6c6a8", fontSize: 13, marginTop: 8 },
  board: { width: "100%", aspectRatio: 1, borderWidth: 5, borderColor: "#4b3825", backgroundColor: "#4b3825" },
  rank: { flex: 1, flexDirection: "row" },
  square: { flex: 1, alignItems: "center", justifyContent: "center", position: "relative" },
  selectedSquare: { borderWidth: 3, borderColor: "#e5b84f" },
  piece: { fontSize: 30, lineHeight: 38, textShadowColor: "#00000055", textShadowRadius: 2 },
  targetDot: { position: "absolute", width: 12, height: 12, borderRadius: 6, backgroundColor: "#28623b", opacity: 0.75 },
  rankLabel: { position: "absolute", top: 2, left: 3, color: "#2b251d", fontSize: 9 },
  fileLabel: { position: "absolute", right: 3, bottom: 1, color: "#2b251d", fontSize: 9 },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  actionButton: { flex: 1, borderWidth: 1, borderColor: "rgba(184,154,96,0.4)", paddingVertical: 12, alignItems: "center" },
  actionText: { color: "#d9c69f", fontSize: 12, fontWeight: "600" },
  disabled: { opacity: 0.35 },
  historyCard: { marginTop: 18, padding: 16, borderWidth: 1, borderColor: "rgba(184,154,96,0.22)", backgroundColor: "rgba(184,154,96,0.05)" },
  historyTitle: { color: "#b89a60", fontSize: 9, letterSpacing: 2, marginBottom: 10 },
  historyMoves: { color: "#e1d2b5", fontSize: 13, lineHeight: 22 },
  muted: { color: "#a79b87", fontSize: 12 },
  promotionPanel: { marginTop: 14, padding: 14, borderWidth: 1, borderColor: "#b89a60" },
  promotionTitle: { color: "#e8d8b8", marginBottom: 10, fontSize: 13 },
  promotionOptions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  promotionButton: { paddingVertical: 9, paddingHorizontal: 12, backgroundColor: "#3a3023" },
  promotionText: { color: "#e8d8b8", fontSize: 11 },
  note: { color: "#837967", fontSize: 10, lineHeight: 16, marginTop: 18 },
});
