import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMockAnalyst } from '../ai/mockAnalyst.js';
import { openDb, runMigrations } from '../db/client.js';
import type { AnalysisDeps } from '../services/analysisService.js';
import type { Extraction } from '../pipeline/types.js';

export const samplesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../samples');
export const sample = (name: string) => ({ originalname: path.basename(name), buffer: readFileSync(path.join(samplesDir, name)) });

/**
 * Stands in for tesseract in tests (it downloads a model on first use).
 * Returns what OCR reads from samples/licence_certificate.png.
 */
export const fakeOcr = async (): Promise<Extraction> => ({
    method: 'image-ocr',
    pageCount: null,
    notes: ['Text was read from an image by OCR and may contain recognition errors.'],
    units: [{
        location: 'image',
        text: [
            'OPERATOR LICENCE CERTIFICATE',
            'Licence Number: OL-2024-48218',
            'Company Name: Northbridge Logistics Ltd',
            'Registered Address: 14 Harbour St, Leeds, LS1 4AB',
            'Licence Type: Standard National',
            'Number of Vehicles: 10',
            'Issue Date: 2 April 2024',
            'Expiry Date: 1 April 2029',
        ].join('\n'),
    }],
});

export function testDeps(overrides: Partial<AnalysisDeps> = {}): AnalysisDeps {
    const db = openDb(':memory:');
    runMigrations(db);
    return {
        db,
        analyst: createMockAnalyst(),
        limits: { maxFileBytes: 2 * 1024 * 1024, maxDocChars: 50_000, maxCharsPerCall: 4000 },
        extractors: { imageOcr: fakeOcr },
        ...overrides,
    };
}
