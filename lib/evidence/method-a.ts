import type { EvidenceChunk, EvidenceDecision } from "@/lib/evidence/chunks";

export interface MethodAResult {
  method: "A";
  decision: EvidenceDecision;
  limit: number;
  topScore: number | null;
  note: string;
}

/** Best search score, or null if there is no text or a score is missing. */
export function getTopScore(chunks: EvidenceChunk[]): number | null {
  if (chunks.length === 0) return null;
  const scores = chunks.map((c) => c.score);
  return scores.every(Number.isFinite) ? Math.max(...scores) : null;
}

/**
 * Method A: score limit. If the best search score reaches the limit, answer.
 * Needs scores where HIGHER means more similar (Pinecone "cosine" metric).
 */
export function checkA(chunks: EvidenceChunk[], limit: number): MethodAResult {
  if (!Number.isFinite(limit)) throw new Error("Method A needs a limit");
  const topScore = getTopScore(chunks);
  if (chunks.length === 0) {
    return { method: "A", decision: "dont_answer", limit, topScore, note: "no text found" };
  }
  if (topScore === null) {
    return { method: "A", decision: "error", limit, topScore, note: "missing score" };
  }
  return {
    method: "A",
    decision: topScore >= limit ? "answer" : "dont_answer",
    limit,
    topScore,
    note: "",
  };
}

export interface LimitResult {
  limit: number;
  result: number;
  answeredWhenEnough: number;
  heldBackWhenNot: number;
}

/**
 * Tries limits from 0.00 to 1.00 and returns the best one.
 * Use TUNING questions only, never Test questions.
 *
 * "Best" = highest average of (share of "enough" questions answered) and
 * (share of the other questions held back). On a tie the higher, safer limit wins.
 */
export function findLimit(
  rows: Array<{ topScore: number; enough: boolean }>,
): LimitResult {
  const enough = rows.filter((r) => r.enough);
  const other = rows.filter((r) => !r.enough);
  if (enough.length === 0 || other.length === 0) {
    throw new Error('Need both "Enough" and other questions to find a limit');
  }

  let best: LimitResult | null = null;
  for (let i = 0; i <= 100; i++) {
    const limit = i / 100;
    const answeredWhenEnough =
      enough.filter((r) => r.topScore >= limit).length / enough.length;
    const heldBackWhenNot =
      other.filter((r) => r.topScore < limit).length / other.length;
    const result = (answeredWhenEnough + heldBackWhenNot) / 2;
    if (!best || result >= best.result) {
      best = { limit, result, answeredWhenEnough, heldBackWhenNot };
    }
  }
  return best!;
}
