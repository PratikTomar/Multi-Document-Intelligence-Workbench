import { describe, expect, it } from 'vitest';
import type { AnalysisResult } from '@workbench/shared';
import { comparisonMarkdown, discrepanciesMarkdown, fullMarkdown } from './exportText';

const source = { documentId: 'a', documentLabel: 'D1', filename: 'form.pdf', segmentId: 'D1-S1', location: 'page 2', quote: 'Revenue: £1.2M', support: 'verified' as const };

const result: AnalysisResult = {
    id: 'x', instruction: 'Compare revenue', createdAt: '2026-01-01T00:00:00Z', provider: 'mock',
    documents: [
        { id: 'a', label: 'D1', filename: 'form.pdf', kind: 'pdf', mime: 'application/pdf', sizeBytes: 1, sha256: 's', status: 'processed', error: null, method: 'pdf-text-layer', pageCount: 2, charCount: 10, truncated: false },
        { id: 'b', label: 'D2', filename: 'bad.exe', kind: null, mime: null, sizeBytes: 1, sha256: 's', status: 'rejected', error: 'Unsupported', method: null, pageCount: null, charCount: 0, truncated: false },
    ],
    facts: [{ id: 'F1', origin: 'extracted', key: 'annual_revenue', value: '£1.2M | approx', source }],
    summary: { origin: 'ai_interpretation', overview: 'One revenue figure.', points: [] },
    comparison: [{ field: 'Revenue', cells: [{ documentId: 'a', factId: 'F1', value: '£1.2M | approx' }], assessment: 'incomplete', note: 'Only D1.' }],
    discrepancies: [{ id: 'X1', origin: 'ai_interpretation', title: 'Revenue differs', detail: 'd', severity: 'high', factIds: ['F1'], sources: [source] }],
    missingInformation: [],
    warnings: [],
};

describe('copied output', () => {
    it('keeps the source of every discrepancy', () => {
        expect(discrepanciesMarkdown(result)).toContain('[D1 form.pdf, page 2]');
    });

    it('only puts processed documents in the comparison and escapes table pipes', () => {
        const md = comparisonMarkdown(result);
        expect(md).toContain('D1 form.pdf');
        expect(md).not.toContain('bad.exe');
        expect(md).toContain('£1.2M \\| approx');
    });

    it('labels interpretation separately from extracted facts', () => {
        const md = fullMarkdown(result);
        expect(md).toContain('## Discrepancies (AI interpretation)');
        expect(md).toContain('## Extracted facts');
    });
});
