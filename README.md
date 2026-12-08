# Multi-Document Intelligence Workbench

You upload several documents and say what analysis you want. The app returns a
structured result: a summary, a comparison table, discrepancies, missing
information and the extracted key-value facts. **Every finding links back to the
document, page or row, and exact quote that supports it.** Values read from a
document are labelled *Extracted*, and conclusions drawn from them are labelled
*AI interpretation*, so the two are never mixed up.

Stack: React 18 + Vite + Tailwind (web) · Node + Express (API) · TypeScript
throughout · SQLite via Drizzle ORM · unpdf (pdf.js) for PDFs · tesseract.js for
image OCR · Papa Parse for CSV · Gemini or OpenAI for analysis, plus an offline
mock analyst so it runs without any API key.

---

## Quick start

Requires Node 20+ (developed on Node 24).

```bash
npm install            # also builds the shared contract package
cp .env.example .env   # optional: add GEMINI_API_KEY or OPENAI_API_KEY
npm run db:migrate     # creates server/data/workbench.db (the API also migrates on start)
npm run db:seed        # optional: one demo analysis of samples/
npm run dev            # API on :4000, web on http://localhost:5173
```

Open http://localhost:5173 and drop in the files from `samples/` (including
`samples/invalid/`). Pick the example instruction *"Highlight discrepancies in
names, addresses, licence details, or revenue figures."* and choose **Analyse
documents**.

- **With no API key** the offline mock analyst runs. It is deterministic and
  finds all five discrepancies planted in the samples.
- **With `GEMINI_API_KEY`** (or `OPENAI_API_KEY`) a real LLM does the
  extraction and the analysis. Gemini is tried first and OpenAI is the fallback.
  Set `AI_PROVIDER=mock` to force the mock even when keys are present.

Other scripts:

| Command | What it does |
|---|---|
| `npm test` | Server tests (29) and web tests (3). No network or keys needed. |
| `npm run typecheck` | Strict TypeScript across server and web. |
| `npm run build` | Production builds (`server/dist`, `web/dist`). |
| `npm run samples` | Regenerates the synthetic sample documents. |
| `npm run db:seed` | Optional: stores one demo analysis of `samples/` so the history list is not empty. |

> Image OCR: the first image you analyse makes tesseract.js download its
> English model (about 10 MB) into `server/data/ocr-cache/`. Later runs are
> offline.

---

## Architecture

```
web (React)                      server (Express)                                    SQLite
───────────                      ────────────────                                    ──────
UploadPanel ── multipart ──▶ POST /api/analyses
                               │ multer (memory only, size/count limits)
                               │ zod: instruction
                               ▼
                         ┌─ 1. ingest  (per file, independent, never fails the batch)
                         │    validate.ts   magic bytes, extension must match content,
                         │                  UTF-8 check, filename sanitising, sha256
                         │    extractors/   pdf (text layer → AI vision for scans),
                         │                  image (tesseract OCR), csv (row = unit), text
                         │    segment.ts    ≤1.5k-char segments with stable ids  D2-S7
                         │                  and a location ("page 2", "row 4"); per-doc cap
                         │
                         ├─ 2. facts per document  (INDEPENDENT)
                         │    one document per prompt, batched by MAX_CHARS_PER_CALL,
                         │    text wrapped in <document untrusted> / <segment id> tags
                         │    → {key, value, segmentId, quote}
                         │    verify.ts: the quote must be in the cited segment
                         │    → verified / weak / unverified;  ids F1..Fn assigned
                         │
                         ├─ 3. cross-document  (COLLECTIVE)
                         │    the prompt holds the instruction plus the FACTS, not raw text
                         │    → summary, comparison, discrepancies, missing info,
                         │      each citing fact ids
                         │    crossDocument.ts: unknown ids dropped; comparison cells
                         │    filled from extracted facts; findings without evidence dropped
                         │
                         └─ 4. store ──────────────────────────────────────────▶ analyses
                                read back + validate with the shared zod schema    documents
ResultView ◀── JSON ──────────────────────────────────────────────────────────── segments
  tabs, source badges (quote + check), copy Markdown/JSON                          facts
                                                                                   findings
                                                                                   finding_facts
```

**Provenance is relational:** finding → `finding_facts` → fact → segment →
document. Any statement in the UI can be traced to the exact text it relies on
with a join.

**Layout**

