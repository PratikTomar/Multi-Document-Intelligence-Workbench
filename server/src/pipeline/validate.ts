/**
 * Decides whether an uploaded file is something we will read, from its bytes.
 * The extension must agree with the content; the client's MIME type is ignored
 * because the browser derives it from the extension and an attacker controls it.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import type { DocumentKind } from '@workbench/shared';
import type { ValidatedFile } from './types.js';

const EXTENSIONS: Record<string, DocumentKind> = {
    '.pdf': 'pdf',
    '.png': 'image',
    '.jpg': 'image',
    '.jpeg': 'image',
    '.txt': 'text',
    '.md': 'text',
    '.csv': 'csv',
};

export const ACCEPTED_EXTENSIONS = Object.keys(EXTENSIONS);

const startsWith = (buf: Buffer, bytes: number[]) => bytes.every((b, i) => buf[i] === b);

/** The binary type the bytes really are, or null for anything else (including text). */
export function sniffBinary(buf: Buffer): { kind: DocumentKind; mime: string } | null {
    if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return { kind: 'pdf', mime: 'application/pdf' };
    if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', mime: 'image/png' };
    if (startsWith(buf, [0xff, 0xd8, 0xff])) return { kind: 'image', mime: 'image/jpeg' };
    return null;
}

/** Strict UTF-8 with no NUL bytes (binary files nearly always contain one), or null. */
export function decodeText(buf: Buffer): string | null {
    if (buf.includes(0)) return null;
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
    } catch {
        return null;
    }
}

/** A display-safe name: no directories, no control characters, bounded length. */
export function sanitizeFilename(name: string): string {
    const base = path.basename(name.replace(/\\/g, '/'));
    // eslint-disable-next-line no-control-regex
    const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim();
    if (!clean || clean === '.' || clean === '..') return 'unnamed';
    return clean.length > 120 ? `${clean.slice(0, 100)}…${clean.slice(-15)}` : clean;
}

export function validateUpload(
    file: { originalname: string; buffer: Buffer },
    limits: { maxFileBytes: number },
): ValidatedFile {
    const filename = sanitizeFilename(file.originalname);
    const { buffer } = file;
    const sizeBytes = buffer.length;
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    const reject = (reason: string): ValidatedFile => ({ ok: false, filename, sizeBytes, sha256, reason });

    if (sizeBytes === 0) return reject('The file is empty.');
    if (sizeBytes > limits.maxFileBytes) {
        return reject(`The file is larger than ${Math.round(limits.maxFileBytes / 1024 / 1024)} MB.`);
    }

    const ext = path.extname(filename).toLowerCase();
    const expected = EXTENSIONS[ext];
    if (!expected) {
        return reject(`Unsupported file type "${ext || 'no extension'}". Accepted: ${ACCEPTED_EXTENSIONS.join(', ')}.`);
    }

    const binary = sniffBinary(buffer);
    if (expected === 'pdf' || expected === 'image') {
        if (!binary || binary.kind !== expected) {
            return reject(`The content is not a valid ${ext.slice(1).toUpperCase()} file (it does not match its extension).`);
        }
        return { ok: true, filename, kind: binary.kind, mime: binary.mime, buffer, sizeBytes, sha256 };
    }

    // Text and CSV: must really be text, not a renamed binary.
    if (binary) return reject(`The content is a ${binary.mime} file, not ${ext.slice(1).toUpperCase()} text.`);
    const text = decodeText(buffer);
    if (text === null) return reject('The file is not readable UTF-8 text.');
    if (!text.trim()) return reject('The file has no text in it.');
    const mime = expected === 'csv' ? 'text/csv' : 'text/plain';
    return { ok: true, filename, kind: expected, mime, buffer, sizeBytes, sha256 };
}
