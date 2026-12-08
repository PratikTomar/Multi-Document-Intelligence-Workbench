import type { Env } from '../config/env.js';
import { createJsonClient } from './generateJson.js';
import { createLlmAnalyst } from './llmAnalyst.js';
import { createMockAnalyst } from './mockAnalyst.js';
import type { Analyst } from './types.js';

/** The LLM analyst when a key is set (and the mock is not forced), otherwise the offline mock. */
export function createAnalyst(env: Env): Analyst {
    const client = createJsonClient(env);
    if (env.aiProvider === 'mock' || !client.configured) return createMockAnalyst();
    return createLlmAnalyst(client);
}

export type { Analyst } from './types.js';
