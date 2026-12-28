import assert from "node:assert/strict";
import { test } from "node:test";
import { Document } from "@langchain/core/documents";
import { toChunks, type EvidenceChunk } from "@/lib/evidence/chunks";
import { compare, runQuestions, type SavedResult } from "@/lib/evidence/experiment";
import { getHoldBackMessage } from "@/lib/evidence/hold-back";
import { checkA, findLimit } from "@/lib/evidence/method-a";
import { checkB, readReply } from "@/lib/evidence/method-b";
import { readQuestions } from "@/lib/evidence/questions";

const chunk = (score: number, text = "text"): EvidenceChunk => ({
  text, file: "guide.pdf", page: 1, score,
});
const says = (content: string) => ({ invoke: async () => ({ content }) });

test("chunks keep text, file, page and score", () => {
  const doc = new Document({ pageContent: "abc", metadata: { source: "a.pdf", page: 7 } });
  assert.deepEqual(toChunks([[doc, 0.8]]), [{ text: "abc", file: "a.pdf", page: 7, score: 0.8 }]);
  assert.equal(toChunks([[new Document({ pageContent: "x" }), 0.1]])[0].page, null);
});

test("Method A compares the best score with the limit", () => {
  assert.equal(checkA([chunk(0.2), chunk(0.6)], 0.6).decision, "answer");
  assert.equal(checkA([chunk(0.59)], 0.6).decision, "dont_answer");
  assert.equal(checkA([], 0).decision, "dont_answer");
  assert.equal(checkA([chunk(NaN)], 0.6).decision, "error");
  assert.throws(() => checkA([chunk(1)], NaN));
});

test("findLimit separates the groups and prefers the safer limit", () => {
  const found = findLimit([
    { topScore: 0.8, enough: true }, { topScore: 0.7, enough: true },
    { topScore: 0.5, enough: false }, { topScore: 0.3, enough: false },
  ]);
  assert.equal(found.limit, 0.7);
  assert.equal(found.result, 1);
  assert.throws(() => findLimit([{ topScore: 0.8, enough: true }]));
});

test("Method B accepts only a clear YES or NO", async () => {
  assert.equal(readReply(" Yes. "), "answer");
  assert.equal(readReply("<think>YES?</think>NO"), "dont_answer");
  for (const bad of ["", "YES, but", "NOT SURE", "YES NO"]) assert.equal(readReply(bad), "error");
  assert.equal((await checkB("q", [chunk(1)], says("maybe"))).decision, "error");
});

test("Method B does not call the AI without text, and reports failed calls", async () => {
  const broken = { invoke: async () => { throw new Error("rate limit"); } };
  assert.equal((await checkB("q", [], broken)).decision, "dont_answer");
  const failed = await checkB("q", [chunk(1)], broken);
  assert.equal(failed.decision, "error");
  assert.equal(failed.callFailed, true);
});

test("hold-back message puts emergencies first", () => {
  assert.match(getHoldBackMessage({ isEmergency: true, couldNotCheck: true }), /^This could be an emergency/);
  assert.match(getHoldBackMessage({ isEmergency: false, couldNotCheck: false }), /enough information/);
});

const SHEET = `ID,Question,Details needed,Label,Source and page,Use
Q01,"One, with a comma?",x,Enough,p. 1,Tuning
Q02,Two?,x,Not enough,None,Tuning
Q03,Three?,x,Enough,p. 2,Test
Q04,Four?,x,Partly Enough,p. 3,Test
,,,,,
`;

test("the question sheet is read and checked", () => {
  const questions = readQuestions("\uFEFF" + SHEET);
  assert.equal(questions.length, 4);
  assert.equal(questions[0].question, "One, with a comma?");
  assert.equal(questions[3].label, "partly_enough");
  assert.throws(
    () => readQuestions("ID,Question,Label,Use\nQ1,a,Maybe,Test\nQ1,b,Enough,\n"),
    /Q1: label must[\s\S]*Q1: ID used twice[\s\S]*Use must be/,
  );
});

test("a run saves each question, resumes, and gives a fair comparison", async () => {
  const questions = readQuestions(SHEET);
  const scores: Record<string, number> = {
    "One, with a comma?": 0.8, "Two?": 0.4, "Three?": 0.9, "Four?": 0.85,
  };
  const settings = {
    model: "m", embeddingModel: "e", index: "i", namespace: "n", topK: 4, promptVersion: "p",
  };
  const saved: SavedResult[] = [];
  let searches = 0;
  let aiWorks = false;
  const run = (over = {}) =>
    runQuestions({
      questions, saved: [...saved], settings,
      search: async (q) => { searches++; return [chunk(scores[q], q)]; },
      model: {
        invoke: async (prompt) => {
          if (!aiWorks && prompt.includes("Three?")) throw new Error("429");
          return { content: /Two|Four/.test(prompt) ? "NO" : "YES" };
        },
      },
      save: (r) => saved.push(r),
      wait: async () => {}, log: () => {}, ...over,
    });

  assert.deepEqual(await run(), { done: 2, left: 2 });
  assert.throws(() => compare(questions, saved), /Not run yet: Q03, Q04/);
  aiWorks = true;
  assert.deepEqual(await run(), { done: 2, left: 0 });
  assert.equal(searches, 5); // Q03 was searched twice, finished questions were not
  await assert.rejects(run({ settings: { ...settings, model: "other" } }), /different settings/);

  const { limit, a, b } = compare(questions, saved);
  assert.equal(limit.limit, 0.8); // from Q01 and Q02 only
  assert.equal(a.correct, 1); // A wrongly answers the partly enough question
  assert.equal(a.answered.partly_enough.answered, 1);
  assert.equal(b.correct, 2);
});
