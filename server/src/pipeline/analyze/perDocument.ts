/**
 * Stage 2 (independent): facts from each document on its own. A document is
 * sent in batches of segments no larger than `maxCharsPerCall`, so long
 * documents never become one oversized prompt. Every fact the model returns is
 * checked: its segment must belong to the document, and its quote must be found
 * in that segment (quoteSupport). Fact ids (F1, F2, ...) are assigned here.
 */
import type { Analyst, RawFact } from '../../ai/types.js';
import type { IngestedDocument, Segment } from '../types.js';
import { quoteSupport } from '../verify.js';
import type { Support } from '@workbench/shared';

export interface CheckedFact {
    id: string;
    documentId: string;
    documentLabel: string;
    segmentId: string;
    location: string;
    key: string;
    value: string;
    quote: string;
    support: Support;
}

const MAX_FACTS_PER_DOC = 120;
const CONCURRENCY = 3;

export function batchSegments(segments: Segment[], maxChars: number): Segment[][] {
    const batches: Segment[][] = [];
    let current: Segment[] = [];
    let size = 0;
    for (const s of segments) {
        if (current.length > 0 && size + s.text.length > maxChars) {
            batches.push(current);
            current = [];
            size = 0;
        }
        current.push(s);
        size += s.text.length;
    }
    if (current.length > 0) batches.push(current);
    return batches;
}

/** Runs `work` over items with at most `limit` in flight; results keep input order. */
async function mapLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
    const results = new Array<R>(items.length);
    let next = 0;
    const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await work(items[i]!);
        }
    });
    await Promise.all(lanes);
    return results;
}

export interface PerDocumentResult {
    facts: CheckedFact[];
    warnings: string[];
    /** Documents whose fact extraction failed outright. */
    failedLabels: string[];
}

export async function extractAllFacts(
    docs: IngestedDocument[],
    instruction: string,
    analyst: Analyst,
    maxCharsPerCall: number,
): Promise<PerDocumentResult> {
    const warnings: string[] = [];
    const failedLabels: string[] = [];

    const perDoc = await mapLimited(docs, CONCURRENCY, async (doc) => {
        const bySegment = new Map(doc.segments.map((s) => [s.id, s]));
        const raw: RawFact[] = [];
        try {
            for (const batch of batchSegments(doc.segments, maxCharsPerCall)) {
                raw.push(
                    ...(await analyst.extractFacts({
                        instruction,
                        document: { label: doc.label, filename: doc.filename, kind: doc.kind!, method: doc.method! },
                        segments: batch,
                    })),
                );
            }
        } catch (err) {
            console.error(`[facts] ${doc.label} failed:`, err instanceof Error ? err.message : err);
            failedLabels.push(doc.label);
            warnings.push(`Facts could not be extracted from ${doc.label} (${doc.filename}); it is left out of the analysis.`);
            return [];
        }

        const seen = new Set<string>();
        const checked: Omit<CheckedFact, 'id'>[] = [];
        let foreign = 0;
        for (const f of raw) {
            const segment = bySegment.get(f.segmentId);
            if (!segment) {
                foreign += 1;
                continue;
            }
            const dedupe = `${f.key}\u0000${f.value.toLowerCase()}`;
            if (seen.has(dedupe)) continue;
            seen.add(dedupe);
            checked.push({
                documentId: doc.id,
                documentLabel: doc.label,
                segmentId: segment.id,
                location: segment.location,
                key: f.key,
                value: f.value,
                quote: f.quote || f.value,
                support: quoteSupport(f.quote || f.value, f.value, segment.text),
            });
        }
        if (foreign > 0) warnings.push(`${foreign} fact(s) from ${doc.label} cited a segment that does not exist and were dropped.`);
        if (checked.length > MAX_FACTS_PER_DOC) {
            warnings.push(`${doc.label} produced ${checked.length} facts; only the first ${MAX_FACTS_PER_DOC} were kept.`);
        }
        const unverified = checked.filter((f) => f.support === 'unverified').length;
        if (unverified > 0) {
            warnings.push(`${unverified} fact(s) from ${doc.label} could not be found verbatim in the document; they are marked unverified.`);
        }
        return checked.slice(0, MAX_FACTS_PER_DOC);
    });

    let n = 0;
    const facts = perDoc.flat().map((f) => ({ ...f, id: `F${++n}` }));
    return { facts, warnings, failedLabels };
}
