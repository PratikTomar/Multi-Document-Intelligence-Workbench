import { env } from './config/env.js';
import { createAnalyst } from './ai/index.js';
import { createApp } from './app.js';
import { openDb, runMigrations } from './db/client.js';

const db = openDb(env.databasePath);
runMigrations(db);
const analyst = createAnalyst(env);

const app = createApp(
    { db, analyst, limits: { maxFileBytes: env.maxFileBytes, maxDocChars: env.maxDocChars, maxCharsPerCall: env.maxCharsPerCall } },
    { maxFiles: env.maxFiles, maxFileBytes: env.maxFileBytes, maxInstructionChars: env.maxInstructionChars, corsOrigins: env.corsOrigins },
);

app.listen(env.port, () => {
    console.log(`Workbench API on http://localhost:${env.port} (analyst: ${analyst.providerUsed()})`);
});
