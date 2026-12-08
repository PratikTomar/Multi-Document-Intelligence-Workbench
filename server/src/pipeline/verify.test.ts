import { describe, expect, it } from 'vitest';
import { normalizeValue } from '../lib/text.js';
import { quoteSupport } from './verify.js';

describe('quoteSupport', () => {
    const segment = 'Section C - Financial Standing\nAnnual Revenue: £1,200,000\nAvailable Funds: £185,000';

    it('verifies a verbatim quote, ignoring case and whitespace', () => {
        expect(quoteSupport('annual revenue:   £1,200,000', '£1,200,000', segment)).toBe('verified');
    });

    it('marks a fabricated value unverified even when the quote looks plausible', () => {
        expect(quoteSupport('Annual Revenue: £2,400,000', '£2,400,000', segment)).toBe('unverified');
    });

    it('gives weak support to a lightly paraphrased quote whose value is present', () => {
        expect(quoteSupport('Financial Standing Annual Revenue £1,200,000', '£1,200,000', segment)).toBe('weak');
    });
});

describe('normalizeValue', () => {
    it('treats differently written money as equal, and different amounts as different', () => {
        expect(normalizeValue('£1.2M')).toBe(normalizeValue('£1,200,000'));
        expect(normalizeValue('£1.05M')).not.toBe(normalizeValue('£1,200,000'));
    });

    it('reads dates in several formats (slashes are day-first)', () => {
        expect(normalizeValue('12 March 2025')).toBe(normalizeValue('12/03/2025'));
        expect(normalizeValue('2025-03-12')).toBe('date:2025-03-12');
    });

    it('expands common abbreviations in addresses', () => {
        expect(normalizeValue('14 Harbour St, Leeds, LS1 4AB')).toBe(normalizeValue('14 Harbour Street, Leeds LS1 4AB'));
    });
});
