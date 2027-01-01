import { randomBytes, randomUUID } from 'node:crypto';
import {
  DecisionInput, DecisionPayload, GradedPayload, GradeResult, NewInspection,
  type Inspection, type Report, type Sample,
} from '@verifresh/shared';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import sharp from 'sharp';
import { z } from 'zod';
import { appendRecord, chainIsIntact, loadChain, sha256, type ChainRecord } from './chain.ts';
import type { Db } from './db.ts';
import { PROMPT_VERSION, type Grader } from './grader.ts';

const DEFAULT_LIMITS = {
  gradesPerDay: 200, // every visitor together: this is what caps the AI bill
  gradesPerWorkspace: 20,
  inspectionsPerWorkspace: 50,
  workspacesPerDay: 1000,
};

export interface AppOptions {
  db: Db;
  grader: Grader;
  samples?: { info: Sample; jpeg: Uint8Array }[];
  corsOrigin?: string;
  limits?: Partial<typeof DEFAULT_LIMITS>;
}

type Env = { Variables: { workspaceId: string } };

class Failure extends Error {
  status: 400 | 401 | 404 | 409 | 429 | 502;
  code: string;
  constructor(status: Failure['status'], code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const notFound = () => new Failure(404, 'not_found', 'We could not find that inspection.');

function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new Failure(400, 'invalid_input', result.error.issues[0]?.message ?? 'Check the form and try again.');
  return result.data;
}

function inspectionId(id: string | undefined): string {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

/** Re-encoding shrinks the photo and drops metadata, including where it was taken. */
async function normalizePhoto(input: Uint8Array): Promise<Uint8Array> {
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format ?? '')) throw new Error(`unsupported format ${format}`);
    return await image.rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new Failure(400, 'bad_photo', 'We could not read that photo. Use a JPEG, PNG or WebP image.');
  }
}

