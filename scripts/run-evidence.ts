/** Runs all labelled questions through the search and Method B. Safe to stop and run again. */
import { loadEnvConfig } from "@next/env";
import { appendFileSync, mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { getEvidenceModel } from "@/lib/ai/models";
import { getEnv } from "@/lib/env";
import { runQuestions } from "@/lib/evidence/experiment";
import { PROMPT_VERSION } from "@/lib/evidence/method-b";
import { searchWithScores, TOP_K } from "@/lib/rag/retriever";
import { loadQuestions, loadResults, RESULTS_FILE } from "./files";

/** Pause between questions, to stay under Groq's per-minute limits. */
const WAIT_MS = 12_000;


async function main() {

  const env = getEnv();
  mkdirSync("results", { recursive: true });
  const { done, left } = await runQuestions({
    questions: loadQuestions(),
    saved: loadResults(),
    settings: {
      model: env.GROQ_MAIN_MODEL,
      embeddingModel: env.HF_EMBEDDING_MODEL,
      index: env.PINECONE_INDEX,
      namespace: env.PINECONE_NAMESPACE,
      topK: TOP_K,
      promptVersion: PROMPT_VERSION,
    },
    search: (question) => searchWithScores(question),
    model: getEvidenceModel(),
    save: (result) => appendFileSync(RESULTS_FILE, JSON.stringify(result) + "\n"),
    wait: () => sleep(WAIT_MS),
    log: console.log,
  });
  console.log(`\nDone now: ${done}. Still left: ${left}.`);
  if (left) {
    console.log("Run the same command again later to continue.");
    process.exitCode = 1;
  }
  
loadEnvConfig(process.cwd(), true);  
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
