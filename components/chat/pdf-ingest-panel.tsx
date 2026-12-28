"use client";

import { useState, type ChangeEvent } from "react";
import { FileUp, FolderSync, CheckCircle2, AlertCircle, X } from "lucide-react";

interface PdfIngestPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Allows clinic staff/devs to upload disease PDFs or batch-index `data/pdfs/`
 * into Pinecone using Hugging Face embeddings.
 */
export function PdfIngestPanel({ open, onClose }: PdfIngestPanelProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  if (!open) return null;

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setBusy(true);
    setStatus(null);
    try {
      const formData = new FormData();
      Array.from(fileList).forEach((file) => formData.append("files", file));

      const res = await fetch("/api/ingest", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");

      setStatus({
        type: "success",
        message: `Indexed ${data.chunksIndexed} chunks from ${data.filesProcessed} PDF(s): ${data.fileNames.join(", ")}`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Upload failed",
      });
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  const handleFolderSync = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "folder" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Folder sync failed");

      setStatus({
        type: "success",
        message:
          data.filesProcessed === 0
            ? "No PDFs found in data/pdfs/. Paste disease PDFs there and try again."
            : `Indexed ${data.chunksIndexed} chunks from ${data.filesProcessed} PDF(s) in data/pdfs/.`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Folder sync failed",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#232323] bg-[#141414] p-5 text-[#ededed] shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Disease PDF Knowledge Base</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 text-neutral-400 hover:bg-[#202020] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-neutral-400">
          Upload disease reference PDFs directly or paste them into{" "}
          <code className="rounded bg-[#202020] px-1.5 py-0.5 text-neutral-200">
            data/pdfs/
          </code>{" "}
          and sync them into Pinecone.
        </p>

        <div className="space-y-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#333] bg-[#1a1a1a] px-4 py-4 text-sm text-neutral-200 transition hover:border-[#ec5c13]">
            <FileUp className="size-4 text-[#ec5c13]" />
            <span>{busy ? "Indexing..." : "Upload Disease PDFs"}</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple
              disabled={busy}
              onChange={handleUpload}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={handleFolderSync}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2a2a2a] bg-[#202020] px-4 py-2.5 text-sm font-medium text-neutral-200 transition hover:bg-[#2a2a2a] disabled:opacity-50"
          >
            <FolderSync className="size-4 text-[#ec5c13]" />
            Sync from data/pdfs/
          </button>
        </div>

        {status && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs ${
              status.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {status.type === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            )}
            <span>{status.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}
