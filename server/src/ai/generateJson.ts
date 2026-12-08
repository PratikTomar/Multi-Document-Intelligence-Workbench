/**
 * One JSON object from an LLM, validated by a zod schema. Ported from Inkwell's
 * AiJson: Gemini first, OpenAI when Gemini is missing or fails. Added here: one
 * corrective retry per provider when the output does not match the schema, and
 * the name of the provider that answered.
 */
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import type { z } from 'zod';
import type { Env } from '../config/env.js';

export class AiError extends Error {
    constructor(message: string, public readonly cause?: unknown) {
        super(message);
        this.name = 'AiError';
    }
}

export type LlmName = 'gemini' | 'openai';

export interface JsonRequest<T> {
    system: string;
    user: string;
    schema: z.ZodType<T, z.ZodTypeDef, unknown>;
    /** An inline file (e.g. a scanned PDF). Only Gemini reads PDFs inline, so PDFs skip OpenAI. */
    file?: { mime: string; base64: string };
    temperature?: number;
}

export function stripJsonFences(raw: string): string {
    let s = raw.trim();
    if (s.startsWith('```')) s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    return s.trim();
}

function parseWith<T>(raw: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>): T {
    if (!raw.trim()) throw new AiError('The AI returned an empty response');
    let json: unknown;
    try {
        json = JSON.parse(stripJsonFences(raw));
    } catch (err) {
        throw new AiError('The AI returned invalid JSON', err);
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
        const why = parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
        throw new AiError(`The AI output failed validation: ${why}`);
    }
    return parsed.data;
}

export function createJsonClient(env: Pick<Env, 'geminiApiKey' | 'geminiModel' | 'openaiApiKey' | 'openaiModel'>) {
    let gemini: GoogleGenerativeAI | null = null;
    let openai: OpenAI | null = null;

    async function viaGemini(req: JsonRequest<unknown>, user: string): Promise<string> {
        gemini ??= new GoogleGenerativeAI(env.geminiApiKey);
        const model = gemini.getGenerativeModel({
            model: env.geminiModel,
            systemInstruction: req.system,
            generationConfig: {
                temperature: req.temperature ?? 0.1,
                maxOutputTokens: 16_000,
                responseMimeType: 'application/json',
            },
        });
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [{ text: user }];
        if (req.file) parts.push({ inlineData: { mimeType: req.file.mime, data: req.file.base64 } });
        const result = await model.generateContent(parts);
        return result.response.text();
    }

    async function viaOpenAi(req: JsonRequest<unknown>, user: string): Promise<string> {
        openai ??= new OpenAI({ apiKey: env.openaiApiKey, timeout: 120_000 });
        const content: OpenAI.Chat.ChatCompletionContentPart[] = [{ type: 'text', text: user }];
        if (req.file) {
            content.push({ type: 'image_url', image_url: { url: `data:${req.file.mime};base64,${req.file.base64}` } });
        }
        const completion = await openai.chat.completions.create({
            model: env.openaiModel,
            temperature: req.temperature ?? 0.1,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: `${req.system}\nReturn ONLY one JSON object.` },
                { role: 'user', content },
            ],
        });
        return completion.choices[0]?.message?.content ?? '';
    }

    const runners: Array<{ name: LlmName; run: typeof viaGemini }> = [];
    if (env.geminiApiKey) runners.push({ name: 'gemini', run: viaGemini });
    if (env.openaiApiKey) runners.push({ name: 'openai', run: viaOpenAi });

    return {
        configured: runners.length > 0,
        canReadPdf: Boolean(env.geminiApiKey),
        primary: runners[0]?.name ?? null,

        async generate<T>(req: JsonRequest<T>): Promise<{ value: T; provider: LlmName }> {
            const usable = req.file?.mime === 'application/pdf' ? runners.filter((r) => r.name === 'gemini') : runners;
            if (usable.length === 0) throw new AiError('No AI provider is configured for this request');

            let lastErr: unknown;
            for (const { name, run } of usable) {
                let user = req.user;
                for (let attempt = 0; attempt < 2; attempt += 1) {
                    try {
                        return { value: parseWith(await run(req, user), req.schema), provider: name };
                    } catch (err) {
                        lastErr = err;
                        console.warn(`[ai] ${name} attempt ${attempt + 1} failed:`, err instanceof Error ? err.message : err);
                        // Only a malformed answer is worth a corrective retry; network/auth errors go to the next provider.
                        if (!(err instanceof AiError)) break;
                        user = `${req.user}\n\nYour previous answer was rejected: ${err.message}. Return valid JSON in the required shape.`;
                    }
                }
            }
            throw lastErr instanceof AiError ? lastErr : new AiError('The AI service failed', lastErr);
        },
    };
}

export type JsonClient = ReturnType<typeof createJsonClient>;
