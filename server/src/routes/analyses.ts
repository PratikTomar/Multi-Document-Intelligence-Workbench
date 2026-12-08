import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getAnalysis, listAnalyses } from '../db/repository.js';
import { AppError } from '../errors.js';
import { runAnalysis, type AnalysisDeps } from '../services/analysisService.js';

export interface RouteLimits {
    maxFiles: number;
    maxFileBytes: number;
    maxInstructionChars: number;
}

/** Multer reads the part name as latin1; browsers send UTF-8. */
const utf8Name = (name: string) => Buffer.from(name, 'latin1').toString('utf8');

export function analysesRouter(deps: AnalysisDeps, limits: RouteLimits): Router {
    const router = Router();

    // Files stay in memory only for the request: nothing uploaded is ever written to disk.
    const upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: limits.maxFileBytes, files: limits.maxFiles, fields: 4, fieldSize: 32 * 1024, parts: limits.maxFiles + 4 },
    }).array('files', limits.maxFiles);

    const uploadFiles = (req: Request, res: Response, next: NextFunction) =>
        upload(req, res, (err: unknown) => {
            if (!err) return next();
            if (err instanceof multer.MulterError) {
                const mb = Math.round(limits.maxFileBytes / 1024 / 1024);
                const map: Partial<Record<multer.ErrorCode, AppError>> = {
                    LIMIT_FILE_SIZE: new AppError(413, 'FILE_TOO_LARGE', `Each file must be ${mb} MB or smaller.`),
                    LIMIT_FILE_COUNT: new AppError(400, 'TOO_MANY_FILES', `Upload at most ${limits.maxFiles} files at a time.`),
                    LIMIT_UNEXPECTED_FILE: new AppError(400, 'BAD_UPLOAD', `Upload at most ${limits.maxFiles} files, in the "files" field.`),
                };
                return next(map[err.code] ?? new AppError(400, 'BAD_UPLOAD', 'The upload could not be read.'));
            }
            next(err);
        });

    const body = z.object({
        instruction: z
            .string({ required_error: 'An analysis instruction is required.' })
            .trim()
            .min(5, 'The instruction is too short.')
            .max(limits.maxInstructionChars, `The instruction must be at most ${limits.maxInstructionChars} characters.`),
    });

    router.post(
        '/',
        rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }),
        uploadFiles,
        async (req, res) => {
            const parsed = body.safeParse(req.body);
            if (!parsed.success) throw new AppError(400, 'INVALID_INSTRUCTION', parsed.error.issues[0]!.message);
            const files = (req.files as Express.Multer.File[] | undefined) ?? [];
            if (files.length === 0) throw new AppError(400, 'NO_FILES', 'Upload at least one document.');

            const result = await runAnalysis(
                parsed.data.instruction,
                files.map((f) => ({ originalname: utf8Name(f.originalname), buffer: f.buffer })),
                deps,
            );
            res.status(201).json(result);
        },
    );

    router.get('/', (_req, res) => {
        res.json(listAnalyses(deps.db));
    });

    router.get('/:id', (req, res) => {
        if (!z.string().uuid().safeParse(req.params.id).success) throw new AppError(404, 'NOT_FOUND', 'Analysis not found.');
        const result = getAnalysis(deps.db, req.params.id);
        if (!result) throw new AppError(404, 'NOT_FOUND', 'Analysis not found.');
        res.json(result);
    });

    return router;
}
