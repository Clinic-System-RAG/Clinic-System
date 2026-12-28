"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Database, Mic, RotateCcw, Stethoscope } from "lucide-react";
import {
  HandoffBeam,
  createSimulatedVoice,
  type BeamPhase,
} from "@/components/ui/handoff-beam";
import { MessageBubble, type ChatMessage } from "@/components/chat/message-bubble";
import { PdfIngestPanel } from "@/components/chat/pdf-ingest-panel";
import type { ClinicalResponse } from "@/lib/ai/schemas";
import { cn } from "@/lib/utils";

const voiceLevel = createSimulatedVoice(11);

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hello! I'm your Clinic Support Assistant. Share your symptoms or condition (and your age if comfortable), and I'll provide calm, evidence-based guidance from our clinic's medical guides.",
};

function createThreadId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `visit-${Date.now()}`;
}

/**
 * Main Clinic Support Chat interface:
 * - Wraps the composer in HandoffBeam (idle -> listening -> thinking -> speaking)
 * - Streams tokens one-by-one over SSE from /api/chat
 * - Preserves multi-turn memory via threadId
 */
export function ClinicChat() {
  const [threadId, setThreadId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<BeamPhase>("idle");
  const [statusLabel, setStatusLabel] = useState<string>("");
  const [ingestOpen, setIngestOpen] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setThreadId((prev) => prev || createThreadId());
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const isBusy = phase === "thinking" || phase === "speaking";

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isBusy) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: text,
    };
    const assistantId = `assistant-${Date.now()}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput("");
    setPhase("thinking");
    setStatusLabel("Checking safety & clinic guides...");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId, message: text }),
      });

      if (!res.ok || !res.body) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const lines = rawEvent.split("\n");
          let eventName = "message";
          let dataLine = "";

          for (const line of lines) {
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
          }

          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);

          if (eventName === "status") {
            setPhase(payload.phase as BeamPhase);
            setStatusLabel(payload.label ?? "");
          } else if (eventName === "token") {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: m.content + String(payload.text ?? "") }
                  : m,
              ),
            );
          } else if (eventName === "metadata") {
            const meta = payload as ClinicalResponse;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      content: m.content || meta.answer,
                      urgencyLevel: meta.urgencyLevel,
                      followUpQuestions: meta.followUpQuestions,
                      sources: meta.sources,
                      disclaimer: meta.disclaimer,
                    }
                  : m,
              ),
            );
          } else if (eventName === "error") {
            throw new Error(payload.message || "Streaming error");
          }
        }
      }
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : "Unable to reach clinic assistant.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content: `I'm sorry, I ran into a technical issue: ${errText}. If you are experiencing urgent symptoms, please contact your clinic or emergency services directly.`,
              }
            : m,
        ),
      );
    } finally {
      setPhase("idle");
      setStatusLabel("");
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleNewVisit = () => {
    if (isBusy) return;
    setThreadId(createThreadId());
    setMessages([WELCOME_MESSAGE]);
    setPhase("idle");
    setStatusLabel("");
  };

  const handleFollowUp = (question: string) => {
    setInput(question);
    setPhase("listening");
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#111111] text-[#ededed]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1f1f1f] bg-[#111111]/90 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-[#ec5c13]/15 text-[#ec5c13]">
              <Stethoscope className="size-5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight">
                Clinic Support Assistant
              </h1>
              <p className="text-xs text-neutral-400">
                {statusLabel || "Calm, evidence-based patient guidance"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIngestOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#181818] px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:border-[#ec5c13]/60"
            >
              <Database className="size-3.5 text-[#ec5c13]" />
              Manage PDFs
            </button>
            <button
              type="button"
              onClick={handleNewVisit}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#262626] bg-[#181818] px-3 py-1.5 text-xs font-medium text-neutral-300 transition hover:bg-[#202020] disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" />
              New Visit
            </button>
          </div>
        </div>
      </header>

      {/* Conversation History */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            onSelectFollowUp={handleFollowUp}
          />
        ))}
        <div ref={endRef} />
      </main>

      {/* Composer wrapped with HandoffBeam */}
      <footer className="sticky bottom-0 z-20 bg-gradient-to-t from-[#111111] via-[#111111] to-transparent px-4 pt-3 pb-5">
        <div className="mx-auto w-full max-w-3xl">
          <HandoffBeam
            phase={phase}
            level={voiceLevel}
            palette="ember"
            className="w-full shadow-[0_14px_20px_-6px_rgba(0,0,0,0.45)]"
          >
            <form
              onSubmit={handleSubmit}
              className="flex h-16 w-full items-center gap-2 rounded-[32px] border border-[color:var(--bjork-border,#232323)] bg-[color:var(--bjork-surface,#121212)] py-2 pr-2 pl-5 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-inset has-[input:focus-visible]:ring-[color:var(--bjork-accent,#ec5c13)]"
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (!isBusy) setPhase(val.trim() ? "listening" : "idle");
                }}
                onFocus={() => {
                  if (!isBusy) setPhase("listening");
                }}
                onBlur={() => {
                  if (!isBusy && !input.trim()) setPhase("idle");
                }}
                disabled={isBusy}
                aria-label="Message"
                placeholder="Describe your symptoms, condition, or age..."
                className="min-w-0 flex-1 bg-transparent text-[15px] text-[color:var(--bjork-text,#ededed)] outline-none placeholder:text-[color:var(--bjork-text-soft,rgba(237,237,237,0.5))]"
              />
              <button
                type="button"
                aria-label="Use microphone"
                onClick={() => {
                  if (!isBusy) setPhase("listening");
                }}
                className={cn(
                  "grid size-10 shrink-0 place-items-center rounded-full border border-[color:var(--bjork-border,#232323)] bg-[color:var(--bjork-surface-active,#202020)] text-[color:var(--bjork-text-medium,rgba(237,237,237,0.72))] transition active:scale-[0.97]",
                )}
              >
                <Mic size={18} aria-hidden="true" />
              </button>
              <button
                type="submit"
                disabled={isBusy || !input.trim()}
                aria-label="Send"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[color:var(--bjork-surface-active,#202020)] text-[color:var(--bjork-text-medium,rgba(237,237,237,0.72))] transition hover:bg-[#ec5c13] hover:text-white active:scale-[0.97] disabled:opacity-40"
              >
                <ArrowUp size={18} aria-hidden="true" />
              </button>
            </form>
          </HandoffBeam>
        </div>
      </footer>

      <PdfIngestPanel open={ingestOpen} onClose={() => setIngestOpen(false)} />
    </div>
  );
}
