import { Embeddings, type EmbeddingsParams } from "@langchain/core/embeddings";
import { HfInference } from "@huggingface/inference";
import { getEnv } from "@/lib/env";

export interface HuggingFaceEmbeddingsParams extends EmbeddingsParams {
  apiKey?: string;
  model?: string;
}

/**
 * LangChain-compatible Embeddings wrapper backed by Hugging Face Inference API.
 * Used for both PDF ingestion and Pinecone query retrieval.
 */
export class HuggingFaceInferenceEmbeddings extends Embeddings {
  private client: HfInference;
  private model: string;

  constructor(params: HuggingFaceEmbeddingsParams = {}) {
    super(params);
    const env = getEnv();
    this.client = new HfInference(params.apiKey ?? env.HUGGINGFACEHUB_API_KEY);
    this.model = params.model ?? env.HF_EMBEDDING_MODEL;
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const results: number[][] = [];

    // Process in small batches to respect HF Inference API payload limits.
    const batchSize = 16;
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const embeddings = await Promise.all(
        batch.map((text) => this.embedQuery(text)),
      );
      results.push(...embeddings);
    }
    return results;
  }

  async embedQuery(text: string): Promise<number[]> {
    const clean = text.replace(/\n/g, " ").trim();
    const output = await this.client.featureExtraction({
      model: this.model,
      inputs: clean,
    });

    // HF featureExtraction can return number[] or number[][] (token-level); mean-pool if 2D.
    if (Array.isArray(output) && Array.isArray(output[0])) {
      const matrix = output as number[][];
      const dims = matrix[0].length;
      const pooled = new Array<number>(dims).fill(0);
      for (const row of matrix) {
        for (let d = 0; d < dims; d++) pooled[d] += row[d];
      }
      return pooled.map((v) => v / matrix.length);
    }

    return output as number[];
  }
}
