import { FileText, Loader2, X } from 'lucide-react';
import { EXAMPLE_INSTRUCTIONS } from '@workbench/shared';
import { DropZone } from './DropZone';
import { formatBytes, fileKey } from '../lib/files';

export const MAX_INSTRUCTION = 2000;

interface Props {
    files: File[];
    fileErrors: string[];
    onAddFiles: (files: File[]) => void;
    onRemoveFile: (file: File) => void;
    instruction: string;
    onInstruction: (value: string) => void;
    running: boolean;
    error: string | null;
    onSubmit: () => void;
}

export function UploadPanel(p: Props) {
    const tooLong = p.instruction.length > MAX_INSTRUCTION;
    const ready = p.files.length > 0 && p.instruction.trim().length >= 5 && !tooLong;

    return (
        <form
            className="card space-y-5 p-5"
            aria-labelledby="new-analysis-heading"
            onSubmit={(e) => {
                e.preventDefault();
                if (ready && !p.running) p.onSubmit();
            }}
        >
            <h2 id="new-analysis-heading" className="text-lg font-semibold">New analysis</h2>

            <section aria-labelledby="docs-heading" className="space-y-3">
                <h3 id="docs-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">1. Documents</h3>
                <DropZone onFiles={p.onAddFiles} disabled={p.running} />
                {p.fileErrors.length > 0 && (
                    <ul role="alert" className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                        {p.fileErrors.map((e) => <li key={e}>{e}</li>)}
                    </ul>
                )}
                {p.files.length > 0 && (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200" aria-label="Selected documents">
                        {p.files.map((f, i) => (
                            <li key={fileKey(f)} className="flex items-center gap-3 px-3 py-2 text-sm">
                                <span className="w-7 shrink-0 font-mono text-xs text-slate-500">D{i + 1}</span>
                                <FileText className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate" title={f.name}>{f.name}</span>
                                <span className="shrink-0 text-xs text-slate-500">{formatBytes(f.size)}</span>
                                <button
                                    type="button"
                                    className="focus-ring shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                                    aria-label={`Remove ${f.name}`}
                                    disabled={p.running}
                                    onClick={() => p.onRemoveFile(f)}
                                >
                                    <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section className="space-y-3" aria-labelledby="instruction-label">
                <label id="instruction-label" htmlFor="instruction" className="block text-sm font-semibold uppercase tracking-wide text-slate-500">
                    2. Instruction
                </label>
                <textarea
                    id="instruction"
                    name="instruction"
                    rows={4}
                    value={p.instruction}
                    disabled={p.running}
                    onChange={(e) => p.onInstruction(e.target.value)}
                    placeholder="e.g. Highlight discrepancies in names, addresses, licence details, or revenue figures."
                    aria-describedby="instruction-count"
                    aria-invalid={tooLong}
                    className="focus-ring w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-base leading-relaxed"
                />
                <p id="instruction-count" className={`text-right text-xs ${tooLong ? 'text-rose-600' : 'text-slate-500'}`}>
                    {p.instruction.length} / {MAX_INSTRUCTION}
                </p>
                <div>
                    <p className="mb-2 text-xs text-slate-500">Or start from an example:</p>
                    <div className="flex flex-wrap gap-2">
                        {EXAMPLE_INSTRUCTIONS.map((ex) => (
                            <button
                                key={ex}
                                type="button"
                                disabled={p.running}
                                onClick={() => p.onInstruction(ex)}
                                aria-pressed={p.instruction === ex}
                                className={`focus-ring rounded-full border px-3 py-1 text-left text-xs transition-colors ${
                                    p.instruction === ex ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-slate-200 text-slate-600 hover:border-slate-400'
                                }`}
                            >
                                {ex}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {p.error && (
                <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{p.error}</p>
            )}

            <button type="submit" className="btn-primary w-full py-2.5" disabled={!ready || p.running} aria-busy={p.running}>
                {p.running ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {p.running ? 'Analysing…' : 'Analyse documents'}
            </button>
            {!ready && !p.running && (
                <p className="text-center text-xs text-slate-500">Add at least one document and an instruction to start.</p>
            )}
        </form>
    );
}
