/** Client-side checks mirror the server's so users hear about bad files before uploading. The server still decides. */
export const ACCEPT = '.pdf,.png,.jpg,.jpeg,.txt,.md,.csv';
export const MAX_FILES = 10;
export const MAX_FILE_MB = 10;

const EXTENSIONS = ACCEPT.split(',');

export function fileProblem(file: File): string | null {
    const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
    if (!EXTENSIONS.includes(ext)) return `${file.name}: unsupported type. Use PDF, PNG, JPG, TXT, MD or CSV.`;
    if (file.size === 0) return `${file.name} is empty.`;
    if (file.size > MAX_FILE_MB * 1024 * 1024) return `${file.name} is larger than ${MAX_FILE_MB} MB.`;
    return null;
}

export const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

export function formatBytes(n: number): string {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
