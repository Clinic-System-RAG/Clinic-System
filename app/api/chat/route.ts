import { NextRequest } from "next/server";
import { clinicGraph, HumanMessage } from "@/lib/ai/graph";
import { ChatRequestSchema } from "@/lib/ai/schemas";

/**
 * POST /api/chat
 * Streams LangGraph execution events as Server-Sent Events (SSE):
 * - `status`: current pipeline phase ("thinking" during guardrail/retrieval, "speaking" during token generation)
 * - `token`: individual text chunks from gpt-oss-120b
 * - `metadata`: Zod-validated urgency, follow-up questions, sources, and disclaimer
 */
export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const parsed = ChatRequestSchema.safeParse(json);

    if (!parsed.success) {
      return Response.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { threadId, message } = parsed.data;
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        };

        try {
          send("status", { phase: "thinking", label: "Reviewing safety & clinic guides..." });

          let startedSpeaking = false;
          const eventStream = clinicGraph.streamEvents(
            { messages: [new HumanMessage(message)] },
            {
              configurable: { thread_id: threadId },
              version: "v2",
            },
          );

          for await (const ev of eventStream) {
            // Stream tokens only from the main generate node (gpt-oss-120b), not the 70b guardrail.
            if (
              ev.event === "on_chat_model_stream" &&
              ev.metadata?.langgraph_node === "generate"
            ) {
              const chunk = ev.data?.chunk;
              const text =
                typeof chunk?.content === "string" ? chunk.content : "";
              if (text) {
                if (!startedSpeaking) {
                  startedSpeaking = true;
                  send("status", { phase: "speaking", label: "Responding..." });
                }
                send("token", { text });
              }
            }

            // The fixed "not enough information" reply is not streamed, so send it whole.
            if (
              ev.event === "on_chain_end" &&
              ev.name === "holdBack" &&
              ev.data?.output?.validatedOutput
            ) {
              startedSpeaking = true;
              send("status", { phase: "speaking", label: "Responding..." });
              send("token", { text: ev.data.output.validatedOutput.answer });
              send("metadata", ev.data.output.validatedOutput);
            }

            if (
              ev.event === "on_chain_end" &&
              ev.name === "generate" &&
              ev.data?.output?.validatedOutput
            ) {
              send("metadata", ev.data.output.validatedOutput);
            }
          }

          send("done", { ok: true });
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Pipeline execution failed";
          send("error", { message: msg });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Bad request";
    return Response.json({ error: msg }, { status: 400 });
  }
}
