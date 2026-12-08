/**
 * Stage 1: uploads -> documents with segments. Each file is validated and
 * extracted on its own; a bad file is marked rejected/failed with a reason and
 * never stops the rest of the batch.
 */
import { randomUUID } from 'node:crypto';
import { ExtractionError } from '../errors.js';
import { extract, type ExtractorDeps } from './extractors/index.js';
import { segmentDocument } from './segment.js';
import type { IngestedDocument } from './types.js';
import { validateUpload } from './validate.js';

export interface UploadedFile {
    originalname: string;
    buffer: Buffer;
}

export async function ingestFiles(
    files: UploadedFile[],
    limits: { maxFileBytes: number; maxDocChars: number },
    deps: ExtractorDeps,
): Promise<IngestedDocument[]> {
    return Promise.all(
        files.map(async (file, i): Promise<IngestedDocument> => {
            const label = `D${i + 1}`;
            const checked = validateUpload(file, limits);
            const base = {
                id: randomUUID(),
                label,
                filename: checked.filename,
                sizeBytes: checked.sizeBytes,
                sha256: checked.sha256,
                method: null,
                pageCount: null,
                segments: [],
                charCount: 0,
                truncated: false,
                notes: [],
            };
            if (!checked.ok) {
                return { ...base, kind: null, mime: null, status: 'rejected', error: checked.reason };
            }
            const typed = { ...base, kind: checked.kind, mime: checked.mime };
            try {
                const extraction = await extract(checked, deps);
                const { segments, charCount, truncated } = segmentDocument(label, extraction.units, limits.maxDocChars);
                if (segments.length === 0) {
                    return { ...typed, status: 'failed', error: 'No text could be extracted from this document.' };
                }
                const notes = [...extraction.notes];
                if (truncated) notes.push(`Only the first ${charCount.toLocaleString('en-GB')} characters were analysed.`);
                return {
                    ...typed,
                    status: 'processed',
                    error: null,
                    method: extraction.method,
                    pageCount: extraction.pageCount,
                    segments,
                    charCount,
                    truncated,
                    notes,
                };
            } catch (err) {
                if (!(err instanceof ExtractionError)) console.error(`[ingest] ${checked.filename}:`, err);
                const error = err instanceof ExtractionError ? err.message : 'The document could not be processed.';
                return { ...typed, status: 'failed', error };
            }
        }),
    );
}
