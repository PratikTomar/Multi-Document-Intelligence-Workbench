/**
 * One analysis owns its documents; documents own segments (the extracted text)
 * and facts; findings cite facts through finding_facts. Provenance is relational:
 * finding -> fact -> segment -> document, so any claim can be traced by a join.
 * Uploaded file bytes are never stored, only the text extracted from them.
 */
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const analyses = sqliteTable('analyses', {
    id: text('id').primaryKey(),
    instruction: text('instruction').notNull(),
    provider: text('provider', { enum: ['gemini', 'openai', 'mock'] }).notNull(),
    overview: text('overview').notNull(),
    /** JSON array of strings. */
    warnings: text('warnings', { mode: 'json' }).$type<string[]>().notNull(),
    createdAt: text('created_at').notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
});

export const documents = sqliteTable(
    'documents',
    {
        id: text('id').primaryKey(),
        analysisId: text('analysis_id').notNull().references(() => analyses.id, { onDelete: 'cascade' }),
        position: integer('position').notNull(),
        label: text('label').notNull(),
        filename: text('filename').notNull(),
        kind: text('kind', { enum: ['pdf', 'image', 'text', 'csv'] }),
        mime: text('mime'),
        sizeBytes: integer('size_bytes').notNull(),
        sha256: text('sha256').notNull(),
        status: text('status', { enum: ['processed', 'rejected', 'failed'] }).notNull(),
        error: text('error'),
        method: text('method', { enum: ['pdf-text-layer', 'pdf-vision-ocr', 'image-ocr', 'plain-text', 'csv-rows'] }),
        pageCount: integer('page_count'),
        charCount: integer('char_count').notNull(),
        truncated: integer('truncated', { mode: 'boolean' }).notNull(),
    },
    (t) => [index('documents_analysis_idx').on(t.analysisId)],
);

export const segments = sqliteTable(
    'segments',
    {
        documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
        /** D2-S7: unique within its analysis. */
        segmentKey: text('segment_key').notNull(),
        position: integer('position').notNull(),
        location: text('location').notNull(),
        text: text('text').notNull(),
    },
    (t) => [primaryKey({ columns: [t.documentId, t.segmentKey] })],
);

export const facts = sqliteTable(
    'facts',
    {
        analysisId: text('analysis_id').notNull().references(() => analyses.id, { onDelete: 'cascade' }),
        /** F12: unique within its analysis. */
        factKey: text('fact_key').notNull(),
        documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
        segmentKey: text('segment_key').notNull(),
        position: integer('position').notNull(),
        key: text('key').notNull(),
        value: text('value').notNull(),
        quote: text('quote').notNull(),
        support: text('support', { enum: ['verified', 'weak', 'unverified'] }).notNull(),
    },
    (t) => [primaryKey({ columns: [t.analysisId, t.factKey] }), index('facts_document_idx').on(t.documentId)],
);

/** Summary points, comparison rows, discrepancies and missing-information items. */
export const findings = sqliteTable(
    'findings',
    {
        analysisId: text('analysis_id').notNull().references(() => analyses.id, { onDelete: 'cascade' }),
        findingKey: text('finding_key').notNull(),
        type: text('type', { enum: ['summary_point', 'comparison', 'discrepancy', 'missing'] }).notNull(),
        position: integer('position').notNull(),
        title: text('title').notNull(),
        detail: text('detail').notNull(),
        severity: text('severity', { enum: ['high', 'medium', 'low'] }),
        /** Comparison assessment, or null. */
        assessment: text('assessment', { enum: ['consistent', 'inconsistent', 'incomplete'] }),
        /** Missing-information: document ids the item is missing from (JSON array). */
        missingFrom: text('missing_from', { mode: 'json' }).$type<string[]>(),
    },
    (t) => [primaryKey({ columns: [t.analysisId, t.findingKey] })],
);

export const findingFacts = sqliteTable(
    'finding_facts',
    {
        analysisId: text('analysis_id').notNull(),
        findingKey: text('finding_key').notNull(),
        factKey: text('fact_key').notNull(),
        position: integer('position').notNull(),
    },
    (t) => [primaryKey({ columns: [t.analysisId, t.findingKey, t.factKey] })],
);
