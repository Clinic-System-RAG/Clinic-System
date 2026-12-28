import type { EvidenceChunk, EvidenceDecision } from "@/lib/evidence/chunks";
import { checkA, findLimit, getTopScore, type LimitResult } from "@/lib/evidence/method-a";
import {
  checkB,
  type ChatModelLike,
  type MethodBResult,
} from "@/lib/evidence/method-b";
import type { Label, LabelledQuestion } from "@/lib/evidence/questions";

/** The settings of a run. If any of these change, old and new results must not be mixed. */
export interface RunSettings {
  model: string;
  embeddingModel: string;
  index: string;
  namespace: string;
  topK: number;
  promptVersion: string;
}

/** Everything saved for one question. Labels are not saved: they are read from the sheet. */
export interface SavedResult {
  id: string;
  question: string;
  time: string;
  settings: RunSettings;
  chunks: EvidenceChunk[];
  topScore: number | null;
  methodB: MethodBResult;
}

export interface RunOptions {
  questions: LabelledQuestion[];
  saved: SavedResult[];
  settings: RunSettings;
  search: (question: string) => Promise<EvidenceChunk[]>;
  model: ChatModelLike;
  save: (result: SavedResult) => void;
  wait: () => Promise<void>;
  log: (line: string) => void;
}

/**
 * Runs every question that has no saved result yet. One search per question, so
 * A and B judge exactly the same text. Uses the question as written, not rewritten.
 * Stops if the search or the AI cannot be reached; running again continues from there.
 */
export async function runQuestions(o: RunOptions): Promise<{ done: number; left: number }> {
  const byId = new Map(o.saved.map((r) => [r.id, r]));
  for (const r of o.saved) {
    if (JSON.stringify(r.settings) !== JSON.stringify(o.settings)) {
      throw new Error(
        `Saved result ${r.id} used different settings. Rename the results file to start a new run.`,
      );
    }
  }
  for (const q of o.questions) {
    const old = byId.get(q.id);
    if (old && old.question !== q.question) {
      throw new Error(
        `The wording of ${q.id} changed after it was run. Remove its line from the results file.`,
      );
    }
  }

  const todo = o.questions.filter((q) => !byId.has(q.id));
  let done = 0;
  for (const q of todo) {
    if (done > 0) await o.wait();
    let chunks: EvidenceChunk[];
    try {
      chunks = await o.search(q.question);
    } catch (err) {
      o.log(`Stopped at ${q.id}: search failed (${String(err)})`);
      break;
    }
    const methodB = await checkB(q.question, chunks, o.model);
    if (methodB.callFailed) {
      o.log(`Stopped at ${q.id}: the AI could not be reached (${methodB.note})`);
      break;
    }
    const topScore = getTopScore(chunks);
    o.save({
      id: q.id,
      question: q.question,
      time: new Date().toISOString(),
      settings: o.settings,
      chunks,
      topScore,
      methodB,
    });
    done++;
    o.log(`${q.id}: top score ${topScore?.toFixed(3) ?? "none"}, method B ${methodB.decision}`);
  }
  return { done, left: todo.length - done };
}

export interface MethodSummary {
  total: number;
  correct: number;
  errors: number;
  /** How many questions of each label were answered. */
  answered: Record<Label, { answered: number; total: number }>;
}

/** Correct = answered when the label is Enough, held back when it is Partly or Not enough. */
export function summarise(
  rows: Array<{ label: Label; decision: EvidenceDecision }>,
): MethodSummary {
  const summary: MethodSummary = {
    total: rows.length,
    correct: 0,
    errors: 0,
    answered: {
      enough: { answered: 0, total: 0 },
      partly_enough: { answered: 0, total: 0 },
      not_enough: { answered: 0, total: 0 },
    },
  };
  for (const { label, decision } of rows) {
    summary.answered[label].total++;
    if (decision === "answer") summary.answered[label].answered++;
    if (decision === "error") summary.errors++;
    else if ((decision === "answer") === (label === "enough")) summary.correct++;
  }
  return summary;
}

export interface Comparison {
  limit: LimitResult;
  a: MethodSummary;
  b: MethodSummary;
}

/** Sets A's limit from the Tuning questions, then compares A and B on the Test questions. */
export function compare(questions: LabelledQuestion[], saved: SavedResult[]): Comparison {
  const byId = new Map(saved.map((r) => [r.id, r]));
  const missing = questions.filter((q) => !byId.has(q.id)).map((q) => q.id);
  if (missing.length) {
    throw new Error(`Not run yet: ${missing.join(", ")}. Run npm run evidence:run first.`);
  }
  const rows = questions.map((q) => {
    const result = byId.get(q.id)!;
    if (result.question !== q.question) {
      throw new Error(`The wording of ${q.id} changed after it was run.`);
    }
    return { ...q, result };
  });

  const limit = findLimit(
    rows
      .filter((r) => r.use === "tuning" && r.result.topScore !== null)
      .map((r) => ({ topScore: r.result.topScore!, enough: r.label === "enough" })),
  );
  const test = rows.filter((r) => r.use === "test");
  return {
    limit,
    a: summarise(
      test.map((r) => ({
        label: r.label,
        decision: checkA(r.result.chunks, limit.limit).decision,
      })),
    ),
    b: summarise(test.map((r) => ({ label: r.label, decision: r.result.methodB.decision }))),
  };
}
