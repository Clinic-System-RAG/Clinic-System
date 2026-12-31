import type { DocumentInterface } from "@langchain/core/documents";

/** One piece of retrieved text. Methods A and B both read this shape. */
export interface EvidenceChunk {
  text: string;
  file: string;
  page: number | null;
  score: number;
}

/** "answer" = enough evidence, "dont_answer" = hold back, "error" = could not decide. */
export type EvidenceDecision = "answer" | "dont_answer" | "error";

/** Turns similaritySearchWithScore() output, [[doc, score], ...], into simple objects. */
export function toChunks(
  results: Array<[DocumentInterface, number]>,
): EvidenceChunk[] {
  return results.map(([doc, score]) => {
    const page = Number(doc.metadata?.page);
    return {
      text: doc.pageContent,
      file: String(doc.metadata?.source ?? ""),
      page: Number.isInteger(page) && page > 0 ? page : null,
      score,
    };
  });
}
