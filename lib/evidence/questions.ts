import { parse } from "csv-parse/sync";

export type Label = "enough" | "partly_enough" | "not_enough";
export type Use = "tuning" | "test";

export interface LabelledQuestion {
  id: string;
  question: string;
  label: Label;
  use: Use;
}

const LABELS: Record<string, Label> = {
  enough: "enough",
  "partly enough": "partly_enough",
  "not enough": "not_enough",
};

/**
 * Reads the question sheet saved as CSV. Columns: ID, Question, Label, Use.
 * Extra columns are ignored. Stops with a clear message on any bad row.
 */
export function readQuestions(csv: string): LabelledQuestion[] {
  const rows: Array<Record<string, string>> = parse(csv, {
    bom: true,
    trim: true,
    skip_empty_lines: true,
    skip_records_with_empty_values: true,
    columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()),
  });
  if (rows.length === 0) throw new Error("The question sheet is empty");

  const seen = new Set<string>();
  const problems: string[] = [];
  const questions = rows.map((row, i) => {
    const name = row.id || `row ${i + 2}`;
    const label = LABELS[(row.label ?? "").toLowerCase().replace(/[\s_-]+/g, " ")];
    const use = (row.use ?? "").toLowerCase();
    if (!row.id) problems.push(`${name}: no ID`);
    if (seen.has(row.id)) problems.push(`${name}: ID used twice`);
    seen.add(row.id);
    if (!row.question) problems.push(`${name}: no question`);
    if (!label) problems.push(`${name}: label must be Enough, Partly enough or Not enough`);
    if (use !== "tuning" && use !== "test") {
      problems.push(`${name}: Use must be Tuning or Test`);
    }
    return { id: row.id, question: row.question, label, use: use as Use };
  });
  if (problems.length) {
    throw new Error(`Fix these rows in the question sheet:\n${problems.join("\n")}`);
  }
  return questions;
}