```
shared/   zod API contract and types, used by both server and web
server/
  src/pipeline/      validate, extractors/, segment, verify, ingest, analyze/{perDocument,crossDocument}
  src/ai/            generateJson (Gemini→OpenAI, retry on bad JSON), prompts, llmAnalyst, mockAnalyst
  src/db/            schema, client, repository
  src/services/      analysisService (runs the stages in order)
  src/routes/, app.ts, index.ts
  drizzle/           generated SQL migration
web/src/
  components/        UploadPanel, DropZone, HistoryList, CopyButton, results/*
  lib/               api (zod-parsed), exportText (Markdown with citations), files
samples/             synthetic documents + generator
```

The pipeline depends on an `Analyst` interface (`server/src/ai/types.ts`), not
on a provider. The LLM analyst and the mock analyst are interchangeable, and
tests use the mock.

### Design decisions

- **Two stages, not one big prompt.** Each document is read by itself (stage 2),
  so document boundaries survive and every fact belongs to exactly one
  document. The comparison stage (stage 3) sees only the extracted facts, which
  keeps its prompt small, however long the documents are.
- **The model can interpret, but it cannot invent sources.** The model cites
  fact ids; the server resolves them, discards unknown ids, and builds table
  cells from stored facts rather than from model text.
- **Quotes are checked without AI.** A fact whose quote cannot be found in its
  segment is shown as *unverified* (red dot) and counted in the warnings.
- **The response is rebuilt from the database** and validated against the shared
  schema. What you see is exactly what was stored, and a shape mismatch is
  caught on the server rather than in the browser.

---

## Assumptions

- A "document" is a single file. Supported: PDF, PNG/JPEG, TXT/MD, CSV. DOCX and
  XLSX are rejected with a clear reason.
- Users are interested in field-like facts: names, identifiers, dates, money,
  addresses, obligations. Analysis is anchored on those rather than on free
  prose summarisation.
- Dates written with slashes are read day-first (UK convention), e.g. `12/03/2025` is 12 March.
- Analysis runs synchronously in the request. This is fine for a handful of
  documents; see Productionisation.
- It is a single-user tool with no authentication (see Security).

## Completed functionality

- Multi-file upload (drag and drop or browse), with client-side checks that mirror the server's.
- Five formats across four kinds: PDF (text layer; scanned PDFs through Gemini vision when a key is set), PNG/JPEG (OCR), CSV, TXT/MD.
- Per-file validation and graceful rejection: unsupported type, extension/content mismatch, empty, oversized, non-UTF-8 or binary text, unreadable or password-protected PDF, image OCR failure. The rest of the batch still runs.
- A user-defined instruction (5–2000 chars), with the brief's five examples as one-click chips.
- Independent per-document extraction, then collective analysis.
- Results as a summary, a comparison table, a discrepancy list (with severity), a missing-information report, and an extracted facts (key-value) table, plus per-document status.
- A source badge on every finding (document, page or row, quote, verification state), and a clear **Extracted** vs **AI interpretation** label.
- Copy as Markdown (per section, or the whole report with citations) or as JSON.
- History of past analyses, kept in SQLite and addressable by URL (`?analysis=<id>`).
- Warnings that surface truncation, OCR use, malformed CSV rows, unverified quotes and dropped citations.
- Tests: validation, segmentation and batching, quote verification and value normalisation, citation resolution, a full end-to-end pipeline run on the samples (it checks that every planted discrepancy is found and cited to the right document and page), and the HTTP API (including 400/404/413 paths). There is also a web test for the copied output.

## Known limitations

- **Synchronous processing.** A large batch with a real LLM can take tens of seconds, and the request holds open until it finishes.
- **Size caps instead of streaming.** By default: 10 files, 10 MB each, 120k characters kept per document (the rest is reported as truncated), and 120 facts per document.
- **OCR accuracy.** Tesseract handles clean scans well, but photos, handwriting and stamps poorly. The UI warns whenever OCR was used. Scanned *PDFs* need a Gemini key; without one they are rejected with an explanation.
- **The mock analyst is shallow.** It reads `Label: value` lines, normalises money, dates and common abbreviations, and compares by key. It does not understand prose or synonyms beyond a small map, and it uses the instruction only to order fields. It is for demos and tests; the LLM path is the real one.
- **Verification is lexical.** It confirms that a quote exists in the document, not that the model's *interpretation* of it is right.
- No authentication, multi-tenancy, deletion or retention policy.
- English only.

