/**
 * Checks, without any AI, that a fact's quote really is in the segment it cites.
 * Adapted from Inkwell's cards/cardSource.ts word-coverage check, made stricter:
 * a fact is a claim about the document, so near-verbatim is the bar.
 */
import type { Support } from '@workbench/shared';
import { fold, tokenize } from '../lib/text.js';

/** Share of the quote's and value's words that must be in the segment for "weak" support. */
export const WEAK_COVERAGE = 0.75;

export function quoteSupport(quote: string, value: string, segmentText: string): Support {
    const segment = fold(segmentText);
    const q = fold(quote);
    const v = fold(value);
    const valueThere = !v || segment.includes(v);
    if (q && segment.includes(q) && valueThere) return 'verified';

    const terms = tokenize(`${quote} ${value}`);
    if (terms.length === 0) return 'unverified';
    const coverage = terms.filter((t) => segment.includes(t)).length / terms.length;
    return coverage >= WEAK_COVERAGE && valueThere ? 'weak' : 'unverified';
}
