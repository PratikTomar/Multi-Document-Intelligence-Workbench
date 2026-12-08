/**
 * Cuts a document's units into bounded segments with stable ids (D2-S7).
 * Segments never cross a unit boundary, so every segment has one location
 * (one page, one row), and a fact that cites a segment cites a page.
 */
import type { Segment, TextUnit } from './types.js';

export const SEGMENT_CHARS = 1500;

/** Splits text at paragraph, then line, then sentence/space boundaries, into pieces of at most `max` chars. */
export function splitText(text: string, max: number): string[] {
    const pieces: string[] = [];
    let rest = text.trim();
    while (rest.length > max) {
        const window = rest.slice(0, max);
        const at = [window.lastIndexOf('\n\n'), window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf(' ')]
            .find((i) => i > max / 3);
        const cut = at === undefined ? max : at + 1;
        pieces.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
    }
    if (rest) pieces.push(rest);
    return pieces;
}

/**
 * Segments for one document. Text beyond `maxChars` is dropped and reported via
 * `truncated`, so a huge upload cannot blow up prompt size or storage.
 */
export function segmentDocument(
    label: string,
    units: TextUnit[],
    maxChars: number,
): { segments: Segment[]; charCount: number; truncated: boolean } {
    const segments: Segment[] = [];
    let charCount = 0;
    let truncated = false;
    outer: for (const unit of units) {
        for (const piece of splitText(unit.text, SEGMENT_CHARS)) {
            if (charCount + piece.length > maxChars) {
                truncated = true;
                break outer;
            }
            segments.push({ id: `${label}-S${segments.length + 1}`, location: unit.location, text: piece });
            charCount += piece.length;
        }
    }
    return { segments, charCount, truncated };
}
