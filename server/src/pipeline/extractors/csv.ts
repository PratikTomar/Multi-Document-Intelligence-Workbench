/** CSV: one unit per data row, written as "column: value" lines so every row is self-describing. */
import Papa from 'papaparse';
import { decodeText } from '../validate.js';
import { ExtractionError } from '../../errors.js';
import type { Extraction } from '../types.js';

const MAX_ROWS = 5000;

export function extractCsv(buffer: Buffer): Extraction {
    const text = decodeText(buffer);
    if (text === null) throw new ExtractionError('The CSV is not readable UTF-8 text.');

    const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: 'greedy' });
    const columns = (parsed.meta.fields ?? []).filter((f) => f.trim());
    if (columns.length === 0 || parsed.data.length === 0) {
        throw new ExtractionError('The CSV has no header row or no data rows.');
    }

    const notes: string[] = [];
    if (parsed.errors.length > 0) {
        notes.push(`${parsed.errors.length} CSV row(s) were malformed; values in them may be misaligned.`);
    }
    const rows = parsed.data.slice(0, MAX_ROWS);
    if (parsed.data.length > MAX_ROWS) notes.push(`Only the first ${MAX_ROWS} of ${parsed.data.length} rows were read.`);

    const units = rows.map((row, i) => ({
        // Row 1 is the first data row; the header is not counted.
        location: `row ${i + 1}`,
        text: columns.map((c) => `${c.trim()}: ${(row[c] ?? '').trim()}`).join('\n'),
    }));
    return { method: 'csv-rows', pageCount: null, units, notes };
}
