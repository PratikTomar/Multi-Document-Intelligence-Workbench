import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

async function writeClipboard(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    // Fallback for non-secure contexts (e.g. opened over a LAN IP).
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copy failed');
}

interface Props {
    /** Built lazily so large results are only serialised when copied. */
    getText: () => string;
    label: string;
    className?: string;
}

export function CopyButton({ getText, label, className = '' }: Props) {
    const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
    useEffect(() => {
        if (state === 'idle') return;
        const t = setTimeout(() => setState('idle'), 2000);
        return () => clearTimeout(t);
    }, [state]);

    return (
        <button
            type="button"
            className={`btn-ghost border border-slate-200 px-3 py-1.5 ${className}`}
            onClick={() => writeClipboard(getText()).then(() => setState('copied'), () => setState('failed'))}
        >
            {state === 'copied' ? <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
            <span>{label}</span>
            <span role="status" className="sr-only">
                {state === 'copied' ? 'Copied to clipboard' : state === 'failed' ? 'Copy failed' : ''}
            </span>
            {state === 'failed' && <span className="text-rose-600">Copy failed</span>}
        </button>
    );
}
