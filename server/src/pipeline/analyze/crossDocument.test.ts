import { describe, expect, it } from 'vitest';
import type { RawCross } from '../../ai/types.js';
import type { IngestedDocument } from '../types.js';
import { resolveCross } from './crossDocument.js';
import type { CheckedFact } from './perDocument.js';

const doc = (id: string, label: string): IngestedDocument => ({
    id, label, filename: `${label}.txt`, kind: 'text', mime: 'text/plain', sizeBytes: 10, sha256: 'x',
    status: 'processed', error: null, method: 'plain-text', pageCount: null, segments: [], charCount: 10,
    truncated: false, notes: [],
});
const fact = (id: string, documentId: string, label: string, value: string): CheckedFact => ({
    id, documentId, documentLabel: label, segmentId: `${label}-S1`, location: 'line 1',
    key: 'annual_revenue', value, quote: `Revenue: ${value}`, support: 'verified',
});

const docs = [doc('a', 'D1'), doc('b', 'D2')];
const facts = [fact('F1', 'a', 'D1', '£1.2M'), fact('F2', 'b', 'D2', '£1.05M')];

const raw = (over: Partial<RawCross>): RawCross => ({
    summary: { overview: 'o', points: [] }, comparison: [], discrepancies: [], missingInformation: [], ...over,
});

describe('resolveCross', () => {
    it('resolves fact ids to document sources', () => {
        const r = resolveCross(raw({
            discrepancies: [{ title: 'Revenue differs', detail: 'd', severity: 'high', factIds: ['F1', 'F2'] }],
        }), facts, docs);
        expect(r.discrepancies[0]!.sources.map((s) => [s.documentLabel, s.filename, s.location])).toEqual([
            ['D1', 'D1.txt', 'line 1'],
            ['D2', 'D2.txt', 'line 1'],
        ]);
    });

    it('drops invented citations, and findings left with no evidence', () => {
        const r = resolveCross(raw({
            discrepancies: [
                { title: 'Real', detail: '', severity: 'high', factIds: ['F1', 'F99'] },
                { title: 'Invented', detail: '', severity: 'high', factIds: ['F42'] },
            ],
        }), facts, docs);
        expect(r.discrepancies.map((d) => d.title)).toEqual(['Real']);
        expect(r.discrepancies[0]!.factIds).toEqual(['F1']);
        expect(r.warnings.join(' ')).toMatch(/do not exist/);
    });

    it('fills comparison cells from extracted facts, one per document', () => {
        const r = resolveCross(raw({
            comparison: [{ field: 'Revenue', factIds: ['F2', 'F1'], assessment: 'inconsistent', note: '' }],
        }), facts, docs);
        expect(r.comparison[0]!.cells).toEqual([
            { documentId: 'a', factId: 'F1', value: '£1.2M' },
            { documentId: 'b', factId: 'F2', value: '£1.05M' },
        ]);
    });
});
