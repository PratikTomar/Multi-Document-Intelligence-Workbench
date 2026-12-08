/** Multi-file drop zone, modelled on Inkwell's FileDropZone. A real <input type=file> covers it, so keyboard and screen readers work. */
import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { ACCEPT, MAX_FILE_MB, MAX_FILES } from '../lib/files';

export function DropZone({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
    const [over, setOver] = useState(false);
    return (
        <div
            onDragOver={(e) => {
                e.preventDefault();
                if (!disabled) setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                if (!disabled) onFiles([...e.dataTransfer.files]);
            }}
            className={`relative rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-within:border-accent-500 ${
                over ? 'border-accent-500 bg-accent-50' : 'border-slate-300 hover:border-accent-500'
            } ${disabled ? 'opacity-60' : ''}`}
        >
            <input
                id="file-input"
                type="file"
                multiple
                accept={ACCEPT}
                disabled={disabled}
                aria-describedby="file-hint"
                onChange={(e) => {
                    onFiles([...(e.target.files ?? [])]);
                    e.target.value = '';
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <FileUp className="mx-auto mb-2 h-7 w-7 text-slate-400" aria-hidden="true" />
            <label htmlFor="file-input" className="block font-medium text-slate-700">
                Drop documents here or <span className="text-accent-600 underline">browse</span>
            </label>
            <p id="file-hint" className="mt-1 text-sm text-slate-500">
                PDF, PNG, JPG, TXT, MD or CSV · up to {MAX_FILES} files, {MAX_FILE_MB} MB each
            </p>
        </div>
    );
}
