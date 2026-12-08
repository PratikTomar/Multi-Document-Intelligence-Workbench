/** Plain-text and Markdown renderings of a result, for the copy buttons. Every line keeps its sources. */
import type { AnalysisResult, SourceRef } from '@workbench/shared';

const cite = (sources: SourceRef[]) =>
    sources.length ? ` [${sources.map((s) => `${s.documentLabel} ${s.filename}, ${s.location}`).join('; ')}]` : '';

export function summaryMarkdown(r: AnalysisResult): string {
    return [
        '## Summary (AI interpretation)',
        r.summary.overview,
        '',
        ...r.summary.points.map((p) => `- ${p.text}${cite(p.sources)}`),
    ].join('\n');
}

export function comparisonMarkdown(r: AnalysisResult): string {
    const docs = r.documents.filter((d) => d.status === 'processed');
    const esc = (s: string) => s.replace(/\|/g, '\\|');
    return [
        '## Comparison',
        `| Field | ${docs.map((d) => `${d.label} ${esc(d.filename)}`).join(' | ')} | Assessment |`,
        `|---|${docs.map(() => '---').join('|')}|---|`,
        ...r.comparison.map((row) =>
            `| ${esc(row.field)} | ${row.cells.map((c) => (c.value === null ? '—' : esc(c.value || '(blank)'))).join(' | ')} | ${row.assessment}: ${esc(row.note)} |`,
        ),
    ].join('\n');
}

export function discrepanciesMarkdown(r: AnalysisResult): string {
    return ['## Discrepancies (AI interpretation)', ...r.discrepancies.map((d) => `- **[${d.severity}] ${d.title}**: ${d.detail}${cite(d.sources)}`)].join('\n');
}

export function missingMarkdown(r: AnalysisResult): string {
    const label = (id: string) => r.documents.find((d) => d.id === id)?.label ?? id;
    return [
        '## Missing information (AI interpretation)',
        ...r.missingInformation.map((m) => `- **${m.item}** (missing from ${m.missingFrom.map(label).join(', ') || 'n/a'}): ${m.detail}${cite(m.sources)}`),
    ].join('\n');
}

export function factsMarkdown(r: AnalysisResult): string {
    return [
        '## Extracted facts',
        '| Document | Field | Value | Location | Quote | Check |',
        '|---|---|---|---|---|---|',
        ...r.facts.map((f) => `| ${f.source.documentLabel} | ${f.key} | ${f.value || '(blank)'} | ${f.source.location} | ${f.source.quote.replace(/\|/g, '\\|')} | ${f.source.support} |`),
    ].join('\n');
}

export function fullMarkdown(r: AnalysisResult): string {
    return [
        `# Analysis: ${r.instruction}`,
        `Documents: ${r.documents.map((d) => `${d.label} ${d.filename} (${d.status})`).join(', ')}`,
        '',
        summaryMarkdown(r), '', comparisonMarkdown(r), '', discrepanciesMarkdown(r), '', missingMarkdown(r), '', factsMarkdown(r),
    ].join('\n');
}
