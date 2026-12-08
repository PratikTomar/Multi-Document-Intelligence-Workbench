/**
 * Reads and writes analyses. The API response is always rebuilt from the
 * database (getAnalysis), so what the user sees is exactly what was stored.
 */
import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import {
    AnalysisResult,
    type AiProviderName,
    type AnalysisListItem,
    type SourceRef,
} from '@workbench/shared';
import type { CheckedFact } from '../pipeline/analyze/perDocument.js';
import type { CrossResult } from '../pipeline/analyze/crossDocument.js';
import type { IngestedDocument } from '../pipeline/types.js';
import type { Db } from './client.js';
import { analyses, documents, facts, findingFacts, findings, segments } from './schema.js';

export interface NewAnalysis {
    id: string;
    instruction: string;
    provider: AiProviderName;
    documents: IngestedDocument[];
    facts: CheckedFact[];
    cross: CrossResult;
    warnings: string[];
}

type FindingType = 'summary_point' | 'comparison' | 'discrepancy' | 'missing';

export function saveAnalysis(db: Db, a: NewAnalysis): void {
    db.transaction((tx) => {
        tx.insert(analyses).values({ id: a.id, instruction: a.instruction, provider: a.provider, overview: a.cross.overview, warnings: a.warnings }).run();

        a.documents.forEach((d, position) => {
            tx.insert(documents).values({
                id: d.id, analysisId: a.id, position, label: d.label, filename: d.filename, kind: d.kind, mime: d.mime,
                sizeBytes: d.sizeBytes, sha256: d.sha256, status: d.status, error: d.error, method: d.method,
                pageCount: d.pageCount, charCount: d.charCount, truncated: d.truncated,
            }).run();
            d.segments.forEach((s, i) => {
                tx.insert(segments).values({ documentId: d.id, segmentKey: s.id, position: i, location: s.location, text: s.text }).run();
            });
        });

        a.facts.forEach((f, position) => {
            tx.insert(facts).values({
                analysisId: a.id, factKey: f.id, documentId: f.documentId, segmentKey: f.segmentId, position,
                key: f.key, value: f.value, quote: f.quote, support: f.support,
            }).run();
        });

        let position = 0;
        const finding = (
            key: string,
            type: FindingType,
            fields: { title: string; detail: string; severity?: 'high' | 'medium' | 'low'; assessment?: 'consistent' | 'inconsistent' | 'incomplete'; missingFrom?: string[] },
            factIds: string[],
        ) => {
            tx.insert(findings).values({
                analysisId: a.id, findingKey: key, type, position: position++, title: fields.title, detail: fields.detail,
                severity: fields.severity ?? null, assessment: fields.assessment ?? null, missingFrom: fields.missingFrom ?? null,
            }).run();
            factIds.forEach((factKey, i) => {
                tx.insert(findingFacts).values({ analysisId: a.id, findingKey: key, factKey, position: i }).run();
            });
        };
        a.cross.points.forEach((p, i) => finding(`P${i + 1}`, 'summary_point', { title: p.text, detail: '' }, p.factIds));
        a.cross.comparison.forEach((r, i) =>
            finding(`C${i + 1}`, 'comparison', { title: r.field, detail: r.note, assessment: r.assessment },
                r.cells.flatMap((c) => (c.factId ? [c.factId] : []))),
        );
        a.cross.discrepancies.forEach((d) => finding(d.id, 'discrepancy', { title: d.title, detail: d.detail, severity: d.severity }, d.factIds));
        a.cross.missingInformation.forEach((m) => finding(m.id, 'missing', { title: m.item, detail: m.detail, missingFrom: m.missingFrom }, m.factIds));
    });
}

