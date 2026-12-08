/**
 * Text comparison helpers. fold and tokenize are ported from Inkwell's
 * retrieval/rank.ts; normalizeValue is new, for comparing values that are
 * written differently but mean the same (money, dates, abbreviations).
 */

const STOPWORDS = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'is',
    'are', 'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'these', 'those', 'as',
    'by', 'from', 'what', 'why', 'how', 'when', 'where', 'who', 'which', 'do', 'does', 'did',
]);

const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

/** The form texts are compared in: composed accents, lower case, straight quotes, single spaces. */
export const fold = (text: string) =>
    text
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[‐‑‒–—]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();

/** The distinct words of `input` worth matching on (numbers count, stopwords do not). */
export function tokenize(input: string): string[] {
    const words = new Set<string>();
    for (const { segment, isWordLike } of segmenter.segment(fold(input))) {
        if (isWordLike && (segment.length >= 2 || /\d/.test(segment)) && !STOPWORDS.has(segment)) words.add(segment);
    }
    return [...words];
}

const ABBREVIATIONS: Record<string, string> = {
    st: 'street', rd: 'road', ave: 'avenue', ln: 'lane', dr: 'drive', ltd: 'limited',
    co: 'company', inc: 'incorporated', plc: 'plc', no: 'number', apt: 'apartment',
};

const MULTIPLIERS: Record<string, number> = {
    k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, bn: 1e9, billion: 1e9,
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function asMoney(s: string): string | null {
    const m = /^(?:([£$€]|gbp|usd|eur)\s*)?(-?[\d,]+(?:\.\d+)?)\s*(k|m|mn|million|bn|billion|thousand)?\s*([£$€]|gbp|usd|eur)?$/i.exec(s);
    if (!m) return null;
    const [, before, digits, mult, after] = m;
    if (!before && !after && !mult) return null; // a bare number is not money
    const n = Number(digits!.replace(/,/g, '')) * (mult ? MULTIPLIERS[mult.toLowerCase()]! : 1);
    return Number.isFinite(n) ? `money:${Math.round(n)}` : null;
}

function asDate(s: string): string | null {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    // Slashed dates are read day-first (UK convention, stated in the README).
    const dmy = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s);
    const named = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?,?\s+(\d{4})$/.exec(s);
    let y: number, mo: number, d: number;
    if (iso) [y, mo, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    else if (dmy) [y, mo, d] = [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])];
    else if (named && MONTHS.includes(named[2]!.slice(0, 3))) {
        [y, mo, d] = [Number(named[3]), MONTHS.indexOf(named[2]!.slice(0, 3)) + 1, Number(named[1])];
    } else return null;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return `date:${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** A canonical form for comparing two stated values. Equal output means "same meaning". */
export function normalizeValue(value: string): string {
    const s = fold(value);
    return (
        asMoney(s) ??
        asDate(s) ??
        `text:${s
            .split(/[^a-z0-9]+/)
            .filter(Boolean)
            .map((w) => ABBREVIATIONS[w] ?? w)
            .join(' ')}`
    );
}

/** snake_case from a free-form label. */
export const toSnake = (label: string) =>
    fold(label)
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

/** "annual_revenue" -> "Annual revenue". */
export const humanize = (key: string) => {
    const s = key.replace(/_/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
};
