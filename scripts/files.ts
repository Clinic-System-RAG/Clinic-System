import { existsSync, readFileSync } from "node:fs";
import type { SavedResult } from "@/lib/evidence/experiment";
import { readQuestions } from "@/lib/evidence/questions";

export const QUESTIONS_FILE = "data/questions/questions.csv";
export const RESULTS_FILE = "results/evidence.jsonl";

export function loadQuestions() {
  if (!existsSync(QUESTIONS_FILE)) {
    throw new Error(`Save the question sheet as ${QUESTIONS_FILE} first`);
  }
  return readQuestions(readFileSync(QUESTIONS_FILE, "utf8"));
}

export function loadResults(): SavedResult[] {
  if (!existsSync(RESULTS_FILE)) return [];
  return readFileSync(RESULTS_FILE, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}
