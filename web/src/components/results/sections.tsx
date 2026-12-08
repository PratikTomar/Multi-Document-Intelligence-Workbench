import type { AnalysisResult, ComparisonRow, DocumentSummary, Severity } from '@workbench/shared';
import { OriginTag, Sources, SupportDot } from './Sources';
import { formatBytes } from '../../lib/files';

const Empty = ({ children }: { children: string }) => <p className="py-6 text-center text-slate-500">{children}</p>;

export function SummarySection({ r }: { r: AnalysisResult }) {
    return (
        <div className="space-y-4">
            <div className="flex items-start gap-2">
                <OriginTag origin="ai_interpretation" />
            </div>
            <p className="max-w-[70ch] text-lg leading-relaxed text-slate-800">{r.summary.overview}</p>
            {r.summary.points.length > 0 && (
                <ul className="space-y-3">
                    {r.summary.points.map((p, i) => (
                        <li key={i} className="rounded-lg border border-slate-200 p-3">
                            <p className="text-[17px] leading-relaxed">{p.text}</p>
                            <Sources sources={p.sources} />
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

const ASSESSMENT: Record<ComparisonRow['assessment'], string> = {
    consistent: 'bg-emerald-50 text-emerald-800',
    inconsistent: 'bg-rose-50 text-rose-800',
    incomplete: 'bg-amber-50 text-amber-900',
};

export function ComparisonSection({ r }: { r: AnalysisResult }) {
    const docs = r.documents.filter((d) => d.status === 'processed');
    if (r.comparison.length === 0) return <Empty>No fields could be compared across documents.</Empty>;
    const factById = new Map(r.facts.map((f) => [f.id, f]));
    return (
        <div className="space-y-2">
            <p className="text-sm text-slate-600">
                Cell values are <OriginTag origin="extracted" /> facts; the assessment column is <OriginTag origin="ai_interpretation" />.
                Hover a value to see its location.
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-sm">
                    <caption className="sr-only">Comparison of fields across documents</caption>
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                            <th scope="col" className="px-3 py-2">Field</th>
                            {docs.map((d) => (
                                <th scope="col" key={d.id} className="min-w-[9rem] px-3 py-2 normal-case">
                                    <span className="font-mono">{d.label}</span>{' '}
                                    <span className="block max-w-[14rem] truncate font-normal" title={d.filename}>{d.filename}</span>
                                </th>
                            ))}
                            <th scope="col" className="min-w-[14rem] px-3 py-2">Assessment</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {r.comparison.map((row, i) => (
                            <tr key={i} className="align-top">
                                <th scope="row" className="px-3 py-2 text-left font-medium">{row.field}</th>
                                {row.cells.map((c) => {
                                    const f = c.factId ? factById.get(c.factId) : undefined;
                                    return (
                                        <td key={c.documentId} className="px-3 py-2 break-words">
                                            {f ? (
                                                <span className="inline-flex items-start gap-1.5" title={`${f.source.location}: “${f.source.quote}”`}>
                                                    <SupportDot support={f.source.support} />
                                                    <span>{c.value || <em className="text-slate-500">(blank)</em>}</span>
                                                </span>
                                            ) : (
                                                <span className="text-slate-400" aria-label="Not stated">—</span>
                                            )}
                                        </td>
                                    );
                                })}
                                <td className="px-3 py-2">
                                    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${ASSESSMENT[row.assessment]}`}>{row.assessment}</span>
                                    <p className="mt-1 text-slate-600">{row.note}</p>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

const SEVERITY: Record<Severity, string> = {
    high: 'bg-rose-100 text-rose-800',
    medium: 'bg-amber-100 text-amber-900',
    low: 'bg-slate-100 text-slate-700',
};

export function DiscrepanciesSection({ r }: { r: AnalysisResult }) {
    if (r.discrepancies.length === 0) return <Empty>No discrepancies were found between the documents.</Empty>;
    return (
        <ul className="space-y-3">
            {r.discrepancies.map((d) => (
                <li key={d.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${SEVERITY[d.severity]}`}>{d.severity}</span>
                        <h3 className="order-last min-w-0 basis-full font-semibold sm:order-none sm:basis-auto sm:flex-1">{d.title}</h3>
                        <OriginTag origin={d.origin} />
                    </div>
                    <p className="mt-2 text-[17px] leading-relaxed text-slate-700">{d.detail}</p>
                    <Sources sources={d.sources} />
                </li>
            ))}
        </ul>
    );
}

export function MissingSection({ r }: { r: AnalysisResult }) {
    if (r.missingInformation.length === 0) return <Empty>No missing information was identified.</Empty>;
    const label = (id: string) => r.documents.find((d) => d.id === id);
    return (
        <ul className="space-y-3">
            {r.missingInformation.map((m) => (
                <li key={m.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="order-last min-w-0 basis-full font-semibold sm:order-none sm:basis-auto sm:flex-1">{m.item}</h3>
                        <OriginTag origin={m.origin} />
                    </div>
                    {m.missingFrom.length > 0 && (
                        <p className="mt-1 text-sm text-slate-600">
                            Missing from: {m.missingFrom.map((id) => { const d = label(id); return d ? `${d.label} ${d.filename}` : id; }).join(', ')}
                        </p>
                    )}
                    <p className="mt-2 text-[17px] leading-relaxed text-slate-700">{m.detail}</p>
                    {m.sources.length > 0 && <Sources sources={m.sources} />}
                </li>
            ))}
        </ul>
    );
}

export function FactsSection({ r }: { r: AnalysisResult }) {
    if (r.facts.length === 0) return <Empty>No facts were extracted.</Empty>;
    return (
        <div className="space-y-2">
            <p className="text-sm text-slate-600">
                <OriginTag origin="extracted" /> Values read from each document on its own, with the quote they came from.
                A green dot means the quote was found verbatim in the document.
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-sm">
                    <caption className="sr-only">Facts extracted from each document</caption>
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                            <th scope="col" className="px-3 py-2">Doc</th>
                            <th scope="col" className="px-3 py-2">Field</th>
                            <th scope="col" className="px-3 py-2">Value</th>
                            <th scope="col" className="px-3 py-2">Location</th>
                            <th scope="col" className="px-3 py-2">Quote</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {r.facts.map((f) => (
                            <tr key={f.id} className="align-top">
                                <td className="px-3 py-2 font-mono" title={f.source.filename}>{f.source.documentLabel}</td>
                                <td className="px-3 py-2 font-mono text-xs text-slate-600">{f.key}</td>
                                <td className="px-3 py-2 break-words font-medium">{f.value || <em className="font-normal text-slate-500">(blank)</em>}</td>
                                <td className="whitespace-nowrap px-3 py-2 text-slate-600">{f.source.location}</td>
                                <td className="px-3 py-2">
                                    <span className="inline-flex items-start gap-1.5">
                                        <span className="mt-1.5"><SupportDot support={f.source.support} /></span>
                                        <span className="break-words font-mono text-xs text-slate-700">{f.source.quote}</span>
                                        <span className="sr-only">({f.source.support})</span>
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

const STATUS: Record<DocumentSummary['status'], string> = {
    processed: 'bg-emerald-50 text-emerald-800',
    rejected: 'bg-rose-50 text-rose-800',
    failed: 'bg-amber-50 text-amber-900',
};

const METHOD: Record<string, string> = {
    'pdf-text-layer': 'PDF text layer',
    'pdf-vision-ocr': 'PDF via AI vision OCR',
    'image-ocr': 'Image OCR',
    'plain-text': 'Plain text',
    'csv-rows': 'CSV rows',
};

export function DocumentsSection({ r }: { r: AnalysisResult }) {
    return (
        <ul className="space-y-2">
            {r.documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-lg border border-slate-200 p-3 text-sm">
                    <span className="w-7 font-mono font-semibold">{d.label}</span>
                    <span className="min-w-0 flex-1 break-words font-medium">{d.filename}</span>
                    <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${STATUS[d.status]}`}>{d.status}</span>
                    <p className="basis-full pl-10 text-slate-600">
                        {d.status === 'processed'
                            ? `${METHOD[d.method ?? ''] ?? d.method}${d.pageCount ? ` · ${d.pageCount} page(s)` : ''} · ${d.charCount.toLocaleString()} characters · ${formatBytes(d.sizeBytes)}${d.truncated ? ' · truncated' : ''}`
                            : d.error}
                    </p>
                </li>
            ))}
        </ul>
    );
}
