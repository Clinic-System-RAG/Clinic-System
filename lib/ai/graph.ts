import {
  Annotation,
  END,
  MemorySaver,
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import {
  getEvidenceModel,
  getGuardrailModel,
  getMainClinicModel,
} from "@/lib/ai/models";
import {
  ClinicalResponseSchema,
  GuardrailAssessmentSchema,
  type ClinicalResponse,
  type EvidenceSummary,
  type GuardrailAssessment,
} from "@/lib/ai/schemas";
import { getEnv } from "@/lib/env";
import type { EvidenceChunk } from "@/lib/evidence/chunks";
import { getHoldBackMessage } from "@/lib/evidence/hold-back";
import { checkA } from "@/lib/evidence/method-a";
import { checkB } from "@/lib/evidence/method-b";
import { formatRetrievedChunks, searchWithScores } from "@/lib/rag/retriever";

const DISCLAIMER =
  "This assistant provides clinic reference information only and does not replace a licensed clinician's diagnosis or emergency care.";

/**
 * LangGraph state combining persistent conversation messages with
 * per-turn guardrail assessment, retrieved PDF context, and Zod-validated output.
 */
const ClinicGraphState = Annotation.Root({
  ...MessagesAnnotation.spec,
  assessment: Annotation<GuardrailAssessment | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  retrievedContext: Annotation<string>({
    reducer: (_, next) => next,
    default: () => "",
  }),
  sources: Annotation<string[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  chunks: Annotation<EvidenceChunk[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  searchFailed: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  evidence: Annotation<EvidenceSummary | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  validatedOutput: Annotation<ClinicalResponse | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

/** Node 1: Guardrail & triage via gpt-oss-70b (checks emergencies + missing info like age). */
async function guardrailNode(state: typeof ClinicGraphState.State) {
  const guardrailModel = getGuardrailModel().withStructuredOutput(
    GuardrailAssessmentSchema,
  );

  const systemPrompt = new SystemMessage(
    [
      "You are a clinical safety guardrail and triage assistant.",
      "Review the full conversation history and the latest patient message.",
      "1. Detect any life-threatening emergency symptoms (chest pain, severe breathing trouble, stroke signs, severe hypoglycemia, suicidal crisis).",
      "2. Check if critical patient context is missing (especially age, symptom duration, severity, or current medications).",
      "   For example, if the patient says 'I am suffering from diabetes' without giving their age or type, list 'age' in missingPatientInfo and ask gently.",
      "3. Rewrite the latest concern into a clean medical search query for disease PDF retrieval.",
      "4. Provide a calm safetyNote so the main assistant reassures the patient and never causes panic.",
    ].join("\n"),
  );

  const assessment = await guardrailModel.invoke([
    systemPrompt,
    ...state.messages,
  ]);

  return { assessment };
}

/** The standalone question from the guardrail, or the latest message if there is none. */
function getQuery(state: typeof ClinicGraphState.State): string {
  return (
    state.assessment?.rewrittenQuery ||
    String(state.messages[state.messages.length - 1]?.content ?? "")
  );
}

/** Node 2: Retrieve relevant disease PDF chunks, with scores, from Pinecone. */
async function retrieveNode(state: typeof ClinicGraphState.State) {
  try {
    const chunks = await searchWithScores(getQuery(state));
    const sources = Array.from(
      new Set(
        chunks
          .filter((c) => c.file)
          .map((c) => (c.page ? `${c.file}, p. ${c.page}` : c.file)),
      ),
    );
    return {
      chunks,
      sources,
      retrievedContext: formatRetrievedChunks(chunks),
      searchFailed: false,
    };
  } catch (err) {
    // Without documents the assistant must not answer (see holdBackNode).
    console.error("Document search failed:", err);
    return { chunks: [], sources: [], retrievedContext: "", searchFailed: true };
  }
}

/** Node 3: Check if the retrieved text is enough, using Method A or B (EVIDENCE_METHOD). */
async function evidenceNode(state: typeof ClinicGraphState.State) {
  const { EVIDENCE_METHOD: method, EVIDENCE_LIMIT: limit } = getEnv();
  if (method === "off" || state.searchFailed) return { evidence: null };

  if (method === "A") {
    if (limit === undefined) {
      throw new Error("EVIDENCE_METHOD is A, so EVIDENCE_LIMIT must be set");
    }
    const { decision, note } = checkA(state.chunks, limit);
    return { evidence: { method, decision, note } };
  }

  const { decision, note } = await checkB(
    getQuery(state),
    state.chunks,
    getEvidenceModel(),
  );
  return { evidence: { method, decision, note } };
}

/** Answer only if the search worked and the evidence check (if on) said "answer". */
function routeAfterEvidence(state: typeof ClinicGraphState.State) {
  if (state.searchFailed) return "holdBack";
  if (state.evidence && state.evidence.decision !== "answer") return "holdBack";
  return "generate";
}

/** Node 4a: Fixed "not enough information" reply. The AI writes nothing here. */
async function holdBackNode(state: typeof ClinicGraphState.State) {
  const answer = getHoldBackMessage({
    isEmergency: state.assessment?.isEmergency ?? false,
    couldNotCheck: state.searchFailed || state.evidence?.decision === "error",
  });
  const validatedOutput = ClinicalResponseSchema.parse({
    answer,
    urgencyLevel: state.assessment?.urgencyLevel ?? "routine",
    followUpQuestions: state.assessment?.followUpQuestions ?? [],
    sources: [],
    disclaimer: DISCLAIMER,
    evidence: state.evidence ?? undefined,
  });
  return { messages: [new AIMessage(answer)], validatedOutput };
}

/** Node 4b: Generate empathetic, grounded guidance via gpt-oss-120b (streams token-by-token). */
async function generateNode(state: typeof ClinicGraphState.State) {
  const model = getMainClinicModel();
  const assessment = state.assessment;

  const systemPrompt = new SystemMessage(
    [
      "You are a warm, calm, patient-first clinic support assistant.",
      "Your top priority is patient safety and reassurance—never alarm or overwhelm the patient.",
      "Use the retrieved clinic disease PDFs below as your primary medical reference.",
      "If the retrieved context does not cover something, be honest and recommend discussing it with their clinician.",
      "",
      assessment?.isEmergency
        ? "URGENT: The guardrail detected possible emergency symptoms. Calmly advise seeking immediate emergency care (e.g., call local emergency services or go to the nearest ER) right at the start."
        : "",
      assessment?.missingPatientInfo.length
        ? `Missing patient info: ${assessment.missingPatientInfo.join(", ")}. Gently ask these clarifying questions so we can tailor guidance: ${assessment.followUpQuestions.join(" | ")}`
        : "",
      assessment?.safetyNote ? `Safety guidance: ${assessment.safetyNote}` : "",
      "",
      "Retrieved Clinic Knowledge Base:",
      state.retrievedContext,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  const response = await model.invoke([systemPrompt, ...state.messages]);
  const answerText =
    typeof response.content === "string"
      ? response.content
      : JSON.stringify(response.content);

  // Validate final output shape with Zod before storing in state.
  const validatedOutput = ClinicalResponseSchema.parse({
    answer: answerText,
    urgencyLevel: assessment?.urgencyLevel ?? "routine",
    followUpQuestions: assessment?.followUpQuestions ?? [],
    sources: state.sources,
    disclaimer: DISCLAIMER,
    evidence: state.evidence ?? undefined,
  });

  return {
    messages: [new AIMessage(answerText)],
    validatedOutput,
  };
}

// Persist conversation memory across turns in-process via LangGraph MemorySaver.
const checkpointer = new MemorySaver();

const workflow = new StateGraph(ClinicGraphState)
  .addNode("guardrail", guardrailNode)
  .addNode("retrieve", retrieveNode)
  .addNode("checkEvidence", evidenceNode)
  .addNode("holdBack", holdBackNode)
  .addNode("generate", generateNode)
  .addEdge(START, "guardrail")
  .addEdge("guardrail", "retrieve")
  .addEdge("retrieve", "checkEvidence")
  .addConditionalEdges("checkEvidence", routeAfterEvidence, ["holdBack", "generate"])
  .addEdge("holdBack", END)
  .addEdge("generate", END);

export const clinicGraph = workflow.compile({ checkpointer });

export { HumanMessage };
