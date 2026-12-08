/** The Express app, built from its dependencies so tests can supply an in-memory DB and the mock analyst. */
import 'express-async-errors';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { ApiError } from '@workbench/shared';
import { AppError } from './errors.js';
import { analysesRouter, type RouteLimits } from './routes/analyses.js';
import type { AnalysisDeps } from './services/analysisService.js';

export function createApp(deps: AnalysisDeps, opts: RouteLimits & { corsOrigins: string[] }) {
    const app = express();
    app.disable('x-powered-by');
    app.use(helmet());
    app.use(cors({ origin: opts.corsOrigins }));
    app.use(express.json({ limit: '50kb' }));

    app.get('/api/health', (_req, res) => {
        res.json({ ok: true, analyst: deps.analyst.providerUsed() });
    });
    app.use('/api/analyses', analysesRouter(deps, opts));

    app.use((_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'No such endpoint.')));

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
        const known = err instanceof AppError ? err : null;
        if (!known) console.error('[http] unhandled error:', err);
        const status = known?.status ?? 500;
        const body: ApiError = {
            error: {
                code: known?.code ?? 'INTERNAL',
                // Unknown errors never leak their message or stack to the client.
                message: known?.message ?? 'Something went wrong on our side.',
            },
        };
        res.status(status).json(body);
    });

    return app;
}
