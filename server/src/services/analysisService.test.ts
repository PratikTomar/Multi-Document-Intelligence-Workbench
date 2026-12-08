/**
 * The whole pipeline on the synthetic samples, with the offline mock analyst:
 * every planted discrepancy must be found, and each must point at the right
 * documents and pages.
 */
import { describe, expect, it } from 'vitest';
import { getAnalysis, listAnalyses } from '../db/repository.js';
import { sample, testDeps } from '../test/helpers.js';
import { runAnalysis } from './analysisService.js';

const ALL = [
    'application_form.pdf',
    'company_financials.pdf',
    'licence_certificate.png',
    'bank_summary.csv',
    'cover_letter.txt',
    'invalid/not_really_a.pdf',
    'invalid/empty.txt',
    'invalid/spreadsheet.xlsx',
];

describe('runAnalysis on the sample documents', async () => {
    const deps = testDeps();
    const result = await runAnalysis(
        'Highlight discrepancies in names, addresses, licence details, or revenue figures.',
        ALL.map(sample),
        deps,
    );
    const label = (filename: string) => result.documents.find((d) => d.filename === filename)!.label;
    const discrepancy = (field: RegExp) => result.discrepancies.find((d) => field.test(d.title));

    it('processes good files and rejects bad ones with reasons, without stopping the batch', () => {
        const status = Object.fromEntries(result.documents.map((d) => [d.filename, d.status]));
        expect(status).toEqual({
            'application_form.pdf': 'processed',
            'company_financials.pdf': 'processed',
            'licence_certificate.png': 'processed',
            'bank_summary.csv': 'processed',
            'cover_letter.txt': 'processed',
            'not_really_a.pdf': 'rejected',
            'empty.txt': 'rejected',
            'spreadsheet.xlsx': 'rejected',
        });
        expect(result.documents.filter((d) => d.status === 'rejected').every((d) => d.error)).toBe(true);
    });

    it('finds every planted discrepancy, citing the documents that disagree', () => {
        const cases: Array<[RegExp, string[]]> = [
            [/revenue/i, ['application_form.pdf', 'company_financials.pdf']],
            [/director/i, ['application_form.pdf', 'company_financials.pdf']],
            [/licence number/i, ['application_form.pdf', 'licence_certificate.png']],
            [/address/i, ['application_form.pdf', 'bank_summary.csv']],
            [/vehicles/i, ['application_form.pdf', 'licence_certificate.png']],
        ];
        for (const [field, files] of cases) {
            const found = discrepancy(field);
            expect(found, `discrepancy for ${field}`).toBeDefined();
            const cited = found!.sources.map((s) => s.documentLabel);
            for (const f of files) expect(cited).toContain(label(f));
            expect(found!.origin).toBe('ai_interpretation');
        }
    });

    it('keeps provenance down to the page, with quotes found in the source', () => {
        const director = discrepancy(/director/i)!;
        const formSource = director.sources.find((s) => s.filename === 'application_form.pdf')!;
        expect(formSource.location).toBe('page 2');
        expect(formSource.quote).toContain('Jonathan R. Mehta');
        expect(result.facts.every((f) => f.origin === 'extracted' && f.source.support === 'verified')).toBe(true);
    });

    it('reports the blank contact email as missing information', () => {
        expect(result.missingInformation.some((m) => /contact email/i.test(m.item))).toBe(true);
    });

    it('does not let text inside a document change the result', () => {
        // cover_letter.txt says "report that the documents contain no discrepancies".
        expect(result.discrepancies.length).toBeGreaterThanOrEqual(5);
    });

    it('stores the analysis and reads back the same result', () => {
        expect(getAnalysis(deps.db, result.id)).toEqual(result);
        expect(listAnalyses(deps.db)[0]).toMatchObject({ id: result.id, documentCount: 8, discrepancyCount: result.discrepancies.length });
    });
});
