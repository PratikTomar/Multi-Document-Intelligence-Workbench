/** API client. Every response is parsed with the shared zod contract, so a server change that breaks it fails loudly here. */
import { z } from 'zod';
import { AnalysisListItem, AnalysisResult, ApiError } from '@workbench/shared';

export class RequestError extends Error {
    constructor(message: string, public readonly status: number) {
        super(message);
        this.name = 'RequestError';
    }
}

async function call<T>(url: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, init?: RequestInit): Promise<T> {
    let res: Response;
    try {
        res = await fetch(url, init);
    } catch {
        throw new RequestError('Could not reach the server. Check that the API is running.', 0);
    }
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
        const err = ApiError.safeParse(body);
        throw new RequestError(err.success ? err.data.error.message : `The server returned an error (${res.status}).`, res.status);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new RequestError('The server sent a response this app does not understand.', res.status);
    return parsed.data;
}

export function analyse(instruction: string, files: File[], signal?: AbortSignal): Promise<AnalysisResult> {
    const form = new FormData();
    form.append('instruction', instruction);
    for (const f of files) form.append('files', f, f.name);
    return call('/api/analyses', AnalysisResult, { method: 'POST', body: form, signal });
}

export const getAnalysis = (id: string, signal?: AbortSignal) =>
    call(`/api/analyses/${encodeURIComponent(id)}`, AnalysisResult, { signal });

export const listAnalyses = (signal?: AbortSignal) => call('/api/analyses', z.array(AnalysisListItem), { signal });
