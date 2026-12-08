/** Seeds one demo analysis from samples/ so the history is not empty on first run. Uses the configured analyst (mock without keys). */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAnalyst } from '../ai/index.js';
import { env } from '../config/env.js';
import { runAnalysis } from '../services/analysisService.js';
import { openDb, runMigrations } from './client.js';

const samples = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../samples');
const files = [
    ...readdirSync(samples).filter((f) => /\.(pdf|png|csv|txt)$/.test(f)).map((f) => path.join(samples, f)),
    ...readdirSync(path.join(samples, 'invalid')).map((f) => path.join(samples, 'invalid', f)),
];

const db = openDb(env.databasePath);
runMigrations(db);
const result = await runAnalysis(
    'Highlight discrepancies in names, addresses, licence details, or revenue figures.',
    files.map((f) => ({ originalname: path.basename(f), buffer: readFileSync(f) })),
    { db, analyst: createAnalyst(env), limits: { maxFileBytes: env.maxFileBytes, maxDocChars: env.maxDocChars, maxCharsPerCall: env.maxCharsPerCall } },
);
console.log(`Seeded analysis ${result.id}: ${result.documents.length} documents, ${result.facts.length} facts, ${result.discrepancies.length} discrepancies (analyst: ${result.provider}).`);
