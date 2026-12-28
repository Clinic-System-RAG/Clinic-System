import type { EvidenceChunk, EvidenceDecision } from "@/lib/evidence/chunks";

/** Change this whenever you change the prompt. */
export const PROMPT_VERSION = "b-v1";

export interface MethodBResult {
  method: "B";
  decision: EvidenceDecision;
  promptVersion: string;
  rawReply: string;
  note: string;
  /** True if the AI could not be reached (network, rate limit, wrong key). */
  callFailed: boolean;
}

/** Any LangChain chat model, such as ChatGroq with temperature 0. */
export interface ChatModelLike {
  invoke(prompt: string): Promise<{ content: unknown }>;
}

export function buildPrompt(question: string, chunks: EvidenceChunk[]): string {
  const context = chunks.map((c, i) => `[${i + 1}] ${c.text}`).join("\n\n");
  return `You are checking evidence. Do not answer the question.

Question:
${question}

Text found by the search:
${context}

Does the text contain everything needed to answer the question fully?

Rules:
- Use only the text above, not your own knowledge.
- Check every detail in the question, such as age, other diseases and medicines.
- If any detail is not covered by the text, reply NO.
- If the text is about a different topic, reply NO.

Reply with only one word: YES or NO.`;
}

/** YES -> answer, NO -> dont_answer, anything else -> error (never a YES). */
export function readReply(reply: string): EvidenceDecision {
  const word = reply
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/^[\s.!*"'`]+|[\s.!*"'`]+$/g, "")
    .toUpperCase();
  if (word === "YES") return "answer";
  if (word === "NO") return "dont_answer";
  return "error";
}

/** Method B: asks the AI whether the retrieved text is enough to answer. */
export async function checkB(
  question: string,
  chunks: EvidenceChunk[],
  model: ChatModelLike,
): Promise<MethodBResult> {
  const base = {
    method: "B" as const,
    promptVersion: PROMPT_VERSION,
    rawReply: "",
    callFailed: false,
  };
  if (chunks.length === 0) {
    return { ...base, decision: "dont_answer", note: "no text found" };
  }
  try {
    const { content } = await model.invoke(buildPrompt(question, chunks));
    const rawReply = typeof content === "string" ? content : JSON.stringify(content);
    const decision = readReply(rawReply);
    return {
      ...base,
      decision,
      rawReply,
      note: decision === "error" ? "unclear reply" : "",
    };
  } catch (err) {
    const note = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return { ...base, decision: "error", note, callFailed: true };
  }
}