export function createApp({ db, grader, samples = [], corsOrigin, limits: overrides }: AppOptions) {
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  const app = new Hono<Env>();
  const credits = new Map(samples.map(({ info, jpeg }) => [sha256(jpeg), info.credit]));

  function toInspection(records: ChainRecord[]): Inspection {
    const graded = records.find((r) => r.type === 'graded')!;
    const decided = records.find((r) => r.type === 'decided');
    const payload = GradedPayload.parse(JSON.parse(graded.payload));
    return {
      id: graded.inspection_id,
      gradedAt: graded.created_at,
      graded: payload,
      decidedAt: decided?.created_at ?? null,
      decision: decided ? DecisionPayload.parse(JSON.parse(decided.payload)) : null,
      fingerprint: decided?.hash ?? null,
      photoCredit: credits.get(payload.photoSha256) ?? null,
    };
  }

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"], // react-native-web writes its styles at runtime
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    }),
  );
  if (corsOrigin) app.use('/api/*', cors({ origin: corsOrigin }));
  app.use('/api/*', bodyLimit({
    maxSize: 10 * 1024 * 1024,
    onError: () => { throw new Failure(400, 'photo_too_large', 'That photo is over 10 MB. Try a smaller one.'); },
  }));

  app.onError((error, c) => {
    if (error instanceof Failure) return c.json({ error: { code: error.code, message: error.message } }, error.status);
    if (error instanceof HTTPException) return c.json({ error: { code: 'bad_request', message: 'That request could not be read.' } }, error.status);
    console.error(error);
    return c.json({ error: { code: 'internal', message: 'Something went wrong on our side. Try again.' } }, 500);
  });

  /** Counts first, then checks, so simultaneous requests can't slip past the limit. */
  async function spend(key: string, limit: number, message: string) {
    const [row] = await db.query<{ count: number }>(
      `INSERT INTO usage (day, key, count) VALUES (CURRENT_DATE, $1, 1)
       ON CONFLICT (day, key) DO UPDATE SET count = usage.count + 1 RETURNING count`,
      [key],
    );
    if (row!.count > limit) throw new Failure(429, 'limit_reached', message);
  }

  const requireWorkspace = async (c: Context<Env>, next: () => Promise<void>) => {
    const token = c.req.header('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    const [workspace] = token
      ? await db.query<{ id: string }>('SELECT id FROM workspaces WHERE token_hash = $1', [sha256(token)])
      : [];
    if (!workspace) throw new Failure(401, 'unknown_workspace', 'This device is not set up yet. Reload the app.');
    c.set('workspaceId', workspace.id);
    await next();
  };

  async function gradePhoto(jpeg: Uint8Array, photoSha256: string, produce: GradedPayload['produce'], workspaceId: string): Promise<GradeResult> {
    const key = sha256(JSON.stringify([photoSha256, produce, grader.model, PROMPT_VERSION]));
    const [cached] = await db.query<{ result: string }>('SELECT result FROM grade_cache WHERE key = $1', [key]);
    if (cached) return GradeResult.parse(JSON.parse(cached.result));

    await spend(`grades:${workspaceId}`, limits.gradesPerWorkspace, "You have reached today's limit for new photos. Try again tomorrow.");
    await spend('grades', limits.gradesPerDay, "The demo has reached today's limit for new photos. Try again tomorrow.");
    let result: GradeResult;
    try {
      result = await grader.grade(jpeg, produce);
    } catch (error) {
      console.error('Grading failed:', error instanceof Error ? error.message : error);
      throw new Failure(502, 'grading_failed', 'The photo could not be graded right now. Nothing was saved. Try again.');
    }
    await db.query('INSERT INTO grade_cache (key, result) VALUES ($1, $2) ON CONFLICT DO NOTHING', [key, JSON.stringify(result)]);
    return result;
  }

  const recordsFor = (id: string) =>
    db.query<ChainRecord>('SELECT * FROM records WHERE inspection_id = $1 ORDER BY seq', [id]);

  app.get('/api/health', async (c) => {
    await db.query('SELECT 1');
    return c.json({ ok: true, model: grader.model });
  });

  app.get('/api/samples', (c) => c.json({ samples: samples.map(({ info }) => info) }));
  app.get('/api/samples/:id/photo', async (c) => {
    const sample = samples.find(({ info }) => info.id === c.req.param('id'));
    if (!sample) throw new Failure(404, 'not_found', 'We could not find that sample.');
    return c.body(new Uint8Array(sample.jpeg), 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
  });

  app.post('/api/workspaces', async (c) => {
    await spend('workspaces', limits.workspacesPerDay, 'The demo is busy today. Try again tomorrow.');
    const token = randomBytes(32).toString('base64url');
    await db.query('INSERT INTO workspaces (id, token_hash) VALUES ($1, $2)', [randomUUID(), sha256(token)]);
    return c.json({ token }, 201);
  });

  app.use('/api/inspections', requireWorkspace);
  app.use('/api/inspections/*', requireWorkspace);

  app.get('/api/inspections', async (c) => {
    const byInspection = Map.groupBy(await loadChain(db.query, c.get('workspaceId')), (r) => r.inspection_id);
    return c.json({ inspections: [...byInspection.values()].map(toInspection).reverse() });
  });

  app.post('/api/inspections', async (c) => {
    const workspaceId = c.get('workspaceId');
    const { photo, ...fields } = await c.req.parseBody();
    const input = parse(NewInspection, fields);

    const sample = samples.find(({ info }) => info.id === input.sampleId);
    if (input.sampleId && !sample) throw new Failure(400, 'unknown_sample', 'We could not find that sample.');
    if (!sample && !(photo instanceof File)) throw new Failure(400, 'photo_missing', 'Add a photo of the produce.');

    await spend(`inspections:${workspaceId}`, limits.inspectionsPerWorkspace, "You have reached today's limit for inspections. Try again tomorrow.");
    // Samples are stored ready to use. Re-encoding one could change its hash and lose its credit.
    const jpeg = sample?.jpeg ?? await normalizePhoto(new Uint8Array(await (photo as File).arrayBuffer()));
    const photoSha256 = sha256(jpeg);
    const result = await gradePhoto(jpeg, photoSha256, input.produce, workspaceId);

    const payload: GradedPayload = {
      supplier: input.supplier, lot: input.lot, produce: input.produce,
      photoSha256, result, model: grader.model, promptVersion: PROMPT_VERSION,
    };
    const record = await db.tx(async (query) => {
      await query('INSERT INTO photos (sha256, jpeg) VALUES ($1, $2) ON CONFLICT DO NOTHING', [photoSha256, jpeg]);
      return appendRecord(query, { workspaceId, type: 'graded', inspectionId: randomUUID(), payload });
    });
    return c.json({ inspection: toInspection([record]) }, 201);
  });

  app.get('/api/inspections/:id', async (c) => {
    const records = await recordsFor(inspectionId(c.req.param('id')));
    if (records[0]?.workspace_id !== c.get('workspaceId')) throw notFound();
    return c.json({ inspection: toInspection(records) });
  });

  app.post('/api/inspections/:id/decision', async (c) => {
    const id = inspectionId(c.req.param('id'));
    const workspaceId = c.get('workspaceId');
    const input = parse(DecisionInput, await c.req.json().catch(() => null));
    const records = await db.tx(async (query) => {
      // Locking the workspace first makes the "already decided" check safe against double taps.
      await query('SELECT id FROM workspaces WHERE id = $1 FOR UPDATE', [workspaceId]);
      const existing = await query<ChainRecord>(
        'SELECT * FROM records WHERE inspection_id = $1 AND workspace_id = $2 ORDER BY seq', [id, workspaceId],
      );
      if (existing.length === 0) throw notFound();
      if (existing.some((r) => r.type === 'decided')) throw new Failure(409, 'already_decided', 'This inspection already has a decision.');
      const { grade } = toInspection(existing).graded.result;
      const payload: DecisionPayload = {
        ...input,
        differsFromGrade: (grade === 'good' && input.decision === 'rejected') || (grade === 'poor' && input.decision === 'accepted'),
      };
      return [...existing, await appendRecord(query, { workspaceId, type: 'decided', inspectionId: id, payload })];
    });
    return c.json({ inspection: toInspection(records) }, 201);
  });

  // Public from here: the random inspection id in the link is what grants access.
  app.get('/api/photos/:id', async (c) => {
    const [record] = await recordsFor(inspectionId(c.req.param('id')));
    if (!record) throw notFound();
    const { photoSha256 } = GradedPayload.parse(JSON.parse(record.payload));
    const [photo] = await db.query<{ jpeg: Uint8Array }>('SELECT jpeg FROM photos WHERE sha256 = $1', [photoSha256]);
    if (!photo) throw notFound();
    return c.body(new Uint8Array(photo.jpeg), 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' });
  });

  app.get('/api/reports/:id', async (c) => {
    const records = await recordsFor(inspectionId(c.req.param('id')));
    const inspection = records.some((r) => r.type === 'graded') ? toInspection(records) : null;
    if (!inspection?.decision) throw new Failure(404, 'not_found', 'We could not find that report.');
    const [photo] = await db.query<{ jpeg: Uint8Array }>('SELECT jpeg FROM photos WHERE sha256 = $1', [inspection.graded.photoSha256]);
    const fingerprint = c.req.query('f');
    const report: Report = {
      inspection,
      check: {
        recordsIntact: chainIsIntact(await loadChain(db.query, records[0]!.workspace_id)),
        photoIntact: photo !== undefined && sha256(photo.jpeg) === inspection.graded.photoSha256,
        fingerprintMatches: fingerprint ? fingerprint === inspection.fingerprint : null,
      },
    };
    return c.json(report, 200, { 'Cache-Control': 'no-store' });
  });

  app.all('/api/*', () => { throw new Failure(404, 'not_found', 'That address does not exist.'); });
  return app;
}
