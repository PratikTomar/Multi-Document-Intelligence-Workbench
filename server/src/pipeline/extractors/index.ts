/** Picks the extractor for a validated file. New formats plug in here. */
import type { AcceptedFile, Extraction } from '../types.js';
import { extractCsv } from './csv.js';
import { extractImage } from './image.js';
import { extractPdf, type PdfVisionReader } from './pdf.js';
import { extractText } from './text.js';

export interface ExtractorDeps {
    pdfVision?: PdfVisionReader;
    /** Replaceable for tests: OCR is slow and needs its model downloaded once. */
    imageOcr?: (buffer: Buffer) => Promise<Extraction>;
}

export async function extract(file: AcceptedFile, deps: ExtractorDeps = {}): Promise<Extraction> {
    switch (file.kind) {
        case 'pdf':
            return extractPdf(file.buffer, deps.pdfVision);
        case 'image':
            return (deps.imageOcr ?? extractImage)(file.buffer);
        case 'text':
            return extractText(file.buffer);
        case 'csv':
            return extractCsv(file.buffer);
    }
}
