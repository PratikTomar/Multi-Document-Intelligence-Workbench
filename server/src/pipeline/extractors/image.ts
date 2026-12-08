/** Image text by local OCR (tesseract.js), so images work with no AI key. */
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { createWorker } from 'tesseract.js';
import { ExtractionError } from '../../errors.js';
import type { Extraction } from '../types.js';

const OCR_TIMEOUT_MS = 60_000;
/** Below this mean word confidence (0-100) the reader is warned the text may be wrong. */
const LOW_CONFIDENCE = 70;

/** Tesseract downloads its English model on first use and caches it here. */
const cachePath = path.resolve(process.cwd(), 'data', 'ocr-cache');

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ExtractionError('Reading the image took too long.')), ms);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export async function extractImage(buffer: Buffer): Promise<Extraction> {
    mkdirSync(cachePath, { recursive: true });
    const worker = await createWorker('eng', 1, { cachePath });
    try {
        const { data } = await withTimeout(worker.recognize(buffer), OCR_TIMEOUT_MS);
        const text = data.text.trim();
        if (!text) throw new ExtractionError('No text could be read from the image.');
        const notes = ['Text was read from an image by OCR and may contain recognition errors.'];
        if (data.confidence < LOW_CONFIDENCE) {
            notes.push(`OCR confidence was low (${Math.round(data.confidence)}%); check values against the image.`);
        }
        return { method: 'image-ocr', pageCount: null, units: [{ location: 'image', text }], notes };
    } catch (err) {
        if (err instanceof ExtractionError) throw err;
        throw new ExtractionError('The image could not be read. It may be damaged or in an unsupported format.');
    } finally {
        await worker.terminate().catch(() => undefined);
    }
}
