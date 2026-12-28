import fs from "node:fs/promises";
import path from "node:path";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import { getPineconeVectorStore } from "@/lib/rag/pinecone";

export interface IngestResult {
  filesProcessed: number;
  chunksIndexed: number;
  fileNames: string[];
}

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 900,
  chunkOverlap: 150,
});

/** Extracts text from a PDF buffer and splits it into LangChain Documents. */
async function pdfBufferToDocuments(
  buffer: Buffer,
  fileName: string,
): Promise<Document[]> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const docs: Document[] = [];

    // Cut each page separately so every chunk keeps its own page number.
    for (const page of result.pages) {
      const pageText = page.text.trim();
      if (!pageText) continue;

      const pageDocs = await splitter.createDocuments(
        [pageText],
        [{ source: fileName, page: page.num }],
      );
      docs.push(...pageDocs);
    }

    return docs;
  } finally {
    await parser.destroy();
  }
}

/** Ingests one or more uploaded PDF files into Pinecone. */
export async function ingestPdfBuffers(
  files: Array<{ name: string; buffer: Buffer }>,
): Promise<IngestResult> {
  const allDocs: Document[] = [];
  const fileNames: string[] = [];

  for (const file of files) {
    const docs = await pdfBufferToDocuments(file.buffer, file.name);
    allDocs.push(...docs);
    fileNames.push(file.name);
  }

  if (allDocs.length > 0) {
    const vectorStore = await getPineconeVectorStore();
    await vectorStore.addDocuments(allDocs);
  }

  return {
    filesProcessed: files.length,
    chunksIndexed: allDocs.length,
    fileNames,
  };
}

/** Batch-ingests all `.pdf` files placed in `data/pdfs/`. */
export async function ingestLocalPdfFolder(): Promise<IngestResult> {
  const pdfDir = path.join(process.cwd(), "data", "pdfs");
  await fs.mkdir(pdfDir, { recursive: true });
  const entries = await fs.readdir(pdfDir);
  const pdfFiles = entries.filter((f) => f.toLowerCase().endsWith(".pdf"));

  const files = await Promise.all(
    pdfFiles.map(async (name) => ({
      name,
      buffer: await fs.readFile(path.join(pdfDir, name)),
    })),
  );

  return ingestPdfBuffers(files);
}
