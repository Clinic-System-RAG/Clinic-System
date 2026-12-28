import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeStore } from "@langchain/pinecone";
import { getEnv } from "@/lib/env";
import { HuggingFaceInferenceEmbeddings } from "@/lib/rag/embeddings";

let pineconeClient: Pinecone | null = null;

/** Returns a singleton Pinecone client. */
export function getPineconeClient(): Pinecone {
  if (!pineconeClient) {
    const env = getEnv();
    pineconeClient = new Pinecone({ apiKey: env.PINECONE_API_KEY });
  }
  return pineconeClient;
}

/**
 * Connects to the configured Pinecone index & namespace using Hugging Face embeddings.
 * Make sure the Pinecone index dimension matches your HF_EMBEDDING_MODEL (384 for all-MiniLM-L6-v2).
 */
export async function getPineconeVectorStore(): Promise<PineconeStore> {
  const env = getEnv();
  const pinecone = getPineconeClient();
  const pineconeIndex = pinecone.Index(env.PINECONE_INDEX);
  const embeddings = new HuggingFaceInferenceEmbeddings();

  return PineconeStore.fromExistingIndex(embeddings, {
    pineconeIndex,
    namespace: env.PINECONE_NAMESPACE,
  });
}
