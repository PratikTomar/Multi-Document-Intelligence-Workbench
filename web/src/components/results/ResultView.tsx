import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { AnalysisResult } from '@workbench/shared';
import { CopyButton } from '../CopyButton';
import { Tabs } from './Tabs';
import {
    ComparisonSection, DiscrepanciesSection, DocumentsSection, FactsSection, MissingSection, SummarySection,
} from './sections';
import {
    comparisonMarkdown, discrepanciesMarkdown, factsMarkdown, fullMarkdown, missingMarkdown, summaryMarkdown,
} from '../../lib/exportText';

type TabId = 'summary' | 'comparison' | 'discrepancies' | 'missing' | 'facts' | 'documents';

const SECTION_TEXT: Partial<Record<TabId, (r: AnalysisResult) => string>> = {
    summary: summaryMarkdown,
    comparison: comparisonMarkdown,
    discrepancies: discrepanciesMarkdown,
    missing: missingMarkdown,
    facts: factsMarkdown,
};

export function ResultView({ result: r }: { result: AnalysisResult }) {
    const [tab, setTab] = useState<TabId>(r.discrepancies.length > 0 ? 'discrepancies' : 'summary');
    const processed = r.documents.filter((d) => d.status === 'processed').length;
    const sectionText = SECTION_TEXT[tab];

    return (
        <article className="card p-5" aria-labelledby="result-heading">
            <header className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                    <h2 id="result-heading" className="text-lg font-semibold break-words">{r.instruction}</h2>
                    <p className="mt-1 text-sm text-slate-500">
                        {new Date(r.createdAt).toLocaleString()} · {processed} of {r.documents.length} documents analysed · analyst: {r.provider}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <CopyButton label="Copy report" getText={() => fullMarkdown(r)} />
                    <CopyButton label="Copy JSON" getText={() => JSON.stringify(r, null, 2)} />
                </div>
            </header>

            {r.warnings.length > 0 && (
                <details className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    <summary className="focus-ring flex cursor-pointer items-center gap-2 font-medium">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" /> {r.warnings.length} note(s) about this analysis
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-6">
                        {r.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                </details>
            )}

            <div className="mt-4">
                <Tabs
                    active={tab}
                    onChange={(id) => setTab(id as TabId)}
                    tabs={[
                        { id: 'summary', label: 'Summary' },
                        { id: 'comparison', label: 'Comparison', count: r.comparison.length },
                        { id: 'discrepancies', label: 'Discrepancies', count: r.discrepancies.length },
                        { id: 'missing', label: 'Missing info', count: r.missingInformation.length },
                        { id: 'facts', label: 'Extracted facts', count: r.facts.length },
                        { id: 'documents', label: 'Documents', count: r.documents.length },
                    ]}
                >
                    {sectionText && (
                        <div className="mb-3 flex justify-end">
                            <CopyButton label="Copy section" getText={() => sectionText(r)} />
                        </div>
                    )}
                    {tab === 'summary' && <SummarySection r={r} />}
                    {tab === 'comparison' && <ComparisonSection r={r} />}
                    {tab === 'discrepancies' && <DiscrepanciesSection r={r} />}
                    {tab === 'missing' && <MissingSection r={r} />}
                    {tab === 'facts' && <FactsSection r={r} />}
                    {tab === 'documents' && <DocumentsSection r={r} />}
                </Tabs>
            </div>
        </article>
    );
}
