import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { sample, testDeps } from '../test/helpers.js';

const app = createApp(testDeps(), {
    maxFiles: 5,
    maxFileBytes: 64 * 1024,
    maxInstructionChars: 200,
    corsOrigins: ['http://localhost:5173'],
});

describe('POST /api/analyses', () => {
    it('analyses uploaded files and returns the structured result', async () => {
        const res = await request(app)
            .post('/api/analyses')
            .field('instruction', 'Compare the information across all uploaded documents.')
            .attach('files', sample('cover_letter.txt').buffer, 'cover_letter.txt')
            .attach('files', sample('bank_summary.csv').buffer, 'bank_summary.csv')
            .attach('files', Buffer.from('nope'), 'fake.pdf');
        expect(res.status).toBe(201);
        expect(res.body.documents.map((d: { status: string }) => d.status)).toEqual(['processed', 'processed', 'rejected']);

        const fetched = await request(app).get(`/api/analyses/${res.body.id}`);
        expect(fetched.status).toBe(200);
        expect(fetched.body.id).toBe(res.body.id);
    });

    it('requires an instruction and at least one file', async () => {
        const noInstruction = await request(app).post('/api/analyses').attach('files', Buffer.from('a: b'), 'a.txt');
        expect(noInstruction.status).toBe(400);
        expect(noInstruction.body.error.code).toBe('INVALID_INSTRUCTION');

        const noFiles = await request(app).post('/api/analyses').field('instruction', 'Compare these documents');
        expect(noFiles.status).toBe(400);
        expect(noFiles.body.error.code).toBe('NO_FILES');
    });

    it('rejects oversized uploads and too many files with clear errors', async () => {
        const big = await request(app)
            .post('/api/analyses')
            .field('instruction', 'Compare these documents')
            .attach('files', Buffer.alloc(70 * 1024, 'a'), 'big.txt');
        expect(big.status).toBe(413);
        expect(big.body.error.code).toBe('FILE_TOO_LARGE');

        let many = request(app).post('/api/analyses').field('instruction', 'Compare these documents');
        for (let i = 0; i < 6; i += 1) many = many.attach('files', Buffer.from('a: b'), `f${i}.txt`);
        const tooMany = await many;
        expect(tooMany.status).toBe(400);
    });

    it('returns 404 for unknown analyses without leaking details', async () => {
        const res = await request(app).get('/api/analyses/not-a-uuid');
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Analysis not found.' } });
    });
});
