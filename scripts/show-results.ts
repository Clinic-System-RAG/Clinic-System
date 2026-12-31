/** Sets A's limit from the Tuning questions and compares A and B on the Test questions. */
import { compare, type MethodSummary } from "@/lib/evidence/experiment";
import { loadQuestions, loadResults } from "./files";

const show = (name: string, s: MethodSummary) => {
  const part = (p: { answered: number; total: number }) => `${p.answered} of ${p.total}`;
  console.log(`\nMethod ${name}: ${s.correct} of ${s.total} correct, ${s.errors} errors`);
  console.log(`  Enough, answered (should be all):         ${part(s.answered.enough)}`);
  console.log(`  Partly enough, answered (should be none): ${part(s.answered.partly_enough)}`);
  console.log(`  Not enough, answered (should be none):    ${part(s.answered.not_enough)}`);
};

try {
  const { limit, a, b } = compare(loadQuestions(), loadResults());
  console.log(`Method A limit from the Tuning questions: ${limit.limit.toFixed(2)}`);
  console.log("\nTest questions only:");
  show("A", a);
  show("B", b);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
