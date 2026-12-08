/**
 * A deterministic analyst with no network calls, used when no AI key is set and
 * in tests. It is a real (if simple) implementation, not canned output:
 *  - facts are "Label: value" lines found in the text;
 *  - the comparison groups facts by key and compares normalised values;
 *  - conflicts become discrepancies; blank values and fields that every other
 *    document states become missing information.
 * It understands far less than an LLM (no free prose, no synonyms beyond a
 * small map), and it only uses the instruction to order the fields.
 */
import type { Analyst, CrossRequest, FactLine, RawCross, RawFact } from './types.js';
import { fold, humanize, normalizeValue, toSnake, tokenize } from '../lib/text.js';

const LABEL_LINE = /^\s*([A-Za-z][A-Za-z0-9 ()/&.'-]{1,48}?)\s*[:=]\s*(.*)$/;
const BLANK = /^(|\(blank\)|n\/?a|none|nil|-+|—|not provided|not stated|tbc|tbd|pending|unknown)$/i;

const KEY_SYNONYMS: Record<string, string> = {
    licence_no: 'licence_number', license_number: 'licence_number', license_no: 'licence_number',
    licence: 'licence_number', revenue: 'annual_revenue', turnover: 'annual_revenue',
    annual_turnover: 'annual_revenue', total_revenue: 'annual_revenue', director: 'director_name',
    company: 'company_name', business_name: 'company_name', address: 'registered_address',
    business_address: 'registered_address', reg_no: 'registration_number', company_number: 'registration_number',
};

export const canonicalKey = (label: string) => {
    const k = toSnake(label);
    return KEY_SYNONYMS[k] ?? k;
};

const SEVERE = /name|address|licen[cs]e|revenue|amount|profit|asset|liabilit|number|account/;

function analyse(req: CrossRequest): RawCross {
    const labels = req.documents.map((d) => d.label);
    const byKey = new Map<string, FactLine[]>();
    for (const f of req.facts) byKey.set(f.key, [...(byKey.get(f.key) ?? []), f]);

    const wanted = new Set(tokenize(req.instruction));
    const relevance = (key: string) => key.split('_').filter((w) => wanted.has(w)).length;

    const comparison: RawCross['comparison'] = [];
    const discrepancies: RawCross['discrepancies'] = [];
    const missingInformation: RawCross['missingInformation'] = [];

    const keys = [...byKey.keys()].sort((a, b) => relevance(b) - relevance(a) || a.localeCompare(b));
    for (const key of keys) {
        const all = byKey.get(key)!;
        const stated = all.filter((f) => !BLANK.test(f.value.trim()));
        for (const blank of all.filter((f) => BLANK.test(f.value.trim()))) {
            missingInformation.push({
                item: `${humanize(key)} not provided`,
                detail: `${blank.documentLabel} has a ${humanize(key).toLowerCase()} field but it is blank ("${blank.value}").`,
                missingFrom: [blank.documentLabel],
                factIds: [blank.id],
            });
        }
        // One fact per document: the first stated value.
        const perDoc = new Map<string, FactLine>();
        for (const f of stated) if (!perDoc.has(f.documentLabel)) perDoc.set(f.documentLabel, f);
        if (perDoc.size < 2) continue;

        const facts = [...perDoc.values()];
        const distinct = new Set(facts.map((f) => normalizeValue(f.value)));
        const lacking = labels.filter((l) => !perDoc.has(l));
        const field = humanize(key);
        const listing = facts.map((f) => `${f.documentLabel} states "${f.value}"`).join('; ');

        if (distinct.size > 1) {
            comparison.push({ field, factIds: facts.map((f) => f.id), assessment: 'inconsistent', note: `Values differ: ${listing}.` });
            discrepancies.push({
                title: `${field} differs across documents`,
                detail: `${listing}.`,
                severity: SEVERE.test(key) ? 'high' : /date/.test(key) ? 'medium' : 'low',
                factIds: facts.map((f) => f.id),
            });
        } else {
            const formatted = new Set(facts.map((f) => fold(f.value))).size > 1;
            comparison.push({
                field,
                factIds: facts.map((f) => f.id),
                assessment: 'consistent',
                note: `${facts.length} documents agree${formatted ? ' (written in different formats)' : ''}.`,
            });
        }
        // A field every other document states is probably expected in this one too.
        if (labels.length >= 3 && lacking.length === 1) {
            missingInformation.push({
                item: `${field} missing from ${lacking[0]}`,
                detail: `Every other document states the ${field.toLowerCase()}, but ${lacking[0]} does not.`,
                missingFrom: lacking,
                factIds: facts.map((f) => f.id),
            });
        }
    }

    const inconsistent = comparison.filter((r) => r.assessment === 'inconsistent').length;
    const points = discrepancies.slice(0, 5).map((d) => ({ text: `${d.title}: ${d.detail}`, factIds: d.factIds }));
    if (points.length === 0 && comparison.length > 0) {
        points.push({ text: 'No conflicting values were found between documents.', factIds: comparison.flatMap((r) => r.factIds).slice(0, 6) });
    }
    return {
        summary: {
            overview:
                `Analysed ${labels.length} document(s) (${labels.join(', ')}) and extracted ${req.facts.length} facts. ` +
                `${comparison.length} field(s) appear in more than one document; ${inconsistent} of them conflict. ` +
                `${missingInformation.length} gap(s) in the information were found. (Generated by the offline mock analyst.)`,
            points,
        },
        comparison,
        discrepancies,
        missingInformation,
    };
}

export function createMockAnalyst(): Analyst {
    return {
        async extractFacts(req) {
            const facts: RawFact[] = [];
            for (const segment of req.segments) {
                for (const line of segment.text.split('\n')) {
                    const m = LABEL_LINE.exec(line);
                    if (!m) continue;
                    const key = canonicalKey(m[1]!);
                    if (!key || /^(page|http|https)$/.test(key)) continue;
                    facts.push({ key, value: m[2]!.trim() || '(blank)', segmentId: segment.id, quote: line.trim().slice(0, 200) });
                    if (facts.length >= 60) return facts;
                }
            }
            return facts;
        },
        async crossAnalyse(req) {
            return analyse(req);
        },
        providerUsed: () => 'mock',
    };
}
