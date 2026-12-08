/** Plain text, grouped into blocks of lines so each block keeps its line numbers. */
import { decodeText } from '../validate.js';
import { ExtractionError } from '../../errors.js';
import type { Extraction, TextUnit } from '../types.js';

const BLOCK_CHARS = 1200;

export function extractText(buffer: Buffer): Extraction {
    const text = decodeText(buffer);
    if (text === null || !text.trim()) throw new ExtractionError('The file has no readable text.');

    const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
    const units: TextUnit[] = [];
    let start = 0;
    let block: string[] = [];
    let size = 0;
    const flush = (end: number) => {
        if (block.join('').trim()) {
            units.push({ location: start === end ? `line ${start + 1}` : `lines ${start + 1}-${end + 1}`, text: block.join('\n') });
        }
        block = [];
        size = 0;
    };
    lines.forEach((line, i) => {
        // Prefer to break at blank lines once a block has some size.
        if (size > 0 && (size + line.length > BLOCK_CHARS || (!line.trim() && size > BLOCK_CHARS / 2))) {
            flush(i - 1);
            start = i;
        }
        block.push(line);
        size += line.length + 1;
    });
    flush(lines.length - 1);
    return { method: 'plain-text', pageCount: null, units, notes: [] };
}
