import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { AnalysisListItem, AnalysisResult } from '@workbench/shared';
import { analyse, getAnalysis, listAnalyses } from './lib/api';
import { fileKey, fileProblem, MAX_FILES } from './lib/files';
import { UploadPanel } from './components/UploadPanel';
import { HistoryList } from './components/HistoryList';
import { ResultView } from './components/results/ResultView';

const idFromUrl = () => new URLSearchParams(window.location.search).get('analysis');

export function App() {
    const [files, setFiles] = useState<File[]>([]);
    const [fileErrors, setFileErrors] = useState<string[]>([]);
    const [instruction, setInstruction] = useState('');
    const [running, setRunning] = useState(false);
    const [runError, setRunError] = useState<string | null>(null);

    const [selectedId, setSelectedId] = useState<string | null>(idFromUrl);
    const [result, setResult] = useState<AnalysisResult | null>(null);
    const [resultError, setResultError] = useState<string | null>(null);

    const [history, setHistory] = useState<AnalysisListItem[] | null>(null);
    const [historyError, setHistoryError] = useState<string | null>(null);

    const loadHistory = useCallback(() => {
        setHistoryError(null);
        listAnalyses().then(setHistory, (e: Error) => setHistoryError(e.message));
    }, []);
    useEffect(loadHistory, [loadHistory]);

    // Keep the selected analysis in the URL so it can be reloaded or shared; follow back/forward.
    useEffect(() => {
        const onPop = () => setSelectedId(idFromUrl());
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);

    useEffect(() => {
        if (!selectedId || result?.id === selectedId) return;
        const ctrl = new AbortController();
        setResult(null);
        setResultError(null);
        getAnalysis(selectedId, ctrl.signal).then(setResult, (e: Error) => {
            if (!ctrl.signal.aborted) setResultError(e.message);
        });
        return () => ctrl.abort();
    }, [selectedId, result?.id]);

    const select = (id: string) => {
        window.history.pushState(null, '', `?analysis=${id}`);
        setSelectedId(id);
    };

    const addFiles = (incoming: File[]) => {
        const errors: string[] = [];
        const next = [...files];
        for (const f of incoming) {
            const problem = fileProblem(f);
            if (problem) errors.push(problem);
            else if (next.some((x) => fileKey(x) === fileKey(f))) continue;
            else if (next.length >= MAX_FILES) errors.push(`${f.name}: at most ${MAX_FILES} files per analysis.`);
            else next.push(f);
        }
        setFiles(next);
        setFileErrors(errors);
    };

    const inFlight = useRef<AbortController | null>(null);
    const submit = async () => {
        inFlight.current?.abort();
        const ctrl = new AbortController();
        inFlight.current = ctrl;
        setRunning(true);
        setRunError(null);
        try {
            const r = await analyse(instruction.trim(), files, ctrl.signal);
            setResult(r);
            window.history.pushState(null, '', `?analysis=${r.id}`);
            setSelectedId(r.id);
            loadHistory();
        } catch (e) {
            if (!ctrl.signal.aborted) setRunError((e as Error).message);
        } finally {
            setRunning(false);
        }
    };

    return (
        <div className="min-h-screen">
            <header className="border-b border-slate-200 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-4">
                    <h1 className="text-xl font-semibold tracking-tight">Document Intelligence Workbench</h1>
                    <p className="text-sm text-slate-500">
                        Upload documents, describe the analysis, and trace every finding back to its source.
                    </p>
                </div>
            </header>

            <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
                <div className="space-y-6">
                    <UploadPanel
                        files={files}
                        fileErrors={fileErrors}
                        onAddFiles={addFiles}
                        onRemoveFile={(f) => setFiles(files.filter((x) => x !== f))}
                        instruction={instruction}
                        onInstruction={setInstruction}
                        running={running}
                        error={runError}
                        onSubmit={submit}
                    />
                    <HistoryList items={history} error={historyError} selectedId={selectedId} onSelect={select} onRetry={loadHistory} />
                </div>

                <section aria-label="Result" aria-live="polite" aria-busy={running} className="min-w-0">
                    {running ? (
                        <div role="status" className="card flex items-center gap-3 p-8 text-slate-600">
                            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                            Reading each document, extracting facts, then comparing them…
                        </div>
                    ) : resultError ? (
                        <div role="alert" className="card p-8 text-rose-700">{resultError}</div>
                    ) : result ? (
                        <ResultView key={result.id} result={result} />
                    ) : selectedId ? (
                        <p role="status" className="card p-8 text-slate-500">Loading analysis…</p>
                    ) : (
                        <div className="card p-8 text-slate-600">
                            <h2 className="text-lg font-semibold text-slate-800">No analysis selected</h2>
                            <p className="mt-2 max-w-[60ch] text-[17px] leading-relaxed">
                                Add two or more documents and an instruction, then choose <strong>Analyse documents</strong>.
                                Results show a summary, a comparison table, discrepancies and missing information,
                                each linked to the document and page it came from. Sample documents are in the
                                <code className="mx-1 rounded bg-slate-100 px-1">samples/</code> folder.
                            </p>
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
}
