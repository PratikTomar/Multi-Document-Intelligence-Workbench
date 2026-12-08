import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.test.ts'],
        environment: 'node',
        // No network, no API keys, no shared database: each test builds its own in-memory one.
        env: { AI_PROVIDER: 'mock', GEMINI_API_KEY: '', OPENAI_API_KEY: '' },
        testTimeout: 30_000,
    },
});
