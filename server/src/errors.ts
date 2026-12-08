/** An error that is safe to show the client: it carries its own status, code and message. */
export class AppError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = 'AppError';
    }
}

/** A document that could not be turned into text. Rejected on its own; the batch continues. */
export class ExtractionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ExtractionError';
    }
}
