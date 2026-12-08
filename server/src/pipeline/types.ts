import type { DocumentKind, ExtractionMethod } from '@workbench/shared';

/** A natural unit of a document as the extractor sees it: a page, a CSV row, a block of lines. */
export interface TextUnit {
    /** Where it is, for people: "page 2", "row 14", "lines 1-20", "image". */
    location: string;
    text: string;
}

export interface Extraction {
    method: ExtractionMethod;
    pageCount: number | null;
    units: TextUnit[];
    /** Things worth telling the reader, e.g. low OCR confidence. */
    notes: string[];
}

/** A bounded piece of one document, the unit that facts cite. Ids are stable: D2-S7. */
export interface Segment {
    id: string;
    location: string;
    text: string;
}

/** A file that passed validation and may be extracted. */
export interface AcceptedFile {
    ok: true;
    filename: string;
    kind: DocumentKind;
    mime: string;
    buffer: Buffer;
    sizeBytes: number;
    sha256: string;
}

export interface RejectedFile {
    ok: false;
    filename: string;
    sizeBytes: number;
    sha256: string;
    reason: string;
}

export type ValidatedFile = AcceptedFile | RejectedFile;

/** One uploaded document after ingestion: everything later stages need, nothing more. */
export interface IngestedDocument {
    id: string;
    label: string;
    filename: string;
    kind: DocumentKind | null;
    mime: string | null;
    sizeBytes: number;
    sha256: string;
    status: 'processed' | 'rejected' | 'failed';
    error: string | null;
    method: ExtractionMethod | null;
    pageCount: number | null;
    segments: Segment[];
    charCount: number;
    truncated: boolean;
    notes: string[];
}
