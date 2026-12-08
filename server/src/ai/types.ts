/**
 * What an analyst (LLM-backed or mock) must do. The pipeline only talks to this
 * interface, so swapping providers never touches pipeline code.
 */
import { z } from 'zod';
import type { AiProviderName, DocumentKind, ExtractionMethod } from '@workbench/shared';
import type { Segment } from '../pipeline/types.js';

const text = (max: number) => z.string().trim().max(max);

/** Output of the per-document stage: facts from ONE document. */
export const RawFactsSchema = z.object({
    facts: z
        .array(
            z.object({
                key: text(80).min(1),
                // Empty means the document has the field but leaves it blank.
                value: text(500),
                segmentId: text(40),
                quote: text(400),
            }),
        )
        .max(80),
});
export type RawFact = z.infer<typeof RawFactsSchema>['facts'][number];

const factIds = z.array(text(20)).max(40);

/** Output of the cross-document stage: interpretation over facts, citing fact ids. */
export const RawCrossSchema = z.object({
    summary: z.object({
        overview: text(2000),
        points: z.array(z.object({ text: text(600).min(1), factIds })).max(10),
    }),
    comparison: z
        .array(
            z.object({
                field: text(120).min(1),
                factIds,
                assessment: z.enum(['consistent', 'inconsistent', 'incomplete']),
                note: text(600),
            }),
        )
        .max(40),
    discrepancies: z
        .array(
            z.object({
                title: text(200).min(1),
                detail: text(1000),
                severity: z.enum(['high', 'medium', 'low']),
                factIds,
            }),
        )
        .max(30),
    missingInformation: z
        .array(
            z.object({
                item: text(200).min(1),
                detail: text(1000),
                missingFrom: z.array(text(10)).max(20),
                factIds,
            }),
        )
        .max(30),
});
export type RawCross = z.infer<typeof RawCrossSchema>;

export interface DocumentBrief {
    label: string;
    filename: string;
    kind: DocumentKind;
    method: ExtractionMethod;
}

export interface FactsRequest {
    instruction: string;
    document: DocumentBrief;
    segments: Segment[];
}

export interface FactLine {
    id: string;
    documentLabel: string;
    key: string;
    value: string;
    location: string;
}

export interface CrossRequest {
    instruction: string;
    documents: DocumentBrief[];
    facts: FactLine[];
}

export interface Analyst {
    /** Facts from one document (one batch of its segments). */
    extractFacts(req: FactsRequest): Promise<RawFact[]>;
    /** Interpretation across all documents' facts. */
    crossAnalyse(req: CrossRequest): Promise<RawCross>;
    /** Reads a scanned PDF page by page; absent when no vision model is available. */
    readScannedPdf?: (buffer: Buffer) => Promise<string[]>;
    /** Which provider produced the analysis (for LLMs: whichever answered last). */
    providerUsed(): AiProviderName;
}
