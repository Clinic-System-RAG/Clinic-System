import { z } from "zod";

/** Urgency classification produced by the guardrail model (gpt-oss-70b). */
export const UrgencyLevelSchema = z.enum([
  "routine",
  "consult_soon",
  "urgent",
  "emergency",
]);

export type UrgencyLevel = z.infer<typeof UrgencyLevelSchema>;

/**
 * Structured triage & guardrail output from gpt-oss-70b.
 * Ensures missing patient context (such as age) and emergencies are caught
 * before the main clinical response is generated.
 */
export const GuardrailAssessmentSchema = z.object({
  isEmergency: z
    .boolean()
    .describe("True only if symptoms indicate an immediate life-threatening emergency."),
  urgencyLevel: UrgencyLevelSchema,
  missingPatientInfo: z
    .array(z.string())
    .describe("Key patient details not yet provided in chat history (e.g., age, duration, medications)."),
  followUpQuestions: z
    .array(z.string())
    .max(3)
    .describe("Up to 3 gentle, supportive questions to gather missing context."),
  rewrittenQuery: z
    .string()
    .describe("Standalone medical search query for Pinecone disease PDF retrieval."),
  safetyNote: z
    .string()
    .describe("Brief guidance for the main model to keep the patient calm, safe, and informed."),
});

export type GuardrailAssessment = z.infer<typeof GuardrailAssessmentSchema>;

/**
 * Zod-validated final clinical response payload sent after streaming completes.
 */
export const ClinicalResponseSchema = z.object({
  answer: z.string().min(1),
  urgencyLevel: UrgencyLevelSchema,
  followUpQuestions: z.array(z.string()),
  sources: z.array(z.string()),
  disclaimer: z.string(),
});

export type ClinicalResponse = z.infer<typeof ClinicalResponseSchema>;

/** Request body validation for POST /api/chat. */
export const ChatRequestSchema = z.object({
  threadId: z.string().min(1).max(128),
  message: z.string().min(1).max(4000),
});
