/** WAI-ARIA tabs: arrow keys move between tabs, Tab moves into the panel. */
import { useRef, type ReactNode } from 'react';

export interface TabDef {
    id: string;
    label: string;
    count?: number;
}

interface Props {
    tabs: TabDef[];
    active: string;
    onChange: (id: string) => void;
    children: ReactNode;
}

export function Tabs({ tabs, active, onChange, children }: Props) {
    const refs = useRef<Record<string, HTMLButtonElement | null>>({});
    const move = (delta: number) => {
        const i = tabs.findIndex((t) => t.id === active);
        const next = tabs[(i + delta + tabs.length) % tabs.length]!;
        onChange(next.id);
        refs.current[next.id]?.focus();
    };
    return (
        <div>
            <div
                role="tablist"
                aria-label="Result sections"
                className="flex gap-1 overflow-x-auto border-b border-slate-200"
                onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') move(1);
                    if (e.key === 'ArrowLeft') move(-1);
                }}
            >
                {tabs.map((t) => (
                    <button
                        key={t.id}
                        ref={(el) => { refs.current[t.id] = el; }}
                        role="tab"
                        id={`tab-${t.id}`}
                        aria-selected={t.id === active}
                        aria-controls={`panel-${t.id}`}
                        tabIndex={t.id === active ? 0 : -1}
                        onClick={() => onChange(t.id)}
                        className={`focus-ring -mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
                            t.id === active ? 'border-accent-600 text-accent-700' : 'border-transparent text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        {t.label}
                        {t.count !== undefined && (
                            <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{t.count}</span>
                        )}
                    </button>
                ))}
            </div>
            <div role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`} tabIndex={0} className="focus-ring pt-4">
                {children}
            </div>
        </div>
    );
}
