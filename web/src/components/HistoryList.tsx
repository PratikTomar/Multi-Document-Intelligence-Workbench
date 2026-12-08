import type { AnalysisListItem } from '@workbench/shared';

interface Props {
    items: AnalysisListItem[] | null;
    error: string | null;
    selectedId: string | null;
    onSelect: (id: string) => void;
    onRetry: () => void;
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function HistoryList({ items, error, selectedId, onSelect, onRetry }: Props) {
    return (
        <section className="card p-5" aria-labelledby="history-heading">
            <h2 id="history-heading" className="mb-3 text-lg font-semibold">Previous analyses</h2>
            {error ? (
                <div role="alert" className="text-sm text-rose-700">
                    {error}{' '}
                    <button type="button" className="focus-ring underline" onClick={onRetry}>Retry</button>
                </div>
            ) : items === null ? (
                <p role="status" className="text-sm text-slate-500">Loading…</p>
            ) : items.length === 0 ? (
                <p className="text-sm text-slate-500">No analyses yet. Your results will be listed here.</p>
            ) : (
                <ul className="space-y-1">
                    {items.map((a) => (
                        <li key={a.id}>
                            <a
                                href={`?analysis=${a.id}`}
                                aria-current={a.id === selectedId ? 'page' : undefined}
                                onClick={(e) => {
                                    e.preventDefault();
                                    onSelect(a.id);
                                }}
                                className={`focus-ring block rounded-lg px-3 py-2 text-sm hover:bg-slate-100 ${a.id === selectedId ? 'bg-accent-50' : ''}`}
                            >
                                <span className="line-clamp-2 text-slate-800">{a.instruction}</span>
                                <span className="mt-0.5 block text-xs text-slate-500">
                                    {when(a.createdAt)} · {a.documentCount} docs · {a.discrepancyCount} discrepancies · {a.provider}
                                </span>
                            </a>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