## Security considerations

- **Uploads never touch disk.** Multer uses memory storage. Only the extracted text is stored, never the original bytes. Each file's SHA-256 is recorded for traceability.
- **File types are decided by content.** Magic bytes are checked for PDF, PNG and JPEG. Text must decode as strict UTF-8 with no NUL bytes. The extension must agree with the content, and the browser's MIME type is ignored.
- **Limits** cover file size, file count, multipart field count and size, instruction length, per-document characters and per-call prompt size.
- **Filenames are sanitised**: no directories or control characters, and bounded length. They are only ever displayed, never used as paths.
- **Prompt injection.** Document text sits inside tagged blocks marked untrusted. Tag-closing sequences in the text are neutralised, and the system prompts tell the model to ignore instructions found in documents. The comparison stage never sees raw text at all. `cover_letter.txt` contains a real injection attempt, and the pipeline test checks the result is unaffected.
- **Model output is untrusted.** It is zod-validated, its citations are checked against real fact ids, its quotes are checked against the source text, and it is rendered as text by React (no HTML injection).
- **HTTP hardening:** helmet headers, a CORS allow-list, rate limiting on analysis, JSON body limits, and a central error handler that never sends internal messages or stack traces to the client.
- **Secrets** come only from the environment (`.env` is git-ignored; `.env.example` has no values).
- **No real data.** Every sample document is synthetic and generated by `samples/generate.mts`.

## How I would productionise it

1. **Async jobs.** `POST` would store the uploads in object storage and enqueue a job (BullMQ/SQS), returning `202` with a job id. Workers would run the stages, with progress pushed over SSE or WebSocket and a retry policy for each stage.
2. **Storage.** Postgres instead of SQLite (the Drizzle schema ports almost unchanged), with object storage (S3) for originals, encryption at rest, and retention and deletion policies.
3. **Upload safety.** Antivirus scanning (ClamAV or a cloud scanner) before extraction, and extraction in a sandboxed worker with CPU, memory and time limits, since pdf.js and tesseract handle hostile input.
4. **Auth and tenancy.** SSO/OIDC, with every row scoped to a tenant and user, and an audit log of who analysed what.
5. **Large documents.** Retrieval instead of truncation: embed segments, retrieve the ones relevant to the instruction for each document, and stream map-reduce extraction for very long files.
6. **Quality.** A labelled evaluation set of synthetic document bundles with known discrepancies, scoring precision and recall of findings and citation accuracy in CI. Track the unverified-quote rate as an online metric, and pin model versions.
7. **Operations.** Structured logs with request and job ids, OpenTelemetry traces across stages, token and cost metrics per analysis, provider failover and circuit breakers, and per-tenant rate limits and budgets.
8. **Layout-aware extraction.** Table and form extraction (e.g. a document-AI service) for complex PDFs; the current extractor reads text order only.

---

## AI tools used and decisions made

**Tools.** This project was built with **Claude Code** (Anthropic's CLI agent,
running Claude Sonnet 5.5), which wrote most of the code from my direction.
Some modules were adapted from my own existing app, *Inkwell*:
- `generateJson`: the Gemini→OpenAI JSON client
- the PDF text-layer-then-vision fallback
- the word-coverage citation check
- the `fold`/`tokenize` text helpers
- the drop-zone pattern

Each adapted file says so in its header comment.

**Decisions I made personally**
- Reuse the proven pieces of my Inkwell app (AI JSON client, PDF/OCR fallback, citation checking) rather than start from scratch.
- SQLite over PostgreSQL, so a reviewer can run the project with zero setup (the Drizzle schema is portable).
- Gemini with OpenAI fallback, plus a deterministic offline mock, so the app runs and is testable without any key.
- A standalone repository for the submission, kept separate from Inkwell.

<!-- TODO (author): add the remaining decisions you made yourself, in your own words, e.g. reviewing the two-stage
     pipeline design, the fact/interpretation split, the sample scenario, and anything you changed after review. -->

**Decisions proposed by the AI tool and accepted after review:** the two-stage
pipeline (per-document facts, then cross-document analysis over facts only); the
fact-id citation model and server-side citation resolution; lexical quote
verification; switching from `pdf-parse` to `unpdf` after the old bundled pdf.js
failed on a valid PDF; the sample scenario with planted discrepancies.
