import { z } from 'zod';

const schema = z.object({
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    DATABASE_PATH: z.string().default('./data/workbench.db'),
    AI_PROVIDER: z.enum(['auto', 'mock']).default('auto'),
    GEMINI_API_KEY: z.string().default(''),
    GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
    OPENAI_API_KEY: z.string().default(''),
    OPENAI_MODEL: z.string().default('gpt-4o-mini'),
    MAX_FILES: z.coerce.number().int().min(1).max(50).default(10),
    MAX_FILE_MB: z.coerce.number().positive().max(50).default(10),
    MAX_INSTRUCTION_CHARS: z.coerce.number().int().min(50).max(10_000).default(2000),
    MAX_CHARS_PER_CALL: z.coerce.number().int().min(1000).default(12_000),
    MAX_DOC_CHARS: z.coerce.number().int().min(1000).default(120_000),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
}
const e = parsed.data;

export const env = {
    port: e.PORT,
    corsOrigins: e.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
    databasePath: e.DATABASE_PATH,
    aiProvider: e.AI_PROVIDER,
    geminiApiKey: e.GEMINI_API_KEY.trim(),
    geminiModel: e.GEMINI_MODEL,
    openaiApiKey: e.OPENAI_API_KEY.trim(),
    openaiModel: e.OPENAI_MODEL,
    maxFiles: e.MAX_FILES,
    maxFileBytes: Math.round(e.MAX_FILE_MB * 1024 * 1024),
    maxInstructionChars: e.MAX_INSTRUCTION_CHARS,
    maxCharsPerCall: e.MAX_CHARS_PER_CALL,
    maxDocChars: e.MAX_DOC_CHARS,
} as const;

export type Env = typeof env;
