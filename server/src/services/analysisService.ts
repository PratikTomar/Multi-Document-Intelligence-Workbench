/**
 * Runs one analysis end to end:
 *   ingest (validate + extract + segment, per file)
 *   -> facts per document (independent)
 *   -> interpretation across documents (collective, over facts only)
 *   -> resolve citations -> store -> read back.
 */
import { randomUUID } from 'node:crypto';
import type { AnalysisResult } from '@workbench/shared';
import type { Analyst } from '../ai/types.js';
import type { Db } from '../db/client.js';
import { getAnalysis, saveAnalysis } from '../db/repository.js';
import { AppError } from '../errors.js';
import { analyseAcrossDocuments, type CrossResult } from '../pipeline/analyze/crossDocument.js';
import { extractAllFacts } from '../pipeline/analyze/perDocument.js';
import type { ExtractorDeps } from '../pipeline/extractors/index.js';
import { ingestFiles, type UploadedFile } from '../pipeline/ingest.js';

export interface AnalysisDeps {
    db: Db;
    analyst: Analyst;
    limits: { maxFileBytes: number; maxDocChars: number; maxCharsPerCall: number };
    extractors?: ExtractorDeps;
}

const EMPTY_CROSS = (overview: string): CrossResult => ({
    overview, points: [], comparison: [], discrepancies: [], missingInformation: [], warnings: [],
});

export async function runAnalysis(instruction: string, files: UploadedFile[], deps: AnalysisDeps): Promise<AnalysisResult> {
    const { analyst, db, limits } = deps;
    const docs = await ingestFiles(files, limits, { pdfVision: analyst.readScannedPdf, ...deps.extractors });
    const warnings = docs.flatMap((d) => d.notes.map((n) => `${d.label} (${d.filename}): ${n}`));
    const processed = docs.filter((d) => d.status === 'processed');

    let factsResult: Awaited<ReturnType<typeof extractAllFacts>> = { facts: [], warnings: [], failedLabels: [] };
    let cross: CrossResult;
    if (processed.length === 0) {
        cross = EMPTY_CROSS('None of the uploaded documents could be read, so there was nothing to analyse.');
    } else {
        factsResult = await extractAllFacts(processed, instruction, analyst, limits.maxCharsPerCall);
        if (factsResult.failedLabels.length === processed.length) {
            throw new AppError(502, 'AI_UNAVAILABLE', 'The AI service could not analyse the documents. Please try again.');
        }
        if (factsResult.facts.length === 0) {
            cross = EMPTY_CROSS('No facts could be extracted from the readable documents, so no comparison was possible.');
        } else {
            const analysed = processed.filter((d) => !factsResult.failedLabels.includes(d.label));
            try {
                cross = await analyseAcrossDocuments(instruction, analysed, factsResult.facts, analyst);
            } catch (err) {
                console.error('[analysis] cross-document stage failed:', err instanceof Error ? err.message : err);
                throw new AppError(502, 'AI_UNAVAILABLE', 'The AI service could not compare the documents. Please try again.');
            }
        }
    }

    const id = randomUUID();
    saveAnalysis(db, {
        id,
        instruction,
        provider: analyst.providerUsed(),
        documents: docs,
        facts: factsResult.facts,
        cross,
        warnings: [...warnings, ...factsResult.warnings, ...cross.warnings],
    });
    return getAnalysis(db, id)!;
}
