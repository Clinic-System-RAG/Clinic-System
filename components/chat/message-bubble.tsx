"use client";

import { AlertTriangle, BookOpen, HeartHandshake, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UrgencyLevel } from "@/lib/ai/schemas";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  urgencyLevel?: UrgencyLevel;
  followUpQuestions?: string[];
  sources?: string[];
  disclaimer?: string;
}

const URGENCY_STYLES: Record<UrgencyLevel, { label: string; className: string }> = {
  routine: {
    label: "Routine Care",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  consult_soon: {
    label: "Consult Clinician Soon",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  urgent: {
    label: "Urgent Attention",
    className: "border-orange-500/40 bg-orange-500/15 text-orange-300",
  },
  emergency: {
    label: "Emergency — Seek Immediate Care",
    className: "border-red-500/50 bg-red-500/15 text-red-300",
  },
};

interface MessageBubbleProps {
  message: ChatMessage;
  onSelectFollowUp?: (question: string) => void;
}

/** Renders a single patient or assistant message with triage badges and PDF sources. */
export function MessageBubble({
  message,
  onSelectFollowUp,
}: MessageBubbleProps) {
  const isUser = message.role === "user";
  const urgency = message.urgencyLevel
    ? URGENCY_STYLES[message.urgencyLevel]
    : null;

  return (
    <div
      className={cn(
        "flex w-full",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed",
          isUser
            ? "bg-[#ec5c13] text-white"
            : "border border-[#232323] bg-[#161616] text-[#ededed]",
        )}
      >
        {!isUser && urgency && (
          <div className="mb-2 flex items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                urgency.className,
              )}
            >
              {message.urgencyLevel === "emergency" ? (
                <AlertTriangle className="size-3.5" />
              ) : (
                <HeartHandshake className="size-3.5" />
              )}
              {urgency.label}
            </span>
          </div>
        )}

        <div className="whitespace-pre-wrap">{message.content}</div>

        {!isUser && message.followUpQuestions && message.followUpQuestions.length > 0 && (
          <div className="mt-3 border-t border-[#262626] pt-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-400">
              <Sparkles className="size-3 text-[#ec5c13]" />
              Help us tailor this for you:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {message.followUpQuestions.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onSelectFollowUp?.(q)}
                  className="rounded-full border border-[#2c2c2c] bg-[#202020] px-3 py-1 text-left text-xs text-neutral-200 transition hover:border-[#ec5c13]/60 hover:text-white"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {!isUser && message.sources && message.sources.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-neutral-400">
            <BookOpen className="size-3.5 text-neutral-500" />
            <span>Sources:</span>
            {message.sources.map((src) => (
              <span
                key={src}
                className="rounded bg-[#202020] px-1.5 py-0.5 text-[11px] text-neutral-300"
              >
                {src}
              </span>
            ))}
          </div>
        )}

        {!isUser && message.disclaimer && (
          <p className="mt-2 text-[11px] text-neutral-500">
            {message.disclaimer}
          </p>
        )}
      </div>
    </div>
  );
}
