import { NextRequest } from "next/server";
import { ingestLocalPdfFolder, ingestPdfBuffers } from "@/lib/rag/ingest";

/**
 * POST /api/ingest
 * Accepts either multipart/form-data with `files` (PDF uploads)
 * or a JSON body `{ mode: "folder" }` to index all PDFs in `data/pdfs/`.
 */
export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const uploaded = formData.getAll("files");
      const files: Array<{ name: string; buffer: Buffer }> = [];

      for (const item of uploaded) {
        if (item instanceof File && item.name.toLowerCase().endsWith(".pdf")) {
          const arrayBuffer = await item.arrayBuffer();
          files.push({
            name: item.name,
            buffer: Buffer.from(arrayBuffer),
          });
        }
      }

      if (files.length === 0) {
        return Response.json(
          { error: "Please attach at least one .pdf file." },
          { status: 400 },
        );
      }

      const result = await ingestPdfBuffers(files);
      return Response.json(result);
    }

    const result = await ingestLocalPdfFolder();
    return Response.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PDF ingestion failed";
    return Response.json({ error: msg }, { status: 500 });
  }
}
