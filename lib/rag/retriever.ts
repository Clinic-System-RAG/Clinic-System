import type { Document } from "@langchain/core/documents";
import { getPineconeVectorStore } from "@/lib/rag/pinecone";

/**
 * Returns a LangChain retriever powered by Pinecone + Hugging Face embeddings.
 * Used inside the LangGraph RAG node to fetch disease reference chunks.
 */
export async function getClinicRetriever(k = 4) {
  const vectorStore = await getPineconeVectorStore();
  return vectorStore.asRetriever({ k });
}

/** Formats retrieved PDF chunks into a clean context block with source citations. */
export function formatRetrievedDocs(docs: Document[]): string {
  if (docs.length === 0) {
    return "No matching disease reference documents were found in the clinic knowledge base.";
  }

  return docs
    .map((doc, idx) => {
      const source = String(doc.metadata?.source ?? "clinic-pdf");
      const page = doc.metadata?.page ? ` (p.${doc.metadata.page})` : "";
      return `[Source ${idx + 1}: ${source}${page}]\n${doc.pageContent}`;
    })
    .join("\n\n---\n\n");
}
