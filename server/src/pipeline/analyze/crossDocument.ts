/**
 * Stage 3 (collective): the analyst interprets the facts of all documents.
 * Then the output is resolved against what really exists: citations of unknown
 * fact ids are dropped, document labels become ids, comparison cells are filled
 * from extracted facts (never from model text), and findings with no surviving
 * evidence are dropped. The model can interpret; it cannot invent sources.
 */
import type {
    ComparisonRow,
    Finding,
    MissingItem,
    SourceRef,
    SummaryPoint,
} from '@workbench/shared';
import type { Analyst, RawCross } from '../../ai/types.js';
import type { IngestedDocument } from '../types.js';
import type { CheckedFact } from './perDocument.js';

export interface CrossResult {
    overview: string;
    points: SummaryPoint[];
    comparison: ComparisonRow[];
    discrepancies: Finding[];
    missingInformation: MissingItem[];
    warnings: string[];
}

export function toSourceRef(fact: CheckedFact, doc: IngestedDocument): SourceRef {
    return {
        documentId: doc.id,
        documentLabel: doc.label,
        filename: doc.filename,
        segmentId: fact.segmentId,
        location: fact.location,
        quote: fact.quote,
        support: fact.support,
    };
}

export function resolveCross(raw: RawCross, facts: CheckedFact[], docs: IngestedDocument[]): CrossResult {
    const factById = new Map(facts.map((f) => [f.id, f]));
    const docById = new Map(docs.map((d) => [d.id, d]));
    const docByLabel = new Map(docs.map((d) => [d.label, d]));
    let dropped = 0;

    const known = (ids: string[]) => {
        const unique = [...new Set(ids)];
        const valid = unique.filter((id) => factById.has(id));
        dropped += unique.length - valid.length;
        return valid;
    };
    const sourcesOf = (ids: string[]) =>
        ids.map((id) => {
            const f = factById.get(id)!;
            return toSourceRef(f, docById.get(f.documentId)!);
        });

    const points = raw.summary.points
        .map((p) => ({ text: p.text, factIds: known(p.factIds) }))
        .filter((p) => p.factIds.length > 0)
        .map((p) => ({ ...p, sources: sourcesOf(p.factIds) }));

    const comparison: ComparisonRow[] = [];
    for (const row of raw.comparison) {
        const ids = known(row.factIds);
        if (ids.length === 0) continue;
        const cells = docs.map((doc) => {
            const fact = ids.map((id) => factById.get(id)!).find((f) => f.documentId === doc.id);
            return { documentId: doc.id, factId: fact?.id ?? null, value: fact?.value ?? null };
        });
        comparison.push({ field: row.field, cells, assessment: row.assessment, note: row.note });
    }

    const discrepancies: Finding[] = raw.discrepancies.flatMap((d, i) => {
        const ids = known(d.factIds);
        if (ids.length === 0) return [];
        return [{
            id: `X${i + 1}`,
            origin: 'ai_interpretation' as const,
            title: d.title,
            detail: d.detail,
            severity: d.severity,
            factIds: ids,
            sources: sourcesOf(ids),
        }];
    });

    const missingInformation: MissingItem[] = raw.missingInformation.map((m, i) => {
        const ids = known(m.factIds);
        const missingFrom = m.missingFrom.map((l) => docByLabel.get(l)?.id).filter((id): id is string => Boolean(id));
        return {
            id: `M${i + 1}`,
            origin: 'ai_interpretation' as const,
            item: m.item,
            detail: m.detail,
            missingFrom,
            factIds: ids,
            sources: sourcesOf(ids),
        };
    });

    const warnings: string[] = [];
    if (dropped > 0) warnings.push(`${dropped} citation(s) in the AI output pointed to facts that do not exist and were removed.`);
    const lost = raw.discrepancies.length - discrepancies.length + (raw.summary.points.length - points.length);
    if (lost > 0) warnings.push(`${lost} AI statement(s) had no valid supporting fact and were left out.`);

    return { overview: raw.summary.overview, points, comparison, discrepancies, missingInformation, warnings };
}

export async function analyseAcrossDocuments(
    instruction: string,
    docs: IngestedDocument[],
    facts: CheckedFact[],
    analyst: Analyst,
): Promise<CrossResult> {
    const raw = await analyst.crossAnalyse({
        instruction,
        documents: docs.map((d) => ({ label: d.label, filename: d.filename, kind: d.kind!, method: d.method! })),
        facts: facts.map((f) => ({ id: f.id, documentLabel: f.documentLabel, key: f.key, value: f.value, location: f.location })),
    });
    return resolveCross(raw, facts, docs);
}
