import { ChatGroq } from "@langchain/groq";
import { getEnv } from "@/lib/env";

/**
 * Primary clinical reasoning & streaming model (Groq gpt-oss-120b).
 * Produces empathetic, grounded patient guidance from retrieved disease PDFs.
 */
export function getMainClinicModel() {
  const env = getEnv();
  return new ChatGroq({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MAIN_MODEL,
    temperature: 0.2,
    streaming: true,
  });
}

/**
 * Same model as the main responder, but with temperature 0 and no streaming.
 * Used for Method B and for the experiment, so results are repeatable.
 */
export function getEvidenceModel() {
  const env = getEnv();
  return new ChatGroq({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MAIN_MODEL,
    temperature: 0,
    streaming: false,
    maxRetries: 2,
  });
}

/**
 * Guardrail & triage model (Groq gpt-oss-70b).
 * Checks for emergency red flags and missing patient info (e.g., age) before RAG generation.
 */
export function getGuardrailModel() {
  const env = getEnv();
  return new ChatGroq({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_GUARDRAIL_MODEL,
    temperature: 0,
    streaming: false,
  });
}
