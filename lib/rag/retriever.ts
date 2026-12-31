import { toChunks, type EvidenceChunk } from "@/lib/evidence/chunks";
import { getPineconeVectorStore } from "@/lib/rag/pinecone";

/** Number of chunks fetched per question. */
export const TOP_K = 4;

/**
 * Searches Pinecone and returns the best chunks with their similarity scores.
 * Methods A and B need the scores, page numbers and text.
 */
export async function searchWithScores(
  query: string,
  k = TOP_K,
): Promise<EvidenceChunk[]> {
  const vectorStore = await getPineconeVectorStore();
  return toChunks(await vectorStore.similaritySearchWithScore(query, k));
}

/** Formats retrieved PDF chunks into a clean context block with source citations. */
export function formatRetrievedChunks(chunks: EvidenceChunk[]): string {
  if (chunks.length === 0) {
    return "No matching disease reference documents were found in the clinic knowledge base.";
  }

  return chunks
    .map((chunk, idx) => {
      const source = chunk.file || "clinic-pdf";
      const page = chunk.page ? ` (p.${chunk.page})` : "";
      return `[Source ${idx + 1}: ${source}${page}]\n${chunk.text}`;
    })
    .join("\n\n---\n\n");
}
