import { describe, expect, it } from 'vitest';
import { batchSegments } from './analyze/perDocument.js';
import { segmentDocument, SEGMENT_CHARS, splitText } from './segment.js';

describe('splitText', () => {
    it('keeps every piece within the limit and loses no words', () => {
        const text = Array.from({ length: 400 }, (_, i) => `word${i}`).join(' ');
        const pieces = splitText(text, 200);
        expect(pieces.every((p) => p.length <= 200)).toBe(true);
        expect(pieces.join(' ').split(' ')).toHaveLength(400);
    });
});

describe('segmentDocument', () => {
    it('gives stable ids and never mixes pages in one segment', () => {
        const { segments } = segmentDocument('D2', [
            { location: 'page 1', text: 'a'.repeat(SEGMENT_CHARS + 10) },
            { location: 'page 2', text: 'short' },
        ], 100_000);
        expect(segments.map((s) => s.id)).toEqual(['D2-S1', 'D2-S2', 'D2-S3']);
        expect(segments.map((s) => s.location)).toEqual(['page 1', 'page 1', 'page 2']);
    });

    it('truncates very long documents and says so', () => {
        const units = Array.from({ length: 50 }, (_, i) => ({ location: `page ${i + 1}`, text: 'x '.repeat(500) }));
        const r = segmentDocument('D1', units, 5000);
        expect(r.truncated).toBe(true);
        expect(r.charCount).toBeLessThanOrEqual(5000);
    });
});

describe('batchSegments', () => {
    it('groups segments so no call exceeds the character budget', () => {
        const segs = Array.from({ length: 10 }, (_, i) => ({ id: `D1-S${i + 1}`, location: 'page 1', text: 'y'.repeat(900) }));
        const batches = batchSegments(segs, 2000);
        expect(batches.every((b) => b.reduce((n, s) => n + s.text.length, 0) <= 2000)).toBe(true);
        expect(batches.flat()).toHaveLength(10);
    });
});
