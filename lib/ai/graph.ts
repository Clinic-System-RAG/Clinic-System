import {
  Annotation,
  END,
  MemorySaver,
  MessagesAnnotation,
  START,
  StateGraph,
} from "@langchain/langgraph";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { getGuardrailModel, getMainClinicModel } from "@/lib/ai/models";
import {
  ClinicalResponseSchema,
  GuardrailAssessmentSchema,
  type ClinicalResponse,
  type GuardrailAssessment,
} from "@/lib/ai/schemas";
import { formatRetrievedDocs, getClinicRetriever } from "@/lib/rag/retriever";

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

/** Node 2: Retrieve relevant disease PDF chunks from Pinecone using Hugging Face embeddings. */
async function retrieveNode(state: typeof ClinicGraphState.State) {
  const query =
    state.assessment?.rewrittenQuery ||
    String(state.messages[state.messages.length - 1]?.content ?? "");

  try {
    const retriever = await getClinicRetriever(4);
    const docs = await retriever.invoke(query);
    const sources = Array.from(
      new Set(
        docs
          .map((d) => String(d.metadata?.source ?? "").trim())
          .filter(Boolean),
      ),
    );
    return {
      retrievedContext: formatRetrievedDocs(docs),
      sources,
    };
  } catch (err) {
    // Keep the assistant helpful even if Pinecone has no index/docs yet.
    const msg = err instanceof Error ? err.message : "Retrieval unavailable";
    return {
      retrievedContext: `Knowledge base note: ${msg}`,
      sources: [],
    };
  }
}

/** Node 3: Generate empathetic, grounded guidance via gpt-oss-120b (streams token-by-token). */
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
    disclaimer:
      "This assistant provides clinic reference information only and does not replace a licensed clinician's diagnosis or emergency care.",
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
  .addNode("generate", generateNode)
  .addEdge(START, "guardrail")
  .addEdge("guardrail", "retrieve")
  .addEdge("retrieve", "generate")
  .addEdge("generate", END);

export const clinicGraph = workflow.compile({ checkpointer });

export { HumanMessage };
