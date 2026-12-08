import { env } from '../config/env.js';
import { openDb, runMigrations } from './client.js';

runMigrations(openDb(env.databasePath));
console.log(`Migrated ${env.databasePath}`);