export function getAnalysis(db: Db, id: string): AnalysisResult | null {
    const analysis = db.select().from(analyses).where(eq(analyses.id, id)).get();
    if (!analysis) return null;

    const docs = db.select().from(documents).where(eq(documents.analysisId, id)).orderBy(asc(documents.position)).all();
    const docById = new Map(docs.map((d) => [d.id, d]));

    const factRows = db
        .select({ f: facts, location: segments.location })
        .from(facts)
        .innerJoin(segments, and(eq(segments.documentId, facts.documentId), eq(segments.segmentKey, facts.segmentKey)))
        .where(eq(facts.analysisId, id))
        .orderBy(asc(facts.position))
        .all();

    const sourceOf = new Map<string, SourceRef>();
    const factList = factRows.map(({ f, location }) => {
        const doc = docById.get(f.documentId)!;
        const source: SourceRef = {
            documentId: doc.id, documentLabel: doc.label, filename: doc.filename,
            segmentId: f.segmentKey, location, quote: f.quote, support: f.support,
        };
        sourceOf.set(f.factKey, source);
        return { id: f.factKey, origin: 'extracted' as const, key: f.key, value: f.value, source };
    });
    const valueOf = new Map(factList.map((f) => [f.id, f.value]));

    const links = db.select().from(findingFacts).where(eq(findingFacts.analysisId, id)).orderBy(asc(findingFacts.position)).all();
    const idsFor = new Map<string, string[]>();
    for (const l of links) idsFor.set(l.findingKey, [...(idsFor.get(l.findingKey) ?? []), l.factKey]);

    const rows = db.select().from(findings).where(eq(findings.analysisId, id)).orderBy(asc(findings.position)).all();
    const cited = (key: string) => {
        const factIds = idsFor.get(key) ?? [];
        return { factIds, sources: factIds.map((f) => sourceOf.get(f)!).filter(Boolean) };
    };
    const processed = docs.filter((d) => d.status === 'processed');

    const result = {
        id: analysis.id,
        instruction: analysis.instruction,
        createdAt: analysis.createdAt,
        provider: analysis.provider,
        documents: docs.map((d) => ({
            id: d.id, label: d.label, filename: d.filename, kind: d.kind, mime: d.mime, sizeBytes: d.sizeBytes,
            sha256: d.sha256, status: d.status, error: d.error, method: d.method, pageCount: d.pageCount,
            charCount: d.charCount, truncated: d.truncated,
        })),
        facts: factList,
        summary: {
            origin: 'ai_interpretation' as const,
            overview: analysis.overview,
            points: rows.filter((r) => r.type === 'summary_point').map((r) => ({ text: r.title, ...cited(r.findingKey) })),
        },
        comparison: rows.filter((r) => r.type === 'comparison').map((r) => {
            const ids = idsFor.get(r.findingKey) ?? [];
            return {
                field: r.title,
                note: r.detail,
                assessment: r.assessment ?? 'incomplete',
                cells: processed.map((d) => {
                    const factId = ids.find((f) => sourceOf.get(f)?.documentId === d.id) ?? null;
                    return { documentId: d.id, factId, value: factId ? valueOf.get(factId) ?? null : null };
                }),
            };
        }),
        discrepancies: rows.filter((r) => r.type === 'discrepancy').map((r) => ({
            id: r.findingKey, origin: 'ai_interpretation' as const, title: r.title, detail: r.detail,
            severity: r.severity ?? 'medium', ...cited(r.findingKey),
        })),
        missingInformation: rows.filter((r) => r.type === 'missing').map((r) => ({
            id: r.findingKey, origin: 'ai_interpretation' as const, item: r.title, detail: r.detail,
            missingFrom: r.missingFrom ?? [], ...cited(r.findingKey),
        })),
        warnings: analysis.warnings,
    };
    // The contract is enforced on the way out: a mismatch is a server bug, caught here, not in the browser.
    return AnalysisResult.parse(result);
}

export function listAnalyses(db: Db, limit = 50): AnalysisListItem[] {
    const docCount = db
        .select({ analysisId: documents.analysisId, n: count().as('doc_n') })
        .from(documents)
        .groupBy(documents.analysisId)
        .as('dc');
    const discCount = db
        .select({ analysisId: findings.analysisId, n: count().as('disc_n') })
        .from(findings)
        .where(eq(findings.type, 'discrepancy'))
        .groupBy(findings.analysisId)
        .as('xc');
    return db
        .select({
            id: analyses.id,
            instruction: analyses.instruction,
            createdAt: analyses.createdAt,
            provider: analyses.provider,
            documentCount: sql<number>`coalesce(${docCount.n}, 0)`,
            discrepancyCount: sql<number>`coalesce(${discCount.n}, 0)`,
        })
        .from(analyses)
        .leftJoin(docCount, eq(docCount.analysisId, analyses.id))
        .leftJoin(discCount, eq(discCount.analysisId, analyses.id))
        .orderBy(desc(analyses.createdAt))
        .limit(limit)
        .all();
}
