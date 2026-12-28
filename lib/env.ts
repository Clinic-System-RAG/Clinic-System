import { z } from "zod";

const EnvSchema = z.object({
  GROQ_API_KEY: z.string().min(1, "GROQ_API_KEY is required"),
  HUGGINGFACEHUB_API_KEY: z.string().min(1, "HUGGINGFACEHUB_API_KEY is required"),
  PINECONE_API_KEY: z.string().min(1, "PINECONE_API_KEY is required"),
  PINECONE_INDEX: z.string().default("clinic-diseases"),
  PINECONE_NAMESPACE: z.string().default("diseases"),
  HF_EMBEDDING_MODEL: z
    .string()
    .default("sentence-transformers/all-MiniLM-L6-v2"),
  GROQ_MAIN_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_GUARDRAIL_MODEL: z.string().default("openai/gpt-oss-20b"),
  EVIDENCE_METHOD: z.enum(["off", "A", "B"]).default("off"),
  EVIDENCE_LIMIT: z.coerce.number().min(0).max(1).optional(),
});

export type AppEnv = z.infer<typeof EnvSchema>;

/**
 * Validates and returns server-side environment variables.
 * Throws a clear error listing any missing API keys.
 */
export function getEnv(): AppEnv {
  const parsed = EnvSchema.safeParse({
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    HUGGINGFACEHUB_API_KEY: process.env.HUGGINGFACEHUB_API_KEY,
    PINECONE_API_KEY: process.env.PINECONE_API_KEY,
    PINECONE_INDEX: process.env.PINECONE_INDEX || undefined,
    PINECONE_NAMESPACE: process.env.PINECONE_NAMESPACE || undefined,
    HF_EMBEDDING_MODEL: process.env.HF_EMBEDDING_MODEL || undefined,
    GROQ_MAIN_MODEL: process.env.GROQ_MAIN_MODEL || undefined,
    GROQ_GUARDRAIL_MODEL: process.env.GROQ_GUARDRAIL_MODEL || undefined,
    EVIDENCE_METHOD: process.env.EVIDENCE_METHOD || undefined,
    EVIDENCE_LIMIT: process.env.EVIDENCE_LIMIT || undefined,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration — ${missing}`);
  }

  return parsed.data;
}
