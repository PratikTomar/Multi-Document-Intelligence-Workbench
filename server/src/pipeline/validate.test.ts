import { describe, expect, it } from 'vitest';
import { sanitizeFilename, validateUpload } from './validate.js';

const limits = { maxFileBytes: 1024 };
const file = (originalname: string, content: string | Buffer) => ({
    originalname,
    buffer: typeof content === 'string' ? Buffer.from(content) : content,
});
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

describe('validateUpload', () => {
    it('accepts a PDF by its magic bytes', () => {
        const r = validateUpload(file('a.pdf', '%PDF-1.7\n...'), limits);
        expect(r).toMatchObject({ ok: true, kind: 'pdf', mime: 'application/pdf' });
    });

    it('accepts text and CSV that are valid UTF-8', () => {
        expect(validateUpload(file('notes.txt', 'Name: Ada'), limits)).toMatchObject({ ok: true, kind: 'text' });
        expect(validateUpload(file('rows.csv', 'a,b\n1,2'), limits)).toMatchObject({ ok: true, kind: 'csv' });
    });

    it('rejects a file whose content does not match its extension', () => {
        expect(validateUpload(file('fake.pdf', 'just text'), limits)).toMatchObject({ ok: false });
        expect(validateUpload(file('photo.txt', PNG), limits)).toMatchObject({ ok: false, reason: expect.stringContaining('image/png') });
        expect(validateUpload(file('scan.png', '%PDF-1.4'), limits)).toMatchObject({ ok: false });
    });

    it('rejects unsupported, empty, oversized and binary files with a reason', () => {
        expect(validateUpload(file('run.exe', 'MZ'), limits)).toMatchObject({ ok: false, reason: expect.stringContaining('Unsupported') });
        expect(validateUpload(file('empty.txt', ''), limits)).toMatchObject({ ok: false, reason: 'The file is empty.' });
        expect(validateUpload(file('big.txt', 'x'.repeat(2048)), limits)).toMatchObject({ ok: false, reason: expect.stringContaining('larger') });
        expect(validateUpload(file('bin.txt', Buffer.from([0x41, 0x00, 0x42])), limits)).toMatchObject({ ok: false });
        expect(validateUpload(file('blank.txt', '   \n  '), limits)).toMatchObject({ ok: false });
    });

    it('fingerprints every file, accepted or not', () => {
        const r = validateUpload(file('run.exe', 'MZ'), limits);
        expect(r.sha256).toMatch(/^[a-f0-9]{64}$/);
    });
});

describe('sanitizeFilename', () => {
    it('strips directories and control characters', () => {
        expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
        expect(sanitizeFilename('C:\\Users\\x\\report.pdf')).toBe('report.pdf');
        expect(sanitizeFilename('a\u0000b<c>.txt')).toBe('a_b_c_.txt');
        expect(sanitizeFilename('..')).toBe('unnamed');
    });
});
