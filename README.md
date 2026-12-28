# Clinic Support RAG Assistant

Next.js + LangGraph + Pinecone + Hugging Face + Groq (`gpt-oss-120b` & `gpt-oss-70b`) + Zod + HandoffBeam.

## File Map

- `app/page.tsx` — Main entry page rendering the clinic chat UI.
- `app/api/chat/route.ts` — Streaming SSE endpoint running the LangGraph pipeline.
- `app/api/ingest/route.ts` — PDF upload & `data/pdfs/` batch ingestion endpoint into Pinecone.
- `lib/env.ts` — Zod-validated environment configuration.
- `lib/ai/schemas.ts` — Zod schemas for guardrail triage, final clinical output, and chat requests.
- `lib/ai/models.ts` — `ChatGroq` instances (`gpt-oss-120b` main responder, `gpt-oss-70b` guardrail).
- `lib/ai/graph.ts` — LangGraph state machine (`guardrail -> retrieve -> generate`) with `MemorySaver` conversation memory.
- `lib/rag/embeddings.ts` — Hugging Face Inference embeddings wrapper for LangChain.
- `lib/rag/pinecone.ts` — Pinecone client & `PineconeStore` vector DB connector.
- `lib/rag/retriever.ts` — Pinecone + Hugging Face retriever & source formatter.
- `lib/rag/ingest.ts` — PDF text extraction, chunking, and Pinecone indexing.
- `components/chat/clinic-chat.tsx` — Streaming chat UI with conversation memory & `HandoffBeam` phases.
- `components/chat/message-bubble.tsx` — Message rendering with urgency badges, follow-up chips, and PDF sources.
- `components/chat/pdf-ingest-panel.tsx` — Modal to upload PDFs or sync `data/pdfs/`.
- `components/ui/handoff-beam.tsx` — `@isaiahbjork/handoff-beam` animated composer halo.
- `components/ui/handoff-beam-utils/` — Canvas, spring, loop, palette, tone, noise, and a11y helpers for `HandoffBeam`.
- `data/pdfs/` — Drop disease reference PDFs here for batch ingestion.

## Quick Setup

1. Copy `.env.example` to `.env.local` and fill in `GROQ_API_KEY`, `HUGGINGFACEHUB_API_KEY`, and `PINECONE_API_KEY`.
2. Create a Pinecone index named `clinic-diseases` with `384` dimensions (for `sentence-transformers/all-MiniLM-L6-v2`).
3. Run `npm run dev`, open `http://localhost:3000`, and click **Manage PDFs** to upload or sync `data/pdfs/`.
