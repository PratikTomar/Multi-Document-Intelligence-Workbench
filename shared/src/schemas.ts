/**
 * The API contract shared by server and web. Everything the server returns is
 * validated against these schemas before it leaves, and the web client parses
 * responses with them, so both sides agree on one shape.
 *
 * Two kinds of output are kept apart on purpose:
 *  - Facts are EXTRACTED: a value read from one document, with the quote and
 *    the segment (page / row) it came from. `origin: 'extracted'`.
 *  - Findings (summary, comparison judgements, discrepancies, missing info)
 *    are AI INTERPRETATION built on top of facts. They never carry free text
 *    sources of their own; they cite fact ids, and the server resolves those to
 *    document sources. `origin: 'ai_interpretation'`.
 */
import { z } from 'zod';

export const documentKinds = ['pdf', 'image', 'text', 'csv'] as const;
export const DocumentKind = z.enum(documentKinds);
export type DocumentKind = z.infer<typeof DocumentKind>;

export const DocumentStatus = z.enum(['processed', 'rejected', 'failed']);
export type DocumentStatus = z.infer<typeof DocumentStatus>;

/** How the text was obtained, so a reader knows how far to trust it. */
export const ExtractionMethod = z.enum(['pdf-text-layer', 'pdf-vision-ocr', 'image-ocr', 'plain-text', 'csv-rows']);
export type ExtractionMethod = z.infer<typeof ExtractionMethod>;

export const DocumentSummary = z.object({
    id: z.string(),
    /** Short stable label used in prompts and the UI: D1, D2, ... */
    label: z.string(),
    filename: z.string(),
    kind: DocumentKind.nullable(),
    mime: z.string().nullable(),
    sizeBytes: z.number().int().nonnegative(),
    sha256: z.string(),
    status: DocumentStatus,
    /** Why the document was rejected or failed; null when processed. */
    error: z.string().nullable(),
    method: ExtractionMethod.nullable(),
    pageCount: z.number().int().nullable(),
    charCount: z.number().int().nonnegative(),
    /** True when the document was longer than the server keeps. */
    truncated: z.boolean(),
});
export type DocumentSummary = z.infer<typeof DocumentSummary>;

/**
 * Whether a quote was found in the document text it claims to come from.
 * verified: found (near-)verbatim. weak: most of its words are there. unverified: not found.
 */
export const Support = z.enum(['verified', 'weak', 'unverified']);
export type Support = z.infer<typeof Support>;

export const SourceRef = z.object({
    documentId: z.string(),
    documentLabel: z.string(),
    filename: z.string(),
    segmentId: z.string(),
    /** Human-readable place in the document: "page 2", "row 14", "lines 1-20". */
    location: z.string(),
    quote: z.string(),
    support: Support,
});
export type SourceRef = z.infer<typeof SourceRef>;

export const Fact = z.object({
    id: z.string(),
    origin: z.literal('extracted'),
    /** Normalised field name, snake_case: applicant_name, annual_revenue, licence_number. */
    key: z.string(),
    value: z.string(),
    source: SourceRef,
});
export type Fact = z.infer<typeof Fact>;

export const Severity = z.enum(['high', 'medium', 'low']);
export type Severity = z.infer<typeof Severity>;

export const ComparisonCell = z.object({
    documentId: z.string(),
    /** The extracted fact for this field in this document, or null when the document does not state it. */
    factId: z.string().nullable(),
    value: z.string().nullable(),
});
export type ComparisonCell = z.infer<typeof ComparisonCell>;

export const ComparisonRow = z.object({
    field: z.string(),
    /** One cell per processed document, in document order. Cells are extracted facts. */
    cells: z.array(ComparisonCell),
    /** The AI's judgement of the row (interpretation, not extraction). */
    assessment: z.enum(['consistent', 'inconsistent', 'incomplete']),
    note: z.string(),
});
export type ComparisonRow = z.infer<typeof ComparisonRow>;

export const Finding = z.object({
    id: z.string(),
    origin: z.literal('ai_interpretation'),
    title: z.string(),
    detail: z.string(),
    severity: Severity,
    /** Fact ids the finding relies on, resolved to sources below. */
    factIds: z.array(z.string()),
    sources: z.array(SourceRef),
});
export type Finding = z.infer<typeof Finding>;

export const MissingItem = z.object({
    id: z.string(),
    origin: z.literal('ai_interpretation'),
    item: z.string(),
    detail: z.string(),
    /** Documents where the information was expected but not found. */
    missingFrom: z.array(z.string()),
    /** Facts showing why it was expected (e.g. present in another document). May be empty. */
    factIds: z.array(z.string()),
    sources: z.array(SourceRef),
});
export type MissingItem = z.infer<typeof MissingItem>;

export const SummaryPoint = z.object({
    text: z.string(),
    factIds: z.array(z.string()),
    sources: z.array(SourceRef),
});
export type SummaryPoint = z.infer<typeof SummaryPoint>;

export const AiProviderName = z.enum(['gemini', 'openai', 'mock']);
export type AiProviderName = z.infer<typeof AiProviderName>;

export const AnalysisResult = z.object({
    id: z.string(),
    instruction: z.string(),
    createdAt: z.string(),
    provider: AiProviderName,
    documents: z.array(DocumentSummary),
    facts: z.array(Fact),
    summary: z.object({
        origin: z.literal('ai_interpretation'),
        overview: z.string(),
        points: z.array(SummaryPoint),
    }),
    comparison: z.array(ComparisonRow),
    discrepancies: z.array(Finding),
    missingInformation: z.array(MissingItem),
    /** Things the reader should know about this run: truncation, dropped citations, OCR use. */
    warnings: z.array(z.string()),
});
export type AnalysisResult = z.infer<typeof AnalysisResult>;

export const AnalysisListItem = z.object({
    id: z.string(),
    instruction: z.string(),
    createdAt: z.string(),
    provider: AiProviderName,
    documentCount: z.number().int(),
    discrepancyCount: z.number().int(),
});
export type AnalysisListItem = z.infer<typeof AnalysisListItem>;

export const ApiError = z.object({
    error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiError = z.infer<typeof ApiError>;

/** Example instructions from the brief, offered as one-click chips. */
export const EXAMPLE_INSTRUCTIONS = [
    'Compare the information across all uploaded documents.',
    'Identify inconsistencies between the application form and supporting documents.',
    'Extract key dates, obligations, financial values, and missing information.',
    'Compare the financial position of the companies represented in the documents.',
    'Highlight discrepancies in names, addresses, licence details, or revenue figures.',
] as const;
