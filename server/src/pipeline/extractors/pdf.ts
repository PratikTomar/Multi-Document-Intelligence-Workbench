/**
 * PDF text, page by page. Ported from Inkwell's extractPdfText: read the text
 * layer first (cheap, exact); only when it is too thin to be real text (a scan)
 * fall back to a vision model, if one is configured.
 */
// The package entry point runs a self-test when imported as ESM; the lib file does not.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';
import { ExtractionError } from '../../errors.js';
import type { Extraction } from '../types.js';

/** Below this average per page a PDF is treated as a scan: page numbers and stamps are all it has. */
export const SCAN_CHARS_PER_PAGE = 100;
const MAX_PAGES = 200;

/** Reads a scanned PDF; returns one string per page. Absent when no vision model is configured. */
export type PdfVisionReader = (buffer: Buffer) => Promise<string[]>;

interface TextItem {
    str: string;
    transform: number[];
}
interface PageData {
    getTextContent(opts: object): Promise<{ items: TextItem[] }>;
}

async function readTextLayer(buffer: Buffer): Promise<string[]> {
    const pages: string[] = [];
    // pdf-parse renders pages one after another, so push order is page order.
    const pagerender = async (page: PageData) => {
        const content = await page.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
        let lastY: number | undefined;
        let text = '';
        for (const item of content.items) {
            const y = item.transform[5];
            text += lastY === undefined || lastY === y ? item.str : `\n${item.str}`;
            lastY = y;
        }
        pages.push(text);
        return text;
    };
    try {
        await pdfParse(buffer, { pagerender, max: MAX_PAGES });
    } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        if (/password/i.test(why)) throw new ExtractionError('The PDF is password-protected.');
        throw new ExtractionError('The PDF could not be read. It may be damaged.');
    }
    return pages;
}

export async function extractPdf(buffer: Buffer, vision?: PdfVisionReader): Promise<Extraction> {
    const pages = await readTextLayer(buffer);
    const found = pages.reduce((n, p) => n + p.trim().length, 0);
    const notes: string[] = [];
    if (pages.length >= MAX_PAGES) notes.push(`Only the first ${MAX_PAGES} pages were read.`);

    const toUnits = (texts: string[]) =>
        texts.map((text, i) => ({ location: `page ${i + 1}`, text })).filter((u) => u.text.trim());

    const looksScanned = found < SCAN_CHARS_PER_PAGE * Math.max(1, pages.length);
    if (looksScanned && vision) {
        try {
            const seen = await vision(buffer);
            const seenChars = seen.reduce((n, p) => n + p.trim().length, 0);
            if (seenChars > found) {
                notes.push('This PDF looked scanned; its text was read by an AI vision model and may contain OCR errors.');
                return { method: 'pdf-vision-ocr', pageCount: pages.length, units: toUnits(seen), notes };
            }
        } catch (err) {
            console.warn('[pdf] vision reading failed:', err instanceof Error ? err.message : err);
        }
    }

    if (found === 0) {
        throw new ExtractionError(
            vision
                ? 'The PDF has no readable text, and the vision model could not read it either.'
                : 'The PDF has no text layer (it looks scanned). Configure an AI key to read scanned PDFs.',
        );
    }
    if (looksScanned) notes.push('Very little text was found in this PDF; it may be partly scanned.');
    return { method: 'pdf-text-layer', pageCount: pages.length, units: toUnits(pages), notes };
}
