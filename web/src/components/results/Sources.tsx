/**
 * Where a statement comes from. Each source is a button (document + location);
 * opening it shows the exact quote and whether it was found in the document.
 */
import { useId, useState } from 'react';
import type { SourceRef, Support } from '@workbench/shared';

const SUPPORT: Record<Support, { dot: string; text: string }> = {
    verified: { dot: 'bg-emerald-500', text: 'Quote found in the document' },
    weak: { dot: 'bg-amber-500', text: 'Quote partly found in the document; check it' },
    unverified: { dot: 'bg-rose-500', text: 'Quote NOT found in the document; treat with caution' },
};

export function SupportDot({ support }: { support: Support }) {
    return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${SUPPORT[support].dot}`} title={SUPPORT[support].text} aria-hidden="true" />;
}

export function Sources({ sources }: { sources: SourceRef[] }) {
    const [open, setOpen] = useState<number | null>(null);
    const panelId = useId();
    if (sources.length === 0) return <p className="text-xs italic text-slate-500">No supporting fact cited.</p>;
    const current = open === null ? null : sources[open];

    return (
        <div className="mt-2">
            <ul className="flex flex-wrap gap-1.5" aria-label="Sources">
                {sources.map((s, i) => (
                    <li key={`${s.segmentId}-${i}`}>
                        <button
                            type="button"
                            aria-expanded={open === i}
                            aria-controls={panelId}
                            onClick={() => setOpen(open === i ? null : i)}
                            className={`focus-ring inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs ${
                                open === i ? 'border-accent-500 bg-accent-50' : 'border-slate-200 bg-slate-50 hover:border-slate-400'
                            }`}
                        >
                            <SupportDot support={s.support} />
                            <span className="font-mono font-semibold">{s.documentLabel}</span>
                            <span className="truncate text-slate-600">{s.filename} · {s.location}</span>
                            <span className="sr-only">. {SUPPORT[s.support].text}. Show quote.</span>
                        </button>
                    </li>
                ))}
            </ul>
            <div id={panelId}>
                {current && (
                    <blockquote className="mt-2 rounded-lg border-l-4 border-slate-300 bg-slate-50 px-3 py-2 text-sm">
                        <p className="whitespace-pre-wrap break-words font-mono text-slate-800">“{current.quote}”</p>
                        <footer className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                            <SupportDot support={current.support} />
                            {current.documentLabel} {current.filename}, {current.location} · segment {current.segmentId} · {SUPPORT[current.support].text}
                        </footer>
                    </blockquote>
                )}
            </div>
        </div>
    );
}

export function OriginTag({ origin }: { origin: 'extracted' | 'ai_interpretation' }) {
    return origin === 'extracted' ? (
        <span className="inline-flex shrink-0 items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
            Extracted
        </span>
    ) : (
        <span className="inline-flex shrink-0 items-center rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-800">
            AI interpretation
        </span>
    );
}
